/**
 * Model providers for the course generator.
 *
 * - "cli": uses the installed Claude Code CLI (`claude -p`) as an external model provider.
 *   Claude Code's own sign-in, model access and billing apply; no API key is needed.
 *   The generator stays in control: Claude Code's built-in tools, MCP servers, settings,
 *   hooks and session persistence are all switched off, and each call runs in an empty
 *   temporary directory. That is an integration boundary, not an OS sandbox.
 * - "api": calls the Claude API with @anthropic-ai/sdk (needs ANTHROPIC_API_KEY).
 *
 * Both return output validated against the same Zod schema.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

export type ProviderName = "cli" | "api";

export interface Provider {
  name: ProviderName;
  model: string;
  generate<T extends z.ZodType>(req: GenerateRequest<T>): Promise<z.infer<T>>;
}

export type GenerateRequest<T extends z.ZodType> = {
  schema: T;
  system: string;
  prompt: string;
  maxTokens?: number;
  /** Per-call limit (CLI provider). Defaults to 10 minutes, for course generation. */
  timeoutMs?: number;
  /** How many times the CLI provider tries before giving up. Default 2. */
  attempts?: number;
};

export class ProviderError extends Error {}

/* ----------------------------- Claude Code CLI ----------------------------- */

const CLI_TIMEOUT_MS = 10 * 60 * 1000;

/** How to start the Claude CLI: a command plus arguments that go before the CLI's own. */
export type ClaudeLauncher = { command: string; prefix: string[]; label: string; version: string };

/**
 * Finds the Claude Code CLI. In order:
 * 1. CLAUDE_CLI_PATH, if set.
 * 2. `claude` on the PATH (claude.exe on Windows).
 * 3. On Windows only: `claude` inside WSL, run through wsl.exe. The CLI's arguments are passed to
 *    `bash -lc 'exec claude "$@"'` as separate parameters (never spliced into the script), and the
 *    login shell gives it the PATH that a normal WSL terminal has.
 * Cached for a minute, since health checks call this often.
 */
let cached: { at: number; value: ClaudeLauncher | null } | null = null;

export function findClaudeCli(): ClaudeLauncher | null {
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const candidates: Omit<ClaudeLauncher, "version">[] = [];
  const custom = process.env.CLAUDE_CLI_PATH;
  if (custom && /\.(c|m)?js$/.test(custom)) {
    // A JavaScript stand-in (the tests' fake CLI): run it with this runtime, which works on every OS.
    candidates.push({ command: process.execPath, prefix: [custom], label: custom });
  } else if (custom) candidates.push({ command: custom, prefix: [], label: custom });
  else {
    candidates.push({ command: "claude", prefix: [], label: "claude" });
    if (process.platform === "win32" && process.env.LEARN_DISABLE_WSL !== "1") {
      candidates.push({ command: "wsl.exe", prefix: ["-e", "bash", "-lc", 'exec claude "$@"', "claude"], label: "claude (WSL)" });
    }
  }
  let found: ClaudeLauncher | null = null;
  for (const c of candidates) {
    const res = spawnSync(c.command, [...c.prefix, "--version"], { encoding: "utf8", timeout: 15_000, windowsHide: true });
    if (!res.error && res.status === 0 && res.stdout.trim()) {
      found = { ...c, version: res.stdout.trim().split("\n")[0] };
      break;
    }
  }
  cached = { at: Date.now(), value: found };
  return found;
}

/** Result envelope printed by `claude -p --output-format json` (only the fields we use). */
type CliResult = {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
  stop_reason?: string;
  api_error_status?: number | null;
  total_cost_usd?: number;
};

