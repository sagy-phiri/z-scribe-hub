import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode, PointerEvent as ReactPointerEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { Subject } from "@/data/subjects";
import { getWorkbookVisual, WorkbookArt } from "./workbookArt";
import "./workbooks.css";

interface WorkbookShowcaseProps {
  subjects: Subject[];
  onStart: () => void;
}

interface FaceContent {
  front: ReactNode;
  back: ReactNode;
}

interface ActiveWorkbook {
  subject: Subject;
  visual: ReturnType<typeof getWorkbookVisual>;
  pages: FaceContent[];
  visible: boolean;
  coverOpen: boolean;
  flipped: number[];
  durations: Record<number, number>;
  closing: boolean;
}

interface DeviceHints extends Navigator {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

const isLiteDevice = () => {
  if (typeof navigator === "undefined") return false;
  const hints = navigator as DeviceHints;
  return Boolean(
    hints.connection?.saveData ||
      (hints.deviceMemory && hints.deviceMemory <= 2) ||
      (hints.hardwareConcurrency && hints.hardwareConcurrency <= 2),
  );
};

const getTranslateX = (transform: string) => {
  const values = transform.match(/matrix(?:3d)?\(([^)]+)\)/)?.[1]?.split(",").map(Number);
  if (!values) return 0;
  return values.length === 16 ? values[12] : values[4];
};

const wrapOffset = (offset: number, width: number) => {
  if (width <= 0) return 0;
  const wrapped = ((offset % width) + width) % width;
  return wrapped === 0 ? 0 : wrapped - width;
};

const displayName = (name: string) => name.replace(/^LGCSE\s+/i, "").replace(/\s*\([^)]*\)$/, "").trim();

const BookCover = ({
  subject,
  visual,
  index,
}: {
  subject: Subject;
  visual: ReturnType<typeof getWorkbookVisual>;
  index: number;
}) => (
  <div className="workbook-cover">
    <span className="workbook-cover-hinge" aria-hidden="true" />
    <span className="workbook-cover-tag">LGCSE</span>
    <div className="workbook-art">
      <WorkbookArt scene={visual.scene} instance={index} />
    </div>
    <div className="workbook-cover-title">
      <h3 className={displayName(subject.name).length > 16 ? "is-long" : ""}>{displayName(subject.name)}</h3>
      <p>
        {subject.topics.length} {subject.topics.length === 1 ? "topic" : "topics"}
      </p>
    </div>
  </div>
);

const workbookNotes = (subject: Subject, topic: string, index: number) => {
  if (subject.name === "Mathematics" && index === 0) {
    return {
      notes: [
        "A quadratic equation can be written as ax² + bx + c = 0.",
        "Solve by factorising, completing the square or using the formula.",
        "Check each root against the context of the question.",
      ],
      tip: "Write the equation first, then factorise. Method marks come before the answer.",
      questions: [
        ["Solve x² − 5x − 14 = 0 by factorising.", 2],
        ["A rectangle has length x cm and width (x − 5) cm. Its area is 14 cm². Find x.", 3],
        ["Write x² + 6x + 5 in the form (x + p)² + q.", 3],
      ] as const,
    };
  }
  if (subject.name === "Biology" && index === 0) {
    return {
      notes: [
        "Digestion breaks large, insoluble molecules into small, soluble ones.",
        "Enzymes such as amylase and pepsin speed this up.",
        "Absorption moves the products of digestion into the blood.",
      ],
      tip: "Say both what happens and why it matters. Examiners reward meaning.",
      questions: [
        ["Define the term digestion.", 2],
        ["State where amylase is made.", 1],
        ["Explain why enzymes are needed for digestion.", 3],
      ] as const,
    };
  }
  return {
    notes: [
      `Learn the key terms and definitions for ${topic}.`,
      "Work through each step and show your working.",
      `Link ${topic} to the command words used in exam questions.`,
    ],
    tip: "Examiners reward meaning, not memorised wording.",
    questions: [
      [`State what is meant by ${topic}.`, 1],
      [`Give one example of ${topic}.`, 2],
      [`Explain why ${topic} matters in this subject.`, 3],
    ] as const,
  };
};

const WorkbookPageHeader = ({ subject, label }: { subject: Subject; label: string }) => (
  <div className="workbook-page-header">
    <span>{label}</span>
    <span>{displayName(subject.name)}</span>
  </div>
);

