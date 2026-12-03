# Learn Anything

Interactive, learn-by-doing courses on any topic, in the spirit of Brilliant.org. Claude designs each
syllabus and writes the lessons, and gives learners hints aimed at their mistakes. It runs as an app on
your own machine, using your Claude Code sign-in.

## How it works

```
npm run gen -- "Topic"  →  Claude (syllabus → lessons → answer check)  →  content/courses/<slug>/course.json
                                                                                  ↓
                                                    Next.js app: catalog → course map → lesson player
```

- **Courses are generated ahead of time** and checked, so lessons load instantly and you can review every course.
- **Courses connect:** each has a category and "Up next" courses; course pages show what comes next and what a
  course builds on, and finishing a course suggests the next one.
- **Lessons alternate between short explanations and questions.** Question types: multiple choice, number answer, fill in the blank, put in order.
- **Progress is saved in the browser.** There are no accounts.

## Desktop app

Learn Anything runs as a desktop app for Windows, macOS and Linux. It bundles everything, including course
generation and hints, and talks to Claude through your Claude Code sign-in.

- **Windows:** download `Learn-Anything-<version>-win-x64.exe` (installer) or the `.zip` (portable) from the
  latest **Desktop app** run in GitHub Actions, or from a GitHub Release.
- **Claude on Windows:** the app uses a Windows `claude` if one is installed; otherwise it runs the `claude`
  inside WSL through `wsl.exe` automatically. Sign in to Claude Code once in that environment. An
  `ANTHROPIC_API_KEY` works too.
- **Your data:** courses (including ones you generate) live in the app's data folder
  (`%APPDATA%\Learn Anything\courses` on Windows), so they survive updates. Updates refresh the courses that
  ship with the app, but never one you've changed. Logs are in the `logs` folder next to it.
- **Without Claude** the app still works for learning; course requests and hints stay hidden.

Build it yourself:

```bash
npm run desktop              # build and open the app (development)
npm run desktop:dist         # installers for this OS, in release/
npm run test:desktop         # test the packaged app (window, lesson, hint, generation)
"release/linux-unpacked/learn-anything" --self-test=report.json   # start, check, write a report, exit
```

How it works: `desktop/main.cjs` copies the shipped courses into the data folder, starts the bundled Next.js
server (`output: "standalone"`) with Electron's own runtime on a free `127.0.0.1` port, waits for it, and
shows it in a locked-down window (external links open in your browser). The course generator is bundled into
`dist/generate.cjs` and run the same way.

## Quick start (development)

```bash
npm install
npm run dev            # http://localhost:3000
```

Type any topic into **"What do you want to learn?"** on the home page. The server generates the course
in the background through your Claude CLI (a short course takes about 2 minutes), shows progress live,
and the course appears in the catalog when it's ready. Requests run one at a time; others wait in line.

## "Explain it differently" hints

After a wrong answer, the lesson offers **Explain it differently**: Claude (through your Claude CLI, or the API)
writes a 2–4 sentence hint aimed at the learner's actual answer, in about 5 seconds.

- The question and its answer are read from the course files on the server, never taken from the request.
- The learner's answer goes to Claude fenced as data, with instructions to ignore anything inside it.
- Every hint is checked for the correct answer (`src/lib/hint-core.ts`); one that gives it away is replaced
  by a safe generic hint, as is any failure to reach Claude.
- Identical requests are cached and share one call; `HINT_RATE_LIMIT` (default 30 per 10 minutes) caps usage.
  `HINT_MODEL` picks the model (CLI alias such as `sonnet` for faster hints, or an API model id).

## Custom courses ("Make a course for me")

Besides the quick "What do you want to learn?" box, **Make a course for me** (`/create`) builds a course around
one learner:

1. **Describe** what you want to learn and why, in your own words.
2. **Questions:** Claude picks 4-6 questions for that topic and person (goal, what you already know, time,
   which examples you relate to…). One per screen: tap an option (or press its letter), pick several, write
   your own answer, skip, or go back.
3. **Your course plan:** who it's for, what will be skipped, and every unit and lesson. Approve it, or ask for
   up to 3 changes in plain words ("more practice, less theory").
4. **Build:** the generator writes exactly the approved plan, with the learner's brief in every lesson prompt
   (examples from their world, no re-teaching what they know, their pace and style).

The course appears under **Your courses**, marked **Made for you**, with a note about who it was made for. The
description, answers and plan are saved in the browser, so closing the app halfway doesn't lose them.

- **Safe by construction:** everything the learner types reaches Claude fenced as data (a typed fence tag is
  stripped), with length limits. Claude is told never to ask for personal details. The plan is re-validated and
  capped (4 units x 4 lessons, URL-safe unique ids, minutes 3-8) again when it is built, so a tampered request
  can't build more than was approved. Courses made for a learner are never suggested as "Up next" elsewhere.
- **If Claude fails:** unusable questions fall back to a generic set; a failed call shows a clear message and
  nothing typed is lost.
- **Usage:** about $0.02 for the questions, $0.05-0.10 per plan round, then about $0.10 per lesson to build
  (a real 6-lesson course cost $0.74). `CUSTOM_RATE_LIMIT` (default 20 calls per 10 minutes) caps the planning
  calls; at most 5 courses can be waiting to build; `CUSTOM_MODEL` picks a faster model.
- From the command line: `npm run gen -- --plan-file plan.json --slug my-course`.

## Look and feel

