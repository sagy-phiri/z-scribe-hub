import { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const FIGURE_REF = /\b(fig\.?|figure|diagram|graph|drawing|illustration|photograph)\b/i;
export const mentionsFigure = (text?: string | null) => !!text && FIGURE_REF.test(text);

interface Props {
  table: "assessment_objects" | "zscribe_questions";
  id: string;
  text: string;
  existingUrl?: string | null;
}

const cache = new Map<string, string | null>();

/** Shows the figure a question refers to; draws it once with AI if it's missing. */
const QuestionFigure = ({ table, id, text, existingUrl }: Props) => {
  const key = `${table}:${id}`;
  const [url, setUrl] = useState<string | null>(existingUrl || cache.get(key) || null);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const needed = mentionsFigure(text);

  useEffect(() => {
    if (!needed || url || cache.has(key)) return;
    let alive = true;
    setState("loading");
    supabase.functions
      .invoke("generate-diagram", { body: { figureFor: { table, id } } })
      .then(({ data, error }) => {
        const u = !error && data?.imageUrl ? (data.imageUrl as string) : null;
        cache.set(key, u);
        if (!alive) return;
        if (u) { setUrl(u); setState("idle"); } else setState("failed");
      });
    return () => { alive = false; };
  }, [key, needed, url]);

  if (!needed && !url) return null;

  return (
    <figure className="rounded-2xl border border-border/40 bg-card/60 p-2">
      <div className="relative flex min-h-[180px] items-center justify-center overflow-hidden rounded-xl bg-white">
        {url ? (
          <img src={url} alt="Figure for this question" className="w-full max-h-[55vh] object-contain" loading="lazy" />
        ) : state === "failed" ? (
          <p className="p-4 text-center text-xs text-muted-foreground">The figure couldn't be drawn right now. Answer using the description in the question.</p>
        ) : (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <ImageIcon className="h-6 w-6 animate-pulse text-primary" />
            <span className="text-[11px]">Drawing the figure…</span>
          </div>
        )}
      </div>
    </figure>
  );
};

export default QuestionFigure;