const BelongsPage = () => (
  <div className="workbook-belongs">
    <div>
      <small>This workbook belongs to</small>
      <i />
      <small>Class</small>
      <i />
    </div>
  </div>
);

const TitlePage = ({ subject }: { subject: Subject }) => (
  <div className="workbook-title-page">
    <i className="workbook-title-mark">Z</i>
    <small>LGCSE revision workbook</small>
    <h1>{displayName(subject.name)}</h1>
    <hr />
    <p>
      by <b>Z-Scribe Study Hub</b>
    </p>
    <div className="workbook-page-foot">Lesotho · 2026 edition</div>
  </div>
);

const HowToPage = ({ subject }: { subject: Subject }) => (
  <div className="workbook-page-content is-left">
    <WorkbookPageHeader subject={subject} label="How to use" />
    <h2>How to use this workbook</h2>
    {[
      "Learn the key ideas for each topic.",
      "Practise the questions in your own words.",
      "Get marked like an examiner would.",
      "Improve the weak spots until they become strengths.",
    ].map((text, index) => (
      <div className="workbook-step" key={text}>
        <b>{index + 1}</b>
        <span>{text}</span>
      </div>
    ))}
    <div className="workbook-page-foot">© Z-Scribe Study Hub · illustrative sample</div>
    <span className="workbook-page-number is-left">2</span>
  </div>
);

const ContentsPage = ({ subject, topics }: { subject: Subject; topics: string[] }) => (
  <div className="workbook-page-content">
    <WorkbookPageHeader subject={subject} label="Contents" />
    <h2>Contents</h2>
    {topics.map((topic, index) => (
      <div className="workbook-contents-row" key={`${index}-${topic}`}>
        <b>{index + 1}</b>
        <span>{topic}</span>
        <i />
        <span>{4 + index * 2}</span>
      </div>
    ))}
    <span className="workbook-page-number">3</span>
  </div>
);

const TopicPage = ({
  subject,
  topic,
  index,
}: {
  subject: Subject;
  topic: string;
  index: number;
}) => {
  const { notes, tip } = workbookNotes(subject, topic, index);
  return (
    <div className="workbook-page-content is-left">
      <WorkbookPageHeader subject={subject} label={`Topic ${index + 1}`} />
      <h2>{topic}</h2>
      <h4>Key ideas</h4>
      <ul>{notes.map((note) => <li key={note}>{note}</li>)}</ul>
      <h4>Key terms</h4>
      <table className="workbook-key-table">
        <tbody>
          <tr>
            <td>{topic}</td>
            <td>The core idea this topic is built on.</td>
          </tr>
          <tr>
            <td>Command word</td>
            <td>Tells you what the examiner wants: state, explain or calculate.</td>
          </tr>
        </tbody>
      </table>
      <div className="workbook-example">
        <b>Worked example</b>
        <ol>
          <li>Read the question and underline the command word.</li>
          <li>Write down what you know about {topic}.</li>
          <li>Show each step, then check your answer makes sense.</li>
        </ol>
      </div>
      <div className="workbook-tip">
        <b>Exam tip</b>
        {tip}
      </div>
      <div className="workbook-checklist">
        <div><i />I can define the key terms.</div>
        <div><i />I can answer the questions on the next page.</div>
      </div>
      <span className="workbook-page-number is-left">{4 + index * 2}</span>
    </div>
  );
};

const PracticePage = ({
  subject,
  topic,
  index,
}: {
  subject: Subject;
  topic: string;
  index: number;
}) => {
  const { questions } = workbookNotes(subject, topic, index);
  const total = questions.reduce((sum, question) => sum + question[1], 0);
  return (
    <div className="workbook-page-content">
      <WorkbookPageHeader subject={subject} label={`Practice · ${topic}`} />
      <div className="workbook-questions">
        {questions.map(([question, marks], questionIndex) => (
          <div className="workbook-question" key={question}>
            <div className="workbook-question-prompt">
              <b>{questionIndex + 1}</b>
              <span>{question}</span>
            </div>
            <div className="workbook-answer-lines">
              <i />
              <i />
              {marks > 2 && <i />}
              <span>[{marks}]</span>
            </div>
          </div>
        ))}
      </div>
      <div className="workbook-total">[Total: {total}]</div>
      <span className="workbook-page-number">{5 + index * 2}</span>
    </div>
  );
};

