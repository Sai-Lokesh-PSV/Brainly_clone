import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[10px] border-[1.5px] font-semibold leading-none transition " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40";

const variants: Record<ButtonVariant, string> = {
  primary: "border-ink bg-ink text-on-ink hover:-translate-y-px",
  secondary: "border-line bg-surface text-ink hover:border-ink",
  ghost: "border-transparent bg-transparent px-1! font-medium text-muted underline underline-offset-[3px] hover:text-ink",
};

const sizes: Record<ButtonSize, string> = {
  md: "px-[22px] py-3.5 text-base",
  sm: "px-3.5 py-[9px] text-sm",
};

/** Class string for anything that should look like a button (e.g. a <Link>). */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`.trim();
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize };

export function Button({ variant = "primary", size = "md", className = "", type = "button", ...rest }: Props) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}
