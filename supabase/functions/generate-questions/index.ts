/// <reference lib="deno.ns" />

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { callWithFallback, isCreditsExhaustedError } from "../_shared/ai-providers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";
const MAX_QUESTIONS = 20;

const DEFAULT_PROVIDER_PRIORITY = [
  "qwen",
  "dashscope",
  "groq",
  "openrouter",
  "mistral",
  "gemini",
  "openai",
  "cohere",
  "deepseek",
  "fireworks",
  "cerebras",
  "together",
  "huggingface",
  "nvidia",
  "lovable",
];

type BiologySyllabusPoint = {
  id: string;
  topic: string;
  subtopic: string;
  contentPoint: string;
  skill: string;
  keywords: string[];
  commandWords: string[];
  commonMistakes: string[];
  questionAngles: string[];
};

type QuestionBlueprint = {
  number: number;
  title: string;
  questionType: string;
  commandWord: string;
  assessmentObjective: string;
  marks: number;
  difficulty: string;
  contextStyle: string;
  skillFocus: string;
  requiresVisual: boolean;
  visualType: string;
  visualPurpose: string;

  syllabusPointId: string;
  syllabusContentPoint: string;
  syllabusSkill: string;
  syllabusKeywords: string[];
  syllabusCommonMistakes: string[];
  questionAngle: string;
};

