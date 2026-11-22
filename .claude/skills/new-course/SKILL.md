---
name: new-course
description: Generate, review and fix an interactive course for the Learn Anything site. Use when the user asks to create, add or generate a course or syllabus on a topic, or to fix/improve an existing course in content/courses.
---

# New course

Creates `content/courses/<slug>/course.json` for a topic, then reviews it.

## Steps

1. **Generate.** Run `npm run gen -- "<topic>"` with any options the user gave
   (`--level beginner|intermediate|advanced`, `--units N`, `--lessons N`, `--lang <code>`, `--slug name`,
   `--provider cli|api|auto`, `--model`). By default it calls Claude through the installed Claude Code CLI
   (no API key needed); `--provider api` uses `ANTHROPIC_API_KEY` instead. Generation takes about
   20-40 seconds per lesson, so run it in the background for large courses.

   1b. **If generation can't run** (no CLI sign-in and no API key), offer to write the course directly, following the Zod schema in `src/lib/schema.ts`
   and the style of `content/courses/probability-basics/course.json`: one idea per lesson,
   7-12 steps per lesson, mostly questions, wrong MCQ choices that reflect real misconceptions.

2. **Validate.** Run `npm run validate`. Fix every error in the JSON.

3. **Review flagged questions.** If `content/courses/<slug>/review.json` exists, read each flagged question,
   decide whether the stored answer or the question wording is wrong, and fix the course JSON.
   Delete `review.json` once everything is resolved, then validate again.

4. **Spot-check quality.** Read 2-3 lessons. Check that: each lesson builds only on earlier ones; the
   explanations are short and plain; every question has exactly one defensible answer; numeric
   tolerances are sensible; `fill` answers list common synonyms.

5. **Report.** Tell the user the course title, the units and lesson counts, what you fixed, and how to see it
   (`npm run dev`, then open `/courses/<slug>/`).
