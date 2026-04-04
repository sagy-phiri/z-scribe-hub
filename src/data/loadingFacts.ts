import { subjects } from "@/data/subjects";

export type LoadingMode = "summary" | "questions";

export interface LoadingFact {
  category: string;
  text: string;
}

interface LoadingFactContext {
  mode?: LoadingMode;
  subjectKey?: string;
  topicId?: string;
  subtopic?: string;
}

type FactBuilder = (subtopic: string, mode: LoadingMode) => LoadingFact[];

const baseBuilders: FactBuilder[] = [
  (subtopic, mode) => [
    {
      category: mode === "questions" ? "Question focus" : "Summary focus",
      text:
        mode === "questions"
          ? `Answer one ${subtopic} question first, then compare your wording to the mark scheme language — that is where fast improvement happens.`
          : `A strong ${subtopic} summary usually starts with one precise definition, one clear example, and one common exam mistake.`,
    },
  ],
  (subtopic) => [
    {
      category: "Exam tip",
      text: `For ${subtopic}, short precise keywords usually score better than long vague explanations.`,
    },
  ],
  (subtopic) => [
    {
      category: "Study tip",
      text: `If ${subtopic} feels heavy, test yourself once before rereading — active recall exposes weak spots faster.`,
    },
  ],
];

const subjectBuilders: Record<string, FactBuilder[]> = {
  mathematics: [
    (subtopic) => [
      {
        category: "Maths strategy",
        text: `For ${subtopic}, method marks usually come from clean steps even when the final answer slips.`,
      },
      {
        category: "Working tip",
        text: `Write each line clearly in ${subtopic}; skipped steps are where sign, unit, and calculator errors hide.`,
      },
    ],
  ],
  biology: [
    (subtopic) => [
      {
        category: "Biology insight",
        text: `For ${subtopic}, examiners usually reward precise biological terms over everyday wording.`,
      },
      {
        category: "Visual cue",
        text: `A labelled diagram can lock in ${subtopic} much faster than rereading the same paragraph twice.`,
      },
    ],
  ],
  chemistry: [
    (subtopic) => [
      {
        category: "Chemistry hint",
        text: `With ${subtopic}, tiny details like ions, state symbols, and conditions can change the whole answer.`,
      },
      {
        category: "Pattern tip",
        text: `When revising ${subtopic}, think particles first and equations second — it makes the logic easier to follow.`,
      },
    ],
  ],
  physics: [
    (subtopic) => [
      {
        category: "Physics focus",
        text: `For ${subtopic}, pair the idea with a formula, a unit, and one real example to make recall faster.`,
      },
      {
        category: "Exam habit",
        text: `Physics answers on ${subtopic} often lose marks through missing units more than wrong ideas.`,
      },
    ],
  ],
  geography: [
    (subtopic) => [
      {
        category: "Geography tip",
        text: `For ${subtopic}, combine a process, an effect, and one real example to build a stronger answer.`,
      },
      {
        category: "Map it",
        text: `Annotated diagrams, maps, or flow arrows can make ${subtopic} much easier to remember.`,
      },
    ],
  ],
  history: [
    (subtopic) => [
      {
        category: "History tactic",
        text: `For ${subtopic}, cause → event → consequence is usually stronger than listing facts with no link.`,
      },
      {
        category: "Evidence tip",
        text: `One named event, date, or person can make a ${subtopic} answer feel much stronger and more specific.`,
      },
    ],
  ],
  businessStudies: [
    (subtopic) => [
      {
        category: "Business tip",
        text: `For ${subtopic}, definitions score better when you connect them to a realistic business example.`,
      },
      {
        category: "Chain of reasoning",
        text: `Strong Business Studies answers on ${subtopic} often follow action → effect → business outcome.`,
      },
    ],
  ],
  englishLanguage: [
    (subtopic) => [
      {
        category: "English tip",
        text: `For ${subtopic}, short precise evidence usually beats long retelling.`,
      },
      {
        category: "Reading habit",
        text: `Read the command word first — it changes how you answer ${subtopic}.`,
      },
    ],
  ],
  accounting: [
    (subtopic) => [
      {
        category: "Accounting focus",
        text: `For ${subtopic}, layout matters almost as much as the numbers because presentation prevents easy mark losses.`,
      },
      {
        category: "Check step",
        text: `Double-check signs, totals, and labels when working on ${subtopic}.`,
      },
    ],
  ],
  agriculture: [
    (subtopic) => [
      {
        category: "Agriculture tip",
        text: `For ${subtopic}, connect the science to real farm practice — it makes the idea easier to remember.`,
      },
      {
        category: "Application",
        text: `Questions on ${subtopic} often reward practical management steps, not just definitions.`,
      },
    ],
  ],
  default: [
    (subtopic, mode) => [
      {
        category: mode === "questions" ? "Practice tip" : "Focus tip",
        text: `Connect ${subtopic} to one example, one keyword, and one common mistake to make revision much stickier.`,
      },
    ],
  ],
};

