import { useCallback, useEffect, useRef, useState } from "react";

export type ListenState = "idle" | "playing" | "paused";

interface ListenOptions {
  onSectionChange?: (index: number | null) => void;
}

/** Web Speech API hook with section-by-section narration, play/pause/resume/stop, speed control. */
export function useListenMode(opts: ListenOptions = {}) {
  const [state, setState] = useState<ListenState>("idle");
  const [rate, setRate] = useState(1);
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [supported, setSupported] = useState(true);
  const queueRef = useRef<string[]>([]);
  const indexRef = useRef(0);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSupported(false);
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakAt = useCallback((i: number) => {
    if (!supported) return;
    const text = queueRef.current[i];
    if (!text) {
      setState("idle");
      setCurrentIndex(null);
      opts.onSectionChange?.(null);
      return;
    }
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = rate;
    utt.onstart = () => {
      setCurrentIndex(i);
      opts.onSectionChange?.(i);
    };
    utt.onend = () => {
      indexRef.current = i + 1;
      if (indexRef.current < queueRef.current.length) {
        speakAt(indexRef.current);
      } else {
        setState("idle");
        setCurrentIndex(null);
        opts.onSectionChange?.(null);
      }
    };
    utt.onerror = () => {
      setState("idle");
      setCurrentIndex(null);
      opts.onSectionChange?.(null);
    };
    utteranceRef.current = utt;
    window.speechSynthesis.speak(utt);
  }, [rate, supported, opts]);

  const play = useCallback((sections: string[], startIndex = 0) => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    queueRef.current = sections.filter(Boolean);
    indexRef.current = startIndex;
    setState("playing");
    speakAt(startIndex);
  }, [speakAt, supported]);

  const pause = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.pause();
    setState("paused");
  }, [supported]);

  const resume = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.resume();
    setState("playing");
  }, [supported]);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setState("idle");
    setCurrentIndex(null);
    opts.onSectionChange?.(null);
  }, [supported, opts]);

  const changeRate = useCallback((r: number) => {
    setRate(r);
    if (state !== "idle") {
      // Restart current section at new rate
      window.speechSynthesis.cancel();
      const i = indexRef.current;
      setTimeout(() => speakAt(i), 50);
    }
  }, [state, speakAt]);

  return { state, rate, currentIndex, supported, play, pause, resume, stop, setRate: changeRate };
}
