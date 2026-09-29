import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Sparkles, Lightbulb, BookOpen, Brain, Target, Award, Briefcase,
  AlertTriangle, Zap, Eye, EyeOff, Play, Pause, Square, RotateCcw,
  PenLine, ChevronRight, CheckCircle2, Volume2, Headphones, Rocket, Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useListenMode } from "@/hooks/useListenMode";
import FactLoadingScreen from "@/components/FactLoadingScreen";
import ActiveNotes from "@/components/ActiveNotes";
import SubtopicVideoRow from "@/components/SubtopicVideoRow";
import { toast } from "sonner";
import { loadUnifiedTopic } from "@/lib/syllabusChapters";
import { buildLocalSummary } from "@/lib/localSummaryEngine";
import StudentText from "@/components/StudentText";

interface Props {
  subject: string;        // subject NAME (e.g. "Biology")
  topic: string;          // topic NAME
  chapterName: string;
  subjectKey: string;     // key for videos/progress
  topicId: string;
  onClose: () => void;
  onPractice: () => void;
  embedded?: boolean;
}

interface SummaryRow {
  id: string;
  title: string;
  hook: string | null;
  big_idea: string | null;
  simple_explanation: { heading: string; body: string }[];
  key_definitions: { term: string; definition: string }[];
  real_life_uses: { title: string; description: string }[];
  career_connections: { career: string; why: string }[];
  exam_keywords: string[];
  say_this_not_that: { dont_say: string; say_instead: string; why_it_scores: string }[];
  common_mistakes: string[];
  memory_tricks: { type: string; trick: string; explanation: string }[];
  active_recall: { prompt: string; answer: string }[];
  mini_practice: { question: string; marks: number; model_answer: string; marking_points: string[] }[];
  quick_recap: { remember?: string[]; use_these_words?: string[]; avoid?: string };
  exam_tips: string[];
  quick_revision_checklist: string[];
  listen_script: string | null;
  status: string;
  read_time_minutes: number | null;
}

interface VisualRow {
  id: string;
  visual_type: string;
  title: string;
  description: string | null;
  svg_code: string | null;
  image_url: string | null;
  labels: any;
}

const SECTION_DEFS = [
  { id: "hook", label: "Hook", icon: Sparkles, color: "from-pink-500/20 to-rose-500/10" },
  { id: "big_idea", label: "Big Idea", icon: Lightbulb, color: "from-amber-500/20 to-yellow-500/10" },
  { id: "simple_explanation", label: "Simple Explanation", icon: BookOpen, color: "from-blue-500/20 to-cyan-500/10" },
  { id: "visuals", label: "Visual Learning", icon: Eye, color: "from-violet-500/20 to-purple-500/10" },
  { id: "key_definitions", label: "Key Definitions", icon: BookOpen, color: "from-indigo-500/20 to-blue-500/10" },
  { id: "real_life_uses", label: "Real-Life Use", icon: Rocket, color: "from-emerald-500/20 to-green-500/10" },
  { id: "career_connections", label: "Career Connection", icon: Briefcase, color: "from-teal-500/20 to-cyan-500/10" },
  { id: "exam_keywords", label: "Words Examiners Love", icon: Award, color: "from-fuchsia-500/20 to-pink-500/10" },
  { id: "say_this_not_that", label: "Say This, Not That", icon: Target, color: "from-orange-500/20 to-red-500/10" },
  { id: "common_mistakes", label: "Common Traps", icon: AlertTriangle, color: "from-red-500/20 to-rose-500/10" },
  { id: "memory_tricks", label: "Memory Trick", icon: Brain, color: "from-purple-500/20 to-fuchsia-500/10" },
  { id: "active_recall", label: "Active Recall", icon: Zap, color: "from-yellow-500/20 to-amber-500/10" },
  { id: "mini_practice", label: "Mini Practice", icon: Trophy, color: "from-sky-500/20 to-blue-500/10" },
  { id: "quick_recap", label: "Quick Recap", icon: CheckCircle2, color: "from-green-500/20 to-emerald-500/10" },
] as const;

