import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import katex from "katex";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/utils";
import { formatQuestionText } from "@/lib/questionFormat";

type StudentTextProps = {
  children: string | null | undefined;
  className?: string;
  inline?: boolean;
};

const MARKER = "zscribe-math:";

const encodeMath = (value: string) => `${MARKER}${encodeURIComponent(value.trim())}`;

const normalizeLatex = (value: string) => value
  .replace(/−/g, "-")
  .replace(/×/g, "\\times ")
  .replace(/÷/g, "\\div ")
  .replace(/∪/g, "\\cup ")
  .replace(/∩/g, "\\cap ")
  .replace(/∈/g, "\\in ")
  .replace(/∉/g, "\\notin ")
  .replace(/≤/g, "\\le ")
  .replace(/≥/g, "\\ge ")
  .replace(/≠/g, "\\ne ")
  .replace(/≈/g, "\\approx ")
  .replace(/√\s*([A-Za-z0-9]+)/g, "\\sqrt{$1}")
  .replace(/([A-Za-z0-9)])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_match, base, power) => {
    const digits = String(power).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (digit) => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(digit).toString());
    return `${base}^{${digits}}`;
  })
  .replace(/([A-Za-z)])([₀₁₂₃₄₅₆₇₈₉]+)/g, (_match, base, subscript) => {
    const digits = String(subscript).replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (digit) => "₀₁₂₃₄₅₆₇₈₉".indexOf(digit).toString());
    return `${base}_{${digits}}`;
  });

const autoMarkFormulas = (value: string) => value.replace(
  /((?:\\?\|)?[A-Za-z0-9][A-Za-z0-9_{}()[\]\\|′'²³⁰¹⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉∪∩+\-−×÷·/.,\s]{0,60}(?:=|≤|≥|≈|≠)[A-Za-z0-9_{}()[\]\\|′'²³⁰¹⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉∪∩+\-−×÷·/.,\s]{1,80})/g,
  (match) => {
    const trimmed = match.trim();
    const words = trimmed.match(/[A-Za-z]{4,}/g) ?? [];
    if (words.length > 3) return match;
    const leading = match.slice(0, match.indexOf(trimmed));
    const trailing = match.slice(match.indexOf(trimmed) + trimmed.length);
    return `${leading}\`${encodeMath(trimmed)}\`${trailing}`;
  },
);

const prepare = (input: string) => {
  let value = formatQuestionText(input);
  value = value
    .replace(/\$\$([\s\S]+?)\$\$/g, (_match, formula) => `\n\`${encodeMath(formula)}\`\n`)
    .replace(/\\\[([\s\S]+?)\\\]/g, (_match, formula) => `\n\`${encodeMath(formula)}\`\n`)
    .replace(/\\\((.+?)\\\)/g, (_match, formula) => `\`${encodeMath(formula)}\``)
    .replace(/\$([^$\n]+?)\$/g, (_match, formula) => `\`${encodeMath(formula)}\``);
  return autoMarkFormulas(value);
};

const MathCode = ({ value }: { value: string }) => {
  const formula = decodeURIComponent(value.slice(MARKER.length));
  const html = katex.renderToString(normalizeLatex(formula), {
    throwOnError: false,
    strict: false,
    trust: false,
    output: "html",
  });
  return (
    <span
      className="student-math inline-block max-w-full overflow-x-auto align-middle"
      aria-label={formula}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export default function StudentText({ children, className, inline = false }: StudentTextProps) {
  const content = prepare(String(children ?? ""));
  const Wrapper = inline ? "span" : "div";
  return (
    <Wrapper className={cn("student-text min-w-0 max-w-full", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children: paragraph }) => inline ? <span>{paragraph}</span> : <p className="whitespace-pre-wrap">{paragraph}</p>,
          code: ({ children: code }) => {
            const value = String(code);
            return value.startsWith(MARKER)
              ? <MathCode value={value} />
              : <code className="rounded bg-secondary/70 px-1 py-0.5 font-mono text-[0.9em]">{code}</code>;
          },
          ul: ({ children: list }) => <ul className="list-disc space-y-1 pl-5">{list}</ul>,
          ol: ({ children: list }) => <ol className="list-decimal space-y-1 pl-5">{list}</ol>,
          strong: ({ children: strong }) => <strong className="font-semibold text-foreground">{strong}</strong>,
        }}
      >
        {content}
      </ReactMarkdown>
    </Wrapper>
  );
}