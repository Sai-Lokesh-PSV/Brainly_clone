# Learn Anything

Interactive, learn-by-doing courses on any topic, in the spirit of Brilliant.org. Claude designs each
syllabus and writes the lessons; the site is static, free to host, and fast on slow connections.

## How it works

```
npm run gen -- "Topic"  →  Claude (syllabus → lessons → answer check)  →  content/courses/<slug>/course.json
                                                                                  ↓
                                                    Next.js static site: catalog → course map → lesson player
```

- **Content is pre-generated**, so learners never wait on an AI and you can review every course before it goes live.
- **Lessons alternate between short explanations and questions.** Question types: multiple choice, number answer, fill in the blank, put in order.
- **Progress is saved in the browser.** There are no accounts.

## Quick start

```bash
npm install
npm run dev            # http://localhost:3000
```

Type any topic into **"What do you want to learn?"** on the home page. The server generates the course
in the background through your Claude CLI (a short course takes about 2 minutes), shows progress live,
and the course appears in the catalog when it's ready. Requests run one at a time; others wait in line.

## "Explain it differently" hints

In server mode, a wrong answer offers **Explain it differently**: Claude (through your Claude CLI, or the API)
writes a 2–4 sentence hint aimed at the learner's actual answer, in about 5 seconds.

- The question and its answer are read from the course files on the server, never taken from the request.
- The learner's answer goes to Claude fenced as data, with instructions to ignore anything inside it.
- Every hint is checked for the correct answer (`src/lib/hint-core.ts`); one that gives it away is replaced
  by a safe generic hint, as is any failure to reach Claude.
- Identical requests are cached and share one call; `HINT_RATE_LIMIT` (default 30 per 10 minutes) caps usage.
  `HINT_MODEL` picks the model (CLI alias such as `sonnet` for faster hints, or an API model id).

The static site has no server, so the button doesn't appear there.

## Two ways to run it

| Mode | Commands | What you get |
|---|---|---|
| **Server** | `npm run dev`, or `npm run build && npm start` | The full site plus in-app topic requests (`/api/*`) |
| **Static** | `npm run build:static` → `out/` | Plain HTML for free hosting. The request box hides itself. |

API routes live in `route.server.ts` files, which `next.config.mjs` counts as routes only in server mode.
The servers listen on `127.0.0.1` only, because topic requests have no login and anyone who can reach the server
could use up your Claude usage. Add authentication before exposing server mode to other people.
Jobs are kept in memory, so a server restart forgets running jobs, but finished courses stay on disk.

## Make a course

```bash
npm run gen -- "Introduction to Python" --level beginner --units 4 --lessons 3 --lang en
```

### How the generator talks to Claude

| `--provider` | Uses | Needs |
|---|---|---|
| `cli` | The installed **Claude Code CLI** (`claude -p`) | Claude Code installed and signed in |
| `api` | The Claude API through `@anthropic-ai/sdk` | `ANTHROPIC_API_KEY` |
| `auto` (default) | `cli` if `claude` is on your PATH, otherwise `api` | |

`--model` takes a CLI alias for `cli` (`opus` by default, or `sonnet`) or a model id for `api` (`claude-opus-5-5` by default).

With `cli`, Claude Code is used only as a **model provider**. The generator keeps control of prompts, schemas,
answer checking and files. Each call runs `claude -p` in an empty temporary folder with structured output
(`--json-schema`). Built-in tools, MCP servers, settings, hooks and session saving are all turned off.
Claude Code's own sign-in, model access and billing apply, which is separate from API billing. The cost it
prints is Claude Code's list-price estimate. The empty folder and disabled tools limit what the CLI is given;
they are **not** an operating-system sandbox. Set `CLAUDE_CLI_PATH` if `claude` isn't on your PATH.

The generator makes three passes:
1. **Syllabus:** units and lessons, each with a learning objective.
2. **Lessons:** the interactive steps for each lesson, written in parallel.
3. **Answer check:** Claude re-solves every question. Any disagreement is written to `review.json` for you to fix.

Inside Claude Code you can run **`/new-course <topic>`** instead. It runs the generator, validates the output,
fixes flagged questions and spot-checks quality. It can also write a course's JSON itself.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run gen -- "<topic>"` | Generate a course with Claude |
| `npm run validate` | Check every course against the schema |
| `npm test` | Unit, content and generator tests (fast, no browser) |
| `npm run test:e2e` | Builds both modes, then runs the browser tests |
| `npm run build` / `npm start` | Server build with in-app generation |
| `npm run build:static` | Validate, then export a static site to `out/` |

## Project layout

- `src/lib/schema.ts`: Zod schema for courses (one source of truth for the generator, validator and app)
- `src/lib/grading.ts`: answer checking (pure functions, unit-tested)
- `src/components/player/`: lesson player and step components
- `scripts/generate.ts`: the Claude-powered course generator
- `src/lib/providers.ts`: Claude CLI and Claude API providers (shared by the generator and the hint API)
- `src/lib/hint-core.ts`, `src/lib/hints.ts`, `src/app/api/hint/`: "Explain it differently" hints
- `src/lib/jobs.ts` and `src/app/api/`: background generation jobs for in-app requests
- `content/courses/`: course JSON files

## Tests

Every push runs the full suite in GitHub Actions (`.github/workflows/test.yml`). Nothing in it calls Claude:
generation is tested against a fake Claude CLI (`e2e/fixtures/fake-claude.mjs`) that returns canned answers.

- **Grading** (`tests/grading.test.ts`): answer checking for numbers, fractions, text, symbols and ordering.
- **Markdown** (`tests/markdown.test.ts`): prices like "$500" stay text and never turn into math.
- **Content** (`tests/content.test.ts`): every course must have answers its own grader accepts, formulas KaTeX
  can render, no prices parsed as math, and URL-safe ids. A broken course fails the deploy.
- **Generator** (`tests/generator.test.ts`): the real generator end to end against the fake CLI, including that
  the CLI is called with its tools turned off, that a hostile topic can't run shell commands, and clear errors
  when the CLI is missing or signed out.
- **Browser** (`e2e/`): plays every lesson of every course to the end; wrong answers, retry and reveal; the
  keyboard; progress, unlocking and reset; storage blocked; no sideways scrolling at 320px; axe accessibility
  checks in light and dark; every internal link; 404s; and, in server mode, the topic-request API (bad input,
  reuse, duplicate jobs, injection), the request-to-course flow in the UI, and hints (bad input, caching,
  shared calls, a leaking reply replaced, Claude failing, instructions in the answer, the in-lesson button).
- **Hints** (`tests/hint-core.test.ts`): the leak check (whole words, numbers that stand alone, symbols like ":"),
  the fenced prompt, and fallbacks that never contain an answer, checked against every real question too.

Locally, `PW_CHROMIUM=/path/to/chromium npm run test:e2e` uses a Chromium you already have.

## Deploy

Every push to `main` publishes the static site to GitHub Pages
(https://sai-lokesh-psv.github.io/Brainly_clone/) through `.github/workflows/pages.yml`, after the tests pass.

`npm run build:static` writes a static site to `out/`. Set `PAGES_BASE_PATH` if the site is served under a subpath. Upload it to any static host: Vercel, Netlify, GitHub Pages or Cloudflare Pages.
