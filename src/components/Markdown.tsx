import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { escapeCurrency } from "@/lib/markdown";

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-lite">
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
        {escapeCurrency(children)}
      </ReactMarkdown>
    </div>
  );
}