const EndSamplePage = () => (
  <div className="workbook-title-page">
    <i className="workbook-title-mark">Z</i>
    <small>End of sample</small>
  </div>
);

const createWorkbookPages = (subject: Subject, visual: ReturnType<typeof getWorkbookVisual>, index: number) => {
  const topics = subject.topics.slice(0, 4).map((topic) => topic.name);
  const pages: FaceContent[] = [
    {
      front: (
        <div className="workbook-stage-cover">
          <BookCover subject={subject} visual={visual} index={index} />
        </div>
      ),
      back: <BelongsPage />,
    },
    {
      front: <TitlePage subject={subject} />,
      back: <HowToPage subject={subject} />,
    },
    {
      front: <ContentsPage subject={subject} topics={topics} />,
      back: topics[0] ? <TopicPage subject={subject} topic={topics[0]} index={0} /> : null,
    },
  ];

  topics.forEach((topic, topicIndex) => {
    pages[pages.length - 1].back =
      topicIndex === 0 ? pages[pages.length - 1].back : <TopicPage subject={subject} topic={topic} index={topicIndex} />;
    pages.push({
      front: <PracticePage subject={subject} topic={topic} index={topicIndex} />,
      back: topics[topicIndex + 1]
        ? <TopicPage subject={subject} topic={topics[topicIndex + 1]} index={topicIndex + 1} />
        : <EndSamplePage />,
    });
  });
  return pages;
};

