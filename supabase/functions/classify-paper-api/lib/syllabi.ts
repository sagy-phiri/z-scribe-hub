// Built-in syllabus taxonomies.
// Add more presets by appending to SYLLABI.

import { accSyllabus, agriSyllabus, engSyllabus, geoSyllabus } from "./syllabi-extra.ts";

export type SyllabusPreset = {
  id: string;
  label: string;
  data: unknown;
};

const physicalScience0181 = {
  subject_code: "0181",
  subject_name: "Physical Science",
  qualification: "LGCSE",
  syllabus_years: "2020+",
  topics: [
    {
      code: "C1",
      title: "Chemistry: Atomic Structure and the Periodic Table (CPT)",
      subtopics: [
        { code: "CPT1", title: "Elements, compounds and mixtures", content_points: ["Differences between elements, compounds and mixtures", "Purity via paper chromatography and fixed points", "Interconversions of states of matter", "Melting/boiling of mixtures", "Temperature/time graphs and purity"] },
        { code: "CPT2", title: "Atomic structure", content_points: ["Relative charge/mass of proton, neutron, electron", "Proton and nucleon number, isotopes", "Electron shells for Z=1–20", "Arrangement in the Periodic Table", "Inertness of noble gases"] },
        { code: "CPT3", title: "The Periodic Table", content_points: ["Classification into Groups and Periods", "Metallic to non-metallic across a Period", "Group number vs outer electrons", "Metals vs non-metals from structure"] },
        { code: "CPT4", title: "Group properties", content_points: ["Trends in Group I metals and reactions with water", "Trends in Group VII and halide displacement", "Predicting properties from data"] },
        { code: "CPT5", title: "Transition elements", content_points: ["Physical/chemical properties of Cu and Fe", "Variable oxidation states and coloured compounds", "Transition metals as catalysts (Fe in Haber)"] },
        { code: "CPT6.1", title: "Ions and ionic bonds", content_points: ["Ion formation by electron transfer, valency", "Ionic bonds between metals and non-metals", "Deducing formulae; lattice properties"] },
        { code: "CPT6.2", title: "Metallic bonding", content_points: ["Lattice of positive ions in a sea of electrons", "Conductivity and malleability of metals"] },
        { code: "CPT6.3", title: "Molecules and covalent bonds", content_points: ["Single covalent bonds in H2, Cl2, H2O, CH4, HCl", "Dot-and-cross diagrams", "Bonding in N2, C2H4, CH3OH, CO2", "Ionic vs covalent property differences"] },
        { code: "CPT6.4", title: "Giant structures", content_points: ["Structures of graphite and diamond", "Structure–property relationships and uses"] },
        { code: "CPT7.1", title: "Properties of metals", content_points: ["General physical/chemical differences: metals vs non-metals"] },
        { code: "CPT7.2", title: "Reactivity series", content_points: ["Order of reactivity from reactions with water, O2, HCl, ions, oxides", "Design of reactivity experiments", "Unreactivity of aluminium (oxide layer)"] },
        { code: "CPT7.3", title: "Extraction of metals", content_points: ["Occurrence of Al, Cu, Fe, Au as ores", "Extraction of iron from haematite", "Conservation of resources"] },
        { code: "CPT7.4", title: "Uses of metals", content_points: ["Alloys: brass, bronze, mild/stainless steel", "Uses of Cu, Al, Zn", "Galvanising and sacrificial protection"] },
      ],
    },
    {
      code: "C2",
      title: "Chemistry: Chemical Reactions (CR)",
      subtopics: [
        { code: "CR1.1", title: "Physical and chemical change", content_points: ["Distinguishing and classifying changes"] },
        { code: "CR1.2", title: "Energy changes", content_points: ["Exothermic/endothermic; bond breaking/forming", "Photosynthesis as light-driven endothermic reaction", "Combustion energy measurements"] },
        { code: "CR1.3", title: "Speed of reaction", content_points: ["Effects of concentration, particle size, catalysts, temperature", "Collision theory", "Explosive combustion of powders/gases"] },
        { code: "CR1.4", title: "Redox", content_points: ["Oxidation/reduction by O/H transfer and by electron transfer", "Identifying redox reactions"] },
        { code: "CR2.1", title: "Acids and bases", content_points: ["Acids as H+ donors, alkalis as OH- donors", "Reactions with metals, bases, carbonates", "Indicators, pH scale, neutralisation applications", "Strong vs weak acids/alkalis"] },
        { code: "CR2.2", title: "Types of oxides", content_points: ["Acidic, basic, neutral, amphoteric oxides"] },
        { code: "CR2.3", title: "Preparation of salts", content_points: ["Soluble/insoluble salt preparation and purification", "Precipitation methods"] },
        { code: "CR2.4", title: "Identification of ions", content_points: ["Cation tests (NH4+, Cu2+, Fe2+, Fe3+, Zn2+, Al3+, Ca2+)", "Anion tests (CO3^2-, Cl-, NO3-, SO4^2-)"] },
        { code: "CR2.5", title: "Identification of gases", content_points: ["Tests for NH3, CO2, Cl2, H2, O2"] },
        { code: "CR2.6", title: "Lime and limestone", content_points: ["Manufacture of CaO from CaCO3", "Uses of lime and slaked lime"] },
        { code: "CR3", title: "Electricity and chemistry", content_points: ["Electrolysis terms and cell diagrams", "Electrode reactions as redox", "Electrolysis of CuCl2(aq), dilute H2SO4", "Electroplating; industrial electrolysis"] },
        { code: "CS", title: "Stoichiometry and mole concept", content_points: ["Ar, Mr/RFM, the mole, Avogadro's constant", "Percentage composition; reacting masses/volumes", "Concentrations in g/dm3 and mol/dm3", "Limiting reactants"] },
      ],
    },
    {
      code: "C3",
      title: "Chemistry: Air, Water and the Environment (CAW)",
      subtopics: [
        { code: "CAW1", title: "Water", content_points: ["Tests for water", "Hard vs soft water; temporary vs permanent hardness", "Softening by distillation and ion exchange", "Water pollutants; large-scale purification"] },
        { code: "CAW2", title: "Air", content_points: ["Composition of air; % oxygen determination", "Fractional distillation of liquid air", "Air pollutants and catalytic converters", "Uses of He, Ne, Ar"] },
        { code: "CAW3", title: "Oxygen", content_points: ["Uses of oxygen", "Rust prevention and sacrificial protection"] },
        { code: "CAW4", title: "Nitrogen", content_points: ["Haber process and its conditions", "Ammonia for fertilisers"] },
        { code: "CAW5", title: "Carbon dioxide", content_points: ["CO2 from complete combustion and respiration"] },
      ],
    },
    {
      code: "C4",
      title: "Chemistry: Organic Chemistry (CO)",
      subtopics: [
        { code: "CO1", title: "Homologous series", content_points: ["Concept of homologous series", "Nomenclature for alkanes, alkenes, alcohols (C1–C4)"] },
        { code: "CO2", title: "Alkanes", content_points: ["Structures of methane, ethane; higher alkanes", "General unreactivity; combustion", "Substitution of methane with chlorine"] },
        { code: "CO3", title: "Fuels", content_points: ["Fossil fuels and CO2", "Fractional distillation of petroleum", "Uses of fractions"] },
        { code: "CO4", title: "Alkenes", content_points: ["Ethene, propene structures", "Cracking of alkanes", "Addition reactions and polymerisation", "Bromine/KMnO4 tests for unsaturation"] },
        { code: "CO5", title: "Alcohols", content_points: ["Ethanol structure and combustion", "Oxidation to ethanoic acid", "Fermentation and catalytic hydration of ethene"] },
        { code: "CO6", title: "Carboxylic acids", content_points: ["Ethanoic acid", "Esterification with ethanol; esters in flavours/perfumes"] },
        { code: "CO7", title: "Macromolecules", content_points: ["Polymers from monomers", "Poly(ethene), poly(propene)", "Synthetic vs natural macromolecules", "Environmental impact"] },
      ],
    },
    {
      code: "P1",
      title: "Physics: General Physics",
      subtopics: [
        { code: "P1.1", title: "Length and time", content_points: ["Rules, callipers, micrometers; volume by cylinder", "Timing; period of a pendulum"] },
        { code: "P1.2", title: "Speed, velocity and acceleration", content_points: ["Speed = distance/time; scalars vs vectors", "Velocity, distance–time and speed–time graphs", "Equations of motion; area under speed–time"] },
        { code: "P1.3", title: "Mass and weight", content_points: ["Mass vs weight; W = mg", "Gravitational field strength"] },
        { code: "P1.4", title: "Density", content_points: ["Density of liquids and regular/irregular solids"] },
        { code: "P1.5(a)", title: "Effects of force", content_points: ["Force changes shape and motion", "Hooke's Law; extension–load graphs", "F = ma; terminal velocity"] },
        { code: "P1.5(b)", title: "Centre of mass", content_points: ["Determining centre of mass of a lamina", "Stability"] },
        { code: "P1.5(c)", title: "Turning effect", content_points: ["Moments; principle of moments"] },
        { code: "P1.6(a)", title: "Energy", content_points: ["Forms and conservation of energy", "KE = 1/2 mv^2, PE = mgh"] },
        { code: "P1.6(b)", title: "Energy sources", content_points: ["Renewable vs non-renewable", "Sun as primary source", "Efficiency = useful/input × 100%"] },
        { code: "P1.6(c)", title: "Work", content_points: ["W = F d = ΔE"] },
        { code: "P1.6(d)", title: "Power", content_points: ["P = W/t = E/t"] },
      ],
    },
    {
      code: "P2",
      title: "Physics: Thermal Physics",
      subtopics: [
        { code: "P2.1(a)", title: "Particulate nature of matter", content_points: ["States and changes of state via kinetic theory"] },
        { code: "P2.1(b)", title: "Thermal expansion", content_points: ["Expansion of solids, liquids, gases", "Everyday applications"] },
        { code: "P2.1(c)", title: "Temperature measurement", content_points: ["Liquid-in-glass thermometer; °C and K", "Sensitivity, range; thermocouple"] },
        { code: "P2.1(d)", title: "Thermal capacity", content_points: ["Specific heat capacity; Q = mcΔT", "Latent heat of fusion and vaporisation"] },
        { code: "P2.2(a)", title: "Conduction", content_points: ["Conductors vs insulators", "Conduction in solids and metals (electrons)"] },
        { code: "P2.2(b)", title: "Convection", content_points: ["Convection in fluids from density changes"] },
        { code: "P2.2(c)", title: "Radiation", content_points: ["IR radiation; good/bad emitters/absorbers"] },
        { code: "P2.2(d)", title: "Applications", content_points: ["Everyday consequences of the three modes"] },
      ],
    },
    {
      code: "P3",
      title: "Physics: Waves",
      subtopics: [
        { code: "P3.1", title: "General wave properties", content_points: ["Wave motion transfers energy, not matter", "Transverse vs longitudinal", "v = fλ; reflection and refraction of water waves"] },
        { code: "P3.2(a)", title: "Reflection of light", content_points: ["Image in a plane mirror", "Law of reflection; ray diagrams"] },
        { code: "P3.2(b)", title: "Refraction of light", content_points: ["Refraction through parallel-sided blocks", "n = sin i / sin r; dispersion by prism"] },
        { code: "P3.2(c)", title: "Thin converging lens", content_points: ["Focal point/length", "Real and virtual images", "Magnifying glass; 1/f = 1/u + 1/v"] },
        { code: "P3.2(d)", title: "Electromagnetic spectrum", content_points: ["Components and properties of EM spectrum", "Uses in comms, medicine, security", "Safety issues"] },
        { code: "P3.3", title: "Sound", content_points: ["Longitudinal sound waves; medium required", "Loudness, pitch, ultrasound", "Speed of sound; medical/industrial ultrasound"] },
      ],
    },
    {
      code: "P4",
      title: "Physics: Electricity and Magnetism",
      subtopics: [
        { code: "P4.1", title: "Magnetism", content_points: ["Magnet properties; magnetisation/demagnetisation", "Ferromagnetic materials; field lines", "Permanent magnets vs electromagnets"] },
        { code: "P4.2", title: "Electrostatics", content_points: ["Charging by friction; conductors vs insulators", "Applications including lightning"] },
        { code: "P4.3(a)", title: "Current", content_points: ["Circuit symbols; I = Q/t; ammeters"] },
        { code: "P4.3(b)", title: "e.m.f.", content_points: ["Definition of e.m.f. in volts"] },
        { code: "P4.3(c)", title: "Potential difference", content_points: ["p.d. measurement with voltmeter; relation to e.m.f."] },
        { code: "P4.3(d)", title: "Resistance", content_points: ["V = IR; ohmic and non-ohmic V–I graphs", "R = ρl/A"] },
        { code: "P4.4", title: "Electric circuits", content_points: ["Series and parallel rules for I, V, R", "Combining resistors"] },
        { code: "P4.5(a)", title: "Uses of electricity", content_points: ["P = IV; E = IVt", "Cost of electricity (kWh)"] },
        { code: "P4.5(b)", title: "Safety", content_points: ["Fuses, earthing, live/neutral, circuit breakers"] },
        { code: "P4.6(a)", title: "Electromagnetic induction", content_points: ["Induced e.m.f.; factors affecting magnitude", "Lenz's law"] },
        { code: "P4.6(b)", title: "a.c. generator", content_points: ["a.c. vs d.c.; slip-ring generator; V–t graph"] },
        { code: "P4.6(c)", title: "d.c. motor", content_points: ["Turning effect on a current-carrying coil"] },
        { code: "P4.6(d)", title: "Transformer", content_points: ["Iron-cored transformer principle", "Vp/Vs = Np/Ns; Vp Ip = Vs Is", "High-voltage transmission losses"] },
      ],
    },
    {
      code: "P5",
      title: "Physics: Atomic Physics and Radioactivity",
      subtopics: [
        { code: "P5.1", title: "Detection of radioactivity", content_points: ["Background radiation sources", "Detectors; α, β, γ"] },
        { code: "P5.2", title: "Characteristics of emissions", content_points: ["Nature, ionising and penetrating abilities", "Deflection in E and B fields"] },
        { code: "P5.3", title: "Radioactive decay and half-life", content_points: ["Decay equations; random nature", "Half-life calculations from tables/curves"] },
        { code: "P5.4", title: "Nuclear energy", content_points: ["Fission and fusion; E = mc^2"] },
        { code: "P5.5", title: "Safety precautions", content_points: ["Safe handling of radioactive materials"] },
      ],
    },
  ],
};

