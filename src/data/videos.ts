export interface VideoEntry {
  id: string;
  title: string;
  channel: "Cognito" | "IGCSE Study Buddy";
  subject: string;
  topic: string;
  youtubeId: string;
}

export const educationalVideos: VideoEntry[] = [
  // ═══════════════════════════════════════════
  // MATHEMATICS — Cognito
  // ═══════════════════════════════════════════
  { id: "m1", title: "Algebra Basics – Simplifying Expressions", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "VjI4LtbqRm0" },
  { id: "m2", title: "Solving Quadratic Equations", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "TV5kDqiJ1Os" },
  { id: "m3", title: "Trigonometry – SOH CAH TOA", channel: "Cognito", subject: "mathematics", topic: "geometry", youtubeId: "PUB0TaZ7bhA" },
  { id: "m4", title: "Simultaneous Equations", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "dv_wOEszOGM" },
  { id: "m5", title: "Circle Theorems", channel: "Cognito", subject: "mathematics", topic: "geometry", youtubeId: "WPWMGxav4Y0" },
  { id: "m6", title: "Probability – Tree Diagrams", channel: "Cognito", subject: "mathematics", topic: "statistics", youtubeId: "2Wig-7iHlcA" },
  { id: "m7", title: "Fractions, Decimals & Percentages", channel: "Cognito", subject: "mathematics", topic: "number", youtubeId: "p1l9cG_M4Vo" },
  { id: "m8", title: "Ratios & Proportion", channel: "Cognito", subject: "mathematics", topic: "number", youtubeId: "gHzLHknEk1M" },
  { id: "m9", title: "Inequalities", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "s6U_PJmHk0w" },
  { id: "m10", title: "Sequences – nth Term", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "O8FW8aSbVnQ" },
  { id: "m11", title: "Straight Line Graphs (y = mx + c)", channel: "Cognito", subject: "mathematics", topic: "coordinate", youtubeId: "NXuCC-BXDGM" },
  { id: "m12", title: "Vectors", channel: "Cognito", subject: "mathematics", topic: "vectors", youtubeId: "JbbUP4wkMrc" },
  { id: "m13", title: "Standard Form", channel: "Cognito", subject: "mathematics", topic: "number", youtubeId: "OMJyYvZpEMs" },
  { id: "m14", title: "Cumulative Frequency & Box Plots", channel: "Cognito", subject: "mathematics", topic: "statistics", youtubeId: "oBMHjd-AYkQ" },
  { id: "m15", title: "Histograms", channel: "Cognito", subject: "mathematics", topic: "statistics", youtubeId: "E4HAYljiOek" },
  { id: "m16", title: "Venn Diagrams & Sets", channel: "Cognito", subject: "mathematics", topic: "sets", youtubeId: "Gn2pdkvdbGQ" },
  { id: "m17", title: "Transformations – Reflections, Rotations, Enlargements", channel: "Cognito", subject: "mathematics", topic: "vectors", youtubeId: "R6Sxz5lYgMo" },
  { id: "m18", title: "Quadratic Graphs", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "ia51_eXDAQ0" },
  { id: "m19", title: "Rationalising Surds", channel: "Cognito", subject: "mathematics", topic: "number", youtubeId: "-5Z0xfYr0yE" },
  { id: "m20", title: "Completing the Square", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "2ZzuZvz33X0" },
  { id: "m21", title: "Pythagoras' Theorem", channel: "Cognito", subject: "mathematics", topic: "geometry", youtubeId: "BbX44YoGIOg" },
  { id: "m22", title: "Indices & Laws of Indices", channel: "Cognito", subject: "mathematics", topic: "number", youtubeId: "RFBwOEq0il4" },
  { id: "m23", title: "Factorising Quadratics", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "UUlqb_ydEH0" },
  { id: "m24", title: "Algebraic Fractions", channel: "Cognito", subject: "mathematics", topic: "algebra", youtubeId: "3dEyFsMRJGg" },
  { id: "m25", title: "Area & Perimeter of Shapes", channel: "Cognito", subject: "mathematics", topic: "geometry", youtubeId: "TlnHEDnCgAY" },
  { id: "m26", title: "Volume of 3D Shapes", channel: "Cognito", subject: "mathematics", topic: "geometry", youtubeId: "qJwecTgce6c" },
  { id: "m27", title: "Bearings", channel: "Cognito", subject: "mathematics", topic: "geometry", youtubeId: "s44cjbhpFOY" },
  { id: "m28", title: "Scatter Graphs & Correlation", channel: "Cognito", subject: "mathematics", topic: "statistics", youtubeId: "aN3eoK2rKHE" },
  { id: "m29", title: "Speed, Distance, Time", channel: "Cognito", subject: "mathematics", topic: "number", youtubeId: "0YoLBaCA3WE" },
  { id: "m30", title: "Mean, Median, Mode & Range", channel: "Cognito", subject: "mathematics", topic: "statistics", youtubeId: "B1HEzNTGeZ4" },

  // ═══════════════════════════════════════════
  // BIOLOGY — Cognito
  // ═══════════════════════════════════════════
  { id: "b1", title: "Cell Structure & Function", channel: "Cognito", subject: "biology", topic: "cellStructure", youtubeId: "URUJD5NEXC8" },
  { id: "b2", title: "Photosynthesis", channel: "Cognito", subject: "biology", topic: "plantNutrition", youtubeId: "ael4v-gmpGs" },
  { id: "b3", title: "The Heart & Circulatory System", channel: "Cognito", subject: "biology", topic: "humanTransport", youtubeId: "X9ZZ6tcxArI" },
  { id: "b4", title: "Enzymes", channel: "Cognito", subject: "biology", topic: "enzymes", youtubeId: "dQK5oMTiXB0" },
  { id: "b5", title: "Aerobic & Anaerobic Respiration", channel: "Cognito", subject: "biology", topic: "breathing", youtubeId: "xzDAZUZido0" },
  { id: "b6", title: "Diffusion, Osmosis & Active Transport", channel: "Cognito", subject: "biology", topic: "movement", youtubeId: "aubZU0iWtgI" },
  { id: "b7", title: "The Nervous System & Reflex Arc", channel: "Cognito", subject: "biology", topic: "coordination", youtubeId: "DKQLaqGmSco" },
  { id: "b8", title: "DNA & Inheritance", channel: "Cognito", subject: "biology", topic: "inheritance", youtubeId: "CBezq1fFUEA" },
  { id: "b9", title: "Mitosis & Meiosis", channel: "Cognito", subject: "biology", topic: "nuclearDivision", youtubeId: "f-ldPgEfAHI" },
  { id: "b10", title: "Food Chains & Ecosystems", channel: "Cognito", subject: "biology", topic: "ecology", youtubeId: "FScEqaGDCoE" },
  { id: "b11", title: "Digestive System", channel: "Cognito", subject: "biology", topic: "animalNutrition", youtubeId: "V-Q3VwSxkWg" },
  { id: "b12", title: "Excretion & The Kidney", channel: "Cognito", subject: "biology", topic: "excretion", youtubeId: "Uc1VLbTROaE" },
  { id: "b13", title: "Homeostasis – Blood Glucose & Temperature", channel: "Cognito", subject: "biology", topic: "homeostasis", youtubeId: "kLbxdEbJJBM" },
  { id: "b14", title: "Plant Transport – Xylem & Phloem", channel: "Cognito", subject: "biology", topic: "plantTransport", youtubeId: "Dh8kJSgFUuw" },
  { id: "b15", title: "Natural Selection & Evolution", channel: "Cognito", subject: "biology", topic: "inheritance", youtubeId: "7VM9YKxIhCw" },
  { id: "b16", title: "The Lungs & Gas Exchange", channel: "Cognito", subject: "biology", topic: "breathing", youtubeId: "Nn4ke02sW8Q" },
  { id: "b17", title: "DNA – Chromosomes & Genome", channel: "Cognito", subject: "biology", topic: "inheritance", youtubeId: "fy2F8yFxqOI" },
  { id: "b18", title: "Nutrition – Carbohydrates, Lipids & Proteins", channel: "Cognito", subject: "biology", topic: "animalNutrition", youtubeId: "YDDjkxz2_1k" },
  { id: "b19", title: "The Digestive System – Full Breakdown", channel: "Cognito", subject: "biology", topic: "animalNutrition", youtubeId: "eSGRpPcJGlA" },
  { id: "b20", title: "The Nervous System & Reflex Arcs Explained", channel: "Cognito", subject: "biology", topic: "coordination", youtubeId: "BnsZo4j1YvU" },
  { id: "b21", title: "Genetic Engineering & Cloning", channel: "Cognito", subject: "biology", topic: "inheritance", youtubeId: "cVlj4PxGj0I" },
  { id: "b22", title: "Transpiration & Stomata", channel: "Cognito", subject: "biology", topic: "plantTransport", youtubeId: "lF6m0BKE_T8" },
  { id: "b23", title: "The Eye – Structure & Function", channel: "Cognito", subject: "biology", topic: "coordination", youtubeId: "o3JwREgfA5k" },
  { id: "b24", title: "Water Cycle & Carbon Cycle", channel: "Cognito", subject: "biology", topic: "ecology", youtubeId: "2D7hZpIYlCA" },

  // BIOLOGY — IGCSE Study Buddy
  { id: "sb1", title: "Biological Molecules (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "enzymes", youtubeId: "zEwiJ0ALmoU" },
  { id: "sb2", title: "Enzymes (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "enzymes", youtubeId: "RFYJELyPogM" },
  { id: "sb3", title: "Human Nutrition Part 2 (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "animalNutrition", youtubeId: "LdvFR94uUKk" },
  { id: "sb4", title: "Cell Structure (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "cellStructure", youtubeId: "4LGMkeLpkwk" },
  { id: "sb5", title: "Movement In & Out of Cells (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "movement", youtubeId: "SG5GEFzDXHM" },
  { id: "sb6", title: "Photosynthesis (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "plantNutrition", youtubeId: "MkbcAFJKeYo" },
  { id: "sb7", title: "Transport in Plants (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "plantTransport", youtubeId: "d6MtPaXTsYs" },
  { id: "sb8", title: "Respiration (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "breathing", youtubeId: "VHST-qg15eg" },
  { id: "sb9", title: "Reproduction in Plants (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "reproduction", youtubeId: "y-VPd0QXkto" },
  { id: "sb10", title: "Ecology & Environment (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "ecology", youtubeId: "TjPeAwCv4Oc" },
  { id: "sb11", title: "The Nervous System (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "coordination", youtubeId: "ypLQMjXxsbE" },
  { id: "sb12", title: "Inheritance (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "inheritance", youtubeId: "xMC_wO4tHL8" },
  { id: "sb13", title: "Excretion (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "excretion", youtubeId: "sASV4HwFzIg" },
  { id: "sb14", title: "Classification (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "classification", youtubeId: "G1LUpSYVJ-U" },
  { id: "sb15", title: "Human Transport – Heart & Blood (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "humanTransport", youtubeId: "Pi-PwFfnMYo" },
  { id: "sb16", title: "Homeostasis (IGCSE Biology 0610)", channel: "IGCSE Study Buddy", subject: "biology", topic: "homeostasis", youtubeId: "GknJazVr_fQ" },
  { id: "sb17", title: "Nuclear Division – Mitosis & Meiosis (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "nuclearDivision", youtubeId: "Y1Mo4oDBpMg" },
  { id: "sb18", title: "Drugs & Their Effects (IGCSE Biology)", channel: "IGCSE Study Buddy", subject: "biology", topic: "drugs", youtubeId: "KpCiB5GlCPY" },

  // ═══════════════════════════════════════════
  // CHEMISTRY — Cognito
  // ═══════════════════════════════════════════
  { id: "c1", title: "Atomic Structure", channel: "Cognito", subject: "chemistry", topic: "atoms", youtubeId: "KNz8oRaBStg" },
  { id: "c2", title: "Balancing Chemical Equations", channel: "Cognito", subject: "chemistry", topic: "stoichiometry", youtubeId: "RnGu3xO2h74" },
  { id: "c3", title: "Bonding – Ionic, Covalent & Metallic", channel: "Cognito", subject: "chemistry", topic: "bonding", youtubeId: "BWAB-_F8NEM" },
  { id: "c4", title: "Rates of Reaction", channel: "Cognito", subject: "chemistry", topic: "rates", youtubeId: "pHmBl2qvjKg" },
  { id: "c5", title: "Elements, Isotopes & Relative Atomic Mass", channel: "Cognito", subject: "chemistry", topic: "atoms", youtubeId: "-FBk8cNvJds" },
  { id: "c6", title: "Bond Energies – Exothermic & Endothermic", channel: "Cognito", subject: "chemistry", topic: "energy", youtubeId: "CegXaqWMyr4" },
  { id: "c7", title: "Acids, Bases & pH Scale", channel: "Cognito", subject: "chemistry", topic: "acids", youtubeId: "QtBx1LfxjN8" },
  { id: "c8", title: "Electrolysis", channel: "Cognito", subject: "chemistry", topic: "electricity", youtubeId: "jDOUxuPlT0w" },
  { id: "c9", title: "The Periodic Table – Groups & Trends", channel: "Cognito", subject: "chemistry", topic: "periodic", youtubeId: "K1l4mTjVS_g" },
  { id: "c10", title: "Alkanes, Alkenes & Organic Chemistry", channel: "Cognito", subject: "chemistry", topic: "organic", youtubeId: "n1HiJEH3OKw" },
  { id: "c11", title: "Reactivity Series", channel: "Cognito", subject: "chemistry", topic: "metals", youtubeId: "hR0v3rsPnUc" },
  { id: "c12", title: "States of Matter & Particle Model", channel: "Cognito", subject: "chemistry", topic: "states", youtubeId: "B_eU7Ku1QiA" },
  { id: "c13", title: "Mole Calculations", channel: "Cognito", subject: "chemistry", topic: "stoichiometry", youtubeId: "FXfHTDCMvN0" },
  { id: "c14", title: "Reversible Reactions & Equilibrium", channel: "Cognito", subject: "chemistry", topic: "equilibria", youtubeId: "8bfz7SJEjiE" },
  { id: "c15", title: "Extraction of Metals", channel: "Cognito", subject: "chemistry", topic: "metals", youtubeId: "RnVhHBbsXlw" },
  { id: "c16", title: "Addition Reactions of Alkenes", channel: "Cognito", subject: "chemistry", topic: "organic", youtubeId: "83Is-rouV-U" },
  { id: "c17", title: "Evolution of the Atmosphere", channel: "Cognito", subject: "chemistry", topic: "atmosphere", youtubeId: "DnFcyhsSVGg" },
  { id: "c18", title: "Oxidation & Reduction (Redox)", channel: "Cognito", subject: "chemistry", topic: "metals", youtubeId: "lQ6FBA1HM3s" },
  { id: "c19", title: "Chromatography & Distillation", channel: "Cognito", subject: "chemistry", topic: "states", youtubeId: "nCfpBbEj1lI" },
  { id: "c20", title: "Neutralisation & Making Salts", channel: "Cognito", subject: "chemistry", topic: "acids", youtubeId: "HPmGcJGp1VU" },
  { id: "c21", title: "Polymers & Plastics", channel: "Cognito", subject: "chemistry", topic: "organic", youtubeId: "KGOR-_K6BI0" },
  { id: "c22", title: "Haber Process & Fertilisers", channel: "Cognito", subject: "chemistry", topic: "equilibria", youtubeId: "o1-6_dcSwIw" },

  // CHEMISTRY — IGCSE Study Buddy
  { id: "sc1", title: "States of Matter (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "states", youtubeId: "jHkEQJPyLzA" },
  { id: "sc2", title: "Atomic Structure (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "atoms", youtubeId: "YHvnC0x2W3E" },
  { id: "sc3", title: "Chemical Bonding (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "bonding", youtubeId: "g5R4T3ANIbc" },
  { id: "sc4", title: "Stoichiometry (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "stoichiometry", youtubeId: "h7zD5m-tpKI" },
  { id: "sc5", title: "Electrolysis (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "electricity", youtubeId: "MsHBF3iZqGQ" },
  { id: "sc6", title: "Energy Changes (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "energy", youtubeId: "WBIuFaG3gOY" },
  { id: "sc7", title: "Rates of Reaction (IGCSE Chemistry)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "rates", youtubeId: "3u29V2nn3fk" },
  { id: "sc8", title: "Acids, Bases & Salts (IGCSE Chemistry)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "acids", youtubeId: "DupXDD87oHc" },
  { id: "sc9", title: "Periodic Table (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "periodic", youtubeId: "bWmBpWbCNeg" },
  { id: "sc10", title: "Metals (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "metals", youtubeId: "8Cqh0voJeVU" },
  { id: "sc11", title: "Organic Chemistry (IGCSE Chemistry)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "organic", youtubeId: "XJ6Avx0EWCE" },
  { id: "sc12", title: "Air & Water (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "atmosphere", youtubeId: "TJNcQ-1C_fE" },
  { id: "sc13", title: "Equilibria (IGCSE Chemistry 0620)", channel: "IGCSE Study Buddy", subject: "chemistry", topic: "equilibria", youtubeId: "7Bx8mv7LNK4" },

  // ═══════════════════════════════════════════
  // PHYSICS — Cognito
  // ═══════════════════════════════════════════
  { id: "p1", title: "Forces & Motion", channel: "Cognito", subject: "physics", topic: "mechanics", youtubeId: "TqDx6aKp9po" },
  { id: "p2", title: "Electricity – Current, Voltage, Resistance", channel: "Cognito", subject: "physics", topic: "electricity", youtubeId: "MN2WrJtRiLA" },
  { id: "p3", title: "Waves – Transverse & Longitudinal", channel: "Cognito", subject: "physics", topic: "waves", youtubeId: "RFBwOEq0il4" },
  { id: "p4", title: "Energy Stores & Transfers", channel: "Cognito", subject: "physics", topic: "energy", youtubeId: "UUhIuF8rFL4" },
  { id: "p5", title: "Atomic Structure & Radiation", channel: "Cognito", subject: "physics", topic: "nuclear", youtubeId: "KwOHJbE4Tro" },
  { id: "p6", title: "Newton's Laws of Motion", channel: "Cognito", subject: "physics", topic: "mechanics", youtubeId: "Zz95_VvTxZM" },
  { id: "p7", title: "Specific Heat Capacity", channel: "Cognito", subject: "physics", topic: "thermal", youtubeId: "xj2VWLV0xCU" },
  { id: "p8", title: "Density", channel: "Cognito", subject: "physics", topic: "mechanics", youtubeId: "2PFatcBK6UE" },
  { id: "p9", title: "Electromagnetic Spectrum", channel: "Cognito", subject: "physics", topic: "waves", youtubeId: "7eutEBN1MwI" },
  { id: "p10", title: "Ohm's Law & Resistance", channel: "Cognito", subject: "physics", topic: "electricity", youtubeId: "kcGY5drOJms" },
  { id: "p11", title: "Momentum & Collisions", channel: "Cognito", subject: "physics", topic: "mechanics", youtubeId: "Fp0gOBuPzsY" },
  { id: "p12", title: "Pressure in Fluids", channel: "Cognito", subject: "physics", topic: "pressure", youtubeId: "fenAIwDqJGE" },
  { id: "p13", title: "Reflection & Refraction of Light", channel: "Cognito", subject: "physics", topic: "light", youtubeId: "LdSm_H0RYHU" },
  { id: "p14", title: "Half-Life & Radioactive Decay", channel: "Cognito", subject: "physics", topic: "nuclear", youtubeId: "IDkiLniTqBQ" },
  { id: "p15", title: "Transformers", channel: "Cognito", subject: "physics", topic: "electricity", youtubeId: "WDfHy6F1jPo" },
  { id: "p16", title: "Conservation of Momentum", channel: "Cognito", subject: "physics", topic: "mechanics", youtubeId: "mjeOuh0G-gw" },
  { id: "p17", title: "Contact & Non-Contact Forces", channel: "Cognito", subject: "physics", topic: "mechanics", youtubeId: "WCPTKRaScgE" },
  { id: "p18", title: "Newton's First & Second Laws", channel: "Cognito", subject: "physics", topic: "mechanics", youtubeId: "i5PtaCJJFjw" },
  { id: "p19", title: "Longitudinal & Transverse Waves – Calculations", channel: "Cognito", subject: "physics", topic: "waves", youtubeId: "1DFAy8MXkMA" },
  { id: "p20", title: "Series & Parallel Circuits", channel: "Cognito", subject: "physics", topic: "electricity", youtubeId: "VV6tZ3Aqfuc" },
  { id: "p21", title: "Work Done & Energy Transfers", channel: "Cognito", subject: "physics", topic: "energy", youtubeId: "GiJm-3PS8fI" },
  { id: "p22", title: "Static Electricity", channel: "Cognito", subject: "physics", topic: "electricity", youtubeId: "kS2K4o8V4kw" },
  { id: "p23", title: "Latent Heat", channel: "Cognito", subject: "physics", topic: "thermal", youtubeId: "RvMjidEIPUw" },
  { id: "p24", title: "Nuclear Fission & Fusion", channel: "Cognito", subject: "physics", topic: "nuclear", youtubeId: "8pVCkTwjLMc" },

  // PHYSICS — IGCSE Study Buddy
  { id: "sp1", title: "Measurements (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "measurement", youtubeId: "G_BCz43Kfyg" },
  { id: "sp2", title: "Motion & Forces (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "mechanics", youtubeId: "d0s6sRFpYJo" },
  { id: "sp3", title: "Energy, Work & Power (IGCSE Physics)", channel: "IGCSE Study Buddy", subject: "physics", topic: "energy", youtubeId: "yyb4_u8Tq2k" },
  { id: "sp4", title: "Thermal Physics (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "thermal", youtubeId: "8lf_CjwHslc" },
  { id: "sp5", title: "Waves (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "waves", youtubeId: "HlX51JEn1Lk" },
  { id: "sp6", title: "Light (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "light", youtubeId: "fmD0CuFpiPo" },
  { id: "sp7", title: "Electricity (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "electricity", youtubeId: "VF82e_fLJ80" },
  { id: "sp8", title: "Magnetism (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "electricity", youtubeId: "xoJ-TRXFwxI" },
  { id: "sp9", title: "Nuclear Physics (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "nuclear", youtubeId: "xqx9aNMzh50" },
  { id: "sp10", title: "Pressure (IGCSE Physics 0625)", channel: "IGCSE Study Buddy", subject: "physics", topic: "pressure", youtubeId: "5iNaeaSjFDo" },
  { id: "sp11", title: "Turning Effects of Forces (IGCSE Physics)", channel: "IGCSE Study Buddy", subject: "physics", topic: "mechanics", youtubeId: "sXd7sOpuZmM" },
  { id: "sp12", title: "Electromagnetic Induction (IGCSE Physics)", channel: "IGCSE Study Buddy", subject: "physics", topic: "electricity", youtubeId: "j3TpfuFpS8U" },

  // ═══════════════════════════════════════════
  // GEOGRAPHY — Cognito
  // ═══════════════════════════════════════════
  { id: "g1", title: "Plate Tectonics & Earthquakes", channel: "Cognito", subject: "geography", topic: "naturalEnvironment", youtubeId: "kwfNGatxUJI" },
  { id: "g2", title: "Weather & Climate", channel: "Cognito", subject: "geography", topic: "weather", youtubeId: "XDoYBIhD92M" },
  { id: "g3", title: "Rivers & Flooding", channel: "Cognito", subject: "geography", topic: "naturalEnvironment", youtubeId: "9jH0ynFJXS4" },
  { id: "g4", title: "Urbanisation", channel: "Cognito", subject: "geography", topic: "population", youtubeId: "LEo1mSYGGIQ" },
  { id: "g5", title: "Coastal Erosion & Landforms", channel: "Cognito", subject: "geography", topic: "naturalEnvironment", youtubeId: "ZA-jLJMVoxk" },
  { id: "g6", title: "Climate Change", channel: "Cognito", subject: "geography", topic: "environment", youtubeId: "G4H1N_yXBiA" },
  { id: "g7", title: "Volcanoes – Structure & Types", channel: "Cognito", subject: "geography", topic: "naturalEnvironment", youtubeId: "R_pDKyg5YKY" },
  { id: "g8", title: "Population Growth & Distribution", channel: "Cognito", subject: "geography", topic: "population", youtubeId: "E8dkWQVFAoA" },
  { id: "g9", title: "Deforestation & Its Effects", channel: "Cognito", subject: "geography", topic: "environment", youtubeId: "Ic-J6hcSKa8" },

  // ═══════════════════════════════════════════
  // HISTORY — Cognito
  // ═══════════════════════════════════════════
  { id: "h1", title: "World War 1 – Causes", channel: "Cognito", subject: "history", topic: "ww1", youtubeId: "Alj6w1UG3s4" },
  { id: "h2", title: "The Cold War Explained", channel: "Cognito", subject: "history", topic: "coldWar", youtubeId: "I79TpDe3t2g" },
  { id: "h3", title: "Treaty of Versailles", channel: "Cognito", subject: "history", topic: "versailles", youtubeId: "PIsHYDpHBis" },
  { id: "h4", title: "League of Nations", channel: "Cognito", subject: "history", topic: "league", youtubeId: "knW7Ht1BNoE" },
  { id: "h5", title: "Cuban Missile Crisis", channel: "Cognito", subject: "history", topic: "coldWar", youtubeId: "bwWW3sbk4EU" },
  { id: "h6", title: "Trench Warfare", channel: "Cognito", subject: "history", topic: "ww1", youtubeId: "8UFCa7HZOiU" },
  { id: "h7", title: "Berlin Blockade & Airlift", channel: "Cognito", subject: "history", topic: "coldWar", youtubeId: "gMtXSyVfs3Q" },
  { id: "h8", title: "Appeasement – Munich Agreement", channel: "Cognito", subject: "history", topic: "ww2Road", youtubeId: "KyhENxpBRKk" },
  { id: "h9", title: "Iron Curtain & Soviet Expansion", channel: "Cognito", subject: "history", topic: "coldWar", youtubeId: "pXkByH2bbJ4" },

  // ═══════════════════════════════════════════
  // ECONOMICS — Cognito
  // ═══════════════════════════════════════════
  { id: "e1", title: "Demand & Supply", channel: "Cognito", subject: "economics", topic: "allocation", youtubeId: "LwLh6ax0zTE" },
  { id: "e2", title: "Price Elasticity of Demand", channel: "Cognito", subject: "economics", topic: "allocation", youtubeId: "HHcblIxiAAk" },
  { id: "e3", title: "Market Failure", channel: "Cognito", subject: "economics", topic: "allocation", youtubeId: "u-LnxAq-wR0" },
  { id: "e4", title: "Inflation Explained", channel: "Cognito", subject: "economics", topic: "macroeconomic", youtubeId: "TtiFBGarDhk" },
  { id: "e5", title: "GDP & Economic Growth", channel: "Cognito", subject: "economics", topic: "macroeconomic", youtubeId: "dXxPBYxMijg" },
  { id: "e6", title: "Fiscal Policy", channel: "Cognito", subject: "economics", topic: "government", youtubeId: "3NeDFTOdKn4" },
  { id: "e7", title: "Unemployment – Types & Causes", channel: "Cognito", subject: "economics", topic: "macroeconomic", youtubeId: "nSUJxmCCDwc" },
  { id: "e8", title: "Opportunity Cost & Scarcity", channel: "Cognito", subject: "economics", topic: "allocation", youtubeId: "lSzlxYte_cQ" },

  // ═══════════════════════════════════════════
  // BUSINESS STUDIES — Cognito
  // ═══════════════════════════════════════════
  { id: "bs1", title: "Marketing Mix – 4 Ps", channel: "Cognito", subject: "businessStudies", topic: "marketing", youtubeId: "Mco_4TtriRw" },
  { id: "bs2", title: "Motivation Theories", channel: "Cognito", subject: "businessStudies", topic: "people", youtubeId: "3vPSR-ZzVsg" },
  { id: "bs3", title: "Sources of Finance", channel: "Cognito", subject: "businessStudies", topic: "finance", youtubeId: "Oi5K0FyB83M" },
  { id: "bs4", title: "Break-Even Analysis", channel: "Cognito", subject: "businessStudies", topic: "finance", youtubeId: "h3O3aNsaGcg" },
  { id: "bs5", title: "Organisational Structures", channel: "Cognito", subject: "businessStudies", topic: "people", youtubeId: "iNXMKjo3kSU" },
  { id: "bs6", title: "Cash Flow Forecasting", channel: "Cognito", subject: "businessStudies", topic: "finance", youtubeId: "Ot3wXcNIPiE" },
  { id: "bs7", title: "Market Research Methods", channel: "Cognito", subject: "businessStudies", topic: "marketing", youtubeId: "SuE5y3UDAcI" },
  { id: "bs8", title: "Product Life Cycle", channel: "Cognito", subject: "businessStudies", topic: "marketing", youtubeId: "J2-F1hQCuVw" },
];

// Derived helpers
export const allSubjects = [...new Set(educationalVideos.map((v) => v.subject))].sort();
export const allChannels: ("Cognito" | "IGCSE Study Buddy")[] = ["Cognito", "IGCSE Study Buddy"];