A "field notebook" look: ruled-paper ground, graphite ink, ballpoint-blue accent, highlighter-yellow reserved for
progress. Each subject (Math, Science, Health, Money, Computing, Everyday skills, Arts & history) has its own
highlighter colour and glyph (`src/app/globals.css`, `src/components/ui/CategoryGlyph.tsx`), used on course covers,
tags, the lesson path and selected answers, in light and dark. The design lives on the Doop canvas "Learn Anything
— UI redesign" (tokens, components and the reasoning behind each choice).

- **Home:** a hero with a taste of a lesson, a "Pick up where you left off" strip for returning learners, and one
  even catalog grid with subject filters.
- **Course page:** a cover, a progress ring, and lessons laid out as a connected path with per-unit progress.
- **Lessons:** one progress segment per step, explanations on a card, and gentle feedback animations.
- **Motion** (`.anim-*` in `globals.css`) is switched off for anyone who prefers reduced motion. Tests run that way
  and have separate tests for the motion itself.
- **Hover rule:** never move the clickable element itself on hover (the pointer can end up outside it and make it
  flicker); lift an inner element instead. A test guards this.

## Running it

`npm run dev` for development, or `npm run build && npm start` for the production server.
The server listens on `127.0.0.1` only, because topic requests and hints have no login and anyone who could
reach the server could use up your Claude usage. Jobs are kept in memory, so a restart forgets running
jobs, but finished courses stay on disk. `COURSES_DIR` changes where courses are stored.

## Make a course

```bash
npm run gen -- "Introduction to Python" --level beginner --units 4 --lessons 3 --lang en
npm run gen -- --extend intro-to-python --add-units 2 --lessons 4   # make an existing course longer
```

`--extend` keeps every existing lesson exactly as it is (so learners keep their progress) and has Claude
plan new units that continue the course; only the new lessons are written and answer-checked.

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
| `npm run test:e2e` | Builds the app, then runs the browser tests |
| `npm run build` / `npm start` | Production build and server |
| `npm run desktop` / `npm run desktop:dist` | Open the desktop app / build its installers |
| `npm run test:desktop` | Tests the packaged desktop app |

## Project layout

- `src/lib/schema.ts`: Zod schema for courses (one source of truth for the generator, validator and app)
- `src/lib/grading.ts`: answer checking (pure functions, unit-tested)
- `src/components/player/`: lesson player and step components
- `scripts/generate.ts`: the Claude-powered course generator
- `src/lib/providers.ts`: Claude CLI and Claude API providers (shared by the generator and the hint API)
- `src/lib/hint-core.ts`, `src/lib/hints.ts`, `src/app/api/hint/`: "Explain it differently" hints
- `src/lib/custom-core.ts` (pure: shapes, validation, prompts), `src/lib/custom.ts` (server), `src/app/api/custom/`,
  `src/components/custom/`, `src/app/create/`: custom courses
- `desktop/`: the Electron app (`main.cjs`, course seeding in `courses.cjs`); `electron-builder.yml` packages it
- `src/lib/jobs.ts` and `src/app/api/`: background generation jobs for in-app requests
- `content/courses/`: course JSON files

## Tests

Every push runs the full suite in GitHub Actions (`.github/workflows/test.yml`), and builds, self-tests and
window-tests the desktop app on Windows, macOS and Linux (`.github/workflows/desktop.yml`). Nothing in it calls Claude:
generation is tested against a fake Claude CLI (`e2e/fixtures/fake-claude.mjs`) that returns canned answers.

- **Grading** (`tests/grading.test.ts`): answer checking for numbers, fractions, text, symbols and ordering.
- **Markdown** (`tests/markdown.test.ts`): prices like "$500" stay text and never turn into math.
- **Content** (`tests/content.test.ts`): every course must have answers its own grader accepts, formulas KaTeX
  can render, no prices parsed as math, and URL-safe ids. A broken course fails the deploy.
- **Generator** (`tests/generator.test.ts`): the real generator end to end against the fake CLI, including that
  the CLI is called with its tools turned off, that a hostile topic can't run shell commands, and clear errors
  when the CLI is missing or signed out.
- **Browser** (`e2e/`): plays every lesson of every course to the end; category sections, Up next / Builds on
  links and finishing a whole course; wrong answers, retry and reveal; the
  keyboard; progress, unlocking and reset; storage blocked; no sideways scrolling at 320px; axe accessibility
  checks in light and dark; every internal link; 404s; the topic-request API (bad input,
  reuse, duplicate jobs, injection), the request-to-course flow in the UI, and hints (bad input, caching,
  shared calls, a leaking reply replaced, Claude failing, instructions in the answer, the in-lesson button).
- **Visual** (`e2e/visual.spec.ts`, `tests/progress-core.test.ts`): subject filters, even card rows, progress
  labels and the "Pick up" strip (including stale or unknown saved progress), per-subject colours, the segmented
  lesson progress, hover stability at card and button edges, the branded 404 in both themes, the header on a
  320px phone, reduced-motion on and off, and accessibility checks with progress shown.
- **Custom courses** (`tests/custom-core.test.ts`, `tests/limiter.test.ts`, generator tests, `e2e/server.custom.spec.ts`,
  `e2e/custom-flow.spec.ts`, plus one in the desktop app): validation of every learner input, fencing, plan
  capping, the fallback questions, `--plan-file`, the API (bad input, caching, concurrency, Claude failing,
  tampered plans), and the whole journey in a browser including back/resume, blocked or corrupt storage,
  accessibility, and a 320px phone.
- **Hints** (`tests/hint-core.test.ts`): the leak check (whole words, numbers that stand alone, symbols like ":"),
  the fenced prompt, and fallbacks that never contain an answer, checked against every real question too.

Locally, `PW_CHROMIUM=/path/to/chromium npm run test:e2e` uses a Chromium you already have.
