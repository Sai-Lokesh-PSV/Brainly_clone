import { CheckIcon } from "./ui/icons";

/**
 * A static taste of a lesson for the home page: a question card with the right answer picked.
 * Decorative only (hidden from assistive tech, nothing to focus).
 */
export function HeroPreview() {
  const choices = [
    ["A", "Red", true],
    ["B", "Blue", false],
    ["C", "They are equally likely", false],
  ] as const;
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[420px] select-none" data-cat="math">
      <div className="absolute inset-0 translate-x-3 translate-y-3 rotate-[2.2deg] rounded-[22px] border border-line bg-cat-soft" />
      <div className="anim-float relative rounded-[22px] border border-line bg-surface p-6 shadow-card" style={{ ["--r" as string]: "-1.2deg" }}>
        <div className="flex gap-1.5">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < 3 ? "bg-highlight" : i === 3 ? "bg-highlight/50" : "bg-line"}`} />
          ))}
        </div>
        <p className="mt-5 font-mono text-xs tracking-[0.08em] text-cat uppercase">Chance as a number · Question</p>
        <p className="mt-2 font-display text-[22px] leading-snug">A bag has 3 red marbles and 1 blue marble. Which is more likely?</p>
        <div className="mt-5 flex flex-col gap-2.5">
          {choices.map(([k, text, right]) => (
            <div
              key={k}
              className={`flex items-center gap-3 rounded-[10px] border-[1.5px] px-3.5 py-3 ${right ? "border-good bg-good-soft" : "border-line bg-surface"}`}
            >
              <span className={`flex h-6 w-6 items-center justify-center rounded-md border font-mono text-xs ${right ? "border-good bg-good text-on-ink" : "border-line text-muted"}`}>
                {right ? <CheckIcon size={12} /> : k}
              </span>
              <span className="text-[15px]">{text}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-[10px] border-[1.5px] border-good bg-good-soft px-3.5 py-2.5 text-sm">
          <span className="font-bold text-good">Correct!</span> Three of the four marbles are red.
        </div>
      </div>
    </div>
  );
}