const WorkbookShowcase = ({ subjects, onStart }: WorkbookShowcaseProps) => {
  const prefersReducedMotion = useReducedMotion();
  const [liteMode] = useState(isLiteDevice);
  const [isVisible, setIsVisible] = useState(false);
  const [activeWorkbook, setActiveWorkbook] = useState<ActiveWorkbook | null>(null);
  const [viewport, setViewport] = useState(() => (
    typeof window === "undefined"
      ? { width: 0, height: 0 }
      : { width: window.innerWidth, height: window.innerHeight }
  ));
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const timersRef = useRef<Set<number>>(new Set());
  const runRef = useRef<{ flipped: number[]; closing: boolean; cancelled: boolean } | null>(null);
  const closeRef = useRef<() => void>(() => undefined);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offset: number;
    width: number;
    dragged: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef(0);
  const staticMode = Boolean(prefersReducedMotion) || liteMode;
  const books = useMemo(
    () => subjects.map((subject, index) => ({ subject, index, visual: getWorkbookVisual(subject) })),
    [subjects],
  );
  const bookWidth = Math.min(380, viewport.width * (viewport.width < 720 ? 0.46 : 0.36), viewport.height * 0.58);
  const bookHeight = bookWidth * (524 / 380);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (!("IntersectionObserver" in window)) {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      callback();
    }, delay);
    timersRef.current.add(timer);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current.clear();
  }, []);

  const closeWorkbook = useCallback(() => {
    const run = runRef.current;
    if (!run || run.closing) return;
    run.closing = true;
    run.cancelled = true;
    clearTimers();
    setActiveWorkbook((current) => current ? { ...current, closing: true } : current);

    [...run.flipped].sort((a, b) => b - a).forEach((pageIndex, index) => {
      schedule(() => {
        run.flipped = run.flipped.filter((flippedIndex) => flippedIndex !== pageIndex);
        setActiveWorkbook((current) => current
          ? {
              ...current,
              flipped: current.flipped.filter((flippedIndex) => flippedIndex !== pageIndex),
              durations: { ...current.durations, [pageIndex]: 520 },
            }
          : current);
      }, index * 170);
    });

    const closeDelay = run.flipped.length ? (run.flipped.length - 1) * 170 + 650 : 650;
    schedule(() => {
      setActiveWorkbook((current) => current ? { ...current, coverOpen: false } : current);
    }, closeDelay);
    schedule(() => {
      setActiveWorkbook((current) => current ? { ...current, visible: false } : current);
    }, closeDelay + 1400);
    schedule(() => {
      setActiveWorkbook(null);
      runRef.current = null;
    }, closeDelay + 1920);
  }, [clearTimers, schedule]);
  closeRef.current = closeWorkbook;

  const openWorkbook = useCallback((subject: Subject, visual: ReturnType<typeof getWorkbookVisual>, index: number, button: HTMLButtonElement) => {
    if (runRef.current) return;
    const run = { flipped: [] as number[], closing: false, cancelled: false };
    runRef.current = run;
    triggerRef.current = button;
    const pages = createWorkbookPages(subject, visual, index);
    setActiveWorkbook({
      subject,
      visual,
      pages,
      visible: false,
      coverOpen: false,
      flipped: [],
      durations: {},
      closing: false,
    });

    const steps = [
      [0, 1500, 1500],
      [1, 1100, 1700],
      [2, 1000, 2600],
      [3, 620, 650],
      [4, 620, 650],
      [5, 620, 0],
    ] as const;
    let stepIndex = 0;
    const playNextStep = () => {
      if (run.cancelled || stepIndex >= steps.length) return;
      const [pageIndex, duration, wait] = steps[stepIndex];
      stepIndex += 1;
      if (pageIndex >= pages.length - 1) return;
      setActiveWorkbook((current) => current
        ? {
            ...current,
            coverOpen: true,
            flipped: [...current.flipped, pageIndex],
            durations: { ...current.durations, [pageIndex]: duration },
          }
        : current);
      run.flipped.push(pageIndex);
      schedule(playNextStep, duration + wait);
    };
    schedule(() => {
      setActiveWorkbook((current) => current ? { ...current, visible: true } : current);
      schedule(playNextStep, 700);
    }, 30);
  }, [schedule]);

  useEffect(() => {
    if (!activeWorkbook) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    stageRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== "Tab") return;
      const stage = stageRef.current;
      const startButton = stage?.querySelector<HTMLButtonElement>(".workbook-stage-start");
      if (!stage || !startButton) return;
      if (event.shiftKey && document.activeElement === stage) {
        event.preventDefault();
        startButton.focus();
      } else if (!event.shiftKey && document.activeElement === startButton) {
        event.preventDefault();
        stage.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus();
    };
  }, [Boolean(activeWorkbook)]);

  useEffect(() => () => {
    clearTimers();
    runRef.current = null;
  }, [clearTimers]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (staticMode || !track || event.pointerType !== "touch" || activeWorkbook) return;
    const computed = window.getComputedStyle(track);
    const width = track.scrollWidth / 2;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offset: wrapOffset(getTranslateX(computed.transform), width),
      width,
      dragged: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.dragged && (Math.abs(deltaX) < 8 || Math.abs(deltaX) < Math.abs(deltaY))) return;
    if (!drag.dragged) event.currentTarget.setPointerCapture(event.pointerId);
    drag.dragged = true;
    event.preventDefault();
    const offset = wrapOffset(drag.offset + deltaX, drag.width);
    track.classList.add("is-dragging");
    track.style.setProperty("--drag-offset", `${offset}px`);
    drag.offset = offset - deltaX;
  };

  const finishPointerDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track || drag.pointerId !== event.pointerId) return;
    if (drag.dragged) {
      const progress = drag.width ? -getTranslateX(window.getComputedStyle(track).transform) / drag.width : 0;
      track.style.animationDelay = `${-((progress % 1 + 1) % 1) * 72}s`;
      track.classList.remove("is-dragging");
      track.style.removeProperty("--drag-offset");
      suppressClickUntilRef.current = Date.now() + 400;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current = null;
  };

  const renderBook = (book: (typeof books)[number], copy: boolean) => (
    <button
      key={`${copy ? "copy" : "book"}-${book.subject.code}-${book.subject.name}`}
      className="workbook-slot"
      type="button"
      aria-label={`Open ${book.subject.name} workbook`}
      tabIndex={copy ? -1 : undefined}
      style={{
        "--ac": book.visual.accent,
        "--i": book.index,
        visibility: !copy && activeWorkbook?.subject.code === book.subject.code ? "hidden" : "visible",
      } as CSSProperties}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || copy) return;
        const slot = event.currentTarget;
        const bounds = slot.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        const bookElement = slot.querySelector<HTMLElement>(".workbook-book");
        const cover = slot.querySelector<HTMLElement>(".workbook-cover");
        bookElement?.style.setProperty("--ry", `${(x - 0.5) * 26}deg`);
        bookElement?.style.setProperty("--rx", `${(0.5 - y) * 18}deg`);
        cover?.style.setProperty("--gx", `${x * 100}%`);
        cover?.style.setProperty("--gy", `${y * 100}%`);
      }}
      onPointerLeave={(event) => {
        const slot = event.currentTarget;
        const bookElement = slot.querySelector<HTMLElement>(".workbook-book");
        const cover = slot.querySelector<HTMLElement>(".workbook-cover");
        bookElement?.style.removeProperty("--ry");
        bookElement?.style.removeProperty("--rx");
        cover?.style.removeProperty("--gx");
        cover?.style.removeProperty("--gy");
      }}
      onClick={(event) => {
        if (copy || Date.now() < suppressClickUntilRef.current) return;
        openWorkbook(book.subject, book.visual, book.index, event.currentTarget);
      }}
    >
      <span className="workbook-floating">
        <span className="workbook-book" aria-hidden="true">
          <span className="workbook-face workbook-cover-face">
            <BookCover subject={book.subject} visual={book.visual} index={book.index} />
          </span>
          <span className="workbook-face workbook-back-face" />
          <span className="workbook-face workbook-spine">
            <i>{book.visual.initials}</i>
            <span>{displayName(book.subject.name)}</span>
          </span>
          <span className="workbook-face workbook-page-edge" />
          <span className="workbook-face workbook-top-edge" />
          <span className="workbook-face workbook-bottom-edge" />
        </span>
      </span>
    </button>
  );

  const stageStyle = {
    "--stage-width": `${bookWidth}px`,
    "--stage-height": `${bookHeight}px`,
    "--stage-scale": `${bookWidth / 190}`,
    "--ac": activeWorkbook?.visual.accent,
  } as CSSProperties;

  return (
    <section
      ref={sectionRef}
      aria-labelledby="workbooks-heading"
      className="workbook-showcase border-y border-border/50 py-14 md:py-18"
      data-visible={isVisible}
      data-open={Boolean(activeWorkbook)}
      data-static={staticMode}
    >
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

        <div
          className="workbook-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerDrag}
          onPointerCancel={finishPointerDrag}
        >
          <div className="workbook-track" ref={trackRef}>
            <div className="workbook-track-set">{books.map((book) => renderBook(book, false))}</div>
            {!staticMode && (
              <div className="workbook-track-set" aria-hidden="true">{books.map((book) => renderBook(book, true))}</div>
            )}
          </div>
        </div>
      </div>

      {activeWorkbook && (
        <div
          ref={stageRef}
          className={`workbook-stage${activeWorkbook.visible ? " is-visible" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label={`${activeWorkbook.subject.name} workbook preview`}
          tabIndex={-1}
          onClick={closeWorkbook}
          style={stageStyle}
        >
          <div className={`workbook-stage-book${activeWorkbook.coverOpen ? " is-open" : ""}`}>
            <span className="workbook-stage-shadow" />
            <span className="workbook-stage-back" />
            <span className="workbook-stage-stack">
              {[1, 2, 3, 4].map((layer) => <i key={layer} style={{ "--layer": layer } as CSSProperties} />)}
            </span>
            {activeWorkbook.pages.map((page, pageIndex) => {
              const flipped = activeWorkbook.flipped.includes(pageIndex);
              const z = flipped ? pageIndex * 0.8 : (activeWorkbook.pages.length - pageIndex) * 0.8;
              return (
                <div
                  className={`workbook-leaf${activeWorkbook.closing ? " is-closing" : ""}`}
                  key={pageIndex}
                  style={{
                    transform: `translateZ(${z}px)${flipped ? " rotateY(-180deg)" : ""}`,
                    transitionDuration: activeWorkbook.durations[pageIndex]
                      ? `${activeWorkbook.durations[pageIndex]}ms`
                      : undefined,
                  }}
                >
                  <div className={`workbook-page-face workbook-page-front${pageIndex === 0 ? " is-cover" : ""}`}>
                    {page.front}
                  </div>
                  <div className={`workbook-page-face workbook-page-back${pageIndex === 0 ? " is-endpaper" : ""}`}>
                    {page.back}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="workbook-stage-actions" style={{ "--stage-height": `${bookHeight}px` } as CSSProperties}>
            <button
              className="workbook-stage-start"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onStart();
              }}
            >
              Start studying {activeWorkbook.subject.name}
              <ArrowRight aria-hidden="true" />
            </button>
            <span>Click anywhere or press Escape to close</span>
          </div>
        </div>
      )}
    </section>
  );
};

export default WorkbookShowcase;
