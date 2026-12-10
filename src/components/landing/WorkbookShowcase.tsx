import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Subject } from "@/data/subjects";

interface WorkbookShowcaseProps {
  subjects: Subject[];
  onStart: () => void;
}

const WorkbookShowcase = ({ subjects, onStart }: WorkbookShowcaseProps) => {
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const prefersReducedMotion = useReducedMotion();

  return (
    <section aria-labelledby="workbooks-heading" className="workbook-showcase border-y border-border/50 py-14 md:py-18">
      <div className="mx-auto max-w-6xl px-5">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          className="mb-9 text-center"
        >
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">Your subjects</p>
          <h2 id="workbooks-heading" className="font-heading text-3xl font-bold md:text-4xl">
            Pick your workbook
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground md:text-base">
            Explore the LGCSE subjects and topics you can study with Z-Scribe.
          </p>
        </motion.div>

        <div className="workbook-grid">
          {subjects.map((subject, index) => (
            <motion.button
              key={`${subject.code}-${subject.name}`}
              type="button"
              aria-label={`Preview ${subject.name} workbook`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.4, delay: Math.min(index * 0.025, 0.3) }}
              whileHover={prefersReducedMotion ? undefined : { y: -7 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              onClick={() => setSelectedSubject(subject)}
              className="workbook-card group"
              data-tone={index % 3}
            >
              <span className="workbook-shadow" aria-hidden="true" />
              <span className="workbook-book" aria-hidden="true">
                <span className="workbook-back" />
                <span className="workbook-pages" />
                <span className="workbook-spine">{subject.name}</span>
                <span className="workbook-cover">
                  <span className="workbook-cover-top">
                    <span className="workbook-label">LGCSE</span>
                    <span className="workbook-code">{subject.code}</span>
                  </span>
                  <span className="workbook-emblem">{subject.icon}</span>
                  <span className="workbook-decoration">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span className="workbook-cover-bottom">
                    <span className="workbook-name">{subject.name}</span>
                    <span className="workbook-topic-count">
                      {subject.topics.length} {subject.topics.length === 1 ? "topic" : "topics"}
                    </span>
                  </span>
                </span>
              </span>
              <span className="workbook-card-hint">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Preview workbook
              </span>
            </motion.button>
          ))}
        </div>
      </div>

      <Dialog
        open={!!selectedSubject}
        onOpenChange={(open) => {
          if (!open) setSelectedSubject(null);
        }}
      >
        <DialogContent className="max-w-md">
          {selectedSubject && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-heading text-xl">
                  <span aria-hidden="true">{selectedSubject.icon}</span>
                  {selectedSubject.name}
                </DialogTitle>
                <DialogDescription>
                  LGCSE · {selectedSubject.topics.length} {selectedSubject.topics.length === 1 ? "topic" : "topics"} to explore
                </DialogDescription>
              </DialogHeader>
              <ul className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-border/60 bg-secondary/40 p-4 text-sm">
                {selectedSubject.topics.map((topic) => (
                  <li key={topic.id} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                    <span>{topic.name}</span>
                  </li>
                ))}
              </ul>
              <DialogFooter>
                <Button onClick={onStart}>
                  Sign in to study <ArrowRight className="h-4 w-4" />
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default WorkbookShowcase;
