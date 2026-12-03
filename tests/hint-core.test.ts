import { describe, expect, it } from "vitest";
import { MAX_ANSWER_CHARS, buildHintPrompt, correctAnswerText, fallbackHint, leaksAnswer, type QuestionStep } from "@/lib/hint-core";

const mcq: QuestionStep = { kind: "mcq", prompt: "Which is more likely?", choices: ["Red", "Blue", "Equally likely"], correctIndex: 0, feedback: ["", "", ""], explanation: "3 of 4 are red." };
const numeric: QuestionStep = { kind: "numeric", prompt: "P(red)?", answer: 0.75, tolerance: 0.001, explanation: "3/4" };
const integer: QuestionStep = { kind: "numeric", prompt: "How many outcomes?", answer: 4, tolerance: 0, explanation: "HH HT TH TT" };
const fill: QuestionStep = { kind: "fill", prompt: "Which symbol ends an if line?", acceptedAnswers: ["colon", ":"], explanation: "A colon." };
const order: QuestionStep = { kind: "order", prompt: "Order them", items: ["Wake up", "Brush teeth", "Eat breakfast"], explanation: "Morning." };

describe("leaksAnswer", () => {
  it("catches an MCQ hint that names the right option", () => {
    expect(leaksAnswer("The answer is Red, because there are more red marbles.", mcq)).toBe(true);
    expect(leaksAnswer("Count how many marbles of each colour there are.", mcq)).toBe(false);
    // Whole words only: "Redo" is not "Red".
    expect(leaksAnswer("Redo the count slowly.", mcq)).toBe(false);
  });

  it("catches a numeric hint that states the number, but not a different number that contains it", () => {
    expect(leaksAnswer("So it comes to 0.75 in the end.", numeric)).toBe(true);
    expect(leaksAnswer("There are 4 outcomes.", integer)).toBe(true);
    expect(leaksAnswer("Think about 40 coins, or 14 flips.", integer)).toBe(false);
    expect(leaksAnswer("Try 4.5 and see why it's too big.", integer)).toBe(false);
    expect(leaksAnswer("Write each result as a fraction first.", numeric)).toBe(false);
  });

  it("catches fill answers, including symbols", () => {
    expect(leaksAnswer("You need a colon at the end.", fill)).toBe(true);
    expect(leaksAnswer("End the line with : and indent.", fill)).toBe(true);
    expect(leaksAnswer("Look at how the line ends in the example; what mark is there?", fill)).toBe(false);
    expect(leaksAnswer("Colonial history aside, check the punctuation.", fill)).toBe(false);
    expect(leaksAnswer("Type `:` at the end.", fill)).toBe(true);
    expect(leaksAnswer("The mark is ':' here.", fill)).toBe(true);
    // Ordinary punctuation and code from the question don't count.
    expect(leaksAnswer("Look closely at this line: if age >= 18: what comes last?", fill)).toBe(false);
    expect(leaksAnswer("Here is a tip: say the line out loud.", fill)).toBe(false);
  });

  it("catches an order hint that lists the full order", () => {
    expect(leaksAnswer("It goes Wake up → Brush teeth → Eat breakfast.", order)).toBe(true);
    expect(leaksAnswer("What has to happen before you can brush your teeth?", order)).toBe(false);
  });
});

describe("buildHintPrompt", () => {
  const base = { courseTitle: "Probability", lessonTitle: "Chance", objective: "Calculate chance", step: mcq, context: "Count outcomes." };

  it("fences the learner's answer as data and gives the tutor the correct answer", () => {
    const p = buildHintPrompt({ ...base, learnerAnswer: "Blue" });
    expect(p).toContain("<learner_answer>\nBlue\n</learner_answer>");
    expect(p).toContain("Correct answer (for you only, do not reveal): Red");
    expect(p).toContain("A. Red");
    expect(p).toContain("Count outcomes.");
  });

  it("truncates very long answers", () => {
    const p = buildHintPrompt({ ...base, learnerAnswer: "x".repeat(5000) });
    expect(p).toContain("x".repeat(MAX_ANSWER_CHARS));
    expect(p).not.toContain("x".repeat(MAX_ANSWER_CHARS + 1));
  });
});

describe("fallbackHint and correctAnswerText", () => {
  it("never leaks, for every kind", () => {
    for (const s of [mcq, numeric, integer, fill, order]) {
      expect(fallbackHint(s).length).toBeGreaterThan(20);
      expect(leaksAnswer(fallbackHint(s), s)).toBe(false);
    }
  });

  it("describes each correct answer", () => {
    expect(correctAnswerText(mcq)).toBe("Red");
    expect(correctAnswerText(numeric)).toBe("0.75");
    expect(correctAnswerText(fill)).toBe("colon / :");
    expect(correctAnswerText(order)).toBe("Wake up → Brush teeth → Eat breakfast");
  });
});