const BIOLOGY_SYLLABUS_POINTS: BiologySyllabusPoint[] = [
  {
    id: "enzymes-active-site-specificity",
    topic: "Enzymes",
    subtopic: "Lock & Key Hypothesis",
    contentPoint: "Enzymes have an active site with a specific shape that is complementary to the substrate.",
    skill: "Describe enzyme-substrate specificity using the active site and substrate shape.",
    keywords: ["enzyme", "active site", "substrate", "specific", "complementary", "shape"],
    commandWords: ["state", "describe", "explain"],
    commonMistakes: [
      "Saying any substrate can fit any enzyme.",
      "Forgetting to mention the active site.",
      "Saying enzymes are used up in reactions.",
    ],
    questionAngles: [
      "identify why only one substrate fits",
      "explain the shape relationship between active site and substrate",
      "describe enzyme specificity using lock and key",
    ],
  },
  {
    id: "enzymes-enzyme-substrate-complex",
    topic: "Enzymes",
    subtopic: "Lock & Key Hypothesis",
    contentPoint: "The substrate fits into the enzyme active site to form an enzyme-substrate complex.",
    skill: "Explain formation of an enzyme-substrate complex.",
    keywords: ["enzyme-substrate complex", "active site", "substrate", "fits", "binds", "products"],
    commandWords: ["describe", "explain"],
    commonMistakes: [
      "Calling the active site the substrate.",
      "Not explaining that binding happens at the active site.",
      "Forgetting that the enzyme is unchanged after the reaction.",
    ],
    questionAngles: [
      "describe how the complex forms",
      "explain why the substrate binds to the active site",
      "explain what happens before products are released",
    ],
  },
  {
    id: "enzymes-induced-fit-comparison",
    topic: "Enzymes",
    subtopic: "Lock & Key Hypothesis",
    contentPoint: "The induced fit model suggests the active site changes shape slightly as the substrate binds.",
    skill: "Compare lock and key with induced fit as models of enzyme action.",
    keywords: ["induced fit", "lock and key", "active site", "changes shape", "substrate", "flexible"],
    commandWords: ["compare", "explain", "suggest"],
    commonMistakes: [
      "Saying the enzyme changes permanently.",
      "Saying lock and key and induced fit are exactly the same.",
      "Forgetting to compare both models.",
    ],
    questionAngles: [
      "compare fixed and flexible active sites",
      "explain why induced fit is more realistic",
      "use a diagram to identify both models",
    ],
  },
  {
    id: "enzymes-temp-rate-increase",
    topic: "Enzymes",
    subtopic: "Effect of Temperature on Enzymes",
    contentPoint:
      "Increasing temperature increases enzyme activity up to the optimum temperature because particles have more kinetic energy and collide more often.",
    skill: "Explain why enzyme activity increases as temperature rises before the optimum.",
    keywords: [
      "temperature",
      "kinetic energy",
      "collision",
      "active site",
      "substrate",
      "rate",
      "optimum",
      "enzyme-substrate complexes",
    ],
    commandWords: ["describe", "explain"],
    commonMistakes: [
      "Saying heat gives enzymes energy without explaining collisions.",
      "Forgetting that the increase only happens up to the optimum.",
      "Not linking collisions to enzyme-substrate complexes.",
    ],
    questionAngles: [
      "explain increase in reaction rate before optimum",
      "interpret a temperature-rate graph",
      "describe particle movement and collision frequency",
    ],
  },
  {
    id: "enzymes-optimum-temperature",
    topic: "Enzymes",
    subtopic: "Effect of Temperature on Enzymes",
    contentPoint: "The optimum temperature is the temperature at which an enzyme works fastest.",
    skill: "Define optimum temperature and identify it from a graph.",
    keywords: ["optimum temperature", "fastest rate", "maximum activity", "enzyme activity"],
    commandWords: ["define", "state", "identify"],
    commonMistakes: [
      "Saying optimum means the enzyme starts working.",
      "Confusing optimum with denaturation temperature.",
      "Not using the idea of fastest rate or maximum activity.",
    ],
    questionAngles: [
      "define optimum temperature",
      "identify optimum temperature from a graph",
      "state what happens at optimum temperature",
    ],
  },
  {
    id: "enzymes-denaturation",
    topic: "Enzymes",
    subtopic: "Effect of Temperature on Enzymes",
    contentPoint:
      "At high temperatures enzymes denature because the active site changes shape so the substrate no longer fits.",
    skill: "Explain denaturation using active site shape and substrate fit.",
    keywords: ["denature", "active site", "shape changes", "substrate", "no longer fits", "rate decreases"],
    commandWords: ["describe", "explain"],
    commonMistakes: [
      "Saying enzymes die.",
      "Forgetting to mention the active site.",
      "Saying denaturation is always reversible.",
    ],
    questionAngles: [
      "explain why rate falls after optimum",
      "explain denaturation using active site shape",
      "interpret graph after optimum temperature",
    ],
  },
  {
    id: "enzymes-ph-effect",
    topic: "Enzymes",
    subtopic: "Effect of pH on Enzymes",
    contentPoint:
      "Enzymes have an optimum pH and extreme pH can denature enzymes by changing the shape of the active site.",
    skill: "Explain how pH affects enzyme activity using active site shape.",
    keywords: ["pH", "optimum pH", "denature", "active site", "shape", "substrate"],
    commandWords: ["describe", "explain"],
    commonMistakes: [
      "Saying all enzymes work best at pH 7.",
      "Not linking pH to active site shape.",
      "Saying pH kills enzymes.",
    ],
    questionAngles: [
      "explain effect of extreme pH",
      "identify optimum pH from a graph",
      "compare enzyme activity at different pH values",
    ],
  },
  {
    id: "enzymes-uses-biological-washing-powders",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint:
      "Enzymes are used in biological washing powders to break down stains such as proteins, fats and carbohydrates.",
    skill: "Explain how enzymes in biological washing powders remove different food stains.",
    keywords: ["biological washing powder", "enzymes", "protease", "lipase", "amylase", "stains", "soluble"],
    commandWords: ["explain", "describe", "suggest"],
    commonMistakes: [
      "Saying enzymes clean stains without naming what they digest.",
      "Forgetting that large insoluble stain molecules are broken into smaller soluble molecules.",
      "Saying enzymes are used up during washing.",
    ],
    questionAngles: [
      "explain how biological washing powder removes food stains",
      "link named enzymes to named stain types on clothes",
      "suggest why enzyme detergents are useful for washing stained fabric",
    ],
  },
  {
    id: "enzymes-uses-protease-protein-stains",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint: "Protease enzymes break down proteins into amino acids.",
    skill: "Apply protease action to removal of protein-based stains.",
    keywords: ["protease", "protein", "amino acids", "active site", "substrate", "food stains"],
    commandWords: ["state", "explain", "suggest"],
    commonMistakes: [
      "Saying protease breaks down fats or starch.",
      "Naming protein but not the product amino acids.",
      "Confusing protease with amylase or lipase.",
    ],
    questionAngles: [
      "state the substrate for protease in a washing powder",
      "explain why protease helps remove egg or blood stains",
      "identify the products formed when protease digests protein",
    ],
  },
  {
    id: "enzymes-uses-lipase-fat-stains",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint: "Lipase enzymes break down fats/lipids into fatty acids and glycerol.",
    skill: "Apply lipase action to removal of fat or oil stains.",
    keywords: ["lipase", "fats", "lipids", "fatty acids", "glycerol", "stains"],
    commandWords: ["state", "describe", "explain"],
    commonMistakes: [
      "Saying lipase breaks down proteins.",
      "Forgetting one product, fatty acids or glycerol.",
      "Using the word lipid without linking it to fat stains.",
    ],
    questionAngles: [
      "state what lipase digests in a greasy stain",
      "describe the products formed by lipase",
      "explain why lipase helps remove oil or butter stains from clothing",
    ],
  },
  {
    id: "enzymes-uses-amylase-starch-stains",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint: "Amylase enzymes break down starch into sugars.",
    skill: "Apply amylase action to starch digestion in washing or food production contexts.",
    keywords: ["amylase", "starch", "sugars", "substrate", "enzyme", "food stain"],
    commandWords: ["state", "describe", "explain"],
    commonMistakes: [
      "Saying amylase breaks down proteins.",
      "Saying starch is broken down into amino acids.",
      "Not naming starch as the substrate.",
    ],
    questionAngles: [
      "state the substrate amylase acts on",
      "describe what amylase produces from starch",
      "explain how amylase helps remove starchy food stains",
    ],
  },
  {
    id: "enzymes-uses-glucose-syrup",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint: "Enzymes are used in food production, for example amylase is used to convert starch into glucose syrup.",
    skill: "Explain the use of amylase in industrial food production.",
    keywords: ["amylase", "starch", "glucose syrup", "food production", "substrate", "product"],
    commandWords: ["state", "describe", "explain"],
    commonMistakes: [
      "Saying glucose syrup is converted into starch.",
      "Not naming amylase as the enzyme.",
      "Not naming starch as the substrate.",
    ],
    questionAngles: [
      "explain how amylase is used to produce glucose syrup",
      "state the substrate and product in glucose syrup production",
      "apply enzyme specificity to an industrial food process",
    ],
  },
  {
    id: "enzymes-uses-industry-advantages",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint:
      "Enzymes are useful in industry because they work at lower temperatures, reduce energy costs, and are specific.",
    skill: "Explain advantages of using enzymes in industrial processes.",
    keywords: ["industry", "lower temperatures", "energy costs", "specific", "catalyst", "unwanted products"],
    commandWords: ["explain", "suggest", "evaluate"],
    commonMistakes: [
      "Only saying enzymes are fast without explaining the advantage.",
      "Forgetting lower temperature and energy saving.",
      "Not linking specificity to fewer unwanted products.",
    ],
    questionAngles: [
      "explain one advantage of using enzymes in a factory",
      "link lower operating temperature to reduced energy costs",
      "explain why enzyme specificity is useful in manufacturing",
    ],
  },
  {
    id: "enzymes-uses-high-temperature-denaturation",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint:
      "Biological washing powders may not work well at very high temperatures because enzymes denature.",
    skill: "Explain reduced effectiveness of biological washing powders at high temperature using denaturation.",
    keywords: ["high temperature", "denature", "active site", "shape changes", "substrate", "enzyme-substrate complex"],
    commandWords: ["explain", "describe", "suggest"],
    commonMistakes: [
      "Saying enzymes die at high temperature.",
      "Not mentioning the active site changes shape.",
      "Not linking denaturation to fewer enzyme-substrate complexes.",
    ],
    questionAngles: [
      "explain why washing at 80°C is less effective",
      "link denaturation to a changed active site and reduced stain digestion",
      "interpret washing results at different temperatures",
    ],
  },
  {
    id: "enzymes-uses-allergy-sensitivity",
    topic: "Enzymes",
    subtopic: "Uses of Enzymes",
    contentPoint: "Some people may be allergic or sensitive to enzymes in biological washing powders.",
    skill: "Describe a disadvantage or risk of using biological washing powders.",
    keywords: ["allergic", "sensitive", "enzymes", "skin irritation", "biological washing powder", "disadvantage"],
    commandWords: ["state", "describe", "suggest"],
    commonMistakes: [
      "Only giving advantages of biological washing powders.",
      "Saying everyone is allergic to enzymes.",
      "Confusing allergy risk with enzyme denaturation.",
    ],
    questionAngles: [
      "state one disadvantage of biological washing powders",
      "suggest why some people avoid enzyme detergents",
      "balance an advantage with a possible allergy or sensitivity risk",
    ],
  },
  {
    id: "diffusion-definition",
    topic: "Movement In & Out of Cells",
    subtopic: "Diffusion",
    contentPoint:
      "Diffusion is the net movement of particles from a region of higher concentration to a region of lower concentration down a concentration gradient.",
    skill: "Define diffusion accurately using concentration gradient.",
    keywords: ["net movement", "particles", "higher concentration", "lower concentration", "concentration gradient"],
    commandWords: ["define", "state"],
    commonMistakes: [
      "Saying particles move from low to high concentration.",
      "Forgetting the word net.",
      "Saying only water moves by diffusion.",
    ],
    questionAngles: [
      "write a definition",
      "identify direction of particle movement",
      "correct a wrong student definition",
    ],
  },
  {
    id: "diffusion-passive-process",
    topic: "Movement In & Out of Cells",
    subtopic: "Diffusion",
    contentPoint: "Diffusion is a passive process and does not require energy from respiration.",
    skill: "Explain why diffusion does not require energy.",
    keywords: ["passive", "no energy", "respiration", "concentration gradient", "down gradient"],
    commandWords: ["explain", "describe"],
    commonMistakes: [
      "Saying diffusion needs energy.",
      "Confusing diffusion with active transport.",
      "Not mentioning the concentration gradient.",
    ],
    questionAngles: [
      "compare diffusion with active transport",
      "explain why no energy is needed",
      "apply diffusion to movement across cell membranes",
    ],
  },
  {
    id: "diffusion-examples-cells",
    topic: "Movement In & Out of Cells",
    subtopic: "Diffusion",
    contentPoint: "Examples of diffusion include oxygen moving into cells and carbon dioxide moving out of cells.",
    skill: "Apply diffusion to gas exchange and cells.",
    keywords: ["oxygen", "carbon dioxide", "cells", "gas exchange", "concentration gradient"],
    commandWords: ["state", "describe", "suggest"],
    commonMistakes: [
      "Not linking the example to concentration differences.",
      "Using osmosis examples for diffusion.",
      "Forgetting direction of movement.",
    ],
    questionAngles: [
      "describe oxygen diffusion into cells",
      "describe carbon dioxide diffusion out of cells",
      "suggest why diffusion is important in gas exchange",
    ],
  },
  {
    id: "osmosis-definition",
    topic: "Movement In & Out of Cells",
    subtopic: "Osmosis",
    contentPoint:
      "Osmosis is the net movement of water molecules through a partially permeable membrane from a dilute solution to a concentrated solution.",
    skill: "Define osmosis accurately using water, membrane and concentration.",
    keywords: [
      "water molecules",
      "partially permeable membrane",
      "dilute solution",
      "concentrated solution",
      "net movement",
    ],
    commandWords: ["define", "state"],
    commonMistakes: [
      "Saying osmosis is movement of any particles.",
      "Forgetting the partially permeable membrane.",
      "Reversing the direction of water movement.",
    ],
    questionAngles: [
      "write a definition",
      "identify direction of water movement",
      "correct an incorrect osmosis definition",
    ],
  },
  {
    id: "osmosis-plant-cells",
    topic: "Movement In & Out of Cells",
    subtopic: "Osmosis",
    contentPoint:
      "Water entering plant cells by osmosis makes them turgid, while water leaving plant cells makes them flaccid or plasmolysed.",
    skill: "Explain effects of osmosis on plant cells.",
    keywords: ["turgid", "flaccid", "plasmolysed", "water", "vacuole", "cell wall", "osmosis"],
    commandWords: ["describe", "explain"],
    commonMistakes: [
      "Using animal cell terms for plant cells.",
      "Forgetting the cell wall prevents bursting.",
      "Confusing turgid and flaccid.",
    ],
    questionAngles: [
      "explain why a plant cell becomes turgid",
      "describe plasmolysis",
      "interpret plant cells placed in different solutions",
    ],
  },
  {
    id: "active-transport-definition",
    topic: "Movement In & Out of Cells",
    subtopic: "Active Transport",
    contentPoint: "Active transport moves particles against a concentration gradient using energy from respiration.",
    skill: "Explain active transport using energy and concentration gradient.",
    keywords: [
      "active transport",
      "against concentration gradient",
      "energy",
      "respiration",
      "low to high concentration",
    ],
    commandWords: ["describe", "explain"],
    commonMistakes: [
      "Saying active transport does not need energy.",
      "Confusing it with diffusion.",
      "Forgetting movement is against the gradient.",
    ],
    questionAngles: [
      "define active transport",
      "compare active transport with diffusion",
      "explain why root hair cells need energy",
    ],
  },
  {
    id: "cell-plant-animal-structures",
    topic: "Cell Structure & Organisation",
    subtopic: "Animal & Plant Cells",
    contentPoint:
      "Plant and animal cells share structures such as nucleus, cytoplasm, cell membrane and mitochondria, but plant cells also have a cell wall, chloroplasts and a large permanent vacuole.",
    skill: "Compare plant and animal cell structures.",
    keywords: ["nucleus", "cytoplasm", "cell membrane", "mitochondria", "cell wall", "chloroplasts", "vacuole"],
    commandWords: ["state", "describe", "compare"],
    commonMistakes: [
      "Saying animal cells have a cell wall.",
      "Forgetting mitochondria are found in both plant and animal cells.",
      "Confusing cell membrane and cell wall.",
    ],
    questionAngles: [
      "compare plant and animal cells",
      "identify structures from a diagram",
      "state functions of cell structures",
    ],
  },
  {
    id: "cell-specialised-cells",
    topic: "Cell Structure & Organisation",
    subtopic: "Specialised Cells",
    contentPoint: "Specialised cells are adapted to carry out particular functions.",
    skill: "Link cell adaptations to their functions.",
    keywords: ["specialised cell", "adaptation", "function", "surface area", "mitochondria", "cilia"],
    commandWords: ["describe", "explain", "suggest"],
    commonMistakes: [
      "Only naming the cell without describing adaptation.",
      "Not linking adaptation to function.",
      "Giving adaptations that do not match the cell.",
    ],
    questionAngles: [
      "explain an adaptation of a root hair cell",
      "suggest how a cell is adapted",
      "link structure to function",
    ],
  },
  {
    id: "kidney-transplant-purpose",
    topic: "Excretion in Humans",
    subtopic: "Kidney Transplants",
    contentPoint: "A kidney transplant replaces a failed kidney with a healthy donor kidney.",
    skill: "Describe the purpose of a kidney transplant.",
    keywords: ["kidney transplant", "failed kidney", "donor kidney", "replace", "healthy kidney"],
    commandWords: ["state", "describe"],
    commonMistakes: [
      "Confusing transplant with dialysis.",
      "Saying both kidneys must always be removed.",
      "Not mentioning a donor kidney.",
    ],
    questionAngles: [
      "state why a transplant is needed",
      "describe what is transplanted",
      "compare transplant with dialysis",
    ],
  },
  {
    id: "kidney-rejection",
    topic: "Excretion in Humans",
    subtopic: "Kidney Transplants",
    contentPoint:
      "A transplanted kidney may be rejected by the immune system because it recognises the kidney as foreign tissue.",
    skill: "Explain kidney rejection using the immune system.",
    keywords: ["rejection", "immune system", "foreign tissue", "antigens", "donor"],
    commandWords: ["explain", "suggest"],
    commonMistakes: [
      "Saying the kidney rejects the body.",
      "Not mentioning the immune system.",
      "Not explaining why matching matters.",
    ],
    questionAngles: [
      "explain why rejection happens",
      "suggest why tissue matching is important",
      "explain immune response to donor tissue",
    ],
  },
  {
    id: "kidney-immunosuppressants",
    topic: "Excretion in Humans",
    subtopic: "Kidney Transplants",
    contentPoint:
      "Immunosuppressant drugs reduce the chance of rejection but make the patient more vulnerable to infections.",
    skill: "Explain the benefit and risk of immunosuppressants.",
    keywords: ["immunosuppressants", "rejection", "immune response", "infection", "risk"],
    commandWords: ["describe", "explain", "evaluate"],
    commonMistakes: [
      "Saying immunosuppressants cure kidney failure.",
      "Forgetting the infection risk.",
      "Only giving the benefit and not the risk.",
    ],
    questionAngles: [
      "explain why drugs are needed after transplant",
      "evaluate advantages and disadvantages",
      "explain why infection risk increases",
    ],
  },
];

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function clean(value: unknown) {
  return String(value || "").trim();
}

