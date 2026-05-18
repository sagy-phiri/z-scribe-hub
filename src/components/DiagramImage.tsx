import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ImageIcon, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  prompt: string;
  title?: string;
  className?: string;
}

const memoryCache = new Map<string, string>();

const DiagramImage = ({ prompt, title, className }: Props) => {
  const [imageUrl, setImageUrl] = useState<string | null>(memoryCache.get(prompt) || null);
  const [loading, setLoading] = useState(!memoryCache.has(prompt));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (memoryCache.has(prompt)) {
      setImageUrl(memoryCache.get(prompt)!);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const { data, error: fnErr } = await supabase.functions.invoke("generate-diagram", { body: { prompt } });
        if (cancelled) return;
        if (fnErr) throw fnErr;
        if (data?.fallback || data?.error) throw new Error(data?.error || "Diagram unavailable");
        const url = data?.imageUrl as string;
        if (!url) throw new Error("No image");
        memoryCache.set(prompt, url);
        setImageUrl(url);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load diagram");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [prompt]);

  return (
    <div className={`bg-card/80 backdrop-blur-xl rounded-2xl p-3 border border-border/50 my-2 ${className || ""}`}>
      {title && <div className="text-center text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">{title}</div>}
      <div className="relative rounded-xl overflow-hidden bg-white aspect-[4/3] flex items-center justify-center">
        {loading && (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity, ease: "linear" }}>
              <ImageIcon className="h-6 w-6 text-primary" />
            </motion.div>
            <span className="text-[10px] uppercase tracking-wider">Drawing diagram…</span>
          </div>
        )}
        {error && !loading && (
          <div className="flex flex-col items-center gap-1 p-3 text-destructive text-xs text-center">
            <AlertTriangle className="h-5 w-5" />
            <span>Diagram unavailable</span>
          </div>
        )}
        {imageUrl && !loading && !error && (
          <motion.img
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            src={imageUrl}
            alt={title || prompt}
            className="w-full h-full object-contain"
            loading="lazy"
          />
        )}
      </div>
    </div>
  );
};

export default DiagramImage;