const SectionShell = ({
  id, label, Icon, color, active, completed, onMark, children,
}: any) => (
  <motion.section
    id={`sec-${id}`}
    initial={{ opacity: 0, y: 16 }}
    animate={{ opacity: 1, y: 0 }}
    className={`rounded-2xl border ${active ? "border-primary ring-2 ring-primary/40" : "border-border"} bg-gradient-to-br ${color} p-4 space-y-3 scroll-mt-24`}
  >
    <header className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <div className="rounded-lg bg-card p-1.5 shadow-sm border border-border/50 shrink-0">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <h3 className="text-sm font-heading font-bold text-foreground truncate">{label}</h3>
      </div>
      <button
        onClick={onMark}
        className={`text-[10px] px-2 py-1 rounded-full border transition ${completed ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
      >
        {completed ? "✓ Done" : "Mark done"}
      </button>
    </header>
    <div className="text-[13px] text-card-foreground leading-relaxed space-y-2">{children}</div>
  </motion.section>
);

const Reveal = ({ label, children }: { label: string; children: React.ReactNode }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl bg-card/60 border border-border p-3">
      <button onClick={() => setOpen((v) => !v)} className="flex items-center justify-between w-full text-left">
        <span className="text-[13px] font-medium text-foreground flex items-center gap-2">
          {open ? <EyeOff className="h-3.5 w-3.5 text-primary" /> : <Eye className="h-3.5 w-3.5 text-primary" />}
          {label}
        </span>
        <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="pt-2 text-[12.5px] text-muted-foreground">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Make any stored summary (manual or autopilot, old or new layout) safe to render.
const str = (x: any): string => typeof x === "string" ? x : x == null ? "" : typeof x === "object" ? Object.values(x).filter((v) => typeof v === "string").join(" — ") : String(x);
const arr = (x: any): any[] => Array.isArray(x) ? x : [];
export const normalizeSummary = (d: any) => ({
  ...d,
  simple_explanation: arr(d.simple_explanation).map((s: any, i: number) => typeof s === "string" ? { heading: `Part ${i + 1}`, body: s } : { heading: str(s?.heading ?? s?.title), body: str(s?.body ?? s?.text ?? s?.content) }),
  key_definitions: arr(d.key_definitions).map((k: any) => ({ term: str(k?.term), definition: str(k?.definition ?? k?.meaning) })),
  real_life_uses: arr(d.real_life_uses).map((u: any) => typeof u === "string" ? { title: u, description: "" } : { title: str(u?.title), description: str(u?.description) }),
  career_connections: arr(d.career_connections).map((c: any) => typeof c === "string" ? { career: c, why: "" } : { career: str(c?.career), why: str(c?.why) }),
  exam_keywords: arr(d.exam_keywords).map(str),
  say_this_not_that: arr(d.say_this_not_that).map((s: any) => ({ dont_say: str(s?.dont_say ?? s?.not), say_instead: str(s?.say_instead ?? s?.say), why_it_scores: str(s?.why_it_scores) })),
  common_mistakes: arr(d.common_mistakes).map((m: any) => typeof m === "string" ? m : [m?.mistake, m?.fix].filter(Boolean).join(" → ")),
  memory_tricks: arr(d.memory_tricks).map((m: any) => typeof m === "string" ? { type: "tip", trick: m, explanation: "" } : { type: str(m?.type) || "tip", trick: str(m?.trick), explanation: str(m?.explanation) }),
  active_recall: arr(d.active_recall).map((a: any) => ({ prompt: str(a?.prompt ?? a?.question), answer: str(a?.answer) })),
  mini_practice: arr(d.mini_practice).map((q: any) => ({ question: str(q?.question), marks: Number(q?.marks) || 1, model_answer: str(q?.model_answer ?? q?.answer), marking_points: arr(q?.marking_points).map(str) })),
  quick_recap: Array.isArray(d.quick_recap) ? { remember: d.quick_recap.map(str) } : (d.quick_recap ?? {}),
  exam_tips: arr(d.exam_tips).map(str),
  quick_revision_checklist: arr(d.quick_revision_checklist).map(str),
});

const InteractiveSummary = ({ subject, topic, chapterName, subjectKey, topicId, onClose, onPractice, embedded = false }: Props) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<SummaryRow | null>(null);
  const [visuals, setVisuals] = useState<VisualRow[]>([]);
  const [completed, setCompleted] = useState<string[]>([]);
  const [showNotes, setShowNotes] = useState(false);
  const [tryAnswers, setTryAnswers] = useState<Record<number, string>>({});
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});

  const sections = useMemo(() => {
    if (!summary) return [] as string[];
    return [
      summary.hook,
      summary.big_idea,
      summary.simple_explanation?.map((s) => `${s.heading}. ${s.body.replace(/\*\*/g, "")}`).join(" "),
      summary.key_definitions?.map((d) => `${d.term}: ${d.definition}`).join(". "),
      summary.real_life_uses?.map((u) => `${u.title}. ${u.description}`).join(" "),
      summary.career_connections?.map((c) => `${c.career}: ${c.why}`).join(". "),
      summary.exam_keywords?.length ? `Words examiners love: ${summary.exam_keywords.join(", ")}` : "",
      summary.say_this_not_that?.map((s) => `Don't say ${s.dont_say}. Say instead ${s.say_instead}. ${s.why_it_scores}`).join(" "),
      summary.common_mistakes?.join(". "),
      summary.memory_tricks?.map((m) => `${m.trick}. ${m.explanation}`).join(" "),
    ].filter(Boolean) as string[];
  }, [summary]);

  const listen = useListenMode();
  const fullScript = summary?.listen_script || sections.join(". ");

  // Load summary + visuals
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [{ data: sum }, { data: vis }, chapter] = await Promise.all([
        supabase.from("zscribe_summaries").select("*")
          .eq("subject", subject).eq("topic", topic).eq("subtopic", chapterName)
          .in("status", ["approved", "published", "needs_review", "ai_generated"])
          .maybeSingle(),
        supabase.from("zscribe_visuals").select("*")
          .eq("subject", subject).eq("topic", topic).eq("subtopic", chapterName)
          .in("status", ["approved", "published"]).order("sort_order"),
        loadUnifiedTopic(subjectKey, topicId, topic).catch(() => null),
      ]);
      if (cancelled) return;
      const s: any = (sum as any) || (chapter ? buildLocalSummary(chapter) : null);
      setSummary(s ? (normalizeSummary(s) as any) : null);
      setVisuals((vis as any) || []);

      // Load student progress
      if (user && sum) {
        const { data: prog } = await supabase.from("student_summary_progress")
          .select("completed_sections").eq("user_id", user.id).eq("summary_id", (sum as any).id).maybeSingle();
        if (prog) setCompleted((prog.completed_sections as string[]) || []);
      }

      // Mark summary read (legacy progress)
      if (user) {
        supabase.rpc("mark_summary_read" as any, {
            p_user_id: user.id, p_subject_key: subjectKey, p_topic_id: topicId, p_subtopic: chapterName,
        }).then(() => {});
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [subject, topic, chapterName, subjectKey, topicId, user]);

  const persistProgress = async (sectionId: string) => {
    if (!user || !summary) return;
    const next = completed.includes(sectionId) ? completed.filter((s) => s !== sectionId) : [...completed, sectionId];
    setCompleted(next);
    await supabase.from("student_summary_progress").upsert({
      user_id: user.id, summary_id: summary.id, completed_sections: next,
    }, { onConflict: "user_id,summary_id" });
  };

  const availableSectionIds = summary ? [
    summary.hook && "hook", summary.big_idea && "big_idea", summary.simple_explanation?.length && "simple_explanation",
    visuals.length && "visuals", summary.key_definitions?.length && "key_definitions", summary.real_life_uses?.length && "real_life_uses",
    summary.career_connections?.length && "career_connections", summary.exam_keywords?.length && "exam_keywords",
    summary.say_this_not_that?.length && "say_this_not_that", summary.common_mistakes?.length && "common_mistakes",
    summary.memory_tricks?.length && "memory_tricks", summary.active_recall?.length && "active_recall",
    summary.mini_practice?.length && "mini_practice", summary.quick_recap && "quick_recap",
  ].filter(Boolean) as string[] : [];
  const totalSections = Math.max(availableSectionIds.length, 1);
  const progressPct = Math.round((completed.length / totalSections) * 100);

  if (loading) {
    return (
      <div className={embedded ? "rounded-2xl border bg-card p-6" : "fixed inset-0 bg-foreground/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"}>
        <div className="bg-card rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-hidden">
          <FactLoadingScreen mode="summary" subjectKey={subjectKey} topicId={topicId} subtopic={chapterName} />
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className={embedded ? "rounded-2xl border bg-card p-6" : "fixed inset-0 bg-foreground/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"}>
        <div className="bg-card rounded-2xl max-w-md w-full p-6 text-center space-y-3 border border-border">
          <div className="bg-primary/10 rounded-full h-14 w-14 flex items-center justify-center mx-auto">
            <Sparkles className="h-7 w-7 text-primary" />
          </div>
          <h3 className="font-heading font-bold text-lg">This summary is being prepared</h3>
          <p className="text-sm text-muted-foreground">
            The Z-Scribe team is crafting an interactive lesson for <strong>{chapterName}</strong>. Try another chapter or come back soon.
          </p>
          <div className="flex gap-2 pt-2">
            <Button onClick={onPractice} variant="default" className="flex-1">Practise this chapter</Button>
            <Button onClick={onClose} variant="outline">Close</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <AnimatePresence>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className={embedded ? "w-full" : "fixed inset-0 bg-foreground/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4"}>
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            className={embedded ? "bg-background rounded-2xl w-full max-h-[72vh] flex flex-col border border-border" : "bg-background rounded-t-3xl sm:rounded-2xl w-full sm:max-w-2xl max-h-[92vh] flex flex-col border border-border shadow-2xl"}>

            {/* Sticky header + progress */}
            <header className="px-4 py-3 border-b border-border bg-card/80 backdrop-blur sticky top-0 z-10">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-heading font-bold truncate">{summary.title || chapterName}</h2>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    <Sparkles className="h-3 w-3" /> {summary.read_time_minutes || 5} min read · {progressPct}% complete
                  </p>
                </div>
                {!embedded && <button onClick={onClose} className="p-2 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground shrink-0">
                  <X className="h-5 w-5" />
                </button>}
              </div>
              <div className="mt-2 h-1.5 bg-secondary rounded-full overflow-hidden">
                <motion.div className="h-full bg-gradient-to-r from-primary to-primary/60"
                  initial={{ width: 0 }} animate={{ width: `${progressPct}%` }} transition={{ duration: 0.4 }} />
              </div>

              {/* Listen Mode bar */}
              <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                {listen.supported ? (
                  <>
                    {listen.state === "idle" && (
                      <Button size="sm" variant="default" className="h-7 text-[11px] gap-1"
                        onClick={() => listen.play([fullScript])}>
                        <Headphones className="h-3 w-3" /> Listen to summary
                      </Button>
                    )}
                    {listen.state === "playing" && (
                      <Button size="sm" variant="secondary" className="h-7 text-[11px] gap-1" onClick={listen.pause}>
                        <Pause className="h-3 w-3" /> Pause
                      </Button>
                    )}
                    {listen.state === "paused" && (
                      <Button size="sm" variant="default" className="h-7 text-[11px] gap-1" onClick={listen.resume}>
                        <Play className="h-3 w-3" /> Resume
                      </Button>
                    )}
                    {listen.state !== "idle" && (
                      <Button size="sm" variant="ghost" className="h-7 text-[11px] gap-1" onClick={listen.stop}>
                        <Square className="h-3 w-3" /> Stop
                      </Button>
                    )}
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      {[0.75, 1, 1.25, 1.5].map((r) => (
                        <button key={r} onClick={() => listen.setRate(r)}
                          className={`px-1.5 py-0.5 rounded ${listen.rate === r ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-secondary/80"}`}>
                          {r}x
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-[10px] text-muted-foreground">Listen mode is not supported on this browser yet.</p>
                )}
              </div>
            </header>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {/* Videos */}
              {!embedded && <SubtopicVideoRow subjectKey={subjectKey} topicId={topicId} subtopic={chapterName} />}

              {/* HOOK */}
              {summary.hook && (
                <SectionShell id="hook" label="Hook" Icon={Sparkles} color="from-pink-500/20 to-rose-500/10"
                  completed={completed.includes("hook")} onMark={() => persistProgress("hook")}>
                  <StudentText className="text-base font-medium leading-snug">{summary.hook}</StudentText>
                </SectionShell>
              )}

              {/* BIG IDEA */}
              {summary.big_idea && (
                <SectionShell id="big_idea" label="Big Idea" Icon={Lightbulb} color="from-amber-500/20 to-yellow-500/10"
                  completed={completed.includes("big_idea")} onMark={() => persistProgress("big_idea")}>
                  <StudentText className="text-[14px] font-medium">{summary.big_idea}</StudentText>
                </SectionShell>
              )}

              {/* SIMPLE EXPLANATION */}
              {summary.simple_explanation?.length > 0 && (
                <SectionShell id="simple_explanation" label="Simple Explanation" Icon={BookOpen} color="from-blue-500/20 to-cyan-500/10"
                  completed={completed.includes("simple_explanation")} onMark={() => persistProgress("simple_explanation")}>
                  {summary.simple_explanation.map((s, i) => (
                    <div key={i} className="space-y-1">
                      <h4 className="font-semibold text-foreground text-[13px]">{s.heading}</h4>
                      <StudentText>{s.body}</StudentText>
                    </div>
                  ))}
                </SectionShell>
              )}

              {/* VISUALS */}
              {visuals.length > 0 && (
                <SectionShell id="visuals" label="Visual Learning" Icon={Eye} color="from-violet-500/20 to-purple-500/10"
                  completed={completed.includes("visuals")} onMark={() => persistProgress("visuals")}>
                  <div className="space-y-3">
                    {visuals.map((v) => (
                      <div key={v.id} className="rounded-xl border border-border bg-card p-3">
                        <p className="text-[12px] font-semibold mb-1">{v.title}</p>
                        {v.svg_code && <div className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: v.svg_code }} />}
                        {v.image_url && <img src={v.image_url} alt={v.title} className="rounded-lg w-full" />}
                        {v.description && <p className="text-[11px] text-muted-foreground mt-1">{v.description}</p>}
                      </div>
                    ))}
                  </div>
                </SectionShell>
              )}

              {/* KEY DEFINITIONS — tap to reveal */}
              {summary.key_definitions?.length > 0 && (
                <SectionShell id="key_definitions" label="Key Definitions" Icon={BookOpen} color="from-indigo-500/20 to-blue-500/10"
                  completed={completed.includes("key_definitions")} onMark={() => persistProgress("key_definitions")}>
                  {summary.key_definitions.map((d, i) => (
                    <Reveal key={i} label={d.term}><StudentText>{d.definition}</StudentText></Reveal>
                  ))}
                </SectionShell>
              )}

              {/* REAL-LIFE USE */}
              {summary.real_life_uses?.length > 0 && (
                <SectionShell id="real_life_uses" label="Real-Life Use" Icon={Rocket} color="from-emerald-500/20 to-green-500/10"
                  completed={completed.includes("real_life_uses")} onMark={() => persistProgress("real_life_uses")}>
                  {summary.real_life_uses.map((u, i) => (
                    <div key={i} className="rounded-xl bg-card/60 border border-border p-3">
                      <p className="font-semibold text-[13px] mb-0.5">{u.title}</p>
                      <StudentText className="text-[12px] text-muted-foreground">{u.description}</StudentText>
                    </div>
                  ))}
                </SectionShell>
              )}

              {/* CAREER */}
              {summary.career_connections?.length > 0 && (
                <SectionShell id="career_connections" label="Career Connection" Icon={Briefcase} color="from-teal-500/20 to-cyan-500/10"
                  completed={completed.includes("career_connections")} onMark={() => persistProgress("career_connections")}>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.career_connections.map((c, i) => (
                      <div key={i} className="rounded-lg bg-card border border-border px-2.5 py-1.5">
                        <p className="text-[12px] font-semibold">{c.career}</p>
                         <StudentText className="text-[10.5px] text-muted-foreground">{c.why}</StudentText>
                      </div>
                    ))}
                  </div>
                </SectionShell>
              )}

              {/* EXAM KEYWORDS */}
              {summary.exam_keywords?.length > 0 && (
                <SectionShell id="exam_keywords" label="Words Examiners Love" Icon={Award} color="from-fuchsia-500/20 to-pink-500/10"
                  completed={completed.includes("exam_keywords")} onMark={() => persistProgress("exam_keywords")}>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.exam_keywords.map((k, i) => (
                      <Badge key={i} variant="secondary" className="text-[11px] py-1 px-2.5 bg-primary/15 text-primary border border-primary/30">{k}</Badge>
                    ))}
                  </div>
                </SectionShell>
              )}

              {/* SAY THIS NOT THAT */}
              {summary.say_this_not_that?.length > 0 && (
                <SectionShell id="say_this_not_that" label="Say This, Not That" Icon={Target} color="from-orange-500/20 to-red-500/10"
                  completed={completed.includes("say_this_not_that")} onMark={() => persistProgress("say_this_not_that")}>
                  {summary.say_this_not_that.map((s, i) => (
                    <div key={i} className="rounded-xl border border-border bg-card overflow-hidden">
                      <div className="px-3 py-2 bg-destructive/10 border-b border-destructive/20">
                        <p className="text-[10px] uppercase tracking-wide text-destructive font-bold">Don't say</p>
                         <StudentText className="text-[12.5px] line-through opacity-70">{s.dont_say}</StudentText>
                      </div>
                      <div className="px-3 py-2 bg-emerald-500/10">
                        <p className="text-[10px] uppercase tracking-wide text-emerald-600 dark:text-emerald-400 font-bold">Say instead</p>
                         <StudentText className="text-[12.5px] font-medium">{s.say_instead}</StudentText>
                      </div>
                      <div className="px-3 py-2 text-[11px] text-muted-foreground border-t border-border">
                         💡 <StudentText inline>{s.why_it_scores}</StudentText>
                      </div>
                    </div>
                  ))}
                </SectionShell>
              )}

              {/* COMMON TRAPS */}
              {summary.common_mistakes?.length > 0 && (
                <SectionShell id="common_mistakes" label="Common Traps" Icon={AlertTriangle} color="from-red-500/20 to-rose-500/10"
                  completed={completed.includes("common_mistakes")} onMark={() => persistProgress("common_mistakes")}>
                  {summary.common_mistakes.map((m, i) => (
                    <div key={i} className="rounded-xl bg-destructive/5 border border-destructive/30 p-3 flex gap-2">
                      <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                       <div className="text-[12.5px]"><strong className="text-destructive">Trap:</strong> <StudentText inline>{m}</StudentText></div>
                    </div>
                  ))}
                </SectionShell>
              )}

              {/* MEMORY TRICK */}
              {summary.memory_tricks?.length > 0 && (
                <SectionShell id="memory_tricks" label="Memory Trick" Icon={Brain} color="from-purple-500/20 to-fuchsia-500/10"
                  completed={completed.includes("memory_tricks")} onMark={() => persistProgress("memory_tricks")}>
                  {summary.memory_tricks.map((m, i) => (
                    <div key={i} className="rounded-xl bg-card/60 border border-border p-3">
                      <Badge variant="outline" className="text-[10px] mb-1.5 uppercase">{m.type}</Badge>
                       <StudentText className="font-semibold text-[13px]">{m.trick}</StudentText>
                       <StudentText className="text-[11.5px] text-muted-foreground mt-1">{m.explanation}</StudentText>
                    </div>
                  ))}
                </SectionShell>
              )}

              {/* ACTIVE RECALL */}
              {summary.active_recall?.length > 0 && (
                <SectionShell id="active_recall" label="Active Recall" Icon={Zap} color="from-yellow-500/20 to-amber-500/10"
                  completed={completed.includes("active_recall")} onMark={() => persistProgress("active_recall")}>
                  {summary.active_recall.map((r, i) => (
                    <Reveal key={i} label={`❓ ${r.prompt}`}><StudentText>{r.answer}</StudentText></Reveal>
                  ))}
                </SectionShell>
              )}

              {/* MINI PRACTICE */}
              {summary.mini_practice?.length > 0 && (
                <SectionShell id="mini_practice" label="Mini Practice" Icon={Trophy} color="from-sky-500/20 to-blue-500/10"
                  completed={completed.includes("mini_practice")} onMark={() => persistProgress("mini_practice")}>
                  {summary.mini_practice.map((q, i) => (
                    <div key={i} className="rounded-xl border border-border bg-card p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                         <StudentText className="text-[13px] font-medium">{q.question}</StudentText>
                        <Badge variant="outline" className="text-[10px] shrink-0">[{q.marks}m]</Badge>
                      </div>
                      <textarea
                        value={tryAnswers[i] || ""}
                        onChange={(e) => setTryAnswers({ ...tryAnswers, [i]: e.target.value })}
                        placeholder="Try first…"
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-[12px] min-h-[60px]"
                      />
                      {!revealed[i] ? (
                        <Button size="sm" variant="outline" className="h-7 text-[11px] w-full"
                          onClick={() => setRevealed({ ...revealed, [i]: true })}>
                          Reveal model answer
                        </Button>
                      ) : (
                        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 space-y-1.5">
                          <p className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">Model answer</p>
                           <StudentText className="text-[12px]">{q.model_answer}</StudentText>
                          {q.marking_points?.length > 0 && (
                            <ul className="text-[11px] text-muted-foreground space-y-0.5 mt-1">
                               {q.marking_points.map((p, j) => <li key={j} className="flex gap-1"><span>✓</span><StudentText inline>{p}</StudentText></li>)}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </SectionShell>
              )}

              {/* QUICK RECAP */}
              {summary.quick_recap && (summary.quick_recap.remember || summary.quick_recap.use_these_words || summary.quick_recap.avoid) && (
                <SectionShell id="quick_recap" label="Quick Recap" Icon={CheckCircle2} color="from-green-500/20 to-emerald-500/10"
                  completed={completed.includes("quick_recap")} onMark={() => persistProgress("quick_recap")}>
                  {summary.quick_recap.remember?.length ? (
                    <div>
                      <p className="text-[11px] uppercase font-bold text-primary mb-1">Remember</p>
                       <ul className="text-[12.5px] space-y-0.5">{summary.quick_recap.remember.map((r, i) => <li key={i} className="flex gap-1"><span>✓</span><StudentText inline>{r}</StudentText></li>)}</ul>
                    </div>
                  ) : null}
                  {summary.quick_recap.use_these_words?.length ? (
                    <div className="mt-2">
                      <p className="text-[11px] uppercase font-bold text-primary mb-1">Use these words</p>
                      <div className="flex flex-wrap gap-1">
                        {summary.quick_recap.use_these_words.map((w, i) => <Badge key={i} variant="secondary" className="text-[10.5px]">{w}</Badge>)}
                      </div>
                    </div>
                  ) : null}
                  {summary.quick_recap.avoid && (
                    <div className="mt-2 rounded-lg bg-destructive/5 border border-destructive/30 p-2">
                      <p className="text-[11px] uppercase font-bold text-destructive mb-0.5">Avoid</p>
                       <StudentText className="text-[12px]">{summary.quick_recap.avoid}</StudentText>
                    </div>
                  )}
                </SectionShell>
              )}
            </div>

            {/* Sticky footer */}
            {!embedded && <footer className="border-t border-border bg-card px-3 py-2.5 flex gap-2 shrink-0">
              <Button onClick={onPractice} className="flex-1 h-10 gap-1.5 font-bold">
                <Brain className="h-4 w-4" /> Practise this subtopic
              </Button>
              <Button variant="outline" onClick={() => setShowNotes(true)} className="h-10 gap-1.5">
                <PenLine className="h-4 w-4" /> Notes
              </Button>
            </footer>}
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {showNotes && (
        <ActiveNotes subjectKey={subjectKey} topicId={topicId} subtopic={chapterName} onClose={() => setShowNotes(false)} />
      )}
    </>
  );
};

export default InteractiveSummary;