function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function ensureArray(value: unknown): any[] {
  if (Array.isArray(value)) return value;

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [value.trim()];
    }
  }

  return [];
}

function normalizePriority(value: unknown): string[] {
  if (Array.isArray(value) && value.length > 0) {
    return value.map((v) => clean(v).toLowerCase()).filter(Boolean);
  }

  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed.map((v) => clean(v).toLowerCase()).filter(Boolean);
      }
    } catch {
      return value
        .split(",")
        .map((v) => clean(v).toLowerCase())
        .filter(Boolean);
    }
  }

  return DEFAULT_PROVIDER_PRIORITY;
}

function safeJSON(text: string): any | null {
  try {
    return JSON.parse(text);
  } catch {
    // continue
  }

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);

  if (fence) {
    try {
      return JSON.parse(fence[1]);
    } catch {
      // continue
    }
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      // continue
    }
  }

  return null;
}

function replaceBelowWithAbove(text: string) {
  return clean(text)
    .replaceAll("diagram below", "diagram above")
    .replaceAll("Diagram below", "Diagram above")
    .replaceAll("figure below", "figure above")
    .replaceAll("Figure below", "Figure above")
    .replaceAll("image below", "image above")
    .replaceAll("Image below", "Image above")
    .replaceAll("table below", "table above")
    .replaceAll("Table below", "Table above")
    .replaceAll("graph below", "graph above")
    .replaceAll("Graph below", "Graph above");
}

function sanitizeSvg(svg: string) {
  let cleaned = clean(svg);

  if (!cleaned) return "";

  cleaned = cleaned.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  cleaned = cleaned.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, "");
  cleaned = cleaned.replace(/\son\w+='[^']*'/gi, "");
  cleaned = cleaned.replace(/\shref="javascript:[^"]*"/gi, "");
  cleaned = cleaned.replace(/\shref='javascript:[^']*'/gi, "");

  if (!cleaned.includes("<svg")) return "";
  if (cleaned.includes(">...</")) return "";

  if (!cleaned.includes("xmlns=")) {
    cleaned = cleaned.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  if (!cleaned.includes("viewBox=")) {
    cleaned = cleaned.replace("<svg", '<svg viewBox="0 0 800 500"');
  }

  return cleaned;
}

function normalizeQuestionType(value: string) {
  const v = clean(value).toLowerCase();

  const allowed = [
    "multiple_choice",
    "short_answer",
    "structured",
    "essay",
    "calculation",
    "diagram_labeling",
    "data_response",
    "practical",
    "stem_parts",
  ];

  if (allowed.includes(v)) return v;

  if (v.includes("stem")) return "stem_parts";
  if (v.includes("part")) return "stem_parts";
  if (v.includes("calculation")) return "calculation";
  if (v.includes("diagram")) return "diagram_labeling";
  if (v.includes("data")) return "data_response";
  if (v.includes("practical")) return "practical";
  if (v.includes("structured")) return "structured";

  return "short_answer";
}

function normalizeDifficulty(value: string) {
  const v = clean(value).toLowerCase();

  if (["easy", "medium", "hard", "challenge"].includes(v)) return v;

  return "medium";
}

function normalizeCommandWord(value: string, questionType: string) {
  const v = clean(value).toLowerCase();

  const allowed = [
    "state",
    "define",
    "describe",
    "explain",
    "compare",
    "suggest",
    "calculate",
    "evaluate",
    "label",
    "identify",
  ];

  if (allowed.includes(v)) return v;

  if (questionType === "calculation") return "calculate";
  if (questionType === "diagram_labeling") return "label";
  if (questionType === "stem_parts") return "explain";

  return "state";
}

function normalizeVisualType(value: string) {
  const v = clean(value).toLowerCase();

  if (["ai_image", "image", "diagram", "visual"].includes(v)) {
    return "labelled_diagram";
  }

  const allowed = [
    "labelled_diagram",
    "table",
    "comparison",
    "graph",
    "flowchart",
    "process",
    "formula",
    "data_chart",
    "none",
  ];

  return allowed.includes(v) ? v : "labelled_diagram";
}

function answerSpaceFor(questionType: string, commandWord: string) {
  if (questionType === "calculation") return "working_space";
  if (questionType === "diagram_labeling") return "diagram";
  if (questionType === "stem_parts") return "multipart";
  if (questionType === "essay") return "paragraph";

  if (["explain", "describe", "compare", "evaluate", "suggest"].includes(commandWord)) {
    return "paragraph";
  }

  return "paragraph";
}

function answerLinesFor(marks: number, answerSpaceType: string) {
  if (answerSpaceType === "short_text") return 2;
  if (answerSpaceType === "working_space") return Math.max(6, marks + 4);
  if (answerSpaceType === "diagram") return Math.max(6, marks + 4);
  if (answerSpaceType === "table") return Math.max(5, marks + 3);
  if (answerSpaceType === "multipart") return Math.max(4, marks + 2);

  return Math.max(4, marks + 2);
}

function hasText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function hasArray(value: unknown) {
  return Array.isArray(value) && value.length > 0;
}

const BAD_QUESTION_PHRASES = [
  "is a biology syllabus area",
  "explain explanation",
  "describe identify",
  "using correct keywords",
  "answer part a using the information given in the stem",
  "answer part b using the information given in the stem",
  "no part question text yet",
  "a correct answer should include",
  "basic recall",
  "application to a biological situation",
  "explanation using correct keywords",
  "answer this biology question about",
  "this question tests the biology syllabus point",
];

const GENERIC_MODEL_ANSWER_PHRASES = [
  "a correct answer should use these biology ideas",
  "it should answer the command word",
  "uses or explains the idea of",
  "check whether the answer correctly uses the idea of",
];

function flattenQualityText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(flattenQualityText).join(" \n ");
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).map(flattenQualityText).join(" \n ");
  return "";
}

function includesBadPhrase(value: unknown, phrases = BAD_QUESTION_PHRASES) {
  const haystack = normalizeTextForCompare(flattenQualityText(value));
  return phrases.find((phrase) => haystack.includes(normalizeTextForCompare(phrase))) || "";
}

function biologyKeywordOverlap(keywords: unknown[], blueprint: QuestionBlueprint) {
  const candidate = new Set(keywords.map((k) => normalizeTextForCompare(String(k))).filter(Boolean));
  return blueprint.syllabusKeywords.some((keyword) => candidate.has(normalizeTextForCompare(keyword)));
}

