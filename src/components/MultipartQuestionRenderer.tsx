import { useMemo, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, SkipForward, Play, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cleanQuestionText, hasParts, detectInlineParts } from "@/lib/questionParse";
import { formatQuestionText, getQuestionTextClass, isLongQuestion } from "@/lib/questionFormat";
import TableRenderer from "@/components/TableRenderer";
import VisualRenderer from "@/components/VisualRenderer";

type Part = {
  id: string;
  label: string;
  question_text: string;
  marks?: number;
  answer_space_type?: string;
  answer_space_lines?: number;
  placeholder?: string;
};

interface Props {
  question: any;
  answers: Record<string, string>;
  onAnswerChange: (id: string, value: string) => void;
  /** Single submit handler — receives full answers map. */
  onSubmit?: () => void;
  submitting?: boolean;
  /** Optional render slot below the answer box (e.g. feedback). */
  footerSlot?: (currentId: string) => React.ReactNode;
}

/** Normalize question into stem + parts shape, handling backward compat and
 *  inline (a)(b)(c) blobs. */
function normalizeQuestion(q: any): { stem: string; stemTable: any; parts: Part[]; isSingle: boolean } {
  const cleanedTop = cleanQuestionText(q?.question_text || "");
  const stemRaw = (q?.question_stem || "").toString().trim();

  // 1. Explicit structured form
  if (hasParts(q)) {
    const parts: Part[] = (q.question_parts as any[]).map((p, i) => {
      const c = cleanQuestionText(p?.question_text || "");
      return {
        id: String(p?.id || String.fromCharCode(97 + i)),
        label: String(p?.label || `(${String.fromCharCode(97 + i)})`),
        question_text: c.text,
        marks: Number(p?.marks) || 1,
        answer_space_type: p?.answer_space_type || q?.answer_space_type || "paragraph",
        answer_space_lines: Number(p?.answer_space_lines) || Number(q?.answer_space_lines) || 4,
        placeholder: p?.placeholder || q?.answer_space_placeholder || "Type your answer...",
      };
    });
    const stemClean = cleanQuestionText(stemRaw || cleanedTop.text);
    return {
      stem: stemClean.text,
      stemTable: q?.stem_table || stemClean.table,
      parts,
      isSingle: false,
    };
  }

  // 2. Try to detect inline parts inside question_text
  const inline = detectInlineParts(cleanedTop.text);
  if (inline && inline.parts.length >= 2) {
    const parts: Part[] = inline.parts.map((p) => {
      const c = cleanQuestionText(p.question_text);
      return {
        id: p.id,
        label: p.label,
        question_text: c.text,
        marks: 1,
        answer_space_type: q?.answer_space_type || "paragraph",
        answer_space_lines: 3,
        placeholder: q?.answer_space_placeholder || "Type your answer...",
      };
    });
    return {
      stem: inline.stem,
      stemTable: q?.stem_table || cleanedTop.table,
      parts,
      isSingle: false,
    };
  }

  // 3. Single question
  return {
    stem: stemRaw,
    stemTable: q?.stem_table || cleanedTop.table,
    parts: [
      {
        id: "main",
        label: "",
        question_text: cleanedTop.text,
        marks: Number(q?.marks) || 1,
        answer_space_type: q?.answer_space_type || "paragraph",
        answer_space_lines: Number(q?.answer_space_lines) || 4,
        placeholder: q?.answer_space_placeholder || "Type your answer...",
      },
    ],
    isSingle: true,
  };
}

