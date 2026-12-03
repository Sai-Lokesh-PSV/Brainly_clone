#!/usr/bin/env node
/**
 * Stand-in for the Claude Code CLI in tests: answers `claude -p --output-format json --json-schema …`
 * with canned structured output chosen from the schema's shape. Costs nothing, needs no sign-in.
 * FAKE_CLAUDE_MODE=fail simulates a CLI that isn't signed in.
 */
import fs from "node:fs";

const args = process.argv.slice(2);
if (args[0] === "--version") {
  console.log("9.9.9 (Claude Code, fake)");
  process.exit(0);
}
if (process.env.FAKE_CLAUDE_LOG) fs.appendFileSync(process.env.FAKE_CLAUDE_LOG, JSON.stringify(args.filter((a) => !a.startsWith("{"))) + "\n");
if (process.env.FAKE_CLAUDE_MODE === "fail") {
  console.error("Error: not logged in. Run `claude` to sign in.");
  process.exit(1);
}

const schema = JSON.parse(args[args.indexOf("--json-schema") + 1] ?? "{}");
const prompt = fs.readFileSync(0, "utf8");
const props = Object.keys(schema.properties ?? {});

let output;
if (props.includes("units") && !props.includes("slug")) {
  // Extension: new units, deliberately reusing an existing id to test that ids are made unique.
  output = {
    units: [
      {
        id: "unit-one",
        title: "Going further",
        summary: "Deeper ideas.",
        lessons: [
          { id: "lesson-one", title: "Lesson three", objective: "Go deeper.", estMinutes: 5 },
          { id: "lesson-four", title: "Lesson four", objective: "Apply it.", estMinutes: 5 },
        ],
      },
    ],
  };
} else if (props.includes("units")) {
  const slug = prompt.match(/Set slug to "([^"]+)"/)?.[1] ?? "fake-course";
  const topic = prompt.match(/course on: "([^"]+)"/)?.[1] ?? "Fake topic";
  output = {
    slug,
    title: `Fake: ${topic}`,
    description: "A course made by the fake Claude CLI for tests.",
    level: "beginner",
    language: "en",
    prerequisites: [],
    category: "Science",
    // One real course from the catalog list in the prompt, plus one that doesn't exist (must be dropped).
    next: [...(prompt.match(/^- ([a-z0-9-]+): /m)?.slice(1, 2) ?? []), "no-such-course"],
    units: [
      {
        id: "unit-one",
        title: "Unit one",
        summary: "The first unit.",
        lessons: [
          { id: "lesson-one", title: "Lesson one", objective: "Do the first thing.", estMinutes: 3 },
          { id: "lesson-two", title: "Lesson two", objective: "Do the second thing.", estMinutes: 4 },
        ],
      },
    ],
  };
} else if (props.includes("steps")) {
  output = {
    steps: [
      { kind: "explain", markdown: "Two plus two makes $2 + 2 = 4$. A snack costs $3 and a drink $2." },
      { kind: "mcq", prompt: "What is $2 + 2$?", choices: ["3", "4", "5"], correctIndex: 1, feedback: ["Too low.", "Yes.", "Too high."], explanation: "Count it out." },
      { kind: "numeric", prompt: "What is half of 10?", answer: 5, tolerance: 0, explanation: "10 / 2 = 5." },
      { kind: "fill", prompt: "Which symbol ends a Python `if` line?", acceptedAnswers: ["colon", ":"], explanation: "A colon." },
      { kind: "order", prompt: "Order from smallest to largest.", items: ["1", "2", "3"], explanation: "Count up." },
    ],
  };
} else if (props.includes("hint")) {
  // Hints: echo the learner's answer so tests can see it arrived; "please leak" returns the answer,
  // "please fail" makes the CLI fail, so the server's safeguards can be tested.
  const answer = prompt.match(/<learner_answer>\n([\s\S]*?)\n<\/learner_answer>/)?.[1] ?? "";
  const correct = prompt.match(/Correct answer \(for you only, do not reveal\): (.*)/)?.[1] ?? "";
  if (answer.includes("please fail")) {
    console.error("Error: overloaded");
    process.exit(1);
  }
  output = { hint: answer.includes("please leak") ? `The answer is ${correct}.` : `You answered "${answer}". Try picturing it with something you can count.` };
} else if (props.includes("verdicts")) {
  const refs = [...prompt.matchAll(/### ref: (\S+)/g)].map((m) => m[1]);
  output = { verdicts: refs.map((ref, i) => ({ ref, agrees: i !== 0, reason: i === 0 ? "Fake flag for testing." : "" })) };
} else {
  output = {};
}

console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, result: JSON.stringify(output), structured_output: output, total_cost_usd: 0 }));
