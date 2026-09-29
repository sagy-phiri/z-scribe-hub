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

const DISPLAY_MARKER = "zscribe-display:";

const encodeMath = (value: string) => `${MARKER}${encodeURIComponent(value.trim())}`;
const encodeDisplay = (value: string) => `${DISPLAY_MARKER}${encodeURIComponent(value.trim())}`;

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
    .replace(/\$\$([\s\S]+?)\$\$/g, (_match, formula) => `\n\n\`${encodeDisplay(formula)}\`\n\n`)
    .replace(/\\\[([\s\S]+?)\\\]/g, (_match, formula) => `\n\n\`${encodeDisplay(formula)}\`\n\n`)
    .replace(/\\\((.+?)\\\)/g, (_match, formula) => `\`${encodeMath(formula)}\``)
    .replace(/\$([^$\n]+?)\$/g, (_match, formula) => `\`${encodeMath(formula)}\``);
  return autoMarkFormulas(value);
};

const DisplayMath = ({ value }: { value: string }) => {
  const formula = decodeURIComponent(value.slice(DISPLAY_MARKER.length));
  const html = katex.renderToString(normalizeLatex(formula), { throwOnError: false, strict: false, trust: false, output: "html", displayMode: true });
  return (
    <span
      className="student-display-math my-4 block max-w-full overflow-x-auto rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-center text-[1.15em]"
      aria-label={formula}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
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
          p: ({ children: paragraph }) => inline ? <span>{paragraph}</span> : <p className="my-3 whitespace-pre-wrap leading-7 first:mt-0 last:mb-0">{paragraph}</p>,
          code: ({ children: code }) => {
            const value = String(code);
            if (value.startsWith(DISPLAY_MARKER)) return <DisplayMath value={value} />;
            return value.startsWith(MARKER)
              ? <MathCode value={value} />
              : <code className="rounded bg-secondary/70 px-1 py-0.5 font-mono text-[0.9em]">{code}</code>;
          },
          ul: ({ children: list }) => <ul className="my-3 list-disc space-y-1.5 pl-5">{list}</ul>,
          ol: ({ children: list }) => <ol className="my-3 list-decimal space-y-1.5 pl-5">{list}</ol>,
          h1: ({ children: h }) => <h2 className="mb-3 mt-6 text-xl font-semibold tracking-tight text-foreground first:mt-0">{h}</h2>,
          h2: ({ children: h }) => <h2 className="mb-3 mt-6 text-lg font-semibold tracking-tight text-foreground first:mt-0">{h}</h2>,
          h3: ({ children: h }) => <h3 className="mb-2 mt-5 text-base font-semibold text-foreground first:mt-0">{h}</h3>,
          h4: ({ children: h }) => <h4 className="mb-2 mt-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground first:mt-0">{h}</h4>,
          blockquote: ({ children: q }) => <blockquote className="my-4 rounded-r-xl border-l-4 border-primary bg-primary/5 px-4 py-2 not-italic text-foreground/90 [&_p]:my-1">{q}</blockquote>,
          hr: () => <hr className="my-6 border-border/60" />,
          table: ({ children: t }) => <div className="my-4 max-w-full overflow-x-auto rounded-xl border border-border/60"><table className="m-0 w-full border-collapse text-sm">{t}</table></div>,
          thead: ({ children: t }) => <thead className="bg-secondary/60">{t}</thead>,
          th: ({ children: c }) => <th className="border-b border-border/60 px-3 py-2 text-left font-semibold text-foreground">{c}</th>,
          td: ({ children: c }) => <td className="border-b border-border/30 px-3 py-2 align-top">{c}</td>,
          li: ({ children: l }) => <li className="pl-1 leading-7 marker:text-primary">{l}</li>,
          strong: ({ children: strong }) => <strong className="font-semibold text-foreground">{strong}</strong>,
        }}
      >
        {content}
      </ReactMarkdown>
    </Wrapper>
  );
}