const MultipartQuestionRenderer = ({ question, answers, onAnswerChange, onSubmit, submitting, footerSlot }: Props) => {
  const { stem, stemTable, parts, isSingle } = useMemo(() => normalizeQuestion(question), [question]);

  // Step 0 = stem (only if stem text or visual or parts > 1). Single questions skip the stem step.
  const hasStemStep = !isSingle && (stem.length > 0 || !!stemTable || !!question?.stem_visual_svg || !!question?.stem_visual_image_url);
  const totalSteps = (hasStemStep ? 1 : 0) + parts.length;
  const [step, setStep] = useState(0);
  const touchStart = useRef<number | null>(null);

  const isStem = hasStemStep && step === 0;
  const partIndex = hasStemStep ? step - 1 : step;
  const part = parts[Math.max(0, partIndex)];

  const totalMarks = parts.reduce((s, p) => s + (p.marks || 0), 0);

  const goPrev = () => setStep((s) => Math.max(0, s - 1));
  const goNext = () => setStep((s) => Math.min(totalSteps - 1, s + 1));

  const onTouchStart = (e: React.TouchEvent) => {
    touchStart.current = e.changedTouches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStart.current == null) return;
    const dx = e.changedTouches[0].clientX - touchStart.current;
    if (Math.abs(dx) > 50) {
      if (dx < 0) goNext();
      else goPrev();
    }
    touchStart.current = null;
  };

  const renderAnswerBox = (p: Part) => {
    const type = p.answer_space_type || "paragraph";
    const lines = Math.max(Number(p.answer_space_lines || 4), 2);
    const placeholder = p.placeholder || "Type your answer...";
    const val = answers[p.id] || "";
    const onChange = (v: string) => onAnswerChange(p.id, v);

    if (type === "short_text") {
      return (
        <Input
          value={val}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-12 rounded-2xl"
        />
      );
    }
    if (type === "diagram") {
      return (
        <div className="rounded-2xl border border-dashed border-border/40 bg-background/40 p-6 text-center text-xs text-muted-foreground">
          Sketch / diagram answer space
        </div>
      );
    }
    return (
      <Textarea
        value={val}
        onChange={(e) => onChange(e.target.value)}
        placeholder={type === "working_space" ? "Show your working..." : placeholder}
        className="rounded-2xl resize-y"
        style={{ minHeight: `${Math.max(lines * 28, 120)}px` }}
      />
    );
  };

  return (
    <div className="space-y-4" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {/* Step indicator */}
      {totalSteps > 1 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {hasStemStep && (
            <button
              onClick={() => setStep(0)}
              className={`text-[11px] font-semibold rounded-full px-2.5 py-1 transition ${
                step === 0 ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
              }`}
            >
              Stem
            </button>
          )}
          {parts.map((p, i) => {
            const idx = hasStemStep ? i + 1 : i;
            const active = idx === step;
            const filled = (answers[p.id] || "").trim().length > 0;
            return (
              <button
                key={p.id}
                onClick={() => setStep(idx)}
                className={`text-[11px] font-semibold rounded-full px-2.5 py-1 transition ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : filled
                    ? "bg-stat-green/20 text-stat-green"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                {p.label || `Q${i + 1}`}
              </button>
            );
          })}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {isStem ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary" className="text-[11px]">Question stem</Badge>
                {totalMarks > 0 && (
                  <Badge variant="outline" className="text-[11px]">Total {totalMarks} mark{totalMarks !== 1 ? "s" : ""}</Badge>
                )}
              </div>

              {question?.syllabus_content && (
                <div className="rounded-2xl bg-stat-blue/10 border border-stat-blue/30 px-3 py-2 text-xs text-stat-blue flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{question.syllabus_content}</span>
                </div>
              )}

              <VisualRenderer
                svg={question?.stem_visual_svg || question?.visual_svg}
                imageUrl={question?.stem_visual_image_url || question?.visual_image_url}
              />

              {stemTable && <TableRenderer table={stemTable} />}

              {stem && (
                <div
                  className={`rounded-2xl bg-card/60 border border-border/40 px-3 sm:px-4 py-3 sm:py-4 ${
                    isLongQuestion(stem) ? "max-h-[40vh] overflow-y-auto" : ""
                  }`}
                >
                  <p className={`whitespace-pre-wrap text-foreground/90 ${getQuestionTextClass(stem)}`}>
                    {formatQuestionText(stem)}
                  </p>
                </div>
              )}

              <Button className="w-full gap-1.5" onClick={goNext}>
                <Play className="h-4 w-4" /> Start Question
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <Badge className="rounded-full bg-primary/15 text-primary text-[11px]">
                  {part.label
                    ? `Question ${part.label}`
                    : question?.question_title || "Question"}
                </Badge>
                <div className="flex gap-1.5">
                  <Badge variant="outline" className="text-[11px]">
                    {part.marks || 1} mark{(part.marks || 1) !== 1 ? "s" : ""}
                  </Badge>
                  {totalSteps > 1 && (
                    <Badge variant="secondary" className="text-[11px]">
                      {partIndex + 1}/{parts.length}
                    </Badge>
                  )}
                </div>
              </div>

              {/* For single questions, show inline visual/table here */}
              {isSingle && (
                <>
                  <VisualRenderer svg={question?.visual_svg} imageUrl={question?.visual_image_url} />
                  {stemTable && <TableRenderer table={stemTable} />}
                </>
              )}

              <div
                className={`rounded-2xl bg-card/60 border border-border/40 px-3 sm:px-4 py-3 sm:py-4 ${
                  isLongQuestion(part.question_text) ? "max-h-[35vh] overflow-y-auto" : ""
                }`}
              >
                <p className={`whitespace-pre-wrap text-foreground font-medium ${getQuestionTextClass(part.question_text)}`}>
                  {formatQuestionText(part.question_text)}
                </p>
              </div>

              {renderAnswerBox(part)}

              {footerSlot?.(part.id)}

              <div className="grid grid-cols-3 gap-2">
                <Button variant="outline" onClick={goPrev} disabled={step === 0} className="gap-1">
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                {partIndex < parts.length - 1 ? (
                  <>
                    <Button variant="ghost" onClick={goNext} className="gap-1 text-muted-foreground">
                      <SkipForward className="h-4 w-4" /> Skip
                    </Button>
                    <Button onClick={goNext} className="gap-1">
                      Next <ChevronRight className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <Button onClick={onSubmit} disabled={submitting} className="col-span-2 gap-1">
                    {submitting ? "Submitting..." : "Submit"}
                  </Button>
                )}
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

export default MultipartQuestionRenderer;