const biology0180 = {
  subject_code: "0180",
  subject_name: "Biology",
  qualification: "LGCSE",
  syllabus_years: "2020+",
  topics: [
    {
      code: "B1",
      title: "Classification and diversity of living organisms",
      subtopics: [
        { code: "B1.1", title: "Characteristics and classification", content_points: ["Characteristics of living organisms", "Binomial system of naming (genus, species)", "Main features of vertebrates: bony fish, amphibians, reptiles, birds, mammals", "Features of annelids, nematodes, molluscs, viruses, bacteria, fungi", "Use of simple dichotomous keys"] },
      ],
    },
    {
      code: "B2",
      title: "Cell structure and organisation",
      subtopics: [
        { code: "B2.1", title: "Cells, tissues, organs", content_points: ["Microscopy of plant and animal cells (iodine / methylene blue staining)", "Diagrams of plant and animal cells", "Identify cell membrane, nucleus, cytoplasm, cell wall, vacuole, chloroplasts", "Cell function vs structure (cilia, root hair, xylem, muscle, red blood cells)", "Definitions of tissue, organ, organ system", "Calculating magnification and specimen size"] },
      ],
    },
    {
      code: "B3",
      title: "Movement in and out of cells",
      subtopics: [
        { code: "B3.1", title: "Diffusion", content_points: ["Definition of diffusion", "Examples in living organisms"] },
        { code: "B3.2", title: "Osmosis", content_points: ["Definition (water potential, partially permeable membrane)", "Water potential gradient and water uptake by plants", "Investigating osmosis in plant/animal tissue"] },
        { code: "B3.3", title: "Active transport", content_points: ["Definition (against gradient, uses energy)", "Examples: ion uptake by root hairs, glucose uptake by villi"] },
      ],
    },
    {
      code: "B4",
      title: "Enzymes",
      subtopics: [
        { code: "B4.1", title: "Enzyme action", content_points: ["Definition of catalyst and enzyme", "Effect of temperature and pH on enzyme activity", "Lock-and-key hypothesis"] },
        { code: "B4.2", title: "Uses of enzymes", content_points: ["Role in seed germination", "Uses in biological washing powders and food industry (pectinase)", "Microorganisms and fermenters for penicillin and enzymes", "Role of Penicillium"] },
      ],
    },
    {
      code: "B5",
      title: "Animal nutrition",
      subtopics: [
        { code: "B5.1", title: "Nutrients and diet", content_points: ["Definition of nutrition", "Elements in carbohydrates, fats, proteins", "Food tests: starch, reducing sugars, protein, fats", "Sources and importance of nutrients, vitamins C and D, calcium, iron, fibre, water", "Deficiency diseases: scurvy, rickets, anaemia", "Microorganisms in food (yoghurt, SCP), food additives", "Balanced diet; malnutrition (starvation, CHD, constipation, obesity)"] },
        { code: "B5.2", title: "Alimentary canal and digestion", content_points: ["Ingestion and egestion definitions", "Regions of alimentary canal and associated organs", "Definition of digestion", "Teeth: types, structure, dental care, fluoride", "Chewing, peristalsis (longitudinal/circular muscles)", "Role of bile", "Amylase, protease, lipase (sites, substrates, products)"] },
        { code: "B5.3", title: "Absorption and assimilation", content_points: ["Definition of absorption", "Small intestine and villus structure (capillaries, lacteals)", "Water absorption in small intestine and colon", "Hepatic portal vein role", "Definition of assimilation", "Role of liver (glucose→glycogen, amino acids→proteins, deamination)", "Fat as energy storage"] },
      ],
    },
    {
      code: "B6",
      title: "Plant nutrition",
      subtopics: [
        { code: "B6.1", title: "Photosynthesis", content_points: ["Definition and word/symbol equation", "Investigating necessity of chlorophyll, light, CO2", "Chlorophyll traps light energy", "Effect of light intensity, CO2, temperature on rate", "Limiting factors", "Glasshouse CO2 enrichment"] },
        { code: "B6.2", title: "Leaf structure and mineral nutrition", content_points: ["Cuticle, cellular and tissue structure of a dicot leaf", "Chloroplasts, stomata, mesophyll, vascular bundles", "Nitrate ions for protein synthesis; magnesium for chlorophyll", "Deficiency effects"] },
      ],
    },
    {
      code: "B7",
      title: "Transport in plants",
      subtopics: [
        { code: "B7.1", title: "Xylem and phloem", content_points: ["Functions of xylem and phloem", "Positions in roots, stems, leaves", "Pathway of water (root hair → cortex → xylem → mesophyll)"] },
        { code: "B7.2", title: "Transpiration", content_points: ["Definition of transpiration", "Transpiration pull and capillarity", "Effect of temperature, humidity, light intensity", "Wilting", "Adaptations to environments"] },
        { code: "B7.3", title: "Translocation", content_points: ["Definition (sucrose, amino acids in phloem)", "Systemic pesticides", "Sources vs sinks"] },
      ],
    },
    {
      code: "B8",
      title: "Transport in humans",
      subtopics: [
        { code: "B8.1", title: "Circulatory system and heart", content_points: ["Circulatory system: tubes, pump, valves", "Double circulation", "Heart structure and function; valves", "Effect of exercise on pulse", "Coronary heart disease"] },
        { code: "B8.2", title: "Blood vessels", content_points: ["Main vessels to/from heart, lungs, liver, kidney", "Structure and function of arteries, veins, capillaries", "Capillary–tissue fluid exchange"] },
        { code: "B8.3", title: "Blood and lymph", content_points: ["Identification of red/white blood cells", "Components of blood", "Functions of RBC, WBC, platelets, plasma", "Immune system and tissue rejection", "Lymphatic system", "Clotting (fibrinogen → fibrin)"] },
      ],
    },
    {
      code: "B9",
      title: "Breathing, gas exchange and respiration",
      subtopics: [
        { code: "B9.1", title: "Breathing and gas exchange", content_points: ["Larynx, trachea, bronchi, bronchioles, alveoli", "Ribs, intercostal muscles, diaphragm in ventilation", "Inspired vs expired air; lime water test", "Features of gas exchange surfaces", "Mucus and cilia", "Effects of activity on breathing"] },
        { code: "B9.2", title: "Respiration", content_points: ["Definition of respiration; uses of energy in body", "Aerobic respiration definition and equation", "Anaerobic respiration in muscles and yeast; equations", "Lactic acid and oxygen debt", "Yeast in brewing and baking", "Comparison of aerobic and anaerobic"] },
      ],
    },
    {
      code: "B10",
      title: "Excretion in humans",
      subtopics: [
        { code: "B10.1", title: "Kidney and excretion", content_points: ["Definition of excretion", "Kidney function (urea, water, glucose, salts)", "Ureters, bladder, urethra positions", "Urea formation in liver; breakdown of alcohol, drugs, hormones", "Kidney structure (cortex, medulla, ureter)", "Renal capsule filtration; tubule reabsorption", "Dialysis and kidney transplants"] },
      ],
    },
    {
      code: "B11",
      title: "Coordination and response",
      subtopics: [
        { code: "B11.1", title: "Nervous system", content_points: ["CNS and peripheral NS", "Cerebellum, pituitary, hypothalamus, medulla, spinal cord, nerves", "Motor, relay, sensory neurones", "Reflex arcs; effectors", "Antagonistic muscles (biceps/triceps)"] },
        { code: "B11.2", title: "Sense organs", content_points: ["Sense organs and stimuli", "Eye structure and function (accommodation, pupil reflex)", "Voluntary vs involuntary actions"] },
        { code: "B11.3", title: "Hormones and plant responses", content_points: ["Definition of hormone", "Adrenaline effects", "Nervous vs hormonal control", "Geotropism and phototropism", "Auxins and weedkillers"] },
      ],
    },
    {
      code: "B12",
      title: "Homeostasis",
      subtopics: [
        { code: "B12.1", title: "Homeostatic mechanisms", content_points: ["Definition of homeostasis", "Skin and temperature regulation", "Negative feedback", "Blood glucose control (liver, insulin, glucagon)", "Diabetes mellitus", "ADH and osmoregulation"] },
      ],
    },
    {
      code: "B13",
      title: "The use and abuse of drugs",
      subtopics: [
        { code: "B13.1", title: "Drugs", content_points: ["Definition of a drug", "Antibiotics; correct use and resistance; why not effective on viruses", "Effects of dagga and cocaine", "Effects of alcohol misuse", "Tobacco smoke components on gas exchange", "Effects of heroin abuse"] },
      ],
    },
    {
      code: "B14",
      title: "Nuclear division",
      subtopics: [
        { code: "B14.1", title: "Mitosis and meiosis", content_points: ["Chromosome, gene, allele, homologous, haploid, diploid definitions", "Mitosis definition and roles", "Meiosis definition; gametes; genetic variation"] },
      ],
    },
    {
      code: "B15",
      title: "Reproduction in plants and animals",
      subtopics: [
        { code: "B15.1", title: "Reproduction types", content_points: ["Sexual reproduction definition; advantages/disadvantages", "Asexual reproduction (bacteria, fungi, potato tubers); commercial applications"] },
        { code: "B15.2", title: "Flowering plants", content_points: ["Structure of insect- and wind-pollinated flowers", "Functions of sepals, petals, anthers, stigmas, ovaries", "Pollen grain differences", "Pollination (self vs cross); agents", "Pollen tube growth and fertilisation", "Seed and fruit structure and dispersal"] },
        { code: "B15.3", title: "Human reproduction", content_points: ["Male and female reproductive systems", "Testosterone, oestrogen, progesterone in secondary sexual characteristics", "Menstrual cycle; FSH, LH, oestrogen, progesterone", "Fertilisation and early development", "Placenta, amniotic fluid/sac, umbilical cord", "Ante-natal care; labour; breast vs bottle feeding", "Methods of birth control", "Fertility drugs and artificial insemination", "Syphilis; HIV/AIDS transmission and prevention"] },
      ],
    },
    {
      code: "B16",
      title: "Growth and development",
      subtopics: [
        { code: "B16.1", title: "Growth", content_points: ["Definitions of growth and development", "Germination conditions (water, oxygen, temperature)"] },
      ],
    },
    {
      code: "B17",
      title: "Inheritance",
      subtopics: [
        { code: "B17.1", title: "Genetics and inheritance", content_points: ["Definition of inheritance; sex inheritance (XX, XY)", "Genotype, phenotype, homozygous, heterozygous, dominant, recessive", "Monohybrid crosses (1:1 and 3:1)", "Codominance and ABO blood groups", "Continuous vs discontinuous variation", "Mutation; Down's syndrome; effect of radiation/chemicals", "Sickle cell anaemia and malaria"] },
        { code: "B17.2", title: "Selection and genetic engineering", content_points: ["Artificial selection", "Natural selection and evolution; antibiotic resistance", "Genetic engineering; human insulin from bacteria"] },
      ],
    },
    {
      code: "B18",
      title: "Organisms and environment",
      subtopics: [
        { code: "B18.1", title: "Energy flow and cycles", content_points: ["Sun as energy input; non-cyclical energy flow", "Food chain, food web, producer, consumer, herbivore, carnivore, decomposer, ecosystem, trophic level", "Energy losses between trophic levels", "Pyramids of biomass and numbers", "Carbon cycle", "Nitrogen cycle"] },
        { code: "B18.2", title: "Populations and human impact", content_points: ["Population definition; growth factors", "Sigmoid growth curve phases", "Human population growth", "Deforestation effects", "Overuse of fertilisers; eutrophication", "Pollution (plastics, sewage, acid rain)"] },
      ],
    },
  ],
};