function collectBadQuestionReasons(row: any, blueprint: QuestionBlueprint) {
  const reasons: string[] = [];
  const parts = ensureArray(row.question_parts);
  const questionText = clean(row.question_text);
  const questionStem = clean(row.question_stem);
  const searchable = {
    question_text: row.question_text,
    question_stem: row.question_stem,
    question_parts: parts.map((part: any) => part?.question_text ?? part?.questionText ?? part?.text ?? ""),
    model_answer: row.model_answer,
    marking_points: row.marking_points,
    syllabus_content: row.syllabus_content,
  };
  const badPhrase = includesBadPhrase(searchable);

  if (badPhrase) reasons.push(`blocked placeholder phrase: ${badPhrase}`);
  if (!questionText && parts.length === 0) reasons.push("missing question_text or question_parts");
  if (parts.length === 1) reasons.push("single question_part must be converted to normal question");

  if (parts.length >= 2) {
    if (!questionStem) reasons.push("multipart question missing question_stem");
    const stemNorm = normalizeTextForCompare(questionStem);

    parts.forEach((part: any, index: number) => {
      const label = clean(part?.label) || String.fromCharCode(65 + index);
      const partText = clean(part?.question_text || part?.questionText || part?.text);
      const partMarks = clamp(Number(part?.marks || part?.mark || 1), 1, 20);
      const partMarkingPoints = ensureArray(part?.marking_points || part?.markingPoints);
      const partRules = ensureArray(part?.answer_checking_rules || part?.answerCheckingRules);

      if (!partText) reasons.push(`Question ${blueprint.number} part ${label} missing question_text`);
      if (includesBadPhrase(partText)) reasons.push(`Question ${blueprint.number} part ${label} contains placeholder text`);
      if (!clean(part?.command_word || part?.commandWord)) reasons.push(`Question ${blueprint.number} part ${label} missing command_word`);
      if (!clean(part?.model_answer || part?.modelAnswer)) reasons.push(`Question ${blueprint.number} part ${label} missing model_answer`);
      if (partMarkingPoints.length < Math.max(partMarks, 1)) reasons.push(`Question ${blueprint.number} part ${label} has too few marking points`);
      if (partRules.length === 0) reasons.push(`Question ${blueprint.number} part ${label} missing answer_checking_rules`);
      if (partText && stemNorm.includes(normalizeTextForCompare(partText).slice(0, 80))) {
        reasons.push(`Question ${blueprint.number} stem appears to contain part ${label}`);
      }
    });
  }

  const marks = clamp(Number(row.marks || blueprint.marks || 1), 1, 20);
  const markingPoints = ensureArray(row.marking_points);
  const acceptedKeywords = ensureArray(row.accepted_keywords);
  const checkingRules = ensureArray(row.answer_checking_rules);
  const modelAnswer = clean(row.model_answer);
  const syllabusContent = clean(row.syllabus_content);

  if (markingPoints.length < Math.max(marks, 1)) reasons.push("marking_points length is lower than marks");
  if (!modelAnswer || modelAnswer.length < 20) reasons.push("model_answer missing or too short");
  if (includesBadPhrase(modelAnswer, GENERIC_MODEL_ANSWER_PHRASES)) reasons.push("model_answer is generic/template text");
  if (!syllabusContent || syllabusContent !== blueprint.syllabusContentPoint) reasons.push("syllabus_content is not the selected Biology content point");
  if (!biologyKeywordOverlap(acceptedKeywords, blueprint)) reasons.push("accepted_keywords do not include Biology terms from the content point");
  if (checkingRules.length === 0) reasons.push("answer_checking_rules empty");
  if (clean(row.question_title) !== `Question ${blueprint.number}`) reasons.push("question_title does not match question number");
  if (Number(row.sort_order) !== blueprint.number) reasons.push("sort_order does not match question number");
  if (!clean(row.generation_fingerprint)) reasons.push("generation_fingerprint missing");

  return reasons;
}

function isBadQuestion(row: any, blueprint: QuestionBlueprint) {
  return collectBadQuestionReasons(row, blueprint).length > 0;
}

function qualityScore(q: any) {
  let score = 0;

  if (hasText(q.question_text) || hasArray(q.question_parts)) score++;
  if (hasText(q.syllabus_content)) score++;
  if (hasText(q.syllabus_skill)) score++;
  if (hasText(q.context)) score++;
  if (hasText(q.model_answer)) score++;
  if (hasArray(q.marking_points)) score++;
  if (hasArray(q.accepted_keywords)) score++;
  if (hasArray(q.rejected_phrases)) score++;
  if (hasArray(q.common_mistakes)) score++;
  if (hasArray(q.say_this_not_that)) score++;
  if (hasArray(q.answer_checking_rules)) score++;
  if (hasText(q.explanation)) score++;

  return score;
}

function isGoodEnough(q: any) {
  return qualityScore(q) >= 10;
}

