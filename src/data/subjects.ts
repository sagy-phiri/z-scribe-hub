export interface Subtopic {
  id: string;
  name: string;
}

export interface Topic {
  id: string;
  name: string;
  subtopics: string[];
}

export interface Subject {
  name: string;
  icon: string;
  code: string;
  topics: Topic[];
}

export const subjects: Record<string, Subject> = {
  mathematics: {
    name: "Mathematics",
    icon: "📐",
    code: "0178",
    topics: [
      { id: "number", name: "Number", subtopics: ["Types of Number", "Squares & Cubes", "Directed Numbers", "Fractions, Decimals & Percentages", "Ordering", "Standard Form", "Ratio & Proportion", "Estimation & Limits of Accuracy"] },
      { id: "algebra", name: "Algebra & Graphs", subtopics: ["Algebraic Expressions", "Equations", "Inequalities", "Sequences", "Simultaneous Equations", "Quadratic Equations", "Proportion", "Graphs of Functions", "Differentiation"] },
      { id: "geometry", name: "Geometry", subtopics: ["Angles", "Properties of Shapes", "Symmetry", "Similarity & Congruence", "Constructions & Loci", "Circle Theorems", "Trigonometry", "Mensuration"] },
      { id: "coordinate", name: "Coordinate Geometry", subtopics: ["Straight Line Graphs", "Gradient & Intercept", "Equations of Lines", "Parallel & Perpendicular Lines"] },
      { id: "vectors", name: "Vectors & Transformations", subtopics: ["Vectors", "Column Vectors", "Translations", "Reflections", "Rotations", "Enlargements", "Combined Transformations", "Matrices"] },
      { id: "statistics", name: "Statistics & Probability", subtopics: ["Data Collection", "Averages & Measures of Spread", "Cumulative Frequency", "Histograms", "Probability", "Tree Diagrams", "Venn Diagrams"] },
      { id: "sets", name: "Sets", subtopics: ["Set Notation", "Venn Diagrams", "Union & Intersection", "Complement", "Subsets", "Problem Solving with Sets"] },
    ],
  },
  biology: {
    name: "Biology",
    icon: "🧬",
    code: "0180",
    topics: [
      { id: "classification", name: "Classification & Diversity", subtopics: ["Characteristics of Living Organisms", "Binomial Naming System", "Vertebrate Classification", "Invertebrate Classification", "Dichotomous Keys"] },
      { id: "cellStructure", name: "Cell Structure & Organisation", subtopics: ["Animal & Plant Cells", "Cell Diagrams", "Cell Membrane, Nucleus & Cytoplasm", "Cell Wall, Chloroplasts & Vacuole", "Specialised Cells", "Tissues, Organs & Organ Systems", "Magnification Calculations"] },
      { id: "movement", name: "Movement In & Out of Cells", subtopics: ["Diffusion", "Osmosis", "Active Transport", "Water Potential"] },
      { id: "enzymes", name: "Enzymes", subtopics: ["Catalysts & Biological Catalysts", "Lock & Key Hypothesis", "Effect of Temperature on Enzymes", "Effect of pH on Enzymes", "Uses of Enzymes"] },
      { id: "animalNutrition", name: "Animal Nutrition", subtopics: ["Balanced Diet", "Food Tests", "Alimentary Canal", "Digestion", "Teeth Structure & Function", "Peristalsis", "Absorption & Villi", "Assimilation", "Malnutrition"] },
      { id: "plantNutrition", name: "Plant Nutrition", subtopics: ["Photosynthesis Equation", "Chlorophyll & Light Energy", "Limiting Factors", "Leaf Structure", "Mineral Ion Deficiency"] },
      { id: "plantTransport", name: "Transport in Plants", subtopics: ["Xylem & Phloem", "Water Uptake Pathway", "Transpiration", "Factors Affecting Transpiration", "Wilting", "Translocation"] },
      { id: "humanTransport", name: "Transport in Humans", subtopics: ["Double Circulation", "Heart Structure & Function", "Blood Vessels", "Blood Components", "Immune System", "Lymphatic System", "Blood Clotting", "Coronary Heart Disease"] },
      { id: "breathing", name: "Breathing, Gas Exchange & Respiration", subtopics: ["Respiratory System Structure", "Ventilation Mechanism", "Gas Exchange in Alveoli", "Aerobic Respiration", "Anaerobic Respiration", "Effect of Exercise", "Comparing Aerobic & Anaerobic"] },
      { id: "excretion", name: "Excretion in Humans", subtopics: ["Excretory Products", "Kidney Structure", "Kidney Tubule Function", "Dialysis", "Kidney Transplants"] },
      { id: "coordination", name: "Coordination & Response", subtopics: ["Nervous System", "Sensory, Relay & Motor Neurones", "Reflex Arc", "Eye Structure & Function", "Hormones", "Adrenaline", "Nervous vs Hormonal Control", "Plant Tropisms & Auxins"] },
      { id: "homeostasis", name: "Homeostasis", subtopics: ["Constant Internal Environment", "Skin Structure", "Temperature Regulation", "Negative Feedback", "Blood Glucose Control", "Diabetes", "Osmoregulation & ADH"] },
      { id: "drugs", name: "Use & Abuse of Drugs", subtopics: ["Drug Definition", "Antibiotics", "Antibiotic Resistance", "Effects of Dagga & Cocaine", "Effects of Alcohol", "Effects of Tobacco", "Heroin & Addiction"] },
      { id: "nuclearDivision", name: "Nuclear Division", subtopics: ["Chromosomes, Genes & Alleles", "Haploid & Diploid", "Mitosis", "Meiosis", "Role in Growth & Reproduction"] },
      { id: "reproduction", name: "Reproduction", subtopics: ["Sexual vs Asexual Reproduction", "Flower Structure", "Pollination", "Fertilisation in Plants", "Seed & Fruit Formation", "Male Reproductive System", "Female Reproductive System", "Menstrual Cycle", "Fertilisation & Pregnancy", "Birth Control", "STIs & HIV/AIDS"] },
      { id: "growth", name: "Growth & Development", subtopics: ["Defining Growth", "Seed Germination Conditions"] },
      { id: "inheritance", name: "Inheritance", subtopics: ["Genotype & Phenotype", "Dominant & Recessive", "Monohybrid Crosses", "Codominance & Blood Groups", "Sex Determination", "Continuous & Discontinuous Variation", "Mutation", "Sickle Cell Anaemia", "Natural & Artificial Selection", "Genetic Engineering"] },
      { id: "ecology", name: "Ecology", subtopics: ["Food Chains & Webs", "Energy Flow", "Pyramids of Biomass & Numbers", "Carbon Cycle", "Nitrogen Cycle", "Population Growth", "Human Impact on Ecosystems", "Pollution", "Conservation", "Deforestation"] },
    ],
  },
  physics: {
    name: "Physics",
    icon: "⚛️",
    code: "0198",
    topics: [
      { id: "measurement", name: "Measurements & Units", subtopics: ["SI Units", "Length & Time Measurement", "Scalars & Vectors", "Speed, Velocity & Acceleration"] },
      { id: "mechanics", name: "Mechanics", subtopics: ["Motion Graphs", "Equations of Motion", "Free Fall", "Mass & Weight", "Density", "Forces & Newton's Laws", "Friction", "Moments & Turning Effects", "Centre of Gravity", "Momentum"] },
      { id: "energy", name: "Energy, Work & Power", subtopics: ["Forms of Energy", "Energy Conversions", "Conservation of Energy", "Work Done", "Power", "Efficiency", "Kinetic & Potential Energy"] },
      { id: "pressure", name: "Pressure", subtopics: ["Pressure in Solids", "Pressure in Liquids", "Atmospheric Pressure", "Gas Pressure & Boyle's Law", "Manometers & Barometers"] },
      { id: "thermal", name: "Thermal Physics", subtopics: ["Temperature & Thermometers", "Thermal Expansion", "States of Matter", "Specific Heat Capacity", "Latent Heat", "Evaporation & Boiling", "Conduction", "Convection", "Radiation"] },
      { id: "waves", name: "Waves", subtopics: ["Wave Properties", "Transverse & Longitudinal Waves", "Wave Equation", "Reflection", "Refraction", "Diffraction", "Sound Waves", "Electromagnetic Spectrum"] },
      { id: "light", name: "Light", subtopics: ["Reflection of Light", "Plane Mirrors", "Refraction of Light", "Total Internal Reflection", "Lenses", "Dispersion"] },
      { id: "electricity", name: "Electricity & Magnetism", subtopics: ["Static Electricity", "Electric Circuits", "Current, Voltage & Resistance", "Ohm's Law", "Series & Parallel Circuits", "Electrical Energy & Power", "Magnets & Magnetic Fields", "Electromagnets", "Electromagnetic Induction", "Transformers"] },
      { id: "nuclear", name: "Atomic & Nuclear Physics", subtopics: ["Atomic Structure", "Radioactivity", "Alpha, Beta & Gamma Radiation", "Half-Life", "Nuclear Fission & Fusion", "Uses & Dangers of Radiation"] },
    ],
  },
  chemistry: {
    name: "Chemistry",
    icon: "🧪",
    code: "0182",
    topics: [
      { id: "states", name: "States of Matter", subtopics: ["Solids, Liquids & Gases", "Particle Theory", "Changes of State", "Diffusion", "Gas Laws"] },
      { id: "atoms", name: "Atomic Structure", subtopics: ["Atoms, Elements & Compounds", "Atomic Number & Mass Number", "Isotopes", "Electronic Configuration", "Periodic Table Structure"] },
      { id: "bonding", name: "Chemical Bonding", subtopics: ["Ionic Bonding", "Covalent Bonding", "Metallic Bonding", "Properties of Ionic Compounds", "Properties of Covalent Compounds", "Giant Structures"] },
      { id: "stoichiometry", name: "Stoichiometry", subtopics: ["Relative Atomic Mass", "Mole Concept", "Chemical Formulae", "Chemical Equations", "Mole Calculations", "Percentage Composition", "Empirical Formula"] },
      { id: "electricity", name: "Electricity & Chemistry", subtopics: ["Electrolysis", "Products of Electrolysis", "Electroplating", "Uses of Electrolysis"] },
      { id: "energy", name: "Energy Changes", subtopics: ["Exothermic & Endothermic Reactions", "Energy Level Diagrams", "Bond Energy Calculations", "Fuel Cells"] },
      { id: "rates", name: "Rates of Reaction", subtopics: ["Measuring Rates", "Effect of Concentration", "Effect of Temperature", "Effect of Surface Area", "Catalysts", "Collision Theory"] },
      { id: "equilibria", name: "Equilibria", subtopics: ["Reversible Reactions", "Dynamic Equilibrium", "Effect of Changing Conditions", "Haber Process", "Contact Process"] },
      { id: "acids", name: "Acids, Bases & Salts", subtopics: ["Properties of Acids & Bases", "pH Scale & Indicators", "Neutralisation", "Preparation of Salts", "Oxides"] },
      { id: "periodic", name: "The Periodic Table", subtopics: ["Groups & Periods", "Group I – Alkali Metals", "Group VII – Halogens", "Group 0 – Noble Gases", "Transition Metals"] },
      { id: "metals", name: "Metals", subtopics: ["Properties of Metals", "Reactivity Series", "Extraction of Metals", "Uses of Metals", "Alloys", "Corrosion & Rusting"] },
      { id: "organic", name: "Organic Chemistry", subtopics: ["Naming Organic Compounds", "Alkanes", "Alkenes", "Alcohols", "Carboxylic Acids", "Polymers", "Fuels & Crude Oil"] },
      { id: "atmosphere", name: "Air & Water", subtopics: ["Composition of Air", "Pollution", "Rusting", "Water Treatment", "Water Pollution"] },
    ],
  },
  englishLanguage: {
    name: "English Language",
    icon: "📝",
    code: "0186",
    topics: [
      { id: "reading", name: "Reading Comprehension", subtopics: ["Explicit & Implicit Information", "Summary Writing", "Directed Writing", "Vocabulary in Context", "Writer's Effects"] },
      { id: "writing", name: "Writing", subtopics: ["Narrative Writing", "Descriptive Writing", "Argumentative Writing", "Informative Writing", "Letter Writing", "Report Writing", "Speech Writing"] },
      { id: "grammar", name: "Grammar & Usage", subtopics: ["Parts of Speech", "Tenses", "Subject-Verb Agreement", "Punctuation", "Sentence Structure", "Active & Passive Voice", "Direct & Indirect Speech"] },
      { id: "listening", name: "Listening & Speaking", subtopics: ["Listening Comprehension", "Note-Taking", "Oral Communication", "Presentation Skills"] },
    ],
  },
  accounting: {
    name: "Accounting",
    icon: "📊",
    code: "0187",
    topics: [
      { id: "purpose", name: "Purpose of Accounting", subtopics: ["Bookkeeping vs Accounting", "Role of Accounting", "ICT in Accounting"] },
      { id: "recording", name: "Sources & Recording of Data", subtopics: ["Double Entry Bookkeeping", "Business Documents", "Value Added Tax (VAT)", "Books of Prime Entry", "The Ledger"] },
      { id: "verification", name: "Verification of Records", subtopics: ["Trial Balance", "Correction of Errors", "Control Accounts", "Bank Reconciliation"] },
      { id: "procedures", name: "Accounting Procedures", subtopics: ["Capital & Revenue Expenditure", "Depreciation & Disposal", "Accruals & Prepayments", "Bad Debts & Provisions"] },
      { id: "financialStatements", name: "Financial Statements", subtopics: ["Income Statements", "Statements of Financial Position", "Sole Traders", "Partnerships", "Limited Liability Companies", "Clubs & Societies", "Manufacturing Accounts", "Incomplete Records"] },
      { id: "analysis", name: "Analysis & Interpretation", subtopics: ["Financial Ratios", "Profitability Ratios", "Liquidity Ratios", "Users of Accounting Information", "Accounting Principles & Policies"] },
      { id: "payroll", name: "Payroll Accounting", subtopics: ["Payroll Records", "PAYE & Deductions", "Gross & Net Pay", "Journal & Ledger Entries for Payroll"] },
    ],
  },
  history: {
    name: "History",
    icon: "📜",
    code: "0184",
    topics: [
      { id: "slavesTrade", name: "Impact of External Factors on Pre-Colonial Africa", subtopics: ["Causes of the Slave Trade", "Impact on African Societies", "Missionary Activities (LMS, PEMS)", "Livingstone's Motives", "African Reactions to Missionaries"] },
      { id: "imperialism", name: "The Era of Imperialism", subtopics: ["Scramble for Africa", "Partition of Africa", "French Assimilation in Senegal", "German Direct Rule in South West Africa", "British Indirect Rule in Nigeria"] },
      { id: "southAfrica", name: "Majority Rule in South Africa", subtopics: ["Nationalist Party Victory 1948", "Apartheid Legislation", "Opposition to Apartheid", "Sharpeville Massacre", "Steve Biko & Black Consciousness", "Soweto Uprising", "Mandela, Tambo & de Klerk"] },
      { id: "postApartheid", name: "South Africa After Majority Rule", subtopics: ["Constitutional Reforms", "First Free Elections", "Truth & Reconciliation Commission", "ANC Social & Economic Policies"] },
      { id: "lesotho", name: "History of Lesotho 1820-2008", subtopics: ["Moshoeshoe I & Nation Building", "Napier Treaty & Wars", "Colonial Rule 1868 Onwards", "Mining Revolution & Migrant Labour", "Achievement of Independence", "Post-Independence Developments 1966-1998"] },
      { id: "ww1", name: "The First World War", subtopics: ["Schlieffen Plan", "Trench Warfare", "Battle of the Somme", "War at Sea & in the Air", "Eastern Front & Gallipoli", "Allied Breakthrough 1918"] },
      { id: "versailles", name: "Treaty of Versailles", subtopics: ["Peace Negotiations", "Terms of the Treaty", "Aims of the Big Three", "Reactions to the Treaty", "Impact on Germany"] },
      { id: "league", name: "League of Nations", subtopics: ["Structure & Membership", "Successes in the 1920s", "Manchuria & Abyssinia", "Reasons for Failure"] },
      { id: "ww2Road", name: "Road to the Second World War", subtopics: ["German & Italian Aggression", "Rhineland & Anschluss", "Czechoslovakia & Munich Agreement", "Nazi-Soviet Pact", "Appeasement Policy"] },
      { id: "un", name: "The United Nations", subtopics: ["Structure & Membership", "Aims & Strengths", "Successes & Failures"] },
      { id: "coldWar", name: "The Cold War", subtopics: ["Yalta & Potsdam", "Iron Curtain & Soviet Takeover", "Truman Doctrine & Marshall Plan", "Berlin Blockade & Airlift", "Berlin Wall", "Cuban Missile Crisis", "Vietnam War"] },
      { id: "coldWarEnd", name: "Collapse of Communism", subtopics: ["Hungarian Uprising 1956", "Czechoslovak Crisis 1968", "Solidarity in Poland", "Gorbachev's Reforms", "Fall of Communism 1989", "End of the Soviet Union 1991"] },
    ],
  },
  geography: {
    name: "Geography",
    icon: "🌍",
    code: "0183",
    topics: [
      { id: "mapWork", name: "Map Work & Fieldwork", subtopics: ["Map Reading", "Grid References", "Contour Lines", "Scale & Distance", "Cross Sections", "Bearings", "Fieldwork Techniques"] },
      { id: "population", name: "Population & Settlement", subtopics: ["Population Distribution", "Population Growth", "Migration", "Settlement Patterns", "Urbanisation", "Problems of Urbanisation"] },
      { id: "naturalEnvironment", name: "Natural Environment", subtopics: ["Plate Tectonics", "Earthquakes", "Volcanoes", "Weathering & Erosion", "Rivers & Flooding", "Coasts", "Weather & Climate"] },
      { id: "weather", name: "Weather & Climate", subtopics: ["Atmosphere", "Temperature", "Rainfall", "Pressure & Wind", "Climate Types", "Climate Change", "Weather Instruments"] },
      { id: "agriculture", name: "Agriculture & Industry", subtopics: ["Farming Systems", "Factors Affecting Agriculture", "Food Production", "Industrial Location", "Types of Industry", "Economic Development"] },
      { id: "environment", name: "Environmental Management", subtopics: ["Deforestation", "Desertification", "Soil Erosion", "Water Resources", "Pollution", "Conservation", "Sustainable Development"] },
      { id: "lesothoGeo", name: "Geography of Lesotho", subtopics: ["Physical Features", "Climate of Lesotho", "Soils & Vegetation", "Agriculture in Lesotho", "Mining & Industry", "Tourism"] },
    ],
  },
  agriculture: {
    name: "Agriculture",
    icon: "🌾",
    code: "0185",
    topics: [
      { id: "soilScience", name: "Soil Science", subtopics: ["Soil Formation", "Soil Types", "Soil Structure & Texture", "Soil Fertility", "Soil Conservation", "Soil Erosion"] },
      { id: "cropProduction", name: "Crop Production", subtopics: ["Crop Classification", "Planting & Propagation", "Crop Management", "Weed Control", "Pest & Disease Control", "Harvesting & Storage", "Field Crops of Lesotho"] },
      { id: "animalProduction", name: "Animal Production", subtopics: ["Livestock Management", "Animal Nutrition & Feeding", "Animal Breeds", "Animal Health & Disease", "Reproduction", "Poultry Production", "Dairy & Beef Production"] },
      { id: "farmManagement", name: "Farm Management", subtopics: ["Farm Planning", "Farm Records", "Marketing", "Agricultural Economics", "Cooperatives"] },
      { id: "conservation", name: "Conservation & Environment", subtopics: ["Range Management", "Water Conservation", "Irrigation", "Sustainable Agriculture", "Environmental Impact"] },
    ],
  },
  businessStudies: {
    name: "Business Studies",
    icon: "💼",
    code: "0188",
    topics: [
      { id: "businessActivity", name: "Understanding Business Activity", subtopics: ["Business Purpose & Activity", "Classification of Businesses", "Enterprise & Entrepreneurship", "Business Plans"] },
      { id: "people", name: "People in Business", subtopics: ["Motivation", "Leadership Styles", "Organisational Structure", "Recruitment & Selection", "Training", "Communication"] },
      { id: "marketing", name: "Marketing", subtopics: ["Market Research", "Marketing Mix (4Ps)", "Product Life Cycle", "Pricing Strategies", "Promotion", "Distribution Channels"] },
      { id: "operations", name: "Operations Management", subtopics: ["Production Methods", "Quality Management", "Location Decisions", "Stock Control"] },
      { id: "finance", name: "Business Finance", subtopics: ["Sources of Finance", "Cash Flow Forecasting", "Income Statements", "Balance Sheets", "Break-Even Analysis"] },
      { id: "externalInfluences", name: "External Influences", subtopics: ["Government Influence", "Economic Issues", "Environmental & Ethical Issues", "Globalisation"] },
    ],
  },
  economics: {
    name: "Economics",
    icon: "💰",
    code: "0177",
    topics: [
      { id: "basicEconomic", name: "Basic Economic Problem", subtopics: ["Scarcity & Choice", "Opportunity Cost", "Factors of Production", "Economic Systems", "Production Possibility Curves"] },
      { id: "allocation", name: "Allocation of Resources", subtopics: ["Demand & Supply", "Price Determination", "Market Equilibrium", "Price Elasticity", "Market Failure", "Government Intervention"] },
      { id: "microeconomic", name: "Microeconomic Decision Makers", subtopics: ["Banks & Money", "Households", "Workers & Wages", "Trade Unions", "Firms & Production Costs", "Market Structure"] },
      { id: "government", name: "Government & the Economy", subtopics: ["Government Revenue & Spending", "Fiscal Policy", "Monetary Policy", "Supply-Side Policies", "Taxation"] },
      { id: "macroeconomic", name: "Economic Development", subtopics: ["Living Standards", "GDP & Economic Growth", "Inflation", "Unemployment", "Poverty & Inequality", "Economic Development in Lesotho"] },
      { id: "international", name: "International Trade & Globalisation", subtopics: ["Trade & Specialisation", "Balance of Payments", "Exchange Rates", "Globalisation", "Free Trade & Protection", "SACU & SADC"] },
    ],
  },
  developmentStudies: {
    name: "Development Studies",
    icon: "🏗️",
    code: "0195",
    topics: [
      { id: "development", name: "Understanding Development", subtopics: ["Meaning of Development", "Indicators of Development", "MDGs & SDGs", "Developed vs Developing Countries"] },
      { id: "population", name: "Population & Development", subtopics: ["Population Growth", "Population Structure", "Migration", "Urbanisation", "Population Policies"] },
      { id: "health", name: "Health & Development", subtopics: ["Health Indicators", "Diseases & Epidemics", "HIV/AIDS", "Primary Health Care", "Nutrition & Food Security"] },
      { id: "education", name: "Education & Development", subtopics: ["Education Systems", "Literacy", "Gender & Education", "Education in Lesotho"] },
      { id: "governance", name: "Governance & Human Rights", subtopics: ["Democracy", "Good Governance", "Human Rights", "Corruption", "Rule of Law"] },
      { id: "environment", name: "Environment & Development", subtopics: ["Environmental Degradation", "Climate Change", "Sustainable Development", "Natural Disasters"] },
    ],
  },
  ict: {
    name: "ICT",
    icon: "💻",
    code: "0190",
    topics: [
      { id: "hardware", name: "Computer Hardware", subtopics: ["Input Devices", "Output Devices", "Storage Devices", "CPU & Memory", "Types of Computers"] },
      { id: "software", name: "Computer Software", subtopics: ["Operating Systems", "Application Software", "Utility Software", "Software Installation"] },
      { id: "networks", name: "Networks & Communication", subtopics: ["Network Types (LAN, WAN)", "Internet & WWW", "Email & Communication", "Network Security", "Cloud Computing"] },
      { id: "dataProcessing", name: "Data Processing", subtopics: ["Data Types", "Data Handling", "Databases", "Spreadsheets", "Data Validation & Verification"] },
      { id: "webDesign", name: "Web Design & Multimedia", subtopics: ["Web Page Design", "HTML Basics", "Multimedia Elements", "Desktop Publishing"] },
      { id: "safety", name: "ICT Safety & Ethics", subtopics: ["Health & Safety", "Data Protection", "Copyright", "Computer Misuse", "Digital Citizenship"] },
    ],
  },
  designTechnology: {
    name: "Design & Technology",
    icon: "🔧",
    code: "0189",
    topics: [
      { id: "designProcess", name: "Design Process", subtopics: ["Identifying Problems", "Research & Investigation", "Design Brief & Specification", "Generating Ideas", "Development of Ideas", "Evaluation"] },
      { id: "materials", name: "Materials & Components", subtopics: ["Wood & Timber", "Metals & Alloys", "Plastics & Polymers", "Textiles & Fabrics", "Smart Materials", "Material Properties"] },
      { id: "tools", name: "Tools & Equipment", subtopics: ["Hand Tools", "Machine Tools", "Measuring & Marking Out", "Health & Safety in Workshop"] },
      { id: "processes", name: "Manufacturing Processes", subtopics: ["Cutting & Shaping", "Joining Methods", "Finishing Techniques", "CAD/CAM", "Quality Control"] },
      { id: "systems", name: "Systems & Control", subtopics: ["Mechanical Systems", "Electrical Systems", "Electronic Systems", "Pneumatic Systems", "Structures"] },
    ],
  },
  fashionTextiles: {
    name: "Fashion & Textiles",
    icon: "🧵",
    code: "0191",
    topics: [
      { id: "fibres", name: "Fibres & Fabrics", subtopics: ["Natural Fibres", "Synthetic Fibres", "Fabric Construction", "Fabric Properties", "Fabric Finishing"] },
      { id: "design", name: "Design & Pattern Making", subtopics: ["Design Process", "Pattern Drafting", "Pattern Adaptation", "Fashion Illustration", "Design Elements & Principles"] },
      { id: "construction", name: "Garment Construction", subtopics: ["Seams & Seam Finishes", "Openings & Fastenings", "Hems & Edge Finishes", "Sleeves & Collars", "Fitting & Alteration"] },
      { id: "equipment", name: "Tools & Equipment", subtopics: ["Sewing Machine", "Hand Sewing Tools", "Pressing Equipment", "Measuring Tools"] },
      { id: "textileCare", name: "Textile Care", subtopics: ["Laundry Processes", "Stain Removal", "Care Labels", "Storage of Garments"] },
    ],
  },
  foodNutrition: {
    name: "Food & Nutrition",
    icon: "🍽️",
    code: "0192",
    topics: [
      { id: "nutrients", name: "Nutrients", subtopics: ["Carbohydrates", "Proteins", "Fats & Oils", "Vitamins", "Minerals", "Water", "Dietary Fibre"] },
      { id: "dietPlanning", name: "Diet Planning", subtopics: ["Balanced Diet", "Dietary Needs Across Life Stages", "Diet-Related Diseases", "Special Diets", "Meal Planning"] },
      { id: "foodScience", name: "Food Science", subtopics: ["Functions of Ingredients", "Food Preparation Methods", "Cooking Methods", "Effects of Heat on Food", "Food Additives"] },
      { id: "foodSafety", name: "Food Safety & Hygiene", subtopics: ["Food Contamination", "Bacteria & Food Poisoning", "Food Preservation", "Food Storage", "Kitchen Hygiene"] },
      { id: "foodProvision", name: "Food Provision", subtopics: ["Food Production", "Food Processing", "Consumer Education", "Food Labelling", "Food Sustainability"] },
    ],
  },
  travelTourism: {
    name: "Travel & Tourism",
    icon: "✈️",
    code: "0194",
    topics: [
      { id: "industry", name: "The Travel & Tourism Industry", subtopics: ["Definitions & Concepts", "Types of Tourism", "Tourism Products", "Tourism Organisations"] },
      { id: "destinations", name: "Tourist Destinations", subtopics: ["Lesotho as a Tourist Destination", "Regional Destinations (SADC)", "Factors Affecting Destination Appeal", "Climate & Tourism"] },
      { id: "marketing", name: "Marketing in Tourism", subtopics: ["Market Research", "Marketing Mix", "Promotion & Advertising", "Customer Service"] },
      { id: "impacts", name: "Impacts of Tourism", subtopics: ["Economic Impacts", "Social & Cultural Impacts", "Environmental Impacts", "Sustainable Tourism", "Ecotourism"] },
      { id: "working", name: "Working in Travel & Tourism", subtopics: ["Career Opportunities", "Skills Required", "Customer Care", "Technology in Tourism"] },
    ],
  },
  sesotho: {
    name: "Sesotho",
    icon: "🇱🇸",
    code: "0196",
    topics: [
      { id: "comprehension", name: "Ho Bala le Ho Utloisisa (Reading & Comprehension)", subtopics: ["Comprehension Passages", "Vocabulary in Context", "Summary Writing", "Critical Reading"] },
      { id: "grammar", name: "Popelo (Grammar)", subtopics: ["Lintlha tsa Polelo (Parts of Speech)", "Melao ea Popelo (Grammar Rules)", "Mekhoa ea ho Ngola (Writing Conventions)", "Morphology & Syntax"] },
      { id: "writing", name: "Ho Ngola (Writing)", subtopics: ["Lingoloa (Essays)", "Mangolo (Letters)", "Lipale (Stories)", "Litlhaloso (Descriptions)", "Likhankhanyo (Arguments)"] },
      { id: "literature", name: "Lingoliloeng (Literature)", subtopics: ["Lithoko (Praise Poetry)", "Lipale tsa Sesotho (Sesotho Stories)", "Lithothokiso (Poems)", "Litšomo (Folktales)", "Terama (Drama)"] },
      { id: "oral", name: "Puisano (Oral Communication)", subtopics: ["Lipuisano (Conversations)", "Ho Bua Setšoantšo (Public Speaking)", "Ho Mamela (Listening Skills)"] },
    ],
  },
  lbse: {
    name: "LBSE (Life Skills)",
    icon: "🌱",
    code: "2030",
    topics: [
      { id: "selfAwareness", name: "Self-Awareness & Identity", subtopics: ["Self-Concept", "Values & Beliefs", "Goals & Aspirations", "Personal Development"] },
      { id: "health", name: "Health & Wellbeing", subtopics: ["Physical Health", "Mental Health", "Substance Abuse", "HIV/AIDS & STIs", "Reproductive Health", "Nutrition"] },
      { id: "relationships", name: "Relationships", subtopics: ["Family Relationships", "Peer Relationships", "Gender & Sexuality", "Communication Skills", "Conflict Resolution"] },
      { id: "citizenship", name: "Citizenship & Rights", subtopics: ["Human Rights", "Responsibilities", "Democracy & Governance", "Law & Justice", "Community Service"] },
      { id: "careers", name: "Career & Financial Literacy", subtopics: ["Career Planning", "Entrepreneurship", "Financial Management", "Budgeting", "World of Work"] },
    ],
  },
  french: {
    name: "French (DELF)",
    icon: "🇫🇷",
    code: "DELF",
    topics: [
      { id: "comprehensionOrale", name: "Compréhension Orale (Listening)", subtopics: ["Identifying Key Information", "Understanding Dialogues", "Following Instructions", "Note-Taking from Audio"] },
      { id: "comprehensionEcrite", name: "Compréhension Écrite (Reading)", subtopics: ["Reading Comprehension", "Text Analysis", "Vocabulary in Context", "Document Interpretation"] },
      { id: "productionEcrite", name: "Production Écrite (Writing)", subtopics: ["Letter Writing", "Essay Writing", "Descriptions", "Messages & Emails"] },
      { id: "productionOrale", name: "Production Orale (Speaking)", subtopics: ["Self-Introduction", "Guided Conversation", "Role Play", "Expressing Opinions"] },
      { id: "grammaire", name: "Grammaire (Grammar)", subtopics: ["Verb Conjugation", "Tenses (Présent, Passé, Futur)", "Articles & Pronouns", "Adjectives & Adverbs", "Sentence Structure"] },
    ],
  },
};
