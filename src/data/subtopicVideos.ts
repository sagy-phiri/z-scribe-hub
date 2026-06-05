export interface SubtopicVideo {
  id: string;
  title: string;
  youtubeId: string;
  label: "Quick explanation" | "Exam focus" | "Worked examples";
  source: string;
}

// Aliases used by components
export type { SubtopicVideo as SubtopicVideoType };

export function getYoutubeThumbnailUrl(id: string): string {
  return `https://img.youtube.com/vi/${id}/0.jpg`;
}

export function getYoutubeVideoUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function getYoutubeEmbedUrl(id: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : "";
  // Use privacy-enhanced domain to reduce YouTube's "Sign in to confirm you're not a bot" gate.
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1${origin}`;
}

// Extract a YouTube video ID from any common URL form, or return the input if it is already an ID.
export function getYouTubeVideoId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      const v = url.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split("/").filter(Boolean);
      const idx = parts.findIndex((p) => ["embed", "shorts", "live", "v"].includes(p));
      if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1];
      }
    }
  } catch {
    // fallthrough
  }
  const m = raw.match(/[a-zA-Z0-9_-]{11}/);
  return m ? m[0] : null;
}

// Map: subjectKey -> topicId -> subtopic name -> videos (max 5)
export const subtopicVideos: Record<string, Record<string, Record<string, SubtopicVideo[]>>> = {
  mathematics: {
    number: {
      "Fractions, Decimals & Percentages": [
        { id: "sv-m1", title: "Fractions Made Easy", youtubeId: "p1l9cG_M4Vo", label: "Quick explanation", source: "Cognito" },
        { id: "sv-m2", title: "Converting Fractions & Decimals", youtubeId: "gHzLHknEk1M", label: "Worked examples", source: "Cognito" },
      ],
      "Standard Form": [
        { id: "sv-m3", title: "Standard Form Explained", youtubeId: "OMJyYvZpEMs", label: "Quick explanation", source: "Cognito" },
      ],
      "Ratio & Proportion": [
        { id: "sv-m4", title: "Ratios & Proportion", youtubeId: "gHzLHknEk1M", label: "Quick explanation", source: "Cognito" },
      ],
      "Squares & Cubes": [
        { id: "sv-m5", title: "Indices & Powers", youtubeId: "RFBwOEq0il4", label: "Quick explanation", source: "Cognito" },
      ],
    },
    algebra: {
      "Algebraic Expressions": [
        { id: "sv-m6", title: "Simplifying Expressions", youtubeId: "VjI4LtbqRm0", label: "Quick explanation", source: "Cognito" },
      ],
      "Equations": [
        { id: "sv-m7", title: "Solving Equations Step by Step", youtubeId: "VjI4LtbqRm0", label: "Worked examples", source: "Cognito" },
      ],
      "Quadratic Equations": [
        { id: "sv-m8", title: "Solving Quadratics", youtubeId: "TV5kDqiJ1Os", label: "Exam focus", source: "Cognito" },
        { id: "sv-m9", title: "Factorising Quadratics", youtubeId: "UUlqb_ydEH0", label: "Worked examples", source: "Cognito" },
        { id: "sv-m10", title: "Completing the Square", youtubeId: "2ZzuZvz33X0", label: "Quick explanation", source: "Cognito" },
      ],
      "Simultaneous Equations": [
        { id: "sv-m11", title: "Simultaneous Equations", youtubeId: "dv_wOEszOGM", label: "Quick explanation", source: "Cognito" },
      ],
      "Inequalities": [
        { id: "sv-m12", title: "Inequalities Explained", youtubeId: "s6U_PJmHk0w", label: "Quick explanation", source: "Cognito" },
      ],
      "Sequences": [
        { id: "sv-m13", title: "nth Term of Sequences", youtubeId: "O8FW8aSbVnQ", label: "Worked examples", source: "Cognito" },
      ],
      "Graphs of Functions": [
        { id: "sv-m14", title: "Quadratic Graphs", youtubeId: "ia51_eXDAQ0", label: "Exam focus", source: "Cognito" },
      ],
    },
    geometry: {
      "Trigonometry": [
        { id: "sv-m15", title: "SOH CAH TOA Explained", youtubeId: "PUB0TaZ7bhA", label: "Quick explanation", source: "Cognito" },
      ],
      "Circle Theorems": [
        { id: "sv-m16", title: "All Circle Theorems", youtubeId: "WPWMGxav4Y0", label: "Exam focus", source: "Cognito" },
      ],
      "Properties of Shapes": [
        { id: "sv-m17", title: "Area & Perimeter", youtubeId: "TlnHEDnCgAY", label: "Worked examples", source: "Cognito" },
      ],
      "Mensuration": [
        { id: "sv-m18", title: "Volume of 3D Shapes", youtubeId: "qJwecTgce6c", label: "Worked examples", source: "Cognito" },
      ],
      "Angles": [
        { id: "sv-m19", title: "Bearings & Angles", youtubeId: "s44cjbhpFOY", label: "Quick explanation", source: "Cognito" },
      ],
    },
    coordinate: {
      "Straight Line Graphs": [
        { id: "sv-m20", title: "y = mx + c Explained", youtubeId: "NXuCC-BXDGM", label: "Quick explanation", source: "Cognito" },
      ],
    },
    vectors: {
      "Vectors": [
        { id: "sv-m21", title: "Vectors Explained", youtubeId: "JbbUP4wkMrc", label: "Quick explanation", source: "Cognito" },
      ],
      "Reflections": [
        { id: "sv-m22", title: "All Transformations", youtubeId: "R6Sxz5lYgMo", label: "Exam focus", source: "Cognito" },
      ],
    },
    statistics: {
      "Probability": [
        { id: "sv-m23", title: "Probability & Tree Diagrams", youtubeId: "2Wig-7iHlcA", label: "Quick explanation", source: "Cognito" },
      ],
      "Cumulative Frequency": [
        { id: "sv-m24", title: "Cumulative Frequency & Box Plots", youtubeId: "oBMHjd-AYkQ", label: "Exam focus", source: "Cognito" },
      ],
      "Histograms": [
        { id: "sv-m25", title: "Histograms Explained", youtubeId: "E4HAYljiOek", label: "Worked examples", source: "Cognito" },
      ],
      "Averages & Measures of Spread": [
        { id: "sv-m26", title: "Mean, Median, Mode & Range", youtubeId: "B1HEzNTGeZ4", label: "Quick explanation", source: "Cognito" },
      ],
    },
    sets: {
      "Venn Diagrams": [
        { id: "sv-m27", title: "Venn Diagrams & Sets", youtubeId: "Gn2pdkvdbGQ", label: "Quick explanation", source: "Cognito" },
      ],
    },
  },

  biology: {
    cellStructure: {
      "Animal & Plant Cells": [
        { id: "sv-b1", title: "Cell Structure & Function", youtubeId: "URUJD5NEXC8", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b2", title: "Cell Structure (IGCSE)", youtubeId: "4LGMkeLpkwk", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Specialised Cells": [
        { id: "sv-b3", title: "Cell Structure & Function", youtubeId: "URUJD5NEXC8", label: "Quick explanation", source: "Cognito" },
      ],
    },
    movement: {
      "Diffusion": [
        { id: "sv-b4", title: "Diffusion, Osmosis & Active Transport", youtubeId: "aubZU0iWtgI", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b5", title: "Movement In & Out of Cells", youtubeId: "SG5GEFzDXHM", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Osmosis": [
        { id: "sv-b6", title: "Diffusion, Osmosis & Active Transport", youtubeId: "aubZU0iWtgI", label: "Quick explanation", source: "Cognito" },
      ],
      "Active Transport": [
        { id: "sv-b7", title: "Diffusion, Osmosis & Active Transport", youtubeId: "aubZU0iWtgI", label: "Worked examples", source: "Cognito" },
      ],
    },
    enzymes: {
      "Lock & Key Hypothesis": [
        { id: "sv-b8", title: "Enzymes Explained", youtubeId: "dQK5oMTiXB0", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b9", title: "Enzymes (IGCSE)", youtubeId: "RFYJELyPogM", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Effect of Temperature on Enzymes": [
        { id: "sv-b10", title: "Enzymes Explained", youtubeId: "dQK5oMTiXB0", label: "Worked examples", source: "Cognito" },
      ],
    },
    plantNutrition: {
      "Photosynthesis Equation": [
        { id: "sv-b11", title: "Photosynthesis Explained", youtubeId: "ael4v-gmpGs", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b12", title: "Photosynthesis (IGCSE)", youtubeId: "MkbcAFJKeYo", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Limiting Factors": [
        { id: "sv-b13", title: "Photosynthesis Explained", youtubeId: "ael4v-gmpGs", label: "Worked examples", source: "Cognito" },
      ],
    },
    animalNutrition: {
      "Alimentary Canal": [
        { id: "sv-b14", title: "Digestive System", youtubeId: "V-Q3VwSxkWg", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b15", title: "Human Nutrition (IGCSE)", youtubeId: "LdvFR94uUKk", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Digestion": [
        { id: "sv-b16", title: "Full Digestion Breakdown", youtubeId: "eSGRpPcJGlA", label: "Worked examples", source: "Cognito" },
      ],
    },
    humanTransport: {
      "Heart Structure & Function": [
        { id: "sv-b17", title: "Heart & Circulatory System", youtubeId: "X9ZZ6tcxArI", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b18", title: "Human Transport (IGCSE)", youtubeId: "Pi-PwFfnMYo", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Blood Vessels": [
        { id: "sv-b19", title: "Heart & Circulatory System", youtubeId: "X9ZZ6tcxArI", label: "Quick explanation", source: "Cognito" },
      ],
    },
    breathing: {
      "Aerobic Respiration": [
        { id: "sv-b20", title: "Aerobic & Anaerobic Respiration", youtubeId: "xzDAZUZido0", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b21", title: "Respiration (IGCSE)", youtubeId: "VHST-qg15eg", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Gas Exchange in Alveoli": [
        { id: "sv-b22", title: "Lungs & Gas Exchange", youtubeId: "Nn4ke02sW8Q", label: "Quick explanation", source: "Cognito" },
      ],
    },
    coordination: {
      "Nervous System": [
        { id: "sv-b23", title: "Nervous System & Reflex Arc", youtubeId: "DKQLaqGmSco", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b24", title: "The Nervous System (IGCSE)", youtubeId: "ypLQMjXxsbE", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Reflex Arc": [
        { id: "sv-b25", title: "Reflex Arcs Explained", youtubeId: "BnsZo4j1YvU", label: "Worked examples", source: "Cognito" },
      ],
      "Eye Structure & Function": [
        { id: "sv-b26", title: "The Eye Explained", youtubeId: "o3JwREgfA5k", label: "Quick explanation", source: "Cognito" },
      ],
    },
    excretion: {
      "Kidney Structure": [
        { id: "sv-b27", title: "Excretion & The Kidney", youtubeId: "Uc1VLbTROaE", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b28", title: "Excretion (IGCSE)", youtubeId: "sASV4HwFzIg", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    homeostasis: {
      "Blood Glucose Control": [
        { id: "sv-b29", title: "Homeostasis – Blood Glucose", youtubeId: "kLbxdEbJJBM", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b30", title: "Homeostasis (IGCSE)", youtubeId: "GknJazVr_fQ", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    inheritance: {
      "Genotype & Phenotype": [
        { id: "sv-b31", title: "DNA & Inheritance", youtubeId: "CBezq1fFUEA", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b32", title: "Inheritance (IGCSE)", youtubeId: "xMC_wO4tHL8", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Monohybrid Crosses": [
        { id: "sv-b33", title: "DNA & Inheritance", youtubeId: "CBezq1fFUEA", label: "Worked examples", source: "Cognito" },
      ],
      "Natural & Artificial Selection": [
        { id: "sv-b34", title: "Natural Selection & Evolution", youtubeId: "7VM9YKxIhCw", label: "Quick explanation", source: "Cognito" },
      ],
      "Genetic Engineering": [
        { id: "sv-b35", title: "Genetic Engineering & Cloning", youtubeId: "cVlj4PxGj0I", label: "Quick explanation", source: "Cognito" },
      ],
    },
    nuclearDivision: {
      "Mitosis": [
        { id: "sv-b36", title: "Mitosis & Meiosis", youtubeId: "f-ldPgEfAHI", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b37", title: "Nuclear Division (IGCSE)", youtubeId: "Y1Mo4oDBpMg", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Meiosis": [
        { id: "sv-b38", title: "Mitosis & Meiosis", youtubeId: "f-ldPgEfAHI", label: "Worked examples", source: "Cognito" },
      ],
    },
    plantTransport: {
      "Xylem & Phloem": [
        { id: "sv-b39", title: "Plant Transport – Xylem & Phloem", youtubeId: "Dh8kJSgFUuw", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b40", title: "Transport in Plants (IGCSE)", youtubeId: "d6MtPaXTsYs", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Transpiration": [
        { id: "sv-b41", title: "Transpiration & Stomata", youtubeId: "lF6m0BKE_T8", label: "Quick explanation", source: "Cognito" },
      ],
    },
    ecology: {
      "Food Chains & Webs": [
        { id: "sv-b42", title: "Food Chains & Ecosystems", youtubeId: "FScEqaGDCoE", label: "Quick explanation", source: "Cognito" },
        { id: "sv-b43", title: "Ecology & Environment (IGCSE)", youtubeId: "TjPeAwCv4Oc", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Carbon Cycle": [
        { id: "sv-b44", title: "Water & Carbon Cycle", youtubeId: "2D7hZpIYlCA", label: "Quick explanation", source: "Cognito" },
      ],
    },
  },

  chemistry: {
    atoms: {
      "Atoms, Elements & Compounds": [
        { id: "sv-c1", title: "Atomic Structure", youtubeId: "KNz8oRaBStg", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c2", title: "Atomic Structure (IGCSE)", youtubeId: "YHvnC0x2W3E", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Isotopes": [
        { id: "sv-c3", title: "Elements & Isotopes", youtubeId: "-FBk8cNvJds", label: "Quick explanation", source: "Cognito" },
      ],
    },
    bonding: {
      "Ionic Bonding": [
        { id: "sv-c4", title: "Ionic, Covalent & Metallic", youtubeId: "BWAB-_F8NEM", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c5", title: "Chemical Bonding (IGCSE)", youtubeId: "g5R4T3ANIbc", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Covalent Bonding": [
        { id: "sv-c6", title: "Ionic, Covalent & Metallic", youtubeId: "BWAB-_F8NEM", label: "Worked examples", source: "Cognito" },
      ],
    },
    stoichiometry: {
      "Mole Concept": [
        { id: "sv-c7", title: "Mole Calculations", youtubeId: "FXfHTDCMvN0", label: "Worked examples", source: "Cognito" },
        { id: "sv-c8", title: "Stoichiometry (IGCSE)", youtubeId: "h7zD5m-tpKI", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Chemical Equations": [
        { id: "sv-c9", title: "Balancing Equations", youtubeId: "RnGu3xO2h74", label: "Quick explanation", source: "Cognito" },
      ],
    },
    rates: {
      "Collision Theory": [
        { id: "sv-c10", title: "Rates of Reaction", youtubeId: "pHmBl2qvjKg", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c11", title: "Rates of Reaction (IGCSE)", youtubeId: "3u29V2nn3fk", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Catalysts": [
        { id: "sv-c12", title: "Rates of Reaction", youtubeId: "pHmBl2qvjKg", label: "Worked examples", source: "Cognito" },
      ],
    },
    energy: {
      "Exothermic & Endothermic Reactions": [
        { id: "sv-c13", title: "Bond Energies Explained", youtubeId: "CegXaqWMyr4", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c14", title: "Energy Changes (IGCSE)", youtubeId: "WBIuFaG3gOY", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    acids: {
      "Properties of Acids & Bases": [
        { id: "sv-c15", title: "Acids, Bases & pH Scale", youtubeId: "QtBx1LfxjN8", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c16", title: "Acids, Bases & Salts (IGCSE)", youtubeId: "DupXDD87oHc", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Neutralisation": [
        { id: "sv-c17", title: "Neutralisation & Salts", youtubeId: "HPmGcJGp1VU", label: "Worked examples", source: "Cognito" },
      ],
    },
    electricity: {
      "Electrolysis": [
        { id: "sv-c18", title: "Electrolysis Explained", youtubeId: "jDOUxuPlT0w", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c19", title: "Electrolysis (IGCSE)", youtubeId: "MsHBF3iZqGQ", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    periodic: {
      "Groups & Periods": [
        { id: "sv-c20", title: "Periodic Table – Trends", youtubeId: "K1l4mTjVS_g", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c21", title: "Periodic Table (IGCSE)", youtubeId: "bWmBpWbCNeg", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    metals: {
      "Reactivity Series": [
        { id: "sv-c22", title: "Reactivity Series", youtubeId: "hR0v3rsPnUc", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c23", title: "Metals (IGCSE)", youtubeId: "8Cqh0voJeVU", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Extraction of Metals": [
        { id: "sv-c24", title: "Extraction of Metals", youtubeId: "RnVhHBbsXlw", label: "Worked examples", source: "Cognito" },
      ],
    },
    organic: {
      "Alkanes": [
        { id: "sv-c25", title: "Alkanes, Alkenes & More", youtubeId: "n1HiJEH3OKw", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c26", title: "Organic Chemistry (IGCSE)", youtubeId: "XJ6Avx0EWCE", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Polymers": [
        { id: "sv-c27", title: "Polymers & Plastics", youtubeId: "KGOR-_K6BI0", label: "Quick explanation", source: "Cognito" },
      ],
    },
    equilibria: {
      "Haber Process": [
        { id: "sv-c28", title: "Haber Process & Fertilisers", youtubeId: "o1-6_dcSwIw", label: "Exam focus", source: "Cognito" },
        { id: "sv-c29", title: "Equilibria (IGCSE)", youtubeId: "7Bx8mv7LNK4", label: "Quick explanation", source: "IGCSE Study Buddy" },
      ],
      "Reversible Reactions": [
        { id: "sv-c30", title: "Reversible Reactions", youtubeId: "8bfz7SJEjiE", label: "Quick explanation", source: "Cognito" },
      ],
    },
    states: {
      "Particle Theory": [
        { id: "sv-c31", title: "States of Matter", youtubeId: "B_eU7Ku1QiA", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c32", title: "States of Matter (IGCSE)", youtubeId: "jHkEQJPyLzA", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Diffusion": [
        { id: "sv-c33", title: "Chromatography & Distillation", youtubeId: "nCfpBbEj1lI", label: "Worked examples", source: "Cognito" },
      ],
    },
    atmosphere: {
      "Composition of Air": [
        { id: "sv-c34", title: "Evolution of the Atmosphere", youtubeId: "DnFcyhsSVGg", label: "Quick explanation", source: "Cognito" },
        { id: "sv-c35", title: "Air & Water (IGCSE)", youtubeId: "TJNcQ-1C_fE", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
  },

  physics: {
    mechanics: {
      "Motion Graphs": [
        { id: "sv-p1", title: "Forces & Motion", youtubeId: "TqDx6aKp9po", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p2", title: "Motion & Forces (IGCSE)", youtubeId: "d0s6sRFpYJo", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Forces & Newton's Laws": [
        { id: "sv-p3", title: "Newton's Laws of Motion", youtubeId: "Zz95_VvTxZM", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p4", title: "Newton's First & Second Laws", youtubeId: "i5PtaCJJFjw", label: "Worked examples", source: "Cognito" },
      ],
      "Density": [
        { id: "sv-p5", title: "Density Explained", youtubeId: "2PFatcBK6UE", label: "Quick explanation", source: "Cognito" },
      ],
      "Momentum": [
        { id: "sv-p6", title: "Momentum & Collisions", youtubeId: "Fp0gOBuPzsY", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p7", title: "Conservation of Momentum", youtubeId: "mjeOuh0G-gw", label: "Worked examples", source: "Cognito" },
      ],
      "Centre of Gravity": [
        { id: "sv-p8", title: "Turning Effects of Forces", youtubeId: "sXd7sOpuZmM", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    energy: {
      "Conservation of Energy": [
        { id: "sv-p9", title: "Energy Stores & Transfers", youtubeId: "UUhIuF8rFL4", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p10", title: "Energy, Work & Power (IGCSE)", youtubeId: "yyb4_u8Tq2k", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Work Done": [
        { id: "sv-p11", title: "Work Done & Energy Transfers", youtubeId: "GiJm-3PS8fI", label: "Worked examples", source: "Cognito" },
      ],
    },
    pressure: {
      "Pressure in Liquids": [
        { id: "sv-p12", title: "Pressure in Fluids", youtubeId: "fenAIwDqJGE", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p13", title: "Pressure (IGCSE)", youtubeId: "5iNaeaSjFDo", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    thermal: {
      "Specific Heat Capacity": [
        { id: "sv-p14", title: "Specific Heat Capacity", youtubeId: "xj2VWLV0xCU", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p15", title: "Thermal Physics (IGCSE)", youtubeId: "8lf_CjwHslc", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Latent Heat": [
        { id: "sv-p16", title: "Latent Heat Explained", youtubeId: "RvMjidEIPUw", label: "Worked examples", source: "Cognito" },
      ],
    },
    waves: {
      "Wave Properties": [
        { id: "sv-p17", title: "Transverse & Longitudinal", youtubeId: "RFBwOEq0il4", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p18", title: "Waves (IGCSE)", youtubeId: "HlX51JEn1Lk", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Electromagnetic Spectrum": [
        { id: "sv-p19", title: "EM Spectrum Explained", youtubeId: "7eutEBN1MwI", label: "Quick explanation", source: "Cognito" },
      ],
      "Wave Equation": [
        { id: "sv-p20", title: "Wave Calculations", youtubeId: "1DFAy8MXkMA", label: "Worked examples", source: "Cognito" },
      ],
    },
    light: {
      "Reflection of Light": [
        { id: "sv-p21", title: "Reflection & Refraction", youtubeId: "LdSm_H0RYHU", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p22", title: "Light (IGCSE)", youtubeId: "fmD0CuFpiPo", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
    },
    electricity: {
      "Current, Voltage & Resistance": [
        { id: "sv-p23", title: "Electricity Basics", youtubeId: "MN2WrJtRiLA", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p24", title: "Electricity (IGCSE)", youtubeId: "VF82e_fLJ80", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Ohm's Law": [
        { id: "sv-p25", title: "Ohm's Law & Resistance", youtubeId: "kcGY5drOJms", label: "Worked examples", source: "Cognito" },
      ],
      "Series & Parallel Circuits": [
        { id: "sv-p26", title: "Series & Parallel Circuits", youtubeId: "VV6tZ3Aqfuc", label: "Quick explanation", source: "Cognito" },
      ],
      "Static Electricity": [
        { id: "sv-p27", title: "Static Electricity", youtubeId: "kS2K4o8V4kw", label: "Quick explanation", source: "Cognito" },
      ],
      "Electromagnetic Induction": [
        { id: "sv-p28", title: "Electromagnetic Induction", youtubeId: "j3TpfuFpS8U", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Transformers": [
        { id: "sv-p29", title: "Transformers Explained", youtubeId: "WDfHy6F1jPo", label: "Worked examples", source: "Cognito" },
      ],
    },
    nuclear: {
      "Radioactivity": [
        { id: "sv-p30", title: "Atomic Structure & Radiation", youtubeId: "KwOHJbE4Tro", label: "Quick explanation", source: "Cognito" },
        { id: "sv-p31", title: "Nuclear Physics (IGCSE)", youtubeId: "xqx9aNMzh50", label: "Exam focus", source: "IGCSE Study Buddy" },
      ],
      "Half-Life": [
        { id: "sv-p32", title: "Half-Life & Decay", youtubeId: "IDkiLniTqBQ", label: "Worked examples", source: "Cognito" },
      ],
      "Nuclear Fission & Fusion": [
        { id: "sv-p33", title: "Fission & Fusion", youtubeId: "8pVCkTwjLMc", label: "Quick explanation", source: "Cognito" },
      ],
    },
    measurement: {
      "SI Units": [
        { id: "sv-p34", title: "Measurements (IGCSE)", youtubeId: "G_BCz43Kfyg", label: "Quick explanation", source: "IGCSE Study Buddy" },
      ],
    },
  },

  geography: {
    naturalEnvironment: {
      "Plate Tectonics": [
        { id: "sv-g1", title: "Plate Tectonics & Earthquakes", youtubeId: "kwfNGatxUJI", label: "Quick explanation", source: "Cognito" },
      ],
      "Rivers & Flooding": [
        { id: "sv-g2", title: "Rivers & Flooding", youtubeId: "9jH0ynFJXS4", label: "Worked examples", source: "Cognito" },
      ],
      "Coasts": [
        { id: "sv-g3", title: "Coastal Erosion & Landforms", youtubeId: "ZA-jLJMVoxk", label: "Quick explanation", source: "Cognito" },
      ],
      "Volcanoes": [
        { id: "sv-g4", title: "Volcanoes – Structure & Types", youtubeId: "R_pDKyg5YKY", label: "Exam focus", source: "Cognito" },
      ],
    },
    population: {
      "Population Growth": [
        { id: "sv-g5", title: "Population Growth", youtubeId: "E8dkWQVFAoA", label: "Quick explanation", source: "Cognito" },
      ],
      "Urbanisation": [
        { id: "sv-g6", title: "Urbanisation Explained", youtubeId: "LEo1mSYGGIQ", label: "Quick explanation", source: "Cognito" },
      ],
    },
    weather: {
      "Climate Change": [
        { id: "sv-g7", title: "Climate Change", youtubeId: "G4H1N_yXBiA", label: "Exam focus", source: "Cognito" },
      ],
    },
    environment: {
      "Deforestation": [
        { id: "sv-g8", title: "Deforestation & Its Effects", youtubeId: "Ic-J6hcSKa8", label: "Quick explanation", source: "Cognito" },
      ],
    },
  },

  history: {
    ww1: {
      "Schlieffen Plan": [
        { id: "sv-h1", title: "World War 1 – Causes", youtubeId: "Alj6w1UG3s4", label: "Quick explanation", source: "Cognito" },
      ],
      "Trench Warfare": [
        { id: "sv-h2", title: "Trench Warfare", youtubeId: "8UFCa7HZOiU", label: "Exam focus", source: "Cognito" },
      ],
    },
    versailles: {
      "Terms of the Treaty": [
        { id: "sv-h3", title: "Treaty of Versailles", youtubeId: "PIsHYDpHBis", label: "Exam focus", source: "Cognito" },
      ],
    },
    league: {
      "Structure & Membership": [
        { id: "sv-h4", title: "League of Nations", youtubeId: "knW7Ht1BNoE", label: "Quick explanation", source: "Cognito" },
      ],
    },
    coldWar: {
      "Cuban Missile Crisis": [
        { id: "sv-h5", title: "Cuban Missile Crisis", youtubeId: "bwWW3sbk4EU", label: "Exam focus", source: "Cognito" },
      ],
      "Berlin Blockade & Airlift": [
        { id: "sv-h6", title: "Berlin Blockade & Airlift", youtubeId: "gMtXSyVfs3Q", label: "Quick explanation", source: "Cognito" },
      ],
      "Iron Curtain & Soviet Takeover": [
        { id: "sv-h7", title: "Iron Curtain & Soviet Expansion", youtubeId: "pXkByH2bbJ4", label: "Quick explanation", source: "Cognito" },
      ],
      "Truman Doctrine & Marshall Plan": [
        { id: "sv-h8", title: "The Cold War Explained", youtubeId: "I79TpDe3t2g", label: "Exam focus", source: "Cognito" },
      ],
    },
    ww2Road: {
      "Appeasement Policy": [
        { id: "sv-h9", title: "Appeasement – Munich", youtubeId: "KyhENxpBRKk", label: "Exam focus", source: "Cognito" },
      ],
    },
  },

  businessStudies: {
    marketing: {
      "Marketing Mix (4Ps)": [
        { id: "sv-bs1", title: "Marketing Mix – 4 Ps", youtubeId: "Mco_4TtriRw", label: "Quick explanation", source: "Cognito" },
      ],
      "Market Research": [
        { id: "sv-bs2", title: "Market Research Methods", youtubeId: "SuE5y3UDAcI", label: "Worked examples", source: "Cognito" },
      ],
      "Product Life Cycle": [
        { id: "sv-bs3", title: "Product Life Cycle", youtubeId: "J2-F1hQCuVw", label: "Quick explanation", source: "Cognito" },
      ],
    },
    people: {
      "Motivation": [
        { id: "sv-bs4", title: "Motivation Theories", youtubeId: "3vPSR-ZzVsg", label: "Quick explanation", source: "Cognito" },
      ],
      "Organisational Structure": [
        { id: "sv-bs5", title: "Organisational Structures", youtubeId: "iNXMKjo3kSU", label: "Quick explanation", source: "Cognito" },
      ],
    },
    finance: {
      "Sources of Finance": [
        { id: "sv-bs6", title: "Sources of Finance", youtubeId: "Oi5K0FyB83M", label: "Quick explanation", source: "Cognito" },
      ],
      "Break-Even Analysis": [
        { id: "sv-bs7", title: "Break-Even Analysis", youtubeId: "h3O3aNsaGcg", label: "Worked examples", source: "Cognito" },
      ],
      "Cash Flow Forecasting": [
        { id: "sv-bs8", title: "Cash Flow Forecasting", youtubeId: "Ot3wXcNIPiE", label: "Exam focus", source: "Cognito" },
      ],
    },
  },
};

/** Get videos for a specific subtopic */
export function getSubtopicVideos(subjectKey: string, topicId: string, subtopic: string): SubtopicVideo[] {
  return subtopicVideos[subjectKey]?.[topicId]?.[subtopic] || [];
}

/** Build a flat catalog of all subtopic video entries */
export function getVideoCatalog(subjectsMap: Record<string, { name: string; topics: Array<{ id: string; name: string }> }>) {
  const catalog: Array<{
    subjectKey: string;
    subjectName: string;
    topicId: string;
    topicName: string;
    subtopic: string;
    videos: SubtopicVideo[];
  }> = [];

  for (const [subjectKey, topics] of Object.entries(subtopicVideos)) {
    const subjectName = subjectsMap[subjectKey]?.name || subjectKey;

    for (const [topicId, subtopics] of Object.entries(topics as Record<string, Record<string, SubtopicVideo[]>>)) {
      const topicData = subjectsMap[subjectKey]?.topics?.find((t) => t.id === topicId);
      const topicName = topicData?.name || topicId;

      for (const [subtopic, videos] of Object.entries(subtopics)) {
        catalog.push({
          subjectKey,
          subjectName,
          topicId,
          topicName,
          subtopic,
          videos,
        });
      }
    }
  }

  return catalog;
}