const mathematics0178 = {
  subject_code: "0178",
  subject_name: "Mathematics",
  qualification: "LGCSE",
  syllabus_years: "2020+",
  topics: [
    {
      code: "M1",
      title: "Number",
      subtopics: [
        { code: "M1.1", title: "Types of number", content_points: ["Natural numbers, integers, primes, squares, cubes", "Common factors and multiples", "Rational, irrational and real numbers"] },
        { code: "M1.2", title: "Sets and set notation", content_points: ["Set language and Venn diagrams", "Union, intersection, complement, subsets"] },
        { code: "M1.3", title: "Ordering", content_points: ["Order quantities by magnitude", "Symbols =, ≠, >, <, ≤, ≥"] },
        { code: "M1.4", title: "Standard form and estimation", content_points: ["Standard (scientific) form", "Rounding, decimal places, significant figures", "Estimation and approximation"] },
      ],
    },
    {
      code: "M2",
      title: "Basic operations and arithmetic",
      subtopics: [
        { code: "M2.1", title: "Four operations", content_points: ["+, −, ×, ÷ with integers, decimals, fractions", "Order of operations"] },
        { code: "M2.2", title: "Fractions, decimals and percentages", content_points: ["Convert between fractions, decimals, percentages", "Percentage of a quantity; percentage increase/decrease"] },
        { code: "M2.3", title: "Ratio, proportion, rate", content_points: ["Divide in a given ratio", "Direct and inverse proportion", "Average speed, density, other rates"] },
        { code: "M2.4", title: "Money and finance", content_points: ["Simple and compound interest", "Profit and loss, discount, currency conversion"] },
      ],
    },
    {
      code: "M3",
      title: "Algebra",
      subtopics: [
        { code: "M3.1", title: "Algebraic manipulation", content_points: ["Substitution into formulae", "Expanding brackets, factorising", "Simplifying algebraic fractions", "Rearranging formulae"] },
        { code: "M3.2", title: "Indices", content_points: ["Positive, negative and fractional indices", "Laws of indices"] },
        { code: "M3.3", title: "Equations and inequalities", content_points: ["Linear equations in one variable", "Simultaneous linear equations", "Quadratic equations (factorising, formula)", "Linear inequalities"] },
        { code: "M3.4", title: "Sequences", content_points: ["Continue and describe sequences", "nth term of linear (and simple quadratic) sequences"] },
        { code: "M3.5", title: "Functions", content_points: ["Function notation f(x)", "Inverse and composite functions"] },
      ],
    },
    {
      code: "M4",
      title: "Geometry",
      subtopics: [
        { code: "M4.1", title: "Geometrical terms and constructions", content_points: ["Points, lines, angles, polygons", "Construct triangles and perpendicular bisectors using ruler and compasses"] },
        { code: "M4.2", title: "Angle properties", content_points: ["Angles on a line, at a point, parallel lines", "Angles in triangles and polygons", "Circle theorems (angle at centre, same segment, cyclic quadrilaterals, tangents, alternate segment, intersecting chords)"] },
        { code: "M4.3", title: "Similarity and congruence", content_points: ["Similar triangles and figures", "Areas and volumes of similar shapes", "Congruence conditions"] },
        { code: "M4.4", title: "Symmetry", content_points: ["Line and rotational symmetry in 2D", "Symmetry in circles"] },
      ],
    },
    {
      code: "M5",
      title: "Mensuration",
      subtopics: [
        { code: "M5.1", title: "Perimeter and area", content_points: ["Perimeter and area of rectangle, triangle, parallelogram, trapezium", "Circumference and area of circle; arc length and sector area"] },
        { code: "M5.2", title: "Volume and surface area", content_points: ["Volume and surface area of prisms, cylinders, spheres, pyramids, cones"] },
      ],
    },
    {
      code: "M6",
      title: "Trigonometry and Pythagoras",
      subtopics: [
        { code: "M6.1", title: "Right-angled triangles", content_points: ["Pythagoras' theorem", "Sine, cosine, tangent for acute angles"] },
        { code: "M6.2", title: "Non-right-angled triangles", content_points: ["Sine and cosine rules", "Area = ½ ab sin C"] },
        { code: "M6.3", title: "Bearings and 3D", content_points: ["Three-figure bearings", "Angles of elevation and depression", "Trigonometry in 3D problems"] },
      ],
    },
    {
      code: "M7",
      title: "Coordinate geometry and graphs",
      subtopics: [
        { code: "M7.1", title: "Coordinates and straight lines", content_points: ["Plot points, midpoint, length of segment", "Gradient and equation of straight line (y = mx + c)", "Parallel and perpendicular lines"] },
        { code: "M7.2", title: "Graphs of functions", content_points: ["Draw and interpret graphs of linear, quadratic, cubic, reciprocal and exponential functions", "Solve equations graphically"] },
        { code: "M7.3", title: "Graphs in practical situations", content_points: ["Conversion and travel graphs", "Distance–time and speed–time graphs", "Rate of change; area under speed–time graph"] },
      ],
    },
    {
      code: "M8",
      title: "Transformations and vectors",
      subtopics: [
        { code: "M8.1", title: "Transformations", content_points: ["Reflection, rotation, translation, enlargement", "Combined and inverse transformations"] },
        { code: "M8.2", title: "Vectors", content_points: ["Vector notation and addition", "Magnitude of a vector", "Position vectors and geometric applications"] },
      ],
    },
    {
      code: "M9",
      title: "Matrices",
      subtopics: [
        { code: "M9.1", title: "Matrices", content_points: ["Addition, subtraction and multiplication of matrices", "Determinant and inverse of a 2×2 matrix"] },
      ],
    },
    {
      code: "M10",
      title: "Statistics",
      subtopics: [
        { code: "M10.1", title: "Data collection and display", content_points: ["Frequency tables, bar charts, pictograms, pie charts", "Histograms with equal and unequal class widths", "Scatter diagrams and correlation"] },
        { code: "M10.2", title: "Averages and measures of spread", content_points: ["Mean, median, mode, range", "Averages from frequency tables and grouped data", "Cumulative frequency and quartiles"] },
      ],
    },
    {
      code: "M11",
      title: "Probability",
      subtopics: [
        { code: "M11.1", title: "Probability", content_points: ["Probability scale; single events", "Combined events (possibility diagrams, tree diagrams)", "Mutually exclusive and independent events"] },
      ],
    },
  ],
};

export const SYLLABI: SyllabusPreset[] = [
  {
    id: "lgcse-biology-0180",
    label: "LGCSE Biology (0180)",
    data: biology0180,
  },
  {
    id: "lgcse-physical-science-0181",
    label: "LGCSE Physical Science (0181)",
    data: physicalScience0181,
  },
  {
    id: "lgcse-mathematics-0178",
    label: "LGCSE Mathematics (0178)",
    data: mathematics0178,
  },
  {
    id: "lgcse-agriculture-0179",
    label: "LGCSE Agriculture (0179)",
    data: agriSyllabus,
  },
  {
    id: "lgcse-geography-0183",
    label: "LGCSE Geography (0183)",
    data: geoSyllabus,
  },
  {
    id: "lgcse-accounting-0187",
    label: "LGCSE Accounting (0187)",
    data: accSyllabus,
  },
  {
    id: "lgcse-english-language-0175",
    label: "LGCSE English Language (0175)",
    data: engSyllabus,
  },
];