const keywordBuilders: Array<{ pattern: RegExp; build: FactBuilder }> = [
  {
    pattern: /photosynthesis/i,
    build: (subtopic) => [
      {
        category: "Biology insight",
        text: `For ${subtopic}, lock in the word equation first, then add chlorophyll, light energy, and limiting factors.`,
      },
      {
        category: "Exam focus",
        text: `${subtopic} questions often reward linking raw materials, products, and the conditions that affect rate.`,
      },
    ],
  },
  {
    pattern: /osmosis|diffusion/i,
    build: (subtopic) => [
      {
        category: "Core idea",
        text: `${subtopic} becomes easier when you picture particles or water moving from higher concentration to lower concentration.`,
      },
    ],
  },
  {
    pattern: /equation|formula/i,
    build: (subtopic) => [
      {
        category: "Calculation tip",
        text: `For ${subtopic}, isolate the unknown step by step — rushing algebra is where most errors begin.`,
      },
    ],
  },
  {
    pattern: /graph/i,
    build: (subtopic) => [
      {
        category: "Graph skill",
        text: `With ${subtopic}, read the axes and units first — many mistakes happen before the calculation even begins.`,
      },
    ],
  },
  {
    pattern: /cell/i,
    build: (subtopic) => [
      {
        category: "Cell fact",
        text: `For ${subtopic}, structure usually matters because examiners often ask how each part links to function.`,
      },
    ],
  },
  {
    pattern: /trigonometry/i,
    build: (subtopic) => [
      {
        category: "Trig tip",
        text: `${subtopic} gets easier when you identify the sides first, then choose the ratio second.`,
      },
    ],
  },
  {
    pattern: /quadratic/i,
    build: (subtopic) => [
      {
        category: "Maths pattern",
        text: `${subtopic} questions often split into identify, solve, and check — treating them as three mini-steps reduces panic.`,
      },
    ],
  },
  {
    pattern: /electrolysis/i,
    build: (subtopic) => [
      {
        category: "Chemistry focus",
        text: `${subtopic} answers usually depend on which ions move to each electrode and what gets discharged there.`,
      },
    ],
  },
  {
    pattern: /respiration/i,
    build: (subtopic) => [
      {
        category: "Comparison tip",
        text: `For ${subtopic}, compare oxygen use, products formed, and energy released — comparison language earns marks fast.`,
      },
    ],
  },
  {
    pattern: /war|treaty|cold war/i,
    build: (subtopic) => [
      {
        category: "History insight",
        text: `${subtopic} is easier to revise when you separate causes, key events, and consequences on a mini timeline.`,
      },
    ],
  },
];

function uniqueFacts(facts: LoadingFact[]): LoadingFact[] {
  const seen = new Set<string>();

  return facts.filter((fact) => {
    if (seen.has(fact.text)) return false;
    seen.add(fact.text);
    return true;
  });
}

export function getLoadingFacts(context: LoadingFactContext): LoadingFact[] {
  const mode = context.mode ?? "summary";
  const subjectKey = context.subjectKey;
  const resolvedSubtopic = context.subtopic?.trim() || subjects[subjectKey ?? ""]?.name || "this topic";
  const matchedFacts = keywordBuilders.flatMap(({ pattern, build }) =>
    pattern.test(resolvedSubtopic) ? build(resolvedSubtopic, mode) : [],
  );
  const subjectFacts = (subjectBuilders[subjectKey ?? ""] ?? subjectBuilders.default).flatMap((build) =>
    build(resolvedSubtopic, mode),
  );
  const baseFacts = baseBuilders.flatMap((build) => build(resolvedSubtopic, mode));

  return uniqueFacts([...matchedFacts, ...subjectFacts, ...baseFacts]).slice(0, 6);
}