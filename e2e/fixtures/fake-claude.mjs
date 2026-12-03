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

if (process.env.FAKE_CLAUDE_PROMPT_LOG) fs.appendFileSync(process.env.FAKE_CLAUDE_PROMPT_LOG, JSON.stringify({ keys: props, prompt }) + "\n");

const fenced = (tag) => prompt.match(new RegExp(`<${tag}>\\n([\\s\\S]*?)\\n</${tag}>`))?.[1] ?? "";
const request = fenced("learner_request");

let output;
if (props.includes("questions")) {
  // Tailored questions. Triggers in the learner's description: "please fail" → the CLI fails;
  // "please break" → an unusable reply (too few questions), so the app's fallback questions are used.
  if (request.includes("please fail")) {
    console.error("Error: overloaded");
    process.exit(1);
  }
  const all = [
    { id: "goal", prompt: "What will you use it for?", why: "So examples fit.", kind: "single", options: ["Work", "School", "Fun", "Other"] },
    { id: "known", prompt: "What do you already know?", why: "So we skip it.", kind: "multi", options: ["The basics", "Some formulas", "Nothing yet"] },
    { id: "time", prompt: "How much time do you have?", why: "So it fits your day.", kind: "single", options: ["A quick overview", "30 minutes a day"] },
    { id: "note", prompt: "Anything else we should know?", why: "So nothing is missed.", kind: "text", options: [] },
  ];
  output = { title: `Fake: ${request.slice(0, 40)}`, questions: request.includes("please break") ? all.slice(0, 1) : all };
} else if (props.includes("brief") && props.includes("outline")) {
  // A course plan. Triggers: "please fail" → CLI fails; "weird ids" → hostile ids and too many units.
  if (request.includes("please fail")) {
    console.error("Error: overloaded");
    process.exit(1);
  }
  const answers = [...prompt.matchAll(/<learner_answer>\n([\s\S]*?)\n<\/learner_answer>/g)].map((m) => m[1]);
  const change = fenced("learner_change");
  const revised = prompt.includes("Revise the plan");
  const lesson = (id, title) => ({ id, title, objective: `Learn ${title.toLowerCase()}.`, estMinutes: 4 });
  const firstExisting = prompt.match(/^- ([a-z0-9-]+): /m)?.[1];
  let units = [
    { id: "where-you-are", title: "Where you are", summary: "Start from what you know.", lessons: [lesson("first-step", "First step"), lesson("second-step", "Second step")] },
    { id: "toward-your-goal", title: "Toward your goal", summary: "Use it for what you want.", lessons: [lesson("apply-it", "Apply it")] },
  ];
  if (revised) units[1].lessons.push(lesson("your-change", `Change: ${change.slice(0, 30)}`));
  if (request.includes("weird ids")) {
    units = Array.from({ length: 6 }, (_, i) => ({ id: "../../etc", title: `Unit ${i}`, summary: "s", lessons: Array.from({ length: 6 }, (_, k) => ({ id: "x; rm -rf /", title: `L${i}.${k}`, objective: "o", estMinutes: 99 })) }));
  }
  output = {
    brief: {
      summary: `You want to: ${request.slice(0, 60)}.`,
      goals: ["Reach your goal"],
      knows: answers.slice(0, 2),
      skip: ["The very basics"],
      examplesFrom: "your own work and life",
      pace: "30 minutes a day",
      style: "try first, then explain",
      level: "beginner",
    },
    outline: {
      slug: "custom",
      title: `Custom: ${request.slice(0, 30)}${revised ? " (revised)" : ""}`,
      description: "Made for you by the fake Claude CLI.",
      level: "beginner",
      language: "en",
      prerequisites: [],
      category: "Computing",
      next: [...(firstExisting ? [firstExisting] : []), "no-such-course"],
      units,
    },
  };
} else if (props.includes("units") && !props.includes("slug")) {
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
  // Lessons: "break the build" in the learner's brief makes writing lessons fail, to test failed builds.
  if (prompt.includes("break the build")) {
    console.error("Error: overloaded");
    process.exit(1);
  }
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