function runClaude(cli: ClaudeLauncher, args: string[], stdin: string, timeoutMs = CLI_TIMEOUT_MS): Promise<{ stdout: string; stderr: string; code: number | null }> {
  // Empty working directory per call, so no project files or CLAUDE.md are visible to the CLI.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "learn-anything-claude-"));
  return new Promise((resolve, reject) => {
    const child = spawn(cli.command, [...cli.prefix, ...args], { cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new ProviderError(`Claude CLI timed out after ${Math.round(timeoutMs / 1000)} seconds`));
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new ProviderError(`Could not start Claude CLI: ${err.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      fs.rmSync(cwd, { recursive: true, force: true });
      resolve({ stdout, stderr, code });
    });
    child.stdin.end(stdin);
  });
}

export function cliProvider(model = "opus"): Provider {
  const cli = findClaudeCli();
  if (!cli) throw new ProviderError("Claude Code CLI not found. Install it and run `claude` once to sign in, or set CLAUDE_CLI_PATH.");
  let totalCost = 0;

  return {
    name: "cli",
    model,
    async generate({ schema, system, prompt, timeoutMs, attempts = 2 }) {
      // The CLI's validator wants a plain draft-07 schema without a $schema tag.
      const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
      const args = [
        "-p",
        "--output-format", "json",
        "--model", model,
        "--system-prompt", system,
        "--json-schema", JSON.stringify(jsonSchema),
        "--tools", "",              // no built-in tools: Claude only answers
        "--strict-mcp-config",      // no MCP servers
        "--setting-sources", "",    // ignore user/project settings, hooks and plugins
        "--no-session-persistence", // nothing saved; our files are the record
      ];

      let lastError = "";
      for (let attempt = 1; attempt <= attempts; attempt++) {
        const { stdout, stderr, code } = await runClaude(cli, args, prompt, timeoutMs);
        let out: CliResult;
        try {
          out = JSON.parse(stdout.trim().split("\n").pop() ?? "");
        } catch {
          lastError = `Claude CLI exited with code ${code} and no JSON result.${stderr ? `\n${stderr.trim().slice(0, 500)}` : ""}`;
          if (/log(ged)? ?in|sign(ed)? ?in|auth|credential/i.test(stderr)) lastError += "\nRun `claude` once to sign in.";
          continue;
        }
        if (typeof out.total_cost_usd === "number") totalCost += out.total_cost_usd;
        if (out.is_error || out.subtype !== "success") {
          lastError = `Claude CLI error (${out.subtype ?? "unknown"}${out.api_error_status ? `, HTTP ${out.api_error_status}` : ""}): ${out.result ?? stderr.trim()}`;
          if (out.stop_reason === "refusal") throw new ProviderError(`Claude declined this request: ${out.result ?? ""}`);
          continue;
        }
        const raw = out.structured_output ?? (out.result ? safeJson(out.result) : undefined);
        const parsed = schema.safeParse(raw);
        if (parsed.success) return parsed.data;
        lastError = `Output didn't match the schema: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`;
      }
      throw new ProviderError(lastError);
    },
    get totalCost() {
      return totalCost;
    },
  } as Provider & { totalCost: number };
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/* -------------------------------- Claude API -------------------------------- */

export function apiProvider(model = "claude-opus-5-5"): Provider {
  const client = new Anthropic();
  return {
    name: "api",
    model,
    async generate({ schema, system, prompt, maxTokens = 16000 }) {
      try {
        const response = await client.beta.messages.parse({
          model,
          max_tokens: maxTokens,
          system,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
          messages: [{ role: "user", content: prompt }],
        });
        if (response.stop_reason === "refusal") throw new ProviderError(`Claude declined this request: ${response.stop_details?.explanation ?? "no details"}`);
        if (response.stop_reason === "max_tokens") throw new ProviderError("Response hit max_tokens; try fewer lessons per unit.");
        if (!response.parsed_output) throw new ProviderError("No structured output returned.");
        return response.parsed_output;
      } catch (err) {
        if (err instanceof Anthropic.AuthenticationError || /resolve authentication/i.test(String((err as Error)?.message))) {
          throw new ProviderError("API authentication failed. Set ANTHROPIC_API_KEY, or use --provider cli.");
        }
        if (err instanceof Anthropic.RateLimitError) throw new ProviderError("Rate limited. Wait a moment and retry.");
        throw err;
      }
    },
  };
}

/* --------------------------------- choose ---------------------------------- */

/** "auto": the Claude CLI if installed, otherwise the API. */
export function pickProvider(name: string, model?: string): Provider {
  if (name === "cli") return cliProvider(model);
  if (name === "api") return apiProvider(model);
  if (name !== "auto") throw new ProviderError(`Unknown provider "${name}". Use cli, api or auto.`);
  return findClaudeCli() ? cliProvider(model) : apiProvider(model);
}