function normalizeTextForCompare(value: string) {
  return clean(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordSet(value: string) {
  return new Set(
    normalizeTextForCompare(value)
      .split(" ")
      .filter((w) => w.length > 3),
  );
}

function similarity(a: string, b: string) {
  const A = wordSet(a);
  const B = wordSet(b);

  if (A.size === 0 || B.size === 0) return 0;

  let common = 0;

  A.forEach((word) => {
    if (B.has(word)) common++;
  });

  return common / Math.min(A.size, B.size);
}

function makePartText(parts: any[]) {
  if (!parts.length) return "";

  return parts
    .map((part, index) => {
      const label = clean(part.label) || String.fromCharCode(65 + index);
      const text = replaceBelowWithAbove(clean(part.question_text || part.questionText || part.text));
      const marks = Number(part.marks || part.mark || 1);

      return `(${label.toLowerCase()}) ${text} [${marks}]`;
    })
    .filter((x) => x.trim().length > 5)
    .join("\n\n");
}

function isDuplicateQuestion(candidate: any, previousTexts: string[]) {
  const text = normalizeTextForCompare(
    `${candidate.question_stem || ""} ${candidate.question_text || ""} ${makePartText(
      ensureArray(candidate.question_parts),
    )}`,
  );

  if (!text) return true;

  return previousTexts.some((prev) => similarity(text, prev) > 0.55);
}

function questionFingerprint(q: any) {
  return normalizeTextForCompare(
    `${q.question_stem || ""} ${q.question_text || ""} ${makePartText(ensureArray(q.question_parts))}`,
  ).slice(0, 500);
}

function normalizeParts(rawParts: any[], fallbackQuestion: string, totalMarks: number) {
  const parts =
    rawParts.length > 0
      ? rawParts
      : fallbackQuestion
        ? [
            {
              label: "A",
              question_text: fallbackQuestion,
              marks: totalMarks,
            },
          ]
        : [];

  return parts.map((part, index) => {
    const label = clean(part.label) || String.fromCharCode(65 + index);
    const marks = Math.max(Number(part.marks || part.mark || 1), 1);

    return {
      label,
      question_text: replaceBelowWithAbove(clean(part.question_text || part.questionText || part.text)),
      marks,
      command_word: clean(part.command_word || part.commandWord) || (marks > 1 ? "explain" : "state"),
      model_answer: clean(part.model_answer || part.modelAnswer) || "",
      marking_points: ensureArray(part.marking_points || part.markingPoints),
      answer_checking_rules: ensureArray(part.answer_checking_rules || part.answerCheckingRules),
    };
  });
}

function getBiologySyllabusPoints(topic: string, subtopic: string) {
  return BIOLOGY_SYLLABUS_POINTS.filter(
    (p) => p.topic.toLowerCase() === topic.toLowerCase() && p.subtopic.toLowerCase() === subtopic.toLowerCase(),
  );
}

function fallbackBiologySyllabusPoint(topic: string, subtopic: string) {
  throw new Error(`No vetted Biology syllabus points found for ${topic} > ${subtopic}. No fallback questions were generated or saved.`);
}

function getDifficultyForIndex(index: number, requested: string) {
  const v = requested.toLowerCase();

  if (v.includes("easy")) return "easy";
  if (v.includes("medium")) return "medium";
  if (v.includes("hard")) return "hard";
  if (v.includes("challenge")) return "challenge";

  const cycle = ["easy", "medium", "medium", "hard", "hard", "challenge"];

  return cycle[index % cycle.length];
}

function getQuestionTypeForIndex(index: number, requested: string) {
  const v = requested.toLowerCase();

  if (v.includes("stem")) return "stem_parts";
  if (v.includes("calculation")) return "calculation";
  if (v.includes("diagram")) return "diagram_labeling";
  if (v.includes("data")) return "data_response";
  if (v.includes("structured")) return "structured";
  if (v.includes("short")) return "short_answer";

  const cycle = [
    "short_answer",
    "structured",
    "stem_parts",
    "data_response",
    "calculation",
    "diagram_labeling",
    "structured",
    "stem_parts",
  ];

  return cycle[index % cycle.length];
}

function getBlueprintMarks(questionType: string, index: number) {
  if (questionType === "short_answer") return [1, 2, 2][index % 3];
  if (questionType === "structured") return [3, 4, 5][index % 3];
  if (questionType === "stem_parts") return [4, 5, 6][index % 3];
  if (questionType === "data_response") return [4, 6, 8][index % 3];
  if (questionType === "calculation") return [3, 4, 5][index % 3];
  if (questionType === "diagram_labeling") return [4, 5, 6][index % 3];

  return 2;
}

function getCommandWord(questionType: string, marks: number, index: number) {
  if (questionType === "calculation") return "calculate";
  if (questionType === "diagram_labeling") return "label";

  if (marks <= 1) return ["state", "define"][index % 2];
  if (marks === 2) return ["describe", "explain"][index % 2];

  return ["explain", "suggest", "compare", "evaluate"][index % 4];
}

function getAssessmentObjective(questionType: string, index: number) {
  if (questionType === "data_response") return "AO3 analysis/practical";
  if (questionType === "calculation") return "AO2 application";
  if (questionType === "diagram_labeling") return "AO2 application";

  const cycle = ["AO1 knowledge", "AO2 application", "AO3 analysis/practical"];

  return cycle[index % cycle.length];
}

function getContextStyle(questionType: string, subtopic: string, index: number) {
  const contexts = [
    `a learner investigating ${subtopic} in a school laboratory`,
    `a real-life Biology example involving ${subtopic}`,
    `a diagram-based Biology exam scenario`,
    `a practical investigation with observations`,
    `a comparison between two biological models or processes`,
    `a data table or graph from a Biology experiment`,
  ];

  if (questionType === "data_response") {
    return `a data table or graph from a Biology experiment about ${subtopic}`;
  }

  if (questionType === "stem_parts") {
    return `a shared Biology scenario with two or more linked parts about ${subtopic}`;
  }

  if (questionType === "diagram_labeling") {
    return `a labelled or unlabelled Biology diagram about ${subtopic}`;
  }

  return contexts[index % contexts.length];
}

function shouldRequireVisual(questionType: string, includeVisuals: boolean, index: number) {
  if (!includeVisuals) return false;

  if (questionType === "diagram_labeling") return true;
  if (questionType === "data_response") return true;
  if (questionType === "stem_parts") return index % 2 === 0;
  if (questionType === "calculation") return index % 3 === 0;

  return false;
}

function getVisualType(questionType: string, subtopic: string) {
  const s = subtopic.toLowerCase();

  if (questionType === "data_response") return "data_chart";
  if (questionType === "calculation") return "graph";
  if (questionType === "diagram_labeling") return "labelled_diagram";

  if (s.includes("enzyme")) return "comparison";
  if (s.includes("cell")) return "labelled_diagram";
  if (s.includes("transport") || s.includes("osmosis") || s.includes("diffusion")) return "process";
  if (s.includes("rate")) return "graph";
  if (s.includes("kidney") || s.includes("nephron")) return "labelled_diagram";

  return "labelled_diagram";
}

function makeQuestionBlueprints(args: {
  topic: string;
  subtopic: string;
  count: number;
  difficultyMix: string;
  questionType: string;
  includeVisuals: boolean;
}): QuestionBlueprint[] {
  const points = getBiologySyllabusPoints(args.topic, args.subtopic);

  const syllabusPoints = points.length > 0 ? points : [fallbackBiologySyllabusPoint(args.topic, args.subtopic)];

  return Array.from({ length: args.count }, (_, index) => {
    const point = syllabusPoints[index % syllabusPoints.length];

    const questionType = getQuestionTypeForIndex(index, args.questionType);
    const difficulty = getDifficultyForIndex(index, args.difficultyMix);
    const marks = getBlueprintMarks(questionType, index);

    const preferredCommand =
      point.commandWords[index % point.commandWords.length] || getCommandWord(questionType, marks, index);

    const commandWord = normalizeCommandWord(preferredCommand, questionType);
    const assessmentObjective = getAssessmentObjective(questionType, index);

    const requiresVisual = shouldRequireVisual(questionType, args.includeVisuals, index);

    const visualType = requiresVisual ? getVisualType(questionType, args.subtopic) : "none";

    const questionAngle = point.questionAngles[index % point.questionAngles.length] || point.skill;

    return {
      number: index + 1,
      title: `Question ${index + 1}`,
      questionType,
      commandWord,
      assessmentObjective,
      marks,
      difficulty,
      contextStyle: getContextStyle(questionType, args.subtopic, index),
      skillFocus: point.skill,
      requiresVisual,
      visualType,
      visualPurpose: requiresVisual
        ? `The visual must help test this Biology syllabus point: ${point.contentPoint}`
        : "",

      syllabusPointId: point.id,
      syllabusContentPoint: point.contentPoint,
      syllabusSkill: point.skill,
      syllabusKeywords: point.keywords,
      syllabusCommonMistakes: point.commonMistakes,
      questionAngle,
    };
  });
}

function buildVisualPrompt(args: {
  topic: string;
  subtopic: string;
  visualType: string;
  visualTitle: string;
  visualPrompt: string;
  questionStem?: string;
  questionText?: string;
  blueprint?: QuestionBlueprint;
}) {
  const visualType = normalizeVisualType(args.visualType);

  if (!visualType || visualType === "none") return "";

  const existing = replaceBelowWithAbove(args.visualPrompt);

  if (existing.length > 160) {
    return existing;
  }

  const stem = replaceBelowWithAbove(args.questionStem || args.questionText || "");

  return `Create a clean, accurate educational ${visualType} for LGCSE Biology.

Topic: ${args.topic}
Subtopic: ${args.subtopic}
Visual title: ${args.visualTitle || `${args.subtopic} visual`}

Biology syllabus point being tested:
${args.blueprint?.syllabusContentPoint || args.subtopic}

The visual must match this question stem:
"${stem || `A Biology question about ${args.subtopic}.`}"

Required layout:
- Put the visual on a white or very light background.
- Make it suitable for a student answering an exam-style Biology question.
- Use clear labels and arrows where useful.
- Make the diagram neat, simple, and scientifically accurate.
- Use readable text, not tiny labels.
- Do not add unnecessary decoration.
- Do not include answers to the question.
- Do not include hints.
- Do not use copyrighted logos or official exam-board branding.

Required Biology keywords to guide the labels:
${args.blueprint?.syllabusKeywords?.join(", ") || args.subtopic}

If this is a comparison or model question:
- Show the two models side-by-side.
- Label them clearly as left model and right model if needed.
- Make the differences visually obvious.
- Do not write the answer directly on the diagram.

If this is about enzymes:
- Show enzyme active site and substrate clearly.
- If comparing Lock and Key with Induced Fit, show Lock and Key on the left and Induced Fit on the right.
- Show shape match, active site, substrate, and enzyme-substrate complex where useful.

Final image style:
Premium clean study-app diagram, LGCSE Biology revision style, white background, clear labels, high contrast, mobile-readable.`;
}

function emergencyQuestion(args: {
  topic: string;
  subtopic: string;
  questionNumber: number;
  blueprint?: QuestionBlueprint;
}) {
  const blueprint =
    args.blueprint ||
    makeQuestionBlueprints({
      topic: args.topic,
      subtopic: args.subtopic,
      count: 1,
      difficultyMix: "medium",
      questionType: "short_answer",
      includeVisuals: false,
    })[0];

  const questionType = blueprint.questionType;
  const commandWord = blueprint.commandWord;
  const marks = blueprint.marks;
  const answerSpaceType = answerSpaceFor(questionType, commandWord);

  const questionText = `${commandWord.charAt(0).toUpperCase()}${commandWord.slice(
    1,
  )} ${blueprint.questionAngle} in ${args.subtopic}.`;

  return {
    question_title: `Question ${args.questionNumber}`,
    question_stem: "",
    question_text: questionText,
    question_parts: [],
    student_instructions: "Answer the question in the space provided.",

    question_type: questionType,
    difficulty: blueprint.difficulty,
    marks,
    time_limit_minutes: marks,

    assessment_objective: blueprint.assessmentObjective,
    command_word: commandWord,
    syllabus_content: blueprint.syllabusContentPoint,
    syllabus_skill: blueprint.syllabusSkill,
    context: blueprint.contextStyle,

    answer_space_type: answerSpaceType,
    answer_space_lines: answerLinesFor(marks, answerSpaceType),
    answer_space_placeholder: "Type your answer...",

    model_answer: `A correct answer should include: ${blueprint.syllabusKeywords.join(
      ", ",
    )}. It should answer the command word and link clearly to ${blueprint.syllabusContentPoint}`,
    marking_points: blueprint.syllabusKeywords.slice(0, marks).map((word) => ({
      point: `Uses or explains the idea of ${word} correctly.`,
      mark: 1,
      note: "Award if the biological meaning is correct, even if wording differs.",
    })),
    accepted_keywords: blueprint.syllabusKeywords,
    rejected_phrases: blueprint.syllabusCommonMistakes,
    common_mistakes: blueprint.syllabusCommonMistakes,
    say_this_not_that: [
      {
        dont_write: "It works because it fits.",
        write_this: `Use Biology terms such as ${blueprint.syllabusKeywords.slice(0, 3).join(", ")}.`,
        why_it_scores: "Specific Biology terms match the marking criteria.",
      },
    ],
    answer_checking_rules: blueprint.syllabusKeywords.slice(0, marks).map((word) => ({
      rule: `Check whether the answer correctly uses the idea of ${word}.`,
      marks: 1,
      required: false,
    })),

    exam_skill_tested: blueprint.syllabusSkill,
    explanation: `This question checks: ${blueprint.syllabusContentPoint}`,

    formula_required: questionType === "calculation",
    formula_reference:
      questionType === "calculation"
        ? "Use the relevant Biology formula or calculation method if values are provided."
        : "",
    diagram_required: false,
    visual_ready: false,
    visual_type: "none",
    visual_title: "",
    visual_prompt: "",
    visual_image_url: "",
    visual_svg: "",
    visual_labels: [],
  };
}

const ONE_QUESTION_SCHEMA = `{
  "question_title": "Question 1",
  "question_stem": "shared stem/scenario text only, not the parts",
  "question_text": "fallback combined version of stem and parts, never empty",
  "question_parts": [
    {
      "label": "A",
      "question_text": "part A question text only",
      "marks": 1,
      "command_word": "state",
      "model_answer": "model answer for part A",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why it scores" }
      ],
      "answer_checking_rules": [
        { "rule": "what to check", "marks": 1, "required": true }
      ]
    },
    {
      "label": "B",
      "question_text": "part B question text only",
      "marks": 2,
      "command_word": "explain",
      "model_answer": "model answer for part B",
      "marking_points": [
        { "point": "marking point", "mark": 1, "note": "why it scores" }
      ],
      "answer_checking_rules": [
        { "rule": "what to check", "marks": 1, "required": true }
      ]
    }
  ],
  "student_instructions": "Answer all parts in the spaces provided.",

  "question_type": "short_answer|structured|calculation|diagram_labeling|data_response|practical|stem_parts",
  "difficulty": "easy|medium|hard|challenge",
  "marks": 4,
  "time_limit_minutes": 4,

  "assessment_objective": "AO1 knowledge|AO2 application|AO3 analysis/practical",
  "command_word": "state|define|describe|explain|compare|suggest|calculate|evaluate|label|identify",
  "syllabus_content": "the exact Biology syllabus content point being tested",
  "syllabus_skill": "the exact Biology skill students must show",
  "context": "scenario/context used in the question",

  "answer_space_type": "short_text|paragraph|lines|working_space|table|diagram|multipart",
  "answer_space_lines": 5,
  "answer_space_placeholder": "Type your answer...",

  "model_answer": "complete combined model answer",
  "marking_points": [
    { "point": "specific Biology marking point", "mark": 1, "note": "accepted wording or reason this earns the mark" }
  ],
  "accepted_keywords": ["specific Biology keyword"],
  "rejected_phrases": ["wrong or weak phrase"],
  "common_mistakes": ["mistake students make"],
  "say_this_not_that": [
    {
      "dont_write": "weak answer",
      "write_this": "better Biology answer",
      "why_it_scores": "reason"
    }
  ],
  "answer_checking_rules": [
    {
      "rule": "what the marker must check",
      "marks": 1,
      "required": true
    }
  ],

  "exam_skill_tested": "exam skill",
  "explanation": "feedback explanation after marking",

  "formula_required": false,
  "formula_reference": "",

  "diagram_required": true,
  "visual_ready": false,
  "visual_type": "labelled_diagram|table|comparison|graph|flowchart|process|formula|none",
  "visual_title": "short visual title",
  "visual_prompt": "detailed prompt to create the required image/diagram later",
  "visual_labels": ["label 1", "label 2"],
  "visual_image_url": "",
  "visual_svg": ""
}`;

function buildQuestionMessages(args: {
  topic: string;
  subtopic: string;
  blueprint: QuestionBlueprint;
  totalQuestions: number;
  previousQuestions: string[];
}) {
  return [
    {
      role: "system",
      content: `You are Z-Scribe Biology Exam Question Engine.

You create ORIGINAL LGCSE-style Biology questions for students in Lesotho.

You must think like a Biology examiner and marking-scheme writer.

You are writing real LGCSE-style Biology questions, not study notes.
The question must sound like something printed on an exam paper.
Never expose internal planning words such as syllabus point, question angle, keywords, correct keywords, Biology syllabus area, content point, or skill focus in the student-facing question.

Your process:
1. Start from the exact Biology syllabus content point.
2. Decide what skill the student must show.
3. Use the command word correctly.
4. Create a realistic Biology context.
5. Set marks fairly.
6. Write a marking scheme where each mark is clear and awardable.
7. Include accepted alternatives and reject vague answers.

Return VALID JSON ONLY. No markdown. No text outside JSON.

Do not copy ECoL past-paper wording.
Do not invent fake paper references.
Do not claim questions are official ECoL questions.
Do not make generic questions.
Do not repeat previous question ideas.

Bad question: "Describe identify optimum pH from a graph..."
Good question: "The graph above shows the effect of pH on amylase activity. Identify the optimum pH and explain what happens to the enzyme at very low or very high pH."

Bad question: "Explain explanation using correct keywords..."
Good question: "Explain why biological washing powder may become less effective if used in very hot water."

Bad syllabus_content: "Uses of Enzymes is a Biology syllabus area under Enzymes."
Good syllabus_content: "Amylase enzymes are used in industry to convert starch into glucose syrup."`,
    },
    {
      role: "user",
      content: `Create exactly ONE high-quality LGCSE-style Biology question.

Subject: Biology
Topic: ${args.topic}
Subtopic: ${args.subtopic}
Question number: ${args.blueprint.number} of ${args.totalQuestions}

EXACT BIOLOGY SYLLABUS CONTENT POINT:
${args.blueprint.syllabusContentPoint}

BIOLOGY SKILL TO TEST:
${args.blueprint.syllabusSkill}

QUESTION ANGLE:
${args.blueprint.questionAngle}

BIOLOGY KEYWORDS THAT SHOULD APPEAR IN THE MARKING SCHEME:
${args.blueprint.syllabusKeywords.join(", ")}

COMMON WRONG IDEAS TO TARGET:
${args.blueprint.syllabusCommonMistakes.join("; ")}

QUESTION BLUEPRINT:
${JSON.stringify(args.blueprint, null, 2)}

Previous question ideas to avoid:
${args.previousQuestions.length ? args.previousQuestions.join("\n---\n") : "None yet"}

Return this JSON object only:
${ONE_QUESTION_SCHEMA}

QUALITY RULES:
- The question must test the exact Biology syllabus point above.
- Do not turn the syllabus point itself into the question.
- Do not test the whole topic vaguely.
- Do not write generic questions like "Explain one important idea about ${args.subtopic}".
- Do not write "Explain explanation", "Describe identify", "using correct keywords", or "Biology syllabus area" anywhere.
- Do not write "Answer part A using the information given in the stem" or any placeholder part text.
- Do not repeat previous questions.
- Use the blueprint exactly.
- Marks must equal ${args.blueprint.marks}.
- Difficulty must be "${args.blueprint.difficulty}".
- question_type must be "${args.blueprint.questionType}".
- command_word must be "${args.blueprint.commandWord}".
- assessment_objective must be "${args.blueprint.assessmentObjective}".
- syllabus_content must clearly state the exact Biology content point.
- syllabus_skill must clearly state the exact Biology skill.
- context must use this style: ${args.blueprint.contextStyle}.
- The question must be realistic for LGCSE Biology.
- The question must be answerable without needing university-level Biology.
- Do not ask vague opinion questions.

USES OF ENZYMES QUALITY EXAMPLES:
- Biological washing powders contain enzymes such as protease and lipase. Explain how these enzymes help remove food stains from clothes.
- A factory uses amylase to produce glucose syrup from starch. Part A: State the substrate amylase acts on. Part B: Explain one advantage of using enzymes in this industrial process.
- A student washes stained cloth using biological washing powder at 20°C, 40°C and 80°C. The stain is removed best at 40°C. Explain why the powder is less effective at 80°C.
- Cover real ideas such as biological washing powders, protease/lipase/amylase, glucose syrup or food production, enzyme specificity/usefulness in industry, and denaturation at high temperature.

MARKING SCHEME RULES:
- model_answer must be a full correct answer.
- marking_points must work like a real marking scheme.
- Each marking point must be specific and awardable.
- Number of marking points must be at least equal to the marks.
- Each marking point must show its mark value.
- Award marks for Biology meaning, not only exact wording.
- accepted_keywords must include real Biology terms from the syllabus point.
- rejected_phrases must include vague or wrong answers.
- common_mistakes must be specific to this Biology subtopic.
- answer_checking_rules must tell the answer checker exactly what earns each mark.
- Do not create marking points like "uses correct wording" only. That is too vague.
- Do not award marks for repeating the question.

STEM / PARTS RULES:
- If question_type is "stem_parts":
  - question_stem must contain the shared Biology scenario only.
  - question_parts must contain each separate part.
  - Each part must have its own marks, model_answer, marking_points, and answer_checking_rules.
  - question_text must be a fallback combined text, but parts must still be separate.
- If there is a visual, say "diagram above", "graph above", "table above", or "image above".
- Never say "diagram below", "figure below", "table below", or "graph below".

VISUAL RULES:
- requiresVisual: ${args.blueprint.requiresVisual}
- visual_type must be "${args.blueprint.visualType}" if a visual is required.
- If a visual is required, visual_prompt must be detailed enough for me to paste into ChatGPT and generate the exact image.
- visual_prompt must describe exactly what to draw, labels, layout, style, what to avoid, and how it supports the question.
- The prompt must not be a short sentence.
- If no visual is required, set diagram_required false, visual_type "none", and visual_prompt "".

Return JSON only.`,
    },
  ];
}

function buildRepairMessages(args: {
  question: any;
  topic: string;
  subtopic: string;
  questionNumber: number;
  blueprint: QuestionBlueprint;
}) {
  return [
    {
      role: "system",
      content:
        "You repair incomplete Biology exam questions into real LGCSE-style exam-paper questions. Return valid JSON only. Do not leave important fields empty. Never preserve template or placeholder wording.",
    },
    {
      role: "user",
      content: `Repair this Z-Scribe LGCSE Biology question.

Topic: ${args.topic}
Subtopic: ${args.subtopic}
Question number: ${args.questionNumber}

Blueprint:
${JSON.stringify(args.blueprint, null, 2)}

Current question:
${JSON.stringify(args.question, null, 2)}

Return this JSON object only:
${ONE_QUESTION_SCHEMA}

Repair rules:
- question_title must be "Question ${args.questionNumber}".
- question_text must not be empty.
- It must test the exact Biology syllabus point in the blueprint.
- The student-facing question must sound like a printed Biology exam question, not study notes.
- Do not expose internal words like syllabus point, question angle, keywords, correct keywords, Biology syllabus area, content point, or skill focus.
- Never write "Explain explanation", "Describe identify", "using correct keywords", "A correct answer should include", or "No part question text yet".
- If there are A/B/C parts, question_stem must contain only the shared scenario/stem.
- If there are A/B/C parts, each part must have question_text.
- Only return question_parts when there are at least two real parts; otherwise put the question in question_text and return question_parts: [].
- If a visual is needed, the stem must say diagram/image/graph/table above, not below.
- Fill marking side completely.
- Marking points must be specific Biology marking points.
- Fill visual_prompt if a diagram/image is needed.
- Never return placeholder fields.`,
    },
  ];
}

function buildDuplicateRepairMessages(args: {
  question: any;
  topic: string;
  subtopic: string;
  blueprint: QuestionBlueprint;
  previousQuestions: string[];
}) {
  return [
    {
      role: "system",
      content:
        "You rewrite repeated Biology exam questions into new, different, higher-quality questions. Return valid JSON only.",
    },
    {
      role: "user",
      content: `This Biology question is too similar to previous generated questions. Rewrite it completely.

Topic: ${args.topic}
Subtopic: ${args.subtopic}

Blueprint to follow:
${JSON.stringify(args.blueprint, null, 2)}

Bad/repeated question:
${JSON.stringify(args.question, null, 2)}

Previous questions to avoid:
${args.previousQuestions.join("\n---\n")}

Return this JSON object only:
${ONE_QUESTION_SCHEMA}

Rewrite rules:
- Keep the same Biology subtopic.
- Keep the same exact syllabus point from the blueprint.
- Keep the same marks and command word from the blueprint.
- Use a different scenario.
- Test a different angle if possible.
- Make the question more exam-style.
- Do not use the same wording.
- Do not make it generic.
- If it uses a diagram, say diagram above, not below.
- Fill all marking fields.`,
    },
  ];
}

function normalizeForDb(args: {
  raw: any;
  topic: string;
  subtopic: string;
  questionNumber: number;
  provider: string;
  model: string;
  userId: string;
  blueprint: QuestionBlueprint;
}) {
  const raw = args.raw || {};

  const requestedType = normalizeQuestionType(clean(raw.question_type));
  const rawParts = ensureArray(raw.question_parts);
  const normalizedRawParts = normalizeParts(rawParts, "", clamp(Number(raw.marks || args.blueprint.marks || 2), 1, 20));
  const validParts = normalizedRawParts.filter((part) => clean(part.question_text));
  const hasParts = validParts.length >= 2;
  const questionType = hasParts ? "stem_parts" : requestedType === "stem_parts" ? "structured" : requestedType;

  const commandWord = normalizeCommandWord(clean(raw.command_word), questionType);
  const marks = clamp(Number(raw.marks || args.blueprint.marks || 2), 1, 20);
  const answerSpaceType = clean(raw.answer_space_type) || answerSpaceFor(questionType, commandWord);

  let questionStem = replaceBelowWithAbove(clean(raw.question_stem || raw.stem || raw.stem_text));

  let questionText = replaceBelowWithAbove(clean(raw.question_text));

  let questionParts = hasParts ? validParts : [];
  const combinedPartText = makePartText(questionParts);

  if (!hasParts && validParts.length === 1) {
    questionText = replaceBelowWithAbove(clean(validParts[0].question_text));
  }

  if (hasParts) {
    if (!questionStem) {
      questionStem = clean(raw.context) || `Use the diagram above to answer the questions about ${args.subtopic}.`;
    }

    questionText = `${questionStem}\n\n${combinedPartText}`.trim();
  }

  if (!questionText && combinedPartText) {
    questionText = combinedPartText;
  }

  if (questionText && questionText.toLowerCase().includes("no question text")) {
    questionText = combinedPartText || "";
  }

  if (!questionText) questionText = "";

  const visualType = normalizeVisualType(clean(raw.visual_type || raw.visualType) || "none");

  const visualTitle = clean(raw.visual_title || raw.visualTitle);

  const visualPrompt = buildVisualPrompt({
    topic: args.topic,
    subtopic: args.subtopic,
    visualType,
    visualTitle,
    visualPrompt: clean(raw.visual_prompt || raw.visualPrompt),
    questionStem,
    questionText,
    blueprint: args.blueprint,
  });

  const diagramRequired = Boolean(
    raw.diagram_required || raw.diagramRequired || (visualType && visualType !== "none" && visualPrompt),
  );

  const finalVisualType = diagramRequired ? visualType : "none";

  const acceptedKeywords =
    ensureArray(raw.accepted_keywords).length > 0
      ? ensureArray(raw.accepted_keywords)
      : args.blueprint.syllabusKeywords;

  const commonMistakes =
    ensureArray(raw.common_mistakes).length > 0
      ? ensureArray(raw.common_mistakes)
      : args.blueprint.syllabusCommonMistakes;

  return {
    subject: "Biology",
    topic: args.topic,
    subtopic: args.subtopic,

    question_title: `Question ${args.questionNumber}`,
    question_stem: questionStem,
    question_text: questionText,
    question_parts: questionParts,

    student_instructions:
      clean(raw.student_instructions) ||
      (questionParts.length > 0
        ? "Answer each part in its own answer space. Write clearly and concisely."
        : "Answer the question in the space provided."),

    question_type: questionType,
    difficulty: normalizeDifficulty(clean(raw.difficulty || args.blueprint.difficulty)),
    marks,
    time_limit_minutes: clamp(Number(raw.time_limit_minutes || marks), 1, 40),

    assessment_objective: clean(raw.assessment_objective) || args.blueprint.assessmentObjective,
    command_word: commandWord,
    syllabus_content: clean(raw.syllabus_content) || args.blueprint.syllabusContentPoint,
    syllabus_skill: clean(raw.syllabus_skill) || args.blueprint.syllabusSkill,
    context: replaceBelowWithAbove(clean(raw.context)) || args.blueprint.contextStyle,

    answer_space_type: answerSpaceType,
    answer_space_lines: clamp(Number(raw.answer_space_lines || answerLinesFor(marks, answerSpaceType)), 1, 20),
    answer_space_placeholder: clean(raw.answer_space_placeholder) || "Type your answer...",

    model_answer: clean(raw.model_answer),
    marking_points: ensureArray(raw.marking_points),
    accepted_keywords: acceptedKeywords,
    rejected_phrases: ensureArray(raw.rejected_phrases),
    common_mistakes: commonMistakes,
    say_this_not_that: ensureArray(raw.say_this_not_that),
    answer_checking_rules: ensureArray(raw.answer_checking_rules),

    exam_skill_tested: clean(raw.exam_skill_tested) || args.blueprint.syllabusSkill,
    explanation:
      clean(raw.explanation) ||
      `This question tests the Biology syllabus point: ${args.blueprint.syllabusContentPoint}`,

    formula_required: Boolean(raw.formula_required) || questionType === "calculation",
    formula_reference:
      clean(raw.formula_reference) ||
      (questionType === "calculation"
        ? "Use the relevant Biology formula or calculation method if values are provided."
        : ""),

    diagram_required: diagramRequired,
    visual_ready: Boolean(raw.visual_ready || false),
    visual_type: finalVisualType,
    visual_title: diagramRequired ? visualTitle || `${args.subtopic} visual` : "",
    visual_prompt: diagramRequired ? visualPrompt : "",
    visual_image_url: clean(raw.visual_image_url),
    visual_svg: sanitizeSvg(clean(raw.visual_svg)),
    visual_labels: ensureArray(raw.visual_labels),

    sort_order: args.questionNumber,
    generation_fingerprint: "",
    status: "needs_review",
    generated_by_provider: args.provider,
    generated_by_model: args.model,
    created_by: args.userId,
    updated_at: new Date().toISOString(),
  };
}

async function recordProviderStatus(args: {
  admin: ReturnType<typeof createClient>;
  provider: string;
  success: boolean;
  error?: string;
}) {
  const { admin, provider, success, error } = args;

  if (!provider) return;

  try {
    if (success) {
      await admin.rpc("record_provider_success", {
        p_provider: provider,
      });
      return;
    }

    const msg = (error || "").toLowerCase();

    await admin.rpc("record_provider_failure", {
      p_provider: provider,
      p_error: error || "error",
      p_rate_limited: msg.includes("429") || msg.includes("rate") || msg.includes("quota") || msg.includes("limit"),
      p_balance_issue:
        msg.includes("402") ||
        msg.includes("balance") ||
        msg.includes("credit") ||
        msg.includes("billing") ||
        msg.includes("insufficient"),
    });
  } catch (rpcError) {
    console.error("Provider status RPC failed:", rpcError);
  }
}

async function isAdminUser(admin: ReturnType<typeof createClient>, user: any) {
  const email = user.email?.toLowerCase() || "";

  if (email === SUPER_ADMIN_EMAIL) return true;

  const { data: roleRow } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["super_admin", "admin", "content_editor", "question_editor"])
    .maybeSingle();

  return Boolean(roleRow);
}

async function generateOne(args: {
  admin: ReturnType<typeof createClient>;
  userId: string;
  topic: string;
  subtopic: string;
  blueprint: QuestionBlueprint;
  totalQuestions: number;
  previousQuestions: string[];
  priority: string[];
  allowLovable: boolean;
  enabledMap: Map<string, boolean>;
}) {
  let provider = "fallback";
  let model = "fallback";

  try {
    const chosen = await callWithFallback(
      buildQuestionMessages({
        topic: args.topic,
        subtopic: args.subtopic,
        blueprint: args.blueprint,
        totalQuestions: args.totalQuestions,
        previousQuestions: args.previousQuestions,
      }),
      {
        functionName: "generate-questions",
        userId: args.userId,
        priority: args.priority,
        allowLovable: args.allowLovable,
        enabledMap: args.enabledMap,
        recordStatus: (provider: string, success: boolean, error?: string) => {
          recordProviderStatus({
            admin: args.admin,
            provider,
            success,
            error,
          });
        },
      },
    );

    provider = chosen.provider || "ai-router";
    model = chosen.model || "unknown";

    let parsed = safeJSON(chosen.text);

    if (!parsed || typeof parsed !== "object") {
      throw new Error("AI returned invalid JSON");
    }

    if (!isGoodEnough(parsed)) {
      const repaired = await callWithFallback(
        buildRepairMessages({
          question: parsed,
          topic: args.topic,
          subtopic: args.subtopic,
          questionNumber: args.blueprint.number,
          blueprint: args.blueprint,
        }),
        {
          functionName: "generate-questions-repair",
          userId: args.userId,
          priority: args.priority,
          allowLovable: args.allowLovable,
          enabledMap: args.enabledMap,
          recordStatus: (provider: string, success: boolean, error?: string) => {
            recordProviderStatus({
              admin: args.admin,
              provider,
              success,
              error,
            });
          },
        },
      );

      provider = `${provider},${repaired.provider || "repair"}`;
      model = `${model},${repaired.model || "repair"}`;

      const repairedJson = safeJSON(repaired.text);

      if (repairedJson && typeof repairedJson === "object") {
        parsed = repairedJson;
      }
    }

    if (isDuplicateQuestion(parsed, args.previousQuestions)) {
      const rewritten = await callWithFallback(
        buildDuplicateRepairMessages({
          question: parsed,
          topic: args.topic,
          subtopic: args.subtopic,
          blueprint: args.blueprint,
          previousQuestions: args.previousQuestions,
        }),
        {
          functionName: "generate-questions-deduplicate",
          userId: args.userId,
          priority: args.priority,
          allowLovable: args.allowLovable,
          enabledMap: args.enabledMap,
          recordStatus: (provider: string, success: boolean, error?: string) => {
            recordProviderStatus({
              admin: args.admin,
              provider,
              success,
              error,
            });
          },
        },
      );

      provider = `${provider},${rewritten.provider || "dedupe"}`;
      model = `${model},${rewritten.model || "dedupe"}`;

      const rewrittenJson = safeJSON(rewritten.text);

      if (rewrittenJson && typeof rewrittenJson === "object") {
        parsed = rewrittenJson;
      }
    }

    if (!parsed || isDuplicateQuestion(parsed, args.previousQuestions)) {
      return {
        raw: null,
        provider,
        model,
        fallbackUsed: false,
        error: `Question ${args.blueprint.number} remained duplicate or invalid after repair.`,
      };
    }

    return { raw: parsed, provider, model, fallbackUsed: false, error: "" };
  } catch (e) {
    console.error(`Question ${args.blueprint.number} failed:`, e);

    return {
      raw: null,
      provider: isCreditsExhaustedError(e) ? "credits-exhausted-local-fallback" : "local-fallback",
      model: "local-fallback",
      fallbackUsed: true,
      error: e instanceof Error ? e.message : "AI provider chain failed",
    };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse({ success: false, error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        {
          success: false,
          error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
        },
        500,
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));

    if (userError || !user) {
      return jsonResponse({ success: false, error: "Unauthorized" }, 401);
    }

    const allowed = await isAdminUser(admin, user);

    if (!allowed) {
      return jsonResponse(
        {
          success: false,
          error: "Questions Studio admin access required",
          email: user.email || null,
        },
        403,
      );
    }

    const body = await req.json().catch(() => ({}));

    const subject = "Biology";
    const topic = clean(body.topic);
    const subtopic = clean(body.subtopic);
    const requestedCount = clamp(Number(body.count ?? 5), 1, MAX_QUESTIONS);
    const difficultyMix = clean(body.difficultyMix || body.difficulty_mix || "exam-style");
    const questionType = clean(body.questionType || body.question_type || "mixed");
    const includeVisuals = Boolean(body.includeVisuals ?? body.include_visuals ?? true);
    const force = Boolean(body.force ?? body.forceRegenerate ?? false);

    if (!topic || !subtopic) {
      return jsonResponse(
        {
          success: false,
          error: "Missing topic or subtopic",
        },
        400,
      );
    }

    const { data: settings } = await admin.from("ai_settings").select("*").eq("id", 1).maybeSingle();

    const { data: statusRows } = await admin
      .from("ai_provider_status")
      .select("provider, enabled, cooldown_until, rate_limited, balance_issue");

    const now = Date.now();
    const enabledMap = new Map<string, boolean>();

    (statusRows ?? []).forEach((row: any) => {
      const cooldownActive = row.cooldown_until && new Date(row.cooldown_until).getTime() > now;

      enabledMap.set(
        row.provider,
        Boolean(row.enabled) && !cooldownActive && !Boolean(row.balance_issue),
      );
    });

    const priority = normalizePriority(settings?.default_provider_priority);
    const allowLovable = settings?.lovable_ai_fallback_enabled !== false;

    const rows: any[] = [];
    const providers: string[] = [];
    const models: string[] = [];
    const previousQuestions: string[] = [];
    const failedQualityReasons: Array<{ questionNumber: number; reasons: string[] }> = [];
    let fallbackUsed = false;
    let badRowsBlocked = false;

    const blueprints = makeQuestionBlueprints({
      topic,
      subtopic,
      count: requestedCount,
      difficultyMix,
      questionType,
      includeVisuals,
    });

    for (const blueprint of blueprints) {
      const generated = await generateOne({
        admin,
        userId: user.id,
        topic,
        subtopic,
        blueprint,
        totalQuestions: requestedCount,
        previousQuestions,
        priority,
        allowLovable,
        enabledMap,
      });

      providers.push(generated.provider);
      models.push(generated.model);
      fallbackUsed = fallbackUsed || Boolean(generated.fallbackUsed) || generated.provider.includes("local-fallback");

      if (!generated.raw) {
        badRowsBlocked = true;
        failedQualityReasons.push({
          questionNumber: blueprint.number,
          reasons: [generated.error || "AI generation failed before a valid question was produced"],
        });
        continue;
      }

      let row = normalizeForDb({
        raw: generated.raw,
        topic,
        subtopic,
        questionNumber: blueprint.number,
        provider: generated.provider,
        model: generated.model,
        userId: user.id,
        blueprint,
      });

      row.generation_fingerprint = questionFingerprint(row);

      let reasons = collectBadQuestionReasons(row, blueprint);

      if (reasons.length > 0) {
        try {
          const repaired = await callWithFallback(
            buildRepairMessages({
              question: row,
              topic,
              subtopic,
              questionNumber: blueprint.number,
              blueprint,
            }),
            {
              functionName: "generate-questions-quality-repair",
              userId: user.id,
              priority,
              allowLovable,
              enabledMap,
              recordStatus: (provider: string, success: boolean, error?: string) => {
                recordProviderStatus({ admin, provider, success, error });
              },
            },
          );

          providers.push(repaired.provider || "quality-repair");
          models.push(repaired.model || "quality-repair");

          const repairedJson = safeJSON(repaired.text);
          if (repairedJson && typeof repairedJson === "object") {
            row = normalizeForDb({
              raw: repairedJson,
              topic,
              subtopic,
              questionNumber: blueprint.number,
              provider: `${generated.provider},${repaired.provider || "quality-repair"}`,
              model: `${generated.model},${repaired.model || "quality-repair"}`,
              userId: user.id,
              blueprint,
            });
            row.generation_fingerprint = questionFingerprint(row);
            reasons = collectBadQuestionReasons(row, blueprint);
          }
        } catch (repairError) {
          reasons = [...reasons, repairError instanceof Error ? repairError.message : "Quality repair failed"];
        }
      }

      if (reasons.length > 0 || isBadQuestion(row, blueprint)) {
        badRowsBlocked = true;
        failedQualityReasons.push({ questionNumber: blueprint.number, reasons });
        continue;
      }

      previousQuestions.push(row.generation_fingerprint);
      rows.push(row);
    }

    if (failedQualityReasons.length > 0 || rows.length !== requestedCount) {
      return jsonResponse({
        success: false,
        error: "Question generation failed quality check. No bad fallback questions were saved.",
        requestedCount,
        generatedCount: rows.length,
        rejectedCount: requestedCount - rows.length,
        provider: [...new Set(providers)].join(", "),
        model: [...new Set(models)].join(", "),
        failedQualityReasons,
        fallbackUsed,
        badRowsBlocked: true,
        subject,
        topic,
        subtopic,
      });
    }

    if (force) {
      const { error: deleteError } = await admin
        .from("zscribe_questions")
        .delete()
        .eq("subject", subject)
        .eq("topic", topic)
        .eq("subtopic", subtopic);

      if (deleteError) {
        return jsonResponse(
          {
            success: false,
            error: `Could not replace old questions: ${deleteError.message}`,
          },
          500,
        );
      }
    }

    const { data: inserted, error: insertError } = await admin.from("zscribe_questions").insert(rows).select();

    if (insertError) {
      return jsonResponse(
        {
          success: false,
          error: `Could not save questions: ${insertError.message}`,
        },
        500,
      );
    }

    const uniqueProviders = [...new Set(providers)].join(", ");
    const uniqueModels = [...new Set(models)].join(", ");

    await admin
      .from("ai_usage")
      .insert({
        user_id: user.id,
        task_type: "biology_question_studio",
        provider: uniqueProviders,
        model: uniqueModels,
        subject,
        topic,
        subtopic,
        estimated_tokens: null,
        created_at: new Date().toISOString(),
      })
      .then(({ error }) => {
        if (error) console.error("ai_usage insert error:", error.message);
      });

    return jsonResponse({
      success: true,
      source: fallbackUsed ? "fallback-blocked" : "ai",
      requestedCount,
      count: inserted?.length || rows.length,
      generatedCount: inserted?.length || rows.length,
      rejectedCount: 0,
      provider: uniqueProviders,
      model: uniqueModels,
      failedQualityReasons: [],
      fallbackUsed,
      badRowsBlocked,
      subject,
      topic,
      subtopic,
      questions: inserted || rows,
      blueprints,
    });
  } catch (e) {
    console.error("generate-questions error:", e);

    return jsonResponse(
      {
        success: false,
        error: e instanceof Error ? e.message : "Unknown error",
      },
      500,
    );
  }
});
