/// <reference lib="deno.ns" />

// Z-Scribe Biology Visual Engine v3
// Biology-only exam diagram engine.
// - No AI credits required for drawing
// - Every Biology diagram type has a renderer
// - Exam label mode: diagram shows A, B, C while answers are stored in labels

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const ENGINE_VERSION = "biology-visual-v3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type BiologyVisualKind = string;

type VisualResult = {
  svgCode: string;
  title: string;
  description: string;
  visualType: BiologyVisualKind;
  labels: unknown[];
  qualityScore: number;
};

type BiologyRenderArgs = {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
};

type BiologyCatalogItem = {
  kind: string;
  title: string;
  keywords: string[];
  render: (args: BiologyRenderArgs) => VisualResult;
};

type LetterLabelDef = {
  visible: string;
  answer: string;
};

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

const clean = (value: unknown) => String(value || "").trim();

const esc = (value: unknown) =>
  String(value ?? "").replace(/[<>&"']/g, (c) => {
    const map: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      '"': "&quot;",
      "'": "&apos;",
    };
    return map[c] || c;
  });

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized: missing auth header" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json({ error: "Missing Supabase environment variables." }, 500);
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userError } = await authClient.auth.getUser();
    const user = userData?.user;

    if (userError || !user) return json({ error: "Unauthorized: invalid user" }, 401);

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    const userEmail = user.email?.toLowerCase() || "";

    const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).maybeSingle();

    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
    const roleSet = new Set((roles || []).map((r: any) => r.role));

    const isAdmin =
      userEmail === "saggyphiri@outlook.com" ||
      profile?.role === "admin" ||
      profile?.role === "super_admin" ||
      profile?.role === "content_editor" ||
      profile?.role === "visuals_editor" ||
      roleSet.has("admin") ||
      roleSet.has("super_admin") ||
      roleSet.has("content_editor") ||
      roleSet.has("visuals_editor");

    if (!isAdmin) {
      return json({ error: "Forbidden: admin or visuals editor required", email: userEmail }, 403);
    }

    const body = await req.json().catch(() => ({}));

    const prompt = clean(body.prompt);
    const subject = clean(body.subject) || null;
    const topic = clean(body.topic) || null;
    const subtopic = clean(body.subtopic) || null;
    const requestedVisualType = clean(body.visualType || body.visual_type || "");
    const forceRegenerate = Boolean(body.forceRegenerate ?? body.force ?? false);
    const saveToVisuals = Boolean(body.saveToVisuals ?? true);

    if (!prompt || prompt.length < 3) return json({ error: "Missing prompt" }, 400);

    const questionText = clean(
      body.questionText ||
        body.question_text ||
        body.question ||
        body.stem ||
        body.questionStem ||
        body.question_stem ||
        "",
    );

    const kind = classifyBiologyVisual({ prompt, subject, topic, subtopic, requestedVisualType });

    const labelMode = clean(body.labelMode || body.label_mode).toLowerCase();

    const shouldUseLetters =
      labelMode === "letters" ||
      labelMode === "exam" ||
      shouldUseExamLetterLabels(`${prompt} ${questionText} ${requestedVisualType}`);

    const labelCount = clampLabelCount(
      Number(body.labelCount || body.label_count) || inferLetterLabelCount(`${prompt} ${questionText}`),
    );

    const hashInput = [
      ENGINE_VERSION,
      subject || "",
      topic || "",
      subtopic || "",
      kind,
      shouldUseLetters ? "letters" : "names",
      String(labelCount),
      prompt,
    ]
      .join("|")
      .toLowerCase();

    const hash = await sha256(hashInput);

    if (!forceRegenerate) {
      const { data: cached } = await supabase
        .from("diagram_images")
        .select("image_url, provider, svg_code, title, description, visual_type, labels")
        .eq("prompt_hash", hash)
        .maybeSingle();

      if (cached?.image_url && cached?.svg_code && !isBadSvg(cached.svg_code)) {
        return json({
          imageUrl: cached.image_url,
          svgCode: cached.svg_code,
          cached: true,
          provider: cached.provider || "cache",
          title: cached.title || subtopic || topic || "Biology diagram",
          description: cached.description || "",
          visualType: cached.visual_type || kind,
          labels: cached.labels || [],
          qualityScore: scoreSvg(cached.svg_code),
          labelMode: shouldUseLetters ? "letters" : "names",
        });
      }
    }

    let result = renderBiologyVisual(kind, { prompt, subject, topic, subtopic });

    if (shouldUseLetters) {
      result = applyExamLetterLabels(result, kind, labelCount);
    }

    if (isBadSvg(result.svgCode)) {
      return json({ error: "Generated SVG failed validation.", visualType: kind }, 500);
    }

    const imageUrl = await uploadSvg(supabase, result.svgCode, `${hash}${forceRegenerate ? `-${Date.now()}` : ""}`);

    await supabase.from("diagram_images").upsert(
      {
        prompt_hash: hash,
        prompt,
        image_url: imageUrl,
        svg_code: result.svgCode,
        provider: ENGINE_VERSION,
        title: result.title,
        description: result.description,
        visual_type: result.visualType,
        labels: result.labels || [],
        subject,
        topic,
        subtopic,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "prompt_hash" },
    );

    if (saveToVisuals && subject && topic && subtopic) {
      await supabase
        .from("zscribe_visuals")
        .insert({
          subject,
          topic,
          subtopic,
          visual_type: result.visualType,
          title: result.title,
          description: result.description,
          svg_code: result.svgCode,
          image_url: imageUrl,
          labels: result.labels || [],
          status: "needs_review",
          generated_by_provider: ENGINE_VERSION,
          created_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .then(({ error }) => {
          if (error) console.error("zscribe_visuals insert error:", error.message);
        });
    }

    return json({
      imageUrl,
      svgCode: result.svgCode,
      cached: false,
      provider: ENGINE_VERSION,
      title: result.title,
      description: result.description,
      visualType: result.visualType,
      labels: result.labels || [],
      qualityScore: result.qualityScore,
      labelMode: shouldUseLetters ? "letters" : "names",
    });
  } catch (e) {
    console.error("generate-diagram error:", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});

const BIOLOGY_VISUAL_CATALOG: BiologyCatalogItem[] = [
  item(
    "mrs_gren_table",
    "Characteristics of living organisms",
    ["mrs gren", "characteristics of living organisms"],
    () => renderMrsGrenTable(),
  ),
  item("five_kingdoms_table", "Five kingdoms", ["five kingdoms", "kingdom classification"], () =>
    renderFiveKingdomsTable(),
  ),
  item("vertebrates_table", "Vertebrates", ["vertebrate", "mammal", "bird", "reptile", "amphibian", "fish"], () =>
    renderVertebratesTable(),
  ),
  item("invertebrates_table", "Invertebrates", ["invertebrate", "annelid", "nematode", "mollusc", "mollusk"], () =>
    renderInvertebratesTable(),
  ),
  item(
    "bacteria_fungi_viruses_table",
    "Bacteria, fungi and viruses",
    ["bacteria fungi viruses", "virus", "fungi"],
    () => renderBacteriaFungiVirusesTable(),
  ),
  item("dichotomous_key", "Dichotomous key", ["dichotomous key", "identification key"], () => renderDichotomousKey()),
  item("taxonomy_hierarchy", "Taxonomy hierarchy", ["taxonomy", "kingdom phylum", "genus species"], () =>
    renderTaxonomyHierarchy(),
  ),

  item("animal_cell", "Animal cell", ["animal cell"], () => renderAnimalCell()),
  item("plant_cell", "Plant cell", ["plant cell"], () => renderPlantCell()),
  item("bacterial_cell", "Bacterial cell", ["bacterial cell", "bacteria cell", "prokaryotic cell", "prokaryote"], () =>
    renderBacterialCell(),
  ),
  item("root_hair_cell", "Root hair cell", ["root hair cell", "root hair"], () => renderRootHairCell()),
  item("ciliated_cell", "Ciliated cell", ["ciliated cell", "cilia"], () => renderCiliatedCell()),
  item("xylem_vessel", "Xylem vessel", ["xylem vessel", "xylem"], () => renderXylemVessel()),
  item("red_blood_cell", "Red blood cell", ["red blood cell", "erythrocyte"], () => renderRedBloodCell()),
  item("white_blood_cell", "White blood cell", ["white blood cell", "phagocyte", "lymphocyte"], () =>
    renderWhiteBloodCell(),
  ),
  item("muscle_cell", "Muscle cell", ["muscle cell", "muscle fibre", "muscle fiber"], () => renderMuscleCell()),
  item("sperm_cell", "Sperm cell", ["sperm cell", "spermatozoon"], () => renderSpermCell()),
  item("egg_cell", "Egg cell", ["egg cell", "ovum"], () => renderEggCell()),
  item("microscope_field_of_view", "Microscope field of view", ["field of view", "microscope field"], () =>
    renderMicroscopeFieldOfView(),
  ),
  item("biological_drawing", "Biological drawing", ["biological drawing", "line drawing", "specimen drawing"], () =>
    renderBiologicalDrawing(),
  ),

  item("diffusion_gradient", "Diffusion gradient", ["diffusion gradient", "diffusion"], () =>
    renderDiffusionGradient(),
  ),
  item("osmosis_membrane", "Osmosis", ["osmosis", "partially permeable membrane", "semi permeable membrane"], () =>
    renderOsmosisMembrane(),
  ),
  item("osmosis_potato", "Osmosis in potato strips", ["potato osmosis", "potato strip", "osmosis experiment"], () =>
    renderOsmosisPotato(),
  ),
  item("active_transport", "Active transport", ["active transport"], () => renderActiveTransport()),
  item("water_uptake_root_hair", "Water uptake by root hair", ["water uptake", "root hair water"], () =>
    renderWaterUptakeRootHair(),
  ),

  item("enzyme_lock_key", "Lock and key hypothesis", ["enzyme", "lock and key", "substrate", "active site"], () =>
    renderEnzymeLockKey(),
  ),
  item(
    "enzyme_activity_temperature_graph",
    "Enzyme activity and temperature",
    ["enzyme temperature graph", "temperature enzyme"],
    () => renderEnzymeTemperatureGraph(),
  ),
  item("enzyme_activity_ph_graph", "Enzyme activity and pH", ["enzyme ph graph", "ph enzyme"], () =>
    renderEnzymePhGraph(),
  ),

  item("digestive_system", "Digestive system", ["digestive system", "alimentary canal", "digestion"], () =>
    renderDigestiveSystem(),
  ),
  item("alimentary_canal", "Alimentary canal", ["alimentary canal"], () => renderDigestiveSystem()),
  item("teeth_types", "Types of teeth", ["types of teeth", "incisor", "canine", "premolar", "molar"], () =>
    renderTeethTypes(),
  ),
  item("tooth_structure", "Tooth structure", ["tooth structure", "enamel", "dentine", "pulp"], () =>
    renderToothStructure(),
  ),
  item("villus", "Villus structure", ["villus", "villi", "small intestine villus"], () => renderVillus()),
  item("peristalsis", "Peristalsis", ["peristalsis"], () => renderPeristalsis()),
  item("liver_bile_emulsification", "Bile and emulsification", ["bile", "emulsification", "fat digestion"], () =>
    renderBileEmulsification(),
  ),
  item(
    "food_tests",
    "Food tests",
    ["food tests", "test for starch", "reducing sugar", "biuret", "ethanol emulsion"],
    () => renderFoodTests(),
  ),

  item(
    "leaf_cross_section",
    "Leaf cross-section",
    ["leaf cross section", "leaf structure", "palisade", "spongy mesophyll"],
    () => renderLeafCrossSection(),
  ),
  item("stomata", "Stomata", ["stomata", "stoma", "guard cell"], () => renderStomata()),
  item(
    "photosynthesis_setup",
    "Photosynthesis setup",
    ["photosynthesis setup", "aquatic plant", "oxygen bubbles"],
    () => renderPhotosynthesisSetup(),
  ),
  item(
    "testing_leaf_for_starch",
    "Testing leaf for starch",
    ["testing leaf for starch", "leaf starch test", "iodine leaf"],
    () => renderTestingLeafForStarch(),
  ),
  item("destarching_plant_setup", "Destarching plant", ["destarch", "destarching plant"], () =>
    renderDestarchingPlant(),
  ),
  item(
    "limiting_factors_photosynthesis_graph",
    "Photosynthesis limiting factors",
    ["limiting factors", "photosynthesis graph", "light intensity graph"],
    () => renderPhotosynthesisLimitingFactorsGraph(),
  ),
  item(
    "aquatic_plant_oxygen",
    "Aquatic plant oxygen experiment",
    ["aquatic plant", "oxygen bubble experiment", "pondweed"],
    () => renderPhotosynthesisSetup(),
  ),

  item("root_hair_water_uptake", "Root hair water uptake", ["root hair water uptake", "root hair osmosis"], () =>
    renderWaterUptakeRootHair(),
  ),
  item("plant_water_pathway", "Water pathway in a plant", ["water pathway", "water movement in plant"], () =>
    renderPlantWaterPathway(),
  ),
  item("xylem_phloem", "Xylem and phloem", ["xylem and phloem", "phloem"], () => renderXylemPhloem()),
  item("transpiration_stream", "Transpiration stream", ["transpiration stream", "transpiration", "water vapour"], () =>
    renderTranspirationStream(),
  ),
  item("potometer_setup", "Potometer setup", ["potometer", "photometer"], () => renderPotometerSetup()),
  item("stomata_transpiration", "Stomata and transpiration", ["stomata and transpiration"], () => renderStomata()),
  item("wilting_plant", "Wilting plant", ["wilting", "wilted plant"], () => renderWiltingPlant()),
  item("xerophyte_leaf", "Xerophyte leaf", ["xerophyte", "xerophyte leaf", "desert plant"], () =>
    renderXerophyteLeaf(),
  ),

  item("heart", "Human heart", ["heart", "double circulation"], () => renderHeart()),
  item("double_circulation", "Double circulation", ["double circulation"], () => renderDoubleCirculation()),
  item("major_blood_vessels", "Major blood vessels", ["aorta", "vena cava", "pulmonary artery", "pulmonary vein"], () =>
    renderHeart(),
  ),
  item("blood_vessels", "Blood vessels", ["artery", "vein", "capillary", "blood vessels"], () => renderBloodVessels()),
  item("capillary_exchange", "Capillary exchange", ["capillary exchange", "tissue fluid"], () =>
    renderCapillaryExchange(),
  ),
  item("blood_cells", "Blood cells", ["blood cells", "red and white blood cells", "platelets"], () =>
    renderBloodCells(),
  ),
  item("blood_clotting", "Blood clotting", ["blood clotting", "clotting"], () => renderBloodClotting()),
  item("lymphatic_system", "Lymphatic system", ["lymphatic system", "lymph"], () => renderLymphaticSystem()),

  item("lungs", "Respiratory system", ["lungs", "respiratory system", "breathing"], () => renderLungs()),
  item("respiratory_system", "Respiratory system", ["trachea", "bronchus", "bronchioles"], () => renderLungs()),
  item("alveolus", "Alveolus gas exchange", ["alveolus", "alveoli", "gas exchange"], () => renderAlveolus()),
  item("rib_cage_breathing", "Breathing mechanism", ["rib cage", "diaphragm breathing", "intercostal muscles"], () =>
    renderRibCageBreathing(),
  ),
  item("inspired_expired_air_experiment", "Inspired and expired air", ["inspired air", "expired air"], () =>
    renderInspiredExpiredAirExperiment(),
  ),
  item("limewater_co2_test", "Limewater carbon dioxide test", ["limewater", "carbon dioxide test"], () =>
    renderLimewaterCo2Test(),
  ),
  item("aerobic_respiration", "Aerobic respiration", ["aerobic respiration"], () => renderAerobicRespiration()),
  item("anaerobic_respiration_muscles", "Anaerobic respiration", ["anaerobic respiration muscles", "lactic acid"], () =>
    renderAnaerobicRespirationMuscles(),
  ),
  item("yeast_fermentation", "Yeast fermentation", ["yeast fermentation", "fermentation setup"], () =>
    renderYeastFermentation(),
  ),

  item("urinary_system", "Urinary system", ["urinary system", "bladder", "urethra"], () => renderUrinarySystem()),
  item("kidney_structure", "Kidney structure", ["kidney structure", "cortex", "medulla", "ureter"], () =>
    renderKidneyNephron(),
  ),
  item("kidney_nephron", "Kidney and nephron", ["nephron", "bowman's capsule", "collecting duct"], () =>
    renderKidneyNephron(),
  ),
  item(
    "filtration_reabsorption",
    "Filtration and reabsorption",
    ["filtration", "reabsorption", "ultrafiltration"],
    () => renderFiltrationReabsorption(),
  ),
  item("dialysis_tubing", "Dialysis tubing", ["dialysis tubing", "dialysis membrane"], () => renderDialysisTubing()),
  item(
    "kidney_transplant_vs_dialysis",
    "Dialysis vs transplant",
    ["dialysis vs transplant", "kidney transplant", "dialysis"],
    () => renderDialysisVsTransplant(),
  ),

  item(
    "nervous_system",
    "Human nervous system",
    ["nervous system", "central nervous system", "peripheral nervous system"],
    () => renderNervousSystem(),
  ),
  item("brain_parts", "Brain parts", ["brain", "cerebellum", "pituitary", "hypothalamus", "medulla"], () =>
    renderBrainParts(),
  ),
  item("sensory_neurone", "Sensory neurone", ["sensory neurone", "sensory neuron"], () => renderSensoryNeurone()),
  item("relay_neurone", "Relay neurone", ["relay neurone", "relay neuron"], () => renderRelayNeurone()),
  item("motor_neurone", "Motor neurone", ["motor neurone", "motor neuron"], () => renderMotorNeurone()),
  item("reflex_arc", "Reflex arc", ["reflex arc", "reflex action"], () => renderReflexArc()),
  item("eye", "Human eye", ["eye", "retina", "lens", "cornea"], () => renderEye()),
  item("pupil_reflex", "Pupil reflex", ["pupil reflex", "iris reflex"], () => renderPupilReflex()),
  item("antagonistic_muscles", "Antagonistic muscles", ["antagonistic muscles", "biceps", "triceps"], () =>
    renderAntagonisticMuscles(),
  ),
  item("phototropism_setup", "Phototropism setup", ["phototropism"], () => renderPhototropismSetup()),
  item("geotropism_setup", "Geotropism setup", ["geotropism", "gravitropism"], () => renderGeotropismSetup()),
  item("auxin_growth", "Auxin and growth", ["auxin", "plant growth hormone"], () => renderAuxinGrowth()),

  item("flower", "Flower structure", ["flower structure", "stamen", "carpel", "ovary", "ovule"], () => renderFlower()),
  item("insect_pollinated_flower", "Insect-pollinated flower", ["insect pollinated flower"], () =>
    renderInsectPollinatedFlower(),
  ),
  item("wind_pollinated_flower", "Wind-pollinated flower", ["wind pollinated flower"], () =>
    renderWindPollinatedFlower(),
  ),
  item("pollen_grain_comparison", "Pollen grain comparison", ["pollen grain", "pollen comparison"], () =>
    renderPollenGrainComparison(),
  ),
  item("pollen_tube_growth", "Pollen tube growth", ["pollen tube"], () => renderPollenTubeGrowth()),
  item("fertilisation_flower", "Fertilisation in flower", ["fertilisation in flower", "fertilization in flower"], () =>
    renderFertilisationFlower(),
  ),
  item("seed_structure", "Seed structure", ["seed structure", "seed diagram"], () => renderSeedStructure()),
  item("germination_setup", "Germination setup", ["germination setup", "germination experiment"], () =>
    renderGerminationSetup(),
  ),
  item("male_reproductive_system", "Male reproductive system", ["male reproductive system"], () =>
    renderMaleReproductiveSystem(),
  ),
  item("female_reproductive_system", "Female reproductive system", ["female reproductive system"], () =>
    renderFemaleReproductiveSystem(),
  ),
  item("menstrual_cycle_graph", "Menstrual cycle graph", ["menstrual cycle graph", "menstrual cycle"], () =>
    renderMenstrualCycleGraph(),
  ),
  item(
    "human_fertilisation",
    "Human fertilisation",
    ["human fertilisation", "human fertilization", "sperm and egg"],
    () => renderHumanFertilisation(),
  ),
  item("fetus_placenta", "Foetus and placenta", ["foetus", "fetus", "placenta", "umbilical cord", "amniotic sac"], () =>
    renderFetusPlacenta(),
  ),
  item("birth_control_table", "Birth control methods", ["birth control", "contraception"], () =>
    renderBirthControlTable(),
  ),

  item("chromosome_gene_allele", "Chromosome, gene and allele", ["chromosome gene allele", "gene allele"], () =>
    renderChromosomeGeneAllele(),
  ),
  item("mitosis", "Mitosis", ["mitosis"], () => renderMitosis()),
  item("meiosis", "Meiosis", ["meiosis"], () => renderMeiosis()),
  item("punnett_square", "Punnett square", ["punnett", "genetic cross", "monohybrid"], () => renderPunnettSquare()),
  item("monohybrid_cross", "Monohybrid cross", ["monohybrid cross"], () => renderPunnettSquare()),
  item("sex_inheritance", "Sex inheritance", ["sex inheritance", "xx xy", "male female chromosomes"], () =>
    renderSexInheritance(),
  ),
  item(
    "abo_blood_group_inheritance",
    "ABO blood group inheritance",
    ["abo blood group", "blood group inheritance"],
    () => renderAboBloodGroupInheritance(),
  ),
  item("continuous_variation_graph", "Continuous variation", ["continuous variation"], () =>
    renderContinuousVariationGraph(),
  ),
  item(
    "discontinuous_variation_bar_chart",
    "Discontinuous variation",
    ["discontinuous variation", "bar chart variation"],
    () => renderDiscontinuousVariationBarChart(),
  ),
  item("natural_selection_flowchart", "Natural selection", ["natural selection"], () =>
    renderNaturalSelectionFlowchart(),
  ),
  item(
    "genetic_engineering_insulin",
    "Genetic engineering insulin",
    ["genetic engineering", "insulin production", "bacteria insulin"],
    () => renderGeneticEngineeringInsulin(),
  ),

  item("food_chain", "Food chain", ["food chain"], () => renderFoodChain()),
  item("food_web", "Food web", ["food web"], () => renderFoodWeb()),
  item(
    "ecological_pyramid",
    "Ecological pyramid",
    ["ecological pyramid", "pyramid of numbers", "pyramid of biomass", "pyramid of energy"],
    () => renderEcologicalPyramid(),
  ),
  item("pyramid_of_numbers", "Pyramid of numbers", ["pyramid of numbers"], () => renderEcologicalPyramid()),
  item("pyramid_of_biomass", "Pyramid of biomass", ["pyramid of biomass"], () => renderEcologicalPyramid()),
  item("pyramid_of_energy", "Pyramid of energy", ["pyramid of energy"], () => renderEcologicalPyramid()),
  item("carbon_cycle", "Carbon cycle", ["carbon cycle"], () => renderCarbonCycle()),
  item("nitrogen_cycle", "Nitrogen cycle", ["nitrogen cycle"], () => renderNitrogenCycle()),
  item("population_growth_curve", "Population growth curve", ["population growth", "sigmoid curve"], () =>
    renderPopulationGrowthCurve(),
  ),
  item("predator_prey_graph", "Predator-prey graph", ["predator prey", "predator-prey"], () =>
    renderPredatorPreyGraph(),
  ),
  item("eutrophication", "Eutrophication", ["eutrophication"], () => renderEutrophication()),
  item("acid_rain", "Acid rain", ["acid rain"], () => renderAcidRain()),
  item("greenhouse_effect", "Greenhouse effect", ["greenhouse effect", "global warming"], () =>
    renderGreenhouseEffect(),
  ),
  item("pollution_flow", "Pollution flow", ["pollution flow", "pollution"], () => renderPollutionFlow()),
  item("sewage_treatment", "Sewage treatment", ["sewage treatment", "wastewater treatment"], () =>
    renderSewageTreatment(),
  ),

  item("microscope_parts", "Microscope parts", ["microscope parts", "microscope diagram"], () =>
    renderMicroscopeParts(),
  ),
  item("specimen_line_drawing", "Specimen line drawing", ["specimen line drawing", "biological specimen"], () =>
    renderSpecimenLineDrawing(),
  ),
  item("magnification_diagram", "Magnification calculation", ["magnification", "image size actual size"], () =>
    renderMagnificationDiagram(),
  ),
  item("apparatus_setup", "Apparatus setup", ["apparatus setup", "practical setup"], () => renderApparatusSetup()),
  item("food_test_setups", "Food test setups", ["food test setup", "food test practical"], () =>
    renderFoodTestSetups(),
  ),
  item("photosynthesis_experiment_setup", "Photosynthesis experiment setup", ["photosynthesis experiment"], () =>
    renderPhotosynthesisSetup(),
  ),
  item("osmosis_experiment_setup", "Osmosis experiment setup", ["osmosis practical", "osmosis experiment setup"], () =>
    renderOsmosisPotato(),
  ),
  item("enzyme_experiment_setup", "Enzyme experiment setup", ["enzyme experiment", "enzyme practical"], () =>
    renderEnzymeExperimentSetup(),
  ),
  item("respiration_experiment_setup", "Respiration experiment setup", ["respiration experiment", "respirometer"], () =>
    renderRespirationExperimentSetup(),
  ),
  item("results_table", "Results table", ["results table", "table of results"], () => renderResultsTable()),
  item("line_graph", "Line graph", ["line graph"], () => renderLineGraph()),
  item("bar_chart", "Bar chart", ["bar chart"], () => renderBarChart()),
  item("histogram", "Histogram", ["histogram"], () => renderHistogram()),
  item(
    "practical_errors_improvements",
    "Practical errors and improvements",
    ["errors and improvements", "practical improvements", "sources of error"],
    () => renderPracticalErrorsImprovements(),
  ),
];

function item(kind: string, title: string, keywords: string[], render: (args: BiologyRenderArgs) => VisualResult) {
  return { kind, title, keywords, render };
}

function classifyBiologyVisual(args: {
  prompt: string;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  requestedVisualType: string;
}): BiologyVisualKind {
  const requested = clean(args.requestedVisualType).toLowerCase();

  if (requested && requested !== "auto" && requested !== "none" && requested !== "svg_diagram") {
    const direct = BIOLOGY_VISUAL_CATALOG.find((entry) => entry.kind === requested);
    if (direct) return direct.kind;
  }

  const text = `${args.prompt} ${args.subject || ""} ${args.topic || ""} ${args.subtopic || ""}`.toLowerCase();

  const match = BIOLOGY_VISUAL_CATALOG.find((entry) =>
    entry.keywords.some((keyword) => text.includes(keyword.toLowerCase())),
  );

  return match?.kind || "exam_card";
}

function renderBiologyVisual(kind: BiologyVisualKind, args: BiologyRenderArgs): VisualResult {
  const match = BIOLOGY_VISUAL_CATALOG.find((entry) => entry.kind === kind);
  if (match) return match.render(args);
  return renderExamCard(args.subtopic || args.topic || "Biology visual", args.prompt);
}

const SVG_OPEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">`;

const STYLE = `
<defs>
  <style>
    .bg{fill:#ffffff}
    .title{fill:#111827;font:800 25px Arial,sans-serif}
    .subtitle{fill:#475569;font:13px Arial,sans-serif}
    .label{fill:#111827;font:700 13px Arial,sans-serif}
    .small{fill:#334155;font:12px Arial,sans-serif}
    .tiny{fill:#475569;font:11px Arial,sans-serif}
    .outline{stroke:#111827;stroke-width:2;fill:none}
    .thin{stroke:#475569;stroke-width:1.5;fill:none}
    .leader{stroke:#7c3aed;stroke-width:1.5;stroke-dasharray:4 3;fill:none}
    .purple{stroke:#7c3aed;fill:#ede9fe}
    .green{stroke:#166534;fill:#dcfce7}
    .blue{stroke:#1d4ed8;fill:#dbeafe}
    .red{stroke:#b91c1c;fill:#fee2e2}
    .yellow{stroke:#b45309;fill:#fef3c7}
    .grey{stroke:#334155;fill:#f8fafc}
  </style>
  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0,0 L10,5 L0,10 z" fill="#7c3aed"/>
  </marker>
  <marker id="blackArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0,0 L10,5 L0,10 z" fill="#111827"/>
  </marker>
</defs>
<rect class="bg" width="800" height="500"/>
`;

function wrapSvg(title: string, inner: string, caption = "") {
  return `${SVG_OPEN}${STYLE}
  <text class="title" x="40" y="42">${esc(title)}</text>
  ${caption ? `<text class="subtitle" x="40" y="64">${esc(caption)}</text>` : ""}
  ${inner}
</svg>`;
}

function labelBox(text: string, x: number, y: number, targetX: number, targetY: number) {
  return `
  <path class="leader" d="M ${targetX} ${targetY} L ${x} ${y}"/>
  <circle cx="${targetX}" cy="${targetY}" r="4" fill="#06b6d4"/>
  <rect x="${x - 65}" y="${y - 16}" width="130" height="28" rx="8" fill="#ffffff" stroke="#7c3aed"/>
  <text class="small" x="${x}" y="${y + 3}" text-anchor="middle" font-weight="700">${esc(text)}</text>
  `;
}

function node(text: string, x: number, y: number, fill: string, stroke: string) {
  return `
  <rect x="${x - 68}" y="${y - 28}" width="136" height="56" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
  <text class="small" x="${x}" y="${y + 4}" text-anchor="middle" font-weight="700">${esc(shortText(text, 16))}</text>
  `;
}

function arrow(x1: number, y1: number, x2: number, y2: number) {
  return `<path d="M ${x1} ${y1} L ${x2} ${y2}" stroke="#111827" stroke-width="3" marker-end="url(#blackArrow)"/>`;
}

function result(
  title: string,
  description: string,
  visualType: string,
  svgCode: string,
  labels: unknown[] = [],
): VisualResult {
  return {
    title,
    description,
    visualType,
    svgCode: sanitizeSvg(svgCode),
    labels,
    qualityScore: scoreSvg(svgCode),
  };
}

function renderAnimalCell(): VisualResult {
  const labels = ["Cell membrane", "Cytoplasm", "Nucleus", "Mitochondrion", "Ribosomes"];

  const inner = `
  <path d="M260 235 C285 150, 430 135, 520 190 C610 245, 545 375, 400 385 C270 395, 210 310, 260 235 Z"
    fill="#fef3c7" stroke="#b45309" stroke-width="4"/>
  <circle cx="405" cy="260" r="48" fill="#fde68a" stroke="#92400e" stroke-width="3"/>
  <circle cx="405" cy="260" r="17" fill="#92400e"/>
  <ellipse cx="485" cy="230" rx="30" ry="14" fill="#fecaca" stroke="#b91c1c" stroke-width="2"/>
  <ellipse cx="335" cy="325" rx="28" ry="13" fill="#fecaca" stroke="#b91c1c" stroke-width="2"/>
  ${Array.from({ length: 14 })
    .map((_, i) => `<circle cx="${310 + (i % 7) * 30}" cy="${205 + Math.floor(i / 7) * 125}" r="4" fill="#7c2d12"/>`)
    .join("")}
  ${labelBox("Cell membrane", 145, 125, 285, 200)}
  ${labelBox("Cytoplasm", 145, 345, 360, 315)}
  ${labelBox("Nucleus", 660, 125, 405, 260)}
  ${labelBox("Mitochondrion", 660, 245, 485, 230)}
  ${labelBox("Ribosomes", 660, 370, 430, 330)}
  `;

  return result("Animal cell", "Labelled animal cell.", "animal_cell", wrapSvg("Animal cell", inner), labels);
}

function renderPlantCell(): VisualResult {
  const labels = ["Cell wall", "Cell membrane", "Vacuole", "Nucleus", "Chloroplast", "Cytoplasm"];

  const inner = `
  <rect x="250" y="145" width="320" height="230" rx="12" fill="#bbf7d0" stroke="#166534" stroke-width="6"/>
  <rect x="263" y="158" width="294" height="204" rx="9" fill="#dcfce7" stroke="#22c55e" stroke-width="3"/>
  <rect x="315" y="200" width="190" height="120" rx="18" fill="#dbeafe" stroke="#2563eb" stroke-width="3"/>
  <circle cx="465" cy="190" r="26" fill="#fde68a" stroke="#b45309" stroke-width="3"/>
  <circle cx="465" cy="190" r="9" fill="#92400e"/>
  <ellipse cx="335" cy="340" rx="22" ry="12" fill="#16a34a" stroke="#14532d" stroke-width="2"/>
  <ellipse cx="405" cy="340" rx="22" ry="12" fill="#16a34a" stroke="#14532d" stroke-width="2"/>
  <ellipse cx="475" cy="340" rx="22" ry="12" fill="#16a34a" stroke="#14532d" stroke-width="2"/>
  ${labelBox("Cell wall", 145, 110, 255, 160)}
  ${labelBox("Cell membrane", 145, 225, 265, 230)}
  ${labelBox("Vacuole", 660, 255, 505, 260)}
  ${labelBox("Nucleus", 660, 125, 465, 190)}
  ${labelBox("Chloroplast", 145, 380, 335, 340)}
  ${labelBox("Cytoplasm", 660, 390, 530, 350)}
  `;

  return result("Plant cell", "Labelled plant cell.", "plant_cell", wrapSvg("Plant cell", inner), labels);
}

function renderBacterialCell(): VisualResult {
  const labels = ["Capsule", "Cell wall", "Cell membrane", "DNA loop", "Plasmid", "Cytoplasm", "Flagellum"];

  const inner = `
  <ellipse cx="390" cy="260" rx="185" ry="95" fill="#e0f2fe" stroke="#0369a1" stroke-width="8"/>
  <ellipse cx="390" cy="260" rx="165" ry="78" fill="#f0f9ff" stroke="#0284c7" stroke-width="4"/>
  <path d="M315 258 C350 210, 430 210, 465 258 C430 310, 350 310, 315 258 Z" fill="none" stroke="#7c2d12" stroke-width="5"/>
  <circle cx="470" cy="290" r="18" fill="none" stroke="#7c2d12" stroke-width="4"/>
  ${Array.from({ length: 18 })
    .map((_, i) => `<circle cx="${285 + (i % 9) * 25}" cy="${230 + Math.floor(i / 9) * 60}" r="3" fill="#334155"/>`)
    .join("")}
  <path d="M570 260 C640 230, 690 235, 735 190" fill="none" stroke="#111827" stroke-width="5"/>
  ${labelBox("Capsule", 135, 120, 250, 205)}
  ${labelBox("Cell wall", 135, 220, 245, 245)}
  ${labelBox("Cell membrane", 135, 335, 270, 285)}
  ${labelBox("DNA loop", 660, 135, 390, 258)}
  ${labelBox("Plasmid", 660, 245, 470, 290)}
  ${labelBox("Cytoplasm", 660, 355, 380, 315)}
  ${labelBox("Flagellum", 655, 425, 705, 210)}
  `;

  return result(
    "Bacterial cell",
    "Labelled bacterial cell.",
    "bacterial_cell",
    wrapSvg("Bacterial cell", inner),
    labels,
  );
}

function renderRootHairCell(): VisualResult {
  return organDiagram(
    "Root hair cell",
    "root_hair_cell",
    `
    <path d="M260 250 C270 170, 410 170, 430 250 C510 250, 620 235, 690 225 C620 260, 510 280, 430 280 C395 360, 275 340, 260 250 Z"
      fill="#dcfce7" stroke="#166534" stroke-width="4"/>
    <circle cx="350" cy="260" r="25" fill="#fde68a" stroke="#b45309" stroke-width="3"/>
    <path d="M250 390 C360 420, 500 420, 615 390" stroke="#92400e" stroke-width="8" fill="none"/>
    `,
    [
      ["Root hair", 140, 150, 635, 230],
      ["Cell wall", 140, 250, 280, 210],
      ["Cell membrane", 140, 345, 300, 280],
      ["Nucleus", 660, 145, 350, 260],
      ["Large surface area", 660, 340, 620, 240],
    ],
  );
}

function renderCiliatedCell(): VisualResult {
  return organDiagram(
    "Ciliated cell",
    "ciliated_cell",
    `
    <rect x="255" y="190" width="290" height="150" rx="38" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <circle cx="400" cy="270" r="28" fill="#fde68a" stroke="#b45309" stroke-width="3"/>
    ${Array.from({ length: 12 })
      .map(
        (_, i) =>
          `<path d="M${275 + i * 23} 190 C${265 + i * 23} 150, ${285 + i * 23} 135, ${275 + i * 23} 100" stroke="#1d4ed8" stroke-width="4" fill="none"/>`,
      )
      .join("")}
    `,
    [
      ["Cilia", 140, 120, 360, 125],
      ["Cell membrane", 140, 235, 260, 225],
      ["Cytoplasm", 660, 235, 500, 260],
      ["Nucleus", 660, 345, 400, 270],
    ],
  );
}

function renderXylemVessel(): VisualResult {
  return organDiagram(
    "Xylem vessel",
    "xylem_vessel",
    `
    <rect x="315" y="110" width="170" height="310" rx="18" fill="#fef3c7" stroke="#92400e" stroke-width="6"/>
    ${[150, 205, 260, 315, 370].map((y) => `<ellipse cx="400" cy="${y}" rx="78" ry="20" fill="none" stroke="#92400e" stroke-width="5"/>`).join("")}
    <path d="M400 390 L400 140" stroke="#1d4ed8" stroke-width="6" marker-end="url(#blackArrow)"/>
    `,
    [
      ["Lignified wall", 150, 145, 320, 150],
      ["Hollow lumen", 650, 230, 400, 250],
      ["Water flow", 150, 360, 400, 165],
      ["No cytoplasm", 650, 360, 475, 370],
    ],
  );
}

function renderRedBloodCell(): VisualResult {
  return organDiagram(
    "Red blood cell",
    "red_blood_cell",
    `
    <ellipse cx="400" cy="255" rx="170" ry="105" fill="#fee2e2" stroke="#b91c1c" stroke-width="6"/>
    <ellipse cx="400" cy="255" rx="85" ry="42" fill="#fecaca" stroke="#ef4444" stroke-width="2"/>
    `,
    [
      ["Biconcave shape", 145, 145, 330, 210],
      ["Haemoglobin", 650, 145, 430, 255],
      ["No nucleus", 145, 350, 400, 255],
      ["Large surface area", 650, 350, 490, 290],
    ],
  );
}

function renderWhiteBloodCell(): VisualResult {
  return organDiagram(
    "White blood cell",
    "white_blood_cell",
    `
    <path d="M300 205 C340 145, 465 145, 510 220 C555 300, 490 370, 395 360 C290 350, 250 275, 300 205 Z"
      fill="#f8fafc" stroke="#334155" stroke-width="5"/>
    <path d="M360 250 C330 210, 390 190, 420 225 C455 205, 490 250, 455 285 C420 325, 370 300, 360 250 Z"
      fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <circle cx="510" cy="180" r="18" fill="#fee2e2" stroke="#b91c1c" stroke-width="3"/>
    `,
    [
      ["Cell membrane", 145, 170, 305, 210],
      ["Cytoplasm", 145, 330, 390, 320],
      ["Nucleus", 660, 190, 420, 250],
      ["Pathogen", 660, 320, 510, 180],
    ],
  );
}

function renderMuscleCell(): VisualResult {
  return organDiagram(
    "Muscle cell",
    "muscle_cell",
    `
    <rect x="210" y="205" width="380" height="110" rx="55" fill="#fee2e2" stroke="#b91c1c" stroke-width="5"/>
    ${Array.from({ length: 9 })
      .map(
        (_, i) =>
          `<line x1="${240 + i * 38}" y1="210" x2="${260 + i * 38}" y2="315" stroke="#991b1b" stroke-width="3"/>`,
      )
      .join("")}
    ${[300, 400, 500].map((x) => `<ellipse cx="${x}" cy="260" rx="22" ry="12" fill="#fecaca" stroke="#991b1b"/>`).join("")}
    `,
    [
      ["Muscle fibre", 145, 170, 300, 220],
      ["Striations", 660, 170, 425, 245],
      ["Mitochondria", 145, 360, 400, 260],
      ["Contracts", 660, 360, 555, 260],
    ],
  );
}

function renderSpermCell(): VisualResult {
  return organDiagram(
    "Sperm cell",
    "sperm_cell",
    `
    <ellipse cx="310" cy="250" rx="55" ry="38" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <circle cx="310" cy="250" r="22" fill="#fde68a" stroke="#b45309" stroke-width="3"/>
    <rect x="360" y="238" width="70" height="24" rx="12" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
    <path d="M430 250 C520 210, 600 290, 690 250" stroke="#111827" stroke-width="6" fill="none"/>
    `,
    [
      ["Head", 145, 160, 310, 230],
      ["Nucleus", 145, 345, 310, 250],
      ["Middle piece", 660, 160, 395, 250],
      ["Tail", 660, 345, 610, 260],
    ],
  );
}

function renderEggCell(): VisualResult {
  return organDiagram(
    "Egg cell",
    "egg_cell",
    `
    <circle cx="400" cy="260" r="130" fill="#fef3c7" stroke="#b45309" stroke-width="5"/>
    <circle cx="400" cy="260" r="95" fill="#fde68a" stroke="#b45309" stroke-width="2"/>
    <circle cx="435" cy="235" r="30" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <circle cx="400" cy="260" r="142" fill="none" stroke="#92400e" stroke-width="4" stroke-dasharray="8 6"/>
    `,
    [
      ["Jelly coat", 145, 135, 290, 170],
      ["Cell membrane", 145, 350, 295, 285],
      ["Cytoplasm", 660, 350, 380, 300],
      ["Nucleus", 660, 135, 435, 235],
      ["Food store", 400, 430, 390, 310],
    ],
  );
}

function renderMicroscopeFieldOfView(): VisualResult {
  const inner = `
  <circle cx="400" cy="255" r="165" fill="#f8fafc" stroke="#111827" stroke-width="5"/>
  ${[310, 380, 455, 500, 350, 430].map((x, i) => `<ellipse cx="${x}" cy="${200 + (i % 3) * 50}" rx="34" ry="22" fill="#dcfce7" stroke="#166534" stroke-width="2"/>`).join("")}
  <line x1="240" y1="430" x2="560" y2="430" stroke="#111827" stroke-width="4"/>
  <text class="small" x="400" y="455" text-anchor="middle">field diameter</text>
  ${labelBox("Field of view", 145, 145, 270, 150)}
  ${labelBox("Specimen cells", 660, 180, 455, 250)}
  ${labelBox("Diameter", 660, 430, 500, 430)}
  `;

  return result(
    "Microscope field of view",
    "Microscope field of view with cells.",
    "microscope_field_of_view",
    wrapSvg("Microscope field of view", inner),
    ["Field of view", "Specimen cells", "Diameter"],
  );
}

function renderBiologicalDrawing(): VisualResult {
  const inner = `
  <path d="M310 150 C420 115, 540 185, 500 300 C455 420, 295 385, 280 270 C260 205, 275 170, 310 150 Z"
    fill="none" stroke="#111827" stroke-width="4"/>
  <path d="M345 180 C410 165, 470 205, 455 280 C435 350, 340 335, 325 270 C315 225, 320 195, 345 180 Z"
    fill="none" stroke="#111827" stroke-width="2"/>
  <line x1="470" y1="210" x2="640" y2="170" stroke="#111827" stroke-width="2"/>
  <text class="small" x="650" y="174">clear label line</text>
  <line x1="455" y1="290" x2="640" y2="310" stroke="#111827" stroke-width="2"/>
  <text class="small" x="650" y="314">no shading</text>
  <text class="small" x="400" y="430" text-anchor="middle">Biological drawing: clear outline, single lines, labels to the right.</text>
  `;

  return result(
    "Biological drawing",
    "Correct style for biological line drawings.",
    "biological_drawing",
    wrapSvg("Biological drawing", inner),
    ["Outline", "Label line", "No shading"],
  );
}

function renderDiffusionGradient(): VisualResult {
  const inner = `
  <rect x="120" y="140" width="560" height="230" rx="22" fill="#f8fafc" stroke="#334155" stroke-width="3"/>
  ${Array.from({ length: 32 })
    .map((_, i) => `<circle cx="${165 + (i % 8) * 25}" cy="${180 + Math.floor(i / 8) * 42}" r="7" fill="#1d4ed8"/>`)
    .join("")}
  ${Array.from({ length: 8 })
    .map((_, i) => `<circle cx="${480 + (i % 4) * 38}" cy="${195 + Math.floor(i / 4) * 70}" r="7" fill="#1d4ed8"/>`)
    .join("")}
  <path d="M330 255 L510 255" stroke="#111827" stroke-width="5" marker-end="url(#blackArrow)"/>
  ${labelBox("High concentration", 175, 105, 220, 180)}
  ${labelBox("Low concentration", 625, 105, 545, 200)}
  ${labelBox("Net diffusion", 400, 430, 430, 255)}
  `;

  return result(
    "Diffusion gradient",
    "Particles moving down a concentration gradient.",
    "diffusion_gradient",
    wrapSvg("Diffusion gradient", inner),
    ["High concentration", "Low concentration", "Net diffusion"],
  );
}

function renderOsmosisMembrane(): VisualResult {
  const inner = `
  <rect x="140" y="125" width="520" height="260" rx="20" fill="#f8fafc" stroke="#334155" stroke-width="3"/>
  <line x1="400" y1="125" x2="400" y2="385" stroke="#7c3aed" stroke-width="7" stroke-dasharray="12 10"/>
  ${Array.from({ length: 24 })
    .map((_, i) => `<circle cx="${175 + (i % 6) * 30}" cy="${160 + Math.floor(i / 6) * 48}" r="6" fill="#60a5fa"/>`)
    .join("")}
  ${Array.from({ length: 8 })
    .map((_, i) => `<circle cx="${470 + (i % 4) * 42}" cy="${175 + Math.floor(i / 4) * 80}" r="9" fill="#1d4ed8"/>`)
    .join("")}
  <path d="M315 255 L500 255" stroke="#111827" stroke-width="5" marker-end="url(#blackArrow)"/>
  ${labelBox("Water molecules", 170, 90, 240, 165)}
  ${labelBox("Partially permeable membrane", 400, 430, 400, 255)}
  ${labelBox("More concentrated solution", 635, 90, 540, 175)}
  ${labelBox("Net osmosis", 525, 430, 450, 255)}
  `;

  return result(
    "Osmosis through a membrane",
    "Water movement through a partially permeable membrane.",
    "osmosis_membrane",
    wrapSvg("Osmosis", inner),
    ["Water molecules", "Partially permeable membrane", "More concentrated solution", "Net osmosis"],
  );
}

function renderOsmosisPotato(): VisualResult {
  const inner = `
  <rect x="135" y="140" width="145" height="235" rx="12" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <rect x="328" y="140" width="145" height="235" rx="12" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <rect x="520" y="140" width="145" height="235" rx="12" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <rect x="185" y="190" width="42" height="140" rx="12" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <rect x="378" y="205" width="42" height="110" rx="12" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <rect x="570" y="175" width="42" height="165" rx="12" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <text class="label" x="207" y="405" text-anchor="middle">Water</text>
  <text class="label" x="400" y="405" text-anchor="middle">Sugar solution</text>
  <text class="label" x="592" y="405" text-anchor="middle">Different concentration</text>
  ${labelBox("Potato strip", 400, 95, 400, 205)}
  ${labelBox("Measure length/mass", 665, 250, 592, 340)}
  `;

  return result(
    "Osmosis in potato strips",
    "Osmosis practical using potato strips.",
    "osmosis_potato",
    wrapSvg("Osmosis in potato strips", inner),
    ["Potato strip", "Water", "Sugar solution", "Measure length/mass"],
  );
}

function renderActiveTransport(): VisualResult {
  return processDiagram(
    "Active transport",
    "active_transport",
    ["Low concentration", "Carrier protein", "Energy from respiration", "High concentration"],
    "Movement against a concentration gradient.",
  );
}

function renderWaterUptakeRootHair(): VisualResult {
  const inner = `
  <path d="M280 265 C300 185, 420 190, 445 265 C525 260, 610 240, 690 220 C610 270, 525 300, 445 290 C420 360, 300 350, 280 265 Z"
    fill="#dcfce7" stroke="#166534" stroke-width="4"/>
  <path d="M95 265 L270 265" stroke="#1d4ed8" stroke-width="5" marker-end="url(#blackArrow)"/>
  <path d="M445 265 L565 265" stroke="#1d4ed8" stroke-width="5" marker-end="url(#blackArrow)"/>
  <rect x="565" y="215" width="70" height="120" rx="18" fill="#fef3c7" stroke="#92400e" stroke-width="4"/>
  ${labelBox("Soil water", 135, 180, 110, 265)}
  ${labelBox("Root hair cell", 150, 360, 355, 280)}
  ${labelBox("Osmosis", 400, 120, 270, 265)}
  ${labelBox("Xylem", 665, 345, 600, 270)}
  `;

  return result(
    "Water uptake by root hair",
    "Water moves by osmosis into root hair cells and then xylem.",
    "water_uptake_root_hair",
    wrapSvg("Water uptake by root hair", inner),
    ["Soil water", "Root hair cell", "Osmosis", "Xylem"],
  );
}

function renderEnzymeLockKey(): VisualResult {
  const inner = `
  <path d="M130 260 C150 160, 300 155, 340 230 C315 235, 305 260, 330 280 C300 355, 155 360, 130 260 Z"
    fill="#ede9fe" stroke="#7c3aed" stroke-width="4"/>
  <path d="M315 230 C280 235, 280 280, 330 280" fill="#ffffff" stroke="#7c3aed" stroke-width="3"/>
  <rect x="425" y="210" width="75" height="75" rx="18" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <path d="M355 260 L415 260" stroke="#111827" stroke-width="4" marker-end="url(#blackArrow)"/>
  <path d="M535 260 L600 260" stroke="#111827" stroke-width="4" marker-end="url(#blackArrow)"/>
  <circle cx="655" cy="235" r="28" fill="#bbf7d0" stroke="#166534" stroke-width="3"/>
  <circle cx="700" cy="285" r="28" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  ${labelBox("Enzyme", 150, 115, 220, 210)}
  ${labelBox("Active site", 370, 145, 320, 255)}
  ${labelBox("Substrate", 475, 150, 460, 245)}
  ${labelBox("Products", 675, 150, 655, 235)}
  `;

  return result(
    "Lock and key hypothesis",
    "Enzyme, active site, substrate and products.",
    "enzyme_lock_key",
    wrapSvg("Lock and key hypothesis", inner),
    ["Enzyme", "Active site", "Substrate", "Products"],
  );
}

function renderEnzymeTemperatureGraph(): VisualResult {
  return graphDiagram(
    "Enzyme activity and temperature",
    "enzyme_activity_temperature_graph",
    "Temperature / °C",
    "Rate of reaction",
    "M110 390 C185 350, 260 260, 350 175 C430 105, 490 155, 530 300 C560 380, 620 410, 710 420",
  );
}

function renderEnzymePhGraph(): VisualResult {
  return graphDiagram(
    "Enzyme activity and pH",
    "enzyme_activity_ph_graph",
    "pH",
    "Rate of reaction",
    "M110 410 C220 395, 300 270, 400 130 C505 270, 585 395, 710 410",
  );
}

function renderDigestiveSystem(): VisualResult {
  const inner = `
  <circle cx="390" cy="90" r="24" fill="#fef3c7" stroke="#92400e" stroke-width="3"/>
  <path d="M390 115 C390 165, 395 195, 410 230" stroke="#92400e" stroke-width="10" fill="none"/>
  <path d="M410 230 C480 205, 535 265, 460 310 C410 340, 365 290, 410 230 Z" fill="#fecaca" stroke="#991b1b" stroke-width="3"/>
  <path d="M315 210 C285 235, 285 290, 330 300 C370 285, 370 230, 315 210 Z" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <ellipse cx="385" cy="325" rx="75" ry="35" fill="#fde68a" stroke="#b45309" stroke-width="3"/>
  <path d="M315 350 C250 365, 250 445, 390 445 C535 445, 540 360, 465 350" fill="none" stroke="#7c3aed" stroke-width="18"/>
  <path d="M340 350 C360 370, 315 390, 350 410 C390 435, 455 390, 420 365" fill="none" stroke="#16a34a" stroke-width="12"/>
  <line x1="390" y1="445" x2="390" y2="470" stroke="#111827" stroke-width="10"/>
  ${labelBox("Mouth", 145, 90, 390, 90)}
  ${labelBox("Oesophagus", 145, 180, 395, 160)}
  ${labelBox("Stomach", 665, 240, 460, 270)}
  ${labelBox("Liver", 145, 270, 315, 240)}
  ${labelBox("Pancreas", 665, 325, 385, 325)}
  ${labelBox("Small intestine", 665, 420, 390, 395)}
  ${labelBox("Large intestine", 145, 405, 300, 380)}
  ${labelBox("Rectum", 400, 485, 390, 465)}
  `;

  return result(
    "Digestive system",
    "Simplified digestive system.",
    "digestive_system",
    wrapSvg("Digestive system", inner),
    ["Mouth", "Oesophagus", "Stomach", "Liver", "Pancreas", "Small intestine", "Large intestine", "Rectum"],
  );
}

function renderTeethTypes(): VisualResult {
  const inner = `
  ${toothShape(170, 210, "Incisor", "M170 145 L205 145 L215 310 L160 310 Z")}
  ${toothShape(325, 210, "Canine", "M325 140 L370 140 L390 310 L300 310 Z")}
  ${toothShape(485, 210, "Premolar", "M455 150 C485 120, 530 120, 560 150 L540 315 L475 315 Z")}
  ${toothShape(640, 210, "Molar", "M590 155 C610 115, 670 115, 700 155 L690 315 L600 315 Z")}
  `;

  return result(
    "Types of teeth",
    "Incisor, canine, premolar and molar.",
    "teeth_types",
    wrapSvg("Types of teeth", inner),
    ["Incisor", "Canine", "Premolar", "Molar"],
  );
}

function toothShape(x: number, y: number, label: string, d: string) {
  return `
  <path d="${d}" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
  <text class="label" x="${x}" y="365" text-anchor="middle">${esc(label)}</text>
  `;
}

function renderToothStructure(): VisualResult {
  return organDiagram(
    "Tooth structure",
    "tooth_structure",
    `
    <path d="M350 120 C400 75, 460 120, 455 205 C450 300, 435 390, 400 420 C365 390, 350 300, 345 205 C340 160, 335 135, 350 120 Z"
      fill="#f8fafc" stroke="#334155" stroke-width="5"/>
    <path d="M372 145 C400 120, 430 145, 428 205 C425 285, 415 340, 400 360 C385 340, 375 285, 372 205 C370 175, 368 155, 372 145 Z"
      fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
    <path d="M390 180 C400 165, 415 180, 415 235 C415 295, 405 325, 400 335 C395 325, 385 295, 385 235 C385 205, 383 190, 390 180 Z"
      fill="#fee2e2" stroke="#b91c1c" stroke-width="3"/>
    <line x1="310" y1="270" x2="490" y2="270" stroke="#16a34a" stroke-width="5"/>
    `,
    [
      ["Enamel", 150, 125, 350, 130],
      ["Dentine", 650, 155, 425, 170],
      ["Pulp cavity", 650, 280, 400, 245],
      ["Gum", 150, 300, 330, 270],
      ["Root", 400, 465, 400, 390],
    ],
  );
}

function renderVillus(): VisualResult {
  return organDiagram(
    "Villus structure",
    "villus",
    `
    <path d="M335 390 C310 310, 320 155, 400 105 C480 155, 490 310, 465 390 Z" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
    <path d="M390 140 C370 210, 370 330, 395 380" stroke="#1d4ed8" stroke-width="8" fill="none"/>
    <path d="M415 140 C445 220, 440 315, 405 380" stroke="#ef4444" stroke-width="6" fill="none"/>
    <path d="M400 150 C400 240, 400 310, 400 380" stroke="#16a34a" stroke-width="10" fill="none"/>
    `,
    [
      ["Epithelium", 145, 145, 345, 185],
      ["Capillaries", 665, 180, 420, 230],
      ["Lacteal", 665, 315, 400, 275],
      ["Thin wall", 145, 315, 335, 300],
      ["Large surface area", 400, 440, 400, 115],
    ],
  );
}

function renderPeristalsis(): VisualResult {
  const inner = `
  <path d="M120 250 C220 210, 300 290, 400 250 C500 210, 580 290, 680 250" stroke="#b45309" stroke-width="42" fill="none"/>
  <circle cx="370" cy="250" r="35" fill="#fef3c7" stroke="#92400e" stroke-width="4"/>
  <path d="M265 160 L325 220" stroke="#b91c1c" stroke-width="5" marker-end="url(#blackArrow)"/>
  <path d="M520 340 L455 275" stroke="#1d4ed8" stroke-width="5" marker-end="url(#blackArrow)"/>
  <path d="M420 250 L540 250" stroke="#111827" stroke-width="5" marker-end="url(#blackArrow)"/>
  <text class="small" x="275" y="150">circular muscles contract</text>
  <text class="small" x="530" y="360">muscles relax ahead</text>
  <text class="small" x="500" y="235">food bolus moves</text>
  `;

  return result(
    "Peristalsis",
    "Wave-like muscle contraction moves food along the gut.",
    "peristalsis",
    wrapSvg("Peristalsis", inner),
    ["Circular muscles contract", "Food bolus", "Movement"],
  );
}

function renderBileEmulsification(): VisualResult {
  const inner = `
  <circle cx="220" cy="250" r="70" fill="#fef3c7" stroke="#b45309" stroke-width="4"/>
  <path d="M320 250 L440 250" stroke="#111827" stroke-width="5" marker-end="url(#blackArrow)"/>
  ${[510, 570, 630, 540, 605].map((x, i) => `<circle cx="${x}" cy="${215 + (i % 2) * 70}" r="26" fill="#fde68a" stroke="#b45309" stroke-width="3"/>`).join("")}
  <text class="label" x="220" y="355" text-anchor="middle">Large fat droplet</text>
  <text class="label" x="575" y="355" text-anchor="middle">Small droplets</text>
  <text class="small" x="400" y="230" text-anchor="middle">bile</text>
  `;

  return result(
    "Bile and emulsification",
    "Bile breaks large fat droplets into smaller droplets.",
    "liver_bile_emulsification",
    wrapSvg("Bile and emulsification", inner),
    ["Large fat droplet", "Bile", "Small droplets"],
  );
}

function renderFoodTests(): VisualResult {
  const inner = `
  ${testTube(150, 190, "#1d4ed8", "Iodine", "Starch")}
  ${testTube(315, 190, "#dc2626", "Benedict's", "Sugar")}
  ${testTube(480, 190, "#7c3aed", "Biuret", "Protein")}
  ${testTube(645, 190, "#e5e7eb", "Ethanol", "Fat")}
  <text class="tiny" x="400" y="455" text-anchor="middle">Positive results: blue-black, brick-red, purple, white emulsion.</text>
  `;

  return result("Food tests", "Food test apparatus and positive results.", "food_tests", wrapSvg("Food tests", inner), [
    "Iodine",
    "Benedict's",
    "Biuret",
    "Ethanol",
  ]);
}

function testTube(x: number, y: number, colour: string, reagent: string, food: string) {
  return `
  <path d="M${x - 25} ${y} L${x - 20} 330 C${x - 10} 365, ${x + 10} 365, ${x + 20} 330 L${x + 25} ${y}" fill="#f8fafc" stroke="#334155" stroke-width="3"/>
  <path d="M${x - 18} 285 L${x + 18} 285 L${x + 14} 330 C${x + 6} 350, ${x - 6} 350, ${x - 14} 330 Z" fill="${colour}" opacity="0.75"/>
  <text class="small" x="${x}" y="385" text-anchor="middle">${esc(reagent)}</text>
  <text class="tiny" x="${x}" y="405" text-anchor="middle">${esc(food)}</text>
  `;
}

function renderLeafCrossSection(): VisualResult {
  const inner = `
  <rect x="210" y="115" width="390" height="28" fill="#bbf7d0" stroke="#166534" stroke-width="2"/>
  <rect x="210" y="143" width="390" height="45" fill="#dcfce7" stroke="#166534" stroke-width="2"/>
  ${Array.from({ length: 8 })
    .map((_, i) => `<rect x="${225 + i * 45}" y="195" width="26" height="90" rx="10" fill="#86efac" stroke="#166534"/>`)
    .join("")}
  <rect x="210" y="290" width="390" height="100" fill="#ecfdf5" stroke="#166534" stroke-width="2"/>
  ${Array.from({ length: 14 })
    .map(
      (_, i) =>
        `<circle cx="${235 + (i % 7) * 52}" cy="${315 + Math.floor(i / 7) * 42}" r="14" fill="#bbf7d0" stroke="#166534"/>`,
    )
    .join("")}
  <ellipse cx="405" cy="340" rx="58" ry="35" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>
  <rect x="210" y="390" width="390" height="32" fill="#bbf7d0" stroke="#166534" stroke-width="2"/>
  <ellipse cx="500" cy="407" rx="28" ry="11" fill="#86efac" stroke="#166534" stroke-width="2"/>
  <ellipse cx="532" cy="407" rx="28" ry="11" fill="#86efac" stroke="#166534" stroke-width="2"/>
  <path d="M515 407 L518 407" stroke="#111827" stroke-width="4"/>
  ${labelBox("Cuticle", 120, 110, 230, 115)}
  ${labelBox("Upper epidermis", 675, 130, 590, 160)}
  ${labelBox("Palisade layer", 125, 245, 260, 230)}
  ${labelBox("Spongy layer", 675, 315, 570, 325)}
  ${labelBox("Vascular bundle", 135, 390, 405, 340)}
  ${labelBox("Stoma", 675, 420, 520, 407)}
  `;

  return result(
    "Leaf cross-section",
    "Leaf cross-section showing tissues.",
    "leaf_cross_section",
    wrapSvg("Leaf cross-section", inner),
    ["Cuticle", "Upper epidermis", "Palisade layer", "Spongy layer", "Vascular bundle", "Stoma"],
  );
}

function renderStomata(): VisualResult {
  const inner = `
  <rect x="180" y="130" width="440" height="250" rx="20" fill="#ecfdf5" stroke="#166534" stroke-width="2"/>
  <ellipse cx="360" cy="255" rx="75" ry="120" fill="#86efac" stroke="#166534" stroke-width="4"/>
  <ellipse cx="440" cy="255" rx="75" ry="120" fill="#86efac" stroke="#166534" stroke-width="4"/>
  <ellipse cx="400" cy="255" rx="28" ry="105" fill="#ffffff" stroke="#111827" stroke-width="3"/>
  ${Array.from({ length: 8 })
    .map(
      (_, i) =>
        `<circle cx="${i < 4 ? 335 + (i % 2) * 35 : 425 + (i % 2) * 35}" cy="${200 + Math.floor((i % 4) / 2) * 65}" r="8" fill="#16a34a" stroke="#14532d"/>`,
    )
    .join("")}
  ${labelBox("Guard cell", 130, 170, 350, 210)}
  ${labelBox("Stomatal pore", 670, 250, 400, 255)}
  ${labelBox("Chloroplast", 130, 355, 335, 265)}
  ${labelBox("Epidermal cell", 670, 130, 590, 150)}
  `;

  return result("Stomata", "Guard cells and stomatal pore.", "stomata", wrapSvg("Stomata", inner), [
    "Guard cell",
    "Stomatal pore",
    "Chloroplast",
    "Epidermal cell",
  ]);
}

function renderPhotosynthesisSetup(): VisualResult {
  const inner = `
  <circle cx="120" cy="130" r="42" fill="#fde68a" stroke="#b45309" stroke-width="4"/>
  <path d="M155 160 L245 225" stroke="#f59e0b" stroke-width="4" marker-end="url(#blackArrow)"/>
  <rect x="300" y="250" width="210" height="135" rx="14" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <line x1="405" y1="330" x2="405" y2="210" stroke="#166534" stroke-width="8"/>
  <ellipse cx="370" cy="255" rx="45" ry="18" fill="#22c55e" stroke="#166534" stroke-width="2" transform="rotate(-25 370 255)"/>
  <ellipse cx="440" cy="255" rx="45" ry="18" fill="#22c55e" stroke="#166534" stroke-width="2" transform="rotate(25 440 255)"/>
  <rect x="360" y="385" width="90" height="35" fill="#92400e"/>
  ${Array.from({ length: 8 })
    .map(
      (_, i) =>
        `<circle cx="${450 + (i % 3) * 18}" cy="${210 - i * 13}" r="${5 + (i % 2)}" fill="#93c5fd" stroke="#1d4ed8"/>`,
    )
    .join("")}
  <path d="M610 245 C565 245, 535 255, 510 285" stroke="#111827" stroke-width="4" marker-end="url(#blackArrow)" fill="none"/>
  <text class="label" x="650" y="245">CO₂</text>
  ${labelBox("Light", 130, 80, 120, 130)}
  ${labelBox("Plant", 650, 140, 405, 255)}
  ${labelBox("Water", 650, 360, 400, 330)}
  ${labelBox("Oxygen bubbles", 650, 70, 480, 155)}
  `;

  return result(
    "Photosynthesis setup",
    "Aquatic plant photosynthesis setup.",
    "photosynthesis_setup",
    wrapSvg("Photosynthesis setup", inner),
    ["Light", "Plant", "Water", "Oxygen bubbles"],
  );
}

function renderTestingLeafForStarch(): VisualResult {
  const inner = `
  ${beaker(145, 235, "#93c5fd", "Boil in water")}
  ${beaker(315, 235, "#fef3c7", "Ethanol")}
  ${beaker(485, 235, "#dbeafe", "Rinse")}
  ${beaker(655, 235, "#1e3a8a", "Iodine")}
  <path d="M220 250 L270 250" stroke="#111827" stroke-width="4" marker-end="url(#blackArrow)"/>
  <path d="M390 250 L440 250" stroke="#111827" stroke-width="4" marker-end="url(#blackArrow)"/>
  <path d="M560 250 L610 250" stroke="#111827" stroke-width="4" marker-end="url(#blackArrow)"/>
  <text class="tiny" x="400" y="455" text-anchor="middle">Blue-black result shows starch is present.</text>
  `;

  return result(
    "Testing a leaf for starch",
    "Leaf starch test sequence.",
    "testing_leaf_for_starch",
    wrapSvg("Testing a leaf for starch", inner),
    ["Water", "Ethanol", "Iodine", "Blue-black"],
  );
}

function beaker(x: number, y: number, fill: string, label: string) {
  return `
  <path d="M${x - 45} ${y - 80} L${x - 35} ${y + 60} L${x + 35} ${y + 60} L${x + 45} ${y - 80}" fill="#f8fafc" stroke="#334155" stroke-width="3"/>
  <rect x="${x - 32}" y="${y}" width="64" height="55" fill="${fill}" opacity="0.75"/>
  <ellipse cx="${x}" cy="${y}" rx="32" ry="8" fill="${fill}" opacity="0.75"/>
  <path d="M${x - 24} ${y + 15} C${x - 10} ${y - 10}, ${x + 20} ${y + 5}, ${x + 10} ${y + 32}" fill="#22c55e" stroke="#166534" stroke-width="2"/>
  <text class="tiny" x="${x}" y="${y + 100}" text-anchor="middle">${esc(label)}</text>
  `;
}

function renderDestarchingPlant(): VisualResult {
  const inner = `
  <rect x="240" y="120" width="320" height="250" rx="24" fill="#111827" opacity="0.9"/>
  <line x1="400" y1="330" x2="400" y2="220" stroke="#166534" stroke-width="8"/>
  <ellipse cx="365" cy="245" rx="55" ry="20" fill="#22c55e" transform="rotate(-25 365 245)"/>
  <ellipse cx="435" cy="245" rx="55" ry="20" fill="#22c55e" transform="rotate(25 435 245)"/>
  <rect x="360" y="330" width="80" height="45" fill="#92400e"/>
  ${labelBox("Dark cupboard", 155, 145, 260, 130)}
  ${labelBox("Plant", 650, 230, 400, 250)}
  ${labelBox("Stored starch used", 400, 430, 400, 330)}
  `;

  return result(
    "Destarching plant",
    "Plant kept in darkness to use stored starch.",
    "destarching_plant_setup",
    wrapSvg("Destarching plant", inner),
    ["Dark cupboard", "Plant", "Stored starch used"],
  );
}

function renderPhotosynthesisLimitingFactorsGraph(): VisualResult {
  return graphDiagram(
    "Photosynthesis limiting factors",
    "limiting_factors_photosynthesis_graph",
    "Light intensity / CO₂",
    "Rate of photosynthesis",
    "M110 390 C190 320, 260 245, 350 205 C450 160, 560 155, 710 155",
  );
}

function renderPlantWaterPathway(): VisualResult {
  return processDiagram(
    "Water pathway in a plant",
    "plant_water_pathway",
    ["Root hair", "Cortex", "Xylem", "Leaf", "Stomata"],
    "Water moves from roots to leaves and exits through stomata.",
  );
}

function renderXylemPhloem(): VisualResult {
  const inner = `
  <rect x="245" y="130" width="110" height="270" rx="22" fill="#fef3c7" stroke="#92400e" stroke-width="5"/>
  <rect x="445" y="130" width="110" height="270" rx="22" fill="#dcfce7" stroke="#166534" stroke-width="5"/>
  ${[170, 220, 270, 320, 370].map((y) => `<ellipse cx="300" cy="${y}" rx="45" ry="14" fill="none" stroke="#92400e" stroke-width="3"/>`).join("")}
  ${[170, 220, 270, 320, 370].map((y) => `<line x1="455" y1="${y}" x2="545" y2="${y}" stroke="#166534" stroke-width="3"/>`).join("")}
  <path d="M300 370 L300 150" stroke="#1d4ed8" stroke-width="5" marker-end="url(#blackArrow)"/>
  <path d="M500 160 L500 370" stroke="#7c3aed" stroke-width="5" marker-end="url(#arrow)"/>
  <text class="label" x="300" y="435" text-anchor="middle">Xylem</text>
  <text class="label" x="500" y="435" text-anchor="middle">Phloem</text>
  ${labelBox("Water/minerals", 145, 180, 300, 250)}
  ${labelBox("Sucrose", 655, 180, 500, 250)}
  `;

  return result(
    "Xylem and phloem",
    "Transport tissues in plants.",
    "xylem_phloem",
    wrapSvg("Xylem and phloem", inner),
    ["Xylem", "Phloem", "Water/minerals", "Sucrose"],
  );
}

function renderTranspirationStream(): VisualResult {
  const inner = `
  <line x1="400" y1="385" x2="400" y2="155" stroke="#166534" stroke-width="16"/>
  <path d="M400 385 C350 420, 300 410, 260 445" stroke="#92400e" stroke-width="8" fill="none"/>
  <path d="M400 385 C450 420, 500 410, 540 445" stroke="#92400e" stroke-width="8" fill="none"/>
  <ellipse cx="350" cy="195" rx="80" ry="35" fill="#86efac" stroke="#166534" stroke-width="3" transform="rotate(-25 350 195)"/>
  <ellipse cx="455" cy="190" rx="80" ry="35" fill="#86efac" stroke="#166534" stroke-width="3" transform="rotate(25 455 190)"/>
  <path d="M400 370 L400 165" stroke="#1d4ed8" stroke-width="5" marker-end="url(#blackArrow)"/>
  <path d="M460 150 C500 105, 530 100, 565 65" stroke="#60a5fa" stroke-width="4" fill="none" marker-end="url(#blackArrow)"/>
  ${labelBox("Roots", 150, 425, 300, 430)}
  ${labelBox("Xylem", 150, 280, 400, 280)}
  ${labelBox("Leaf", 650, 190, 455, 190)}
  ${labelBox("Stomata", 650, 285, 500, 175)}
  ${labelBox("Water vapour", 650, 80, 565, 65)}
  `;

  return result(
    "Transpiration stream",
    "Movement of water through xylem and out of leaves.",
    "transpiration_stream",
    wrapSvg("Transpiration stream", inner),
    ["Roots", "Xylem", "Leaf", "Stomata", "Water vapour"],
  );
}

function renderPotometerSetup(): VisualResult {
  const inner = `
  <line x1="140" y1="330" x2="620" y2="330" stroke="#1d4ed8" stroke-width="14"/>
  <rect x="105" y="300" width="70" height="60" rx="12" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <circle cx="520" cy="330" r="12" fill="#ffffff" stroke="#111827" stroke-width="3"/>
  <line x1="210" y1="330" x2="210" y2="190" stroke="#166534" stroke-width="8"/>
  <ellipse cx="175" cy="215" rx="55" ry="20" fill="#22c55e" stroke="#166534" transform="rotate(-25 175 215)"/>
  <ellipse cx="245" cy="215" rx="55" ry="20" fill="#22c55e" stroke="#166534" transform="rotate(25 245 215)"/>
  ${labelBox("Shoot", 140, 135, 210, 210)}
  ${labelBox("Water-filled tube", 400, 395, 330, 330)}
  ${labelBox("Air bubble", 655, 250, 520, 330)}
  ${labelBox("Reservoir", 130, 395, 140, 330)}
  `;

  return result(
    "Potometer setup",
    "Potometer estimates rate of water uptake.",
    "potometer_setup",
    wrapSvg("Potometer setup", inner),
    ["Shoot", "Water-filled tube", "Air bubble", "Reservoir"],
  );
}

function renderWiltingPlant(): VisualResult {
  const inner = `
  <line x1="400" y1="385" x2="400" y2="190" stroke="#166534" stroke-width="10"/>
  <ellipse cx="335" cy="255" rx="70" ry="25" fill="#86efac" stroke="#166534" stroke-width="3" transform="rotate(-50 335 255)"/>
  <ellipse cx="465" cy="255" rx="70" ry="25" fill="#86efac" stroke="#166534" stroke-width="3" transform="rotate(50 465 255)"/>
  <path d="M400 190 C395 230, 385 260, 365 290" stroke="#166534" stroke-width="7" fill="none"/>
  <rect x="350" y="385" width="100" height="45" fill="#92400e"/>
  <path d="M270 140 C250 110, 250 85, 270 60" stroke="#60a5fa" stroke-width="4" fill="none" marker-end="url(#blackArrow)"/>
  <path d="M530 140 C550 110, 550 85, 530 60" stroke="#60a5fa" stroke-width="4" fill="none" marker-end="url(#blackArrow)"/>
  ${labelBox("Water loss", 145, 90, 270, 60)}
  ${labelBox("Loss of turgor", 665, 205, 465, 255)}
  ${labelBox("Drooping leaves", 145, 330, 335, 255)}
  `;

  return result(
    "Wilting plant",
    "Wilting happens when cells lose turgor.",
    "wilting_plant",
    wrapSvg("Wilting plant", inner),
    ["Water loss", "Loss of turgor", "Drooping leaves"],
  );
}

function renderXerophyteLeaf(): VisualResult {
  return organDiagram(
    "Xerophyte leaf",
    "xerophyte_leaf",
    `
    <ellipse cx="400" cy="250" rx="190" ry="95" fill="#dcfce7" stroke="#166534" stroke-width="5"/>
    <ellipse cx="400" cy="250" rx="160" ry="65" fill="#bbf7d0" stroke="#166534" stroke-width="2"/>
    ${[320, 365, 410, 455].map((x) => `<path d="M${x} 330 C${x - 20} 375, ${x + 20} 385, ${x} 425" stroke="#166534" stroke-width="3" fill="none"/>`).join("")}
    <rect x="310" y="292" width="180" height="28" rx="14" fill="#f8fafc" stroke="#334155" stroke-width="2"/>
    `,
    [
      ["Thick cuticle", 150, 120, 330, 170],
      ["Reduced leaf area", 650, 120, 520, 220],
      ["Sunken stomata", 150, 360, 400, 305],
      ["Leaf hairs", 650, 360, 410, 380],
    ],
  );
}

function renderHeart(): VisualResult {
  const inner = `
  <path d="M400 410 C280 340, 230 240, 265 155 C290 90, 365 95, 400 155 C435 95, 510 90, 535 155 C570 240, 520 340, 400 410 Z"
    fill="#fee2e2" stroke="#991b1b" stroke-width="4"/>
  <path d="M400 155 L400 395" stroke="#991b1b" stroke-width="4"/>
  <path d="M285 240 L515 240" stroke="#991b1b" stroke-width="3"/>
  <path d="M380 105 C380 60, 420 60, 420 105" fill="none" stroke="#b91c1c" stroke-width="12"/>
  <path d="M315 120 C270 80, 245 105, 285 150" fill="none" stroke="#1d4ed8" stroke-width="12"/>
  <path d="M485 120 C530 80, 555 105, 515 150" fill="none" stroke="#1d4ed8" stroke-width="12"/>
  <text class="small" x="335" y="205" text-anchor="middle">RA</text>
  <text class="small" x="465" y="205" text-anchor="middle">LA</text>
  <text class="small" x="335" y="315" text-anchor="middle">RV</text>
  <text class="small" x="465" y="315" text-anchor="middle">LV</text>
  ${labelBox("Right atrium", 135, 165, 335, 200)}
  ${labelBox("Right ventricle", 135, 330, 335, 315)}
  ${labelBox("Left atrium", 665, 165, 465, 200)}
  ${labelBox("Left ventricle", 665, 330, 465, 315)}
  ${labelBox("Aorta", 400, 75, 400, 100)}
  ${labelBox("Pulmonary artery", 660, 80, 520, 120)}
  ${labelBox("Vena cava", 130, 80, 285, 120)}
  `;

  return result("Human heart", "Simplified human heart.", "heart", wrapSvg("Human heart", inner), [
    "Right atrium",
    "Right ventricle",
    "Left atrium",
    "Left ventricle",
    "Aorta",
    "Pulmonary artery",
    "Vena cava",
  ]);
}

function renderDoubleCirculation(): VisualResult {
  const inner = `
  ${node("Heart", 400, 260, "#fee2e2", "#b91c1c")}
  ${node("Lungs", 400, 115, "#dbeafe", "#1d4ed8")}
  ${node("Body", 400, 405, "#dcfce7", "#166534")}
  ${arrow(380, 235, 380, 145)}
  ${arrow(420, 145, 420, 235)}
  ${arrow(420, 285, 420, 375)}
  ${arrow(380, 375, 380, 285)}
  <text class="small" x="465" y="190">pulmonary circulation</text>
  <text class="small" x="465" y="345">systemic circulation</text>
  `;

  return result(
    "Double circulation",
    "Blood passes through the heart twice in one full circuit.",
    "double_circulation",
    wrapSvg("Double circulation", inner),
    ["Heart", "Lungs", "Body"],
  );
}

function renderBloodVessels(): VisualResult {
  const inner = `
  <rect x="90" y="125" width="180" height="220" rx="24" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
  <rect x="310" y="125" width="180" height="220" rx="24" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
  <rect x="530" y="125" width="180" height="220" rx="24" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
  <circle cx="180" cy="235" r="45" fill="#ffffff" stroke="#b91c1c" stroke-width="10"/>
  <circle cx="400" cy="235" r="60" fill="#ffffff" stroke="#1d4ed8" stroke-width="5"/>
  <path d="M560 225 C585 190, 625 285, 660 235" stroke="#334155" stroke-width="8" fill="none"/>
  <path d="M560 255 C590 220, 625 315, 665 265" stroke="#334155" stroke-width="8" fill="none"/>
  <text class="label" x="180" y="380" text-anchor="middle">Artery</text>
  <text class="small" x="180" y="405" text-anchor="middle">thick wall</text>
  <text class="label" x="400" y="380" text-anchor="middle">Vein</text>
  <text class="small" x="400" y="405" text-anchor="middle">wide lumen</text>
  <text class="label" x="620" y="380" text-anchor="middle">Capillary</text>
  <text class="small" x="620" y="405" text-anchor="middle">one-cell thick</text>
  `;

  return result("Blood vessels", "Artery, vein and capillary.", "blood_vessels", wrapSvg("Blood vessels", inner), [
    "Artery",
    "Vein",
    "Capillary",
  ]);
}

function renderCapillaryExchange(): VisualResult {
  const inner = `
  <path d="M105 250 C200 170, 300 330, 400 250 C500 170, 600 330, 700 250" stroke="#b91c1c" stroke-width="16" fill="none"/>
  ${[210, 350, 500, 620].map((x) => `<circle cx="${x}" cy="250" r="18" fill="#fee2e2" stroke="#b91c1c" stroke-width="3"/>`).join("")}
  <path d="M320 210 L320 145" stroke="#16a34a" stroke-width="4" marker-end="url(#blackArrow)"/>
  <path d="M460 145 L460 210" stroke="#1d4ed8" stroke-width="4" marker-end="url(#blackArrow)"/>
  <path d="M520 290 L520 360" stroke="#7c3aed" stroke-width="4" marker-end="url(#arrow)"/>
  <text class="small" x="290" y="130">O₂ + glucose out</text>
  <text class="small" x="470" y="130">CO₂ in</text>
  <text class="small" x="520" y="380">tissue fluid</text>
  `;

  return result(
    "Capillary exchange",
    "Exchange between blood capillary and tissues.",
    "capillary_exchange",
    wrapSvg("Capillary exchange", inner),
    ["Capillary", "Oxygen", "Glucose", "Carbon dioxide", "Tissue fluid"],
  );
}

function renderBloodCells(): VisualResult {
  const inner = `
  <ellipse cx="190" cy="245" rx="70" ry="45" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
  <ellipse cx="190" cy="245" rx="35" ry="18" fill="#fecaca"/>
  <path d="M360 205 C410 165, 470 200, 455 265 C440 335, 340 330, 325 260 C315 230, 330 215, 360 205 Z" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
  <path d="M370 255 C350 220, 410 210, 425 245 C455 240, 455 295, 410 285 C390 310, 360 290, 370 255 Z" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  ${[590, 625, 650, 610, 675].map((x, i) => `<circle cx="${x}" cy="${220 + (i % 2) * 50}" r="12" fill="#ede9fe" stroke="#7c3aed" stroke-width="3"/>`).join("")}
  <text class="label" x="190" y="360" text-anchor="middle">Red blood cell</text>
  <text class="label" x="400" y="360" text-anchor="middle">White blood cell</text>
  <text class="label" x="630" y="360" text-anchor="middle">Platelets</text>
  `;

  return result("Blood cells", "Main blood cell types.", "blood_cells", wrapSvg("Blood cells", inner), [
    "Red blood cell",
    "White blood cell",
    "Platelets",
  ]);
}

function renderBloodClotting(): VisualResult {
  return processDiagram(
    "Blood clotting",
    "blood_clotting",
    ["Platelets activated", "Fibrin forms", "Blood cells trapped", "Scab forms"],
    "Clotting reduces blood loss and blocks pathogens.",
  );
}

function renderLymphaticSystem(): VisualResult {
  return processDiagram(
    "Lymphatic system",
    "lymphatic_system",
    ["Tissue fluid", "Lymph vessels", "Lymph nodes", "Bloodstream"],
    "Lymph returns fluid to the blood.",
  );
}

function renderLungs(): VisualResult {
  const inner = `
  <rect x="380" y="90" width="40" height="145" rx="15" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <path d="M400 230 C360 245, 330 285, 305 345" stroke="#1d4ed8" stroke-width="16" fill="none"/>
  <path d="M400 230 C440 245, 470 285, 495 345" stroke="#1d4ed8" stroke-width="16" fill="none"/>
  <path d="M300 170 C205 210, 185 365, 315 395 C370 360, 365 220, 300 170 Z" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
  <path d="M500 170 C595 210, 615 365, 485 395 C430 360, 435 220, 500 170 Z" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
  <path d="M225 420 C330 455, 470 455, 575 420" stroke="#111827" stroke-width="6" fill="none"/>
  ${labelBox("Trachea", 145, 110, 400, 110)}
  ${labelBox("Bronchus", 145, 255, 365, 250)}
  ${labelBox("Bronchioles", 660, 255, 495, 345)}
  ${labelBox("Lung", 145, 375, 300, 300)}
  ${labelBox("Diaphragm", 660, 420, 515, 425)}
  `;

  return result(
    "Respiratory system",
    "Lungs and breathing structures.",
    "lungs",
    wrapSvg("Respiratory system", inner),
    ["Trachea", "Bronchus", "Bronchioles", "Lung", "Diaphragm"],
  );
}

function renderAlveolus(): VisualResult {
  const inner = `
  <circle cx="385" cy="245" r="105" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
  <circle cx="385" cy="245" r="78" fill="#ffffff" stroke="#b91c1c" stroke-width="2"/>
  <path d="M270 350 C340 395, 475 395, 545 350" stroke="#1d4ed8" stroke-width="18" fill="none"/>
  <path d="M280 365 C345 405, 470 405, 535 365" stroke="#ef4444" stroke-width="8" fill="none"/>
  <path d="M365 225 L470 360" stroke="#16a34a" stroke-width="4" marker-end="url(#blackArrow)"/>
  <path d="M500 350 L410 245" stroke="#b91c1c" stroke-width="4" marker-end="url(#blackArrow)"/>
  <text class="small" x="490" y="300">O₂</text>
  <text class="small" x="455" y="235">CO₂</text>
  ${labelBox("Alveolus", 135, 130, 330, 185)}
  ${labelBox("Capillary", 135, 390, 365, 380)}
  ${labelBox("Oxygen in", 665, 360, 465, 355)}
  ${labelBox("CO₂ out", 665, 215, 420, 250)}
  ${labelBox("Thin wall", 665, 115, 470, 185)}
  `;

  return result(
    "Alveolus gas exchange",
    "Gas exchange in an alveolus.",
    "alveolus",
    wrapSvg("Alveolus gas exchange", inner),
    ["Alveolus", "Capillary", "Oxygen in", "CO₂ out", "Thin wall"],
  );
}

function renderRibCageBreathing(): VisualResult {
  const inner = `
  <path d="M300 120 C240 200, 240 330, 330 390" stroke="#334155" stroke-width="8" fill="none"/>
  <path d="M500 120 C560 200, 560 330, 470 390" stroke="#334155" stroke-width="8" fill="none"/>
  ${[170, 215, 260, 305].map((y) => `<path d="M305 ${y} C360 ${y - 25}, 440 ${y - 25}, 495 ${y}" stroke="#64748b" stroke-width="5" fill="none"/>`).join("")}
  <path d="M255 405 C350 445, 450 445, 545 405" stroke="#111827" stroke-width="7" fill="none"/>
  <path d="M210 260 L150 220" stroke="#7c3aed" stroke-width="4" marker-end="url(#arrow)"/>
  <path d="M590 260 L650 220" stroke="#7c3aed" stroke-width="4" marker-end="url(#arrow)"/>
  <text class="small" x="400" y="465" text-anchor="middle">Ribs move up and out; diaphragm flattens during inhalation.</text>
  `;

  return result(
    "Breathing mechanism",
    "Rib cage and diaphragm during breathing.",
    "rib_cage_breathing",
    wrapSvg("Breathing mechanism", inner),
    ["Ribs", "Intercostal muscles", "Diaphragm"],
  );
}

function renderInspiredExpiredAirExperiment(): VisualResult {
  return experimentDiagram("Inspired and expired air", "inspired_expired_air_experiment", [
    "Mouthpiece",
    "Limewater tube A",
    "Limewater tube B",
    "Expired air has more CO₂",
  ]);
}

function renderLimewaterCo2Test(): VisualResult {
  return experimentDiagram("Limewater CO₂ test", "limewater_co2_test", [
    "Gas bubbled in",
    "Clear limewater",
    "Turns milky",
    "CO₂ present",
  ]);
}

function renderAerobicRespiration(): VisualResult {
  return processDiagram(
    "Aerobic respiration",
    "aerobic_respiration",
    ["Glucose", "Oxygen", "Carbon dioxide", "Water", "Energy"],
    "Glucose + oxygen → carbon dioxide + water + energy.",
  );
}

function renderAnaerobicRespirationMuscles(): VisualResult {
  return processDiagram(
    "Anaerobic respiration",
    "anaerobic_respiration_muscles",
    ["Glucose", "Low oxygen", "Lactic acid", "Small energy release"],
    "Anaerobic respiration in muscles forms lactic acid.",
  );
}

function renderYeastFermentation(): VisualResult {
  return experimentDiagram("Yeast fermentation", "yeast_fermentation", [
    "Yeast + glucose",
    "Warm water bath",
    "CO₂ bubbles",
    "Ethanol formed",
  ]);
}

function renderUrinarySystem(): VisualResult {
  return organDiagram(
    "Urinary system",
    "urinary_system",
    `
    <ellipse cx="310" cy="180" rx="55" ry="85" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
    <ellipse cx="490" cy="180" rx="55" ry="85" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
    <path d="M315 260 C330 330, 350 370, 390 390" stroke="#92400e" stroke-width="8" fill="none"/>
    <path d="M485 260 C470 330, 450 370, 410 390" stroke="#92400e" stroke-width="8" fill="none"/>
    <ellipse cx="400" cy="410" rx="65" ry="35" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <line x1="400" y1="445" x2="400" y2="475" stroke="#111827" stroke-width="7"/>
    `,
    [
      ["Kidney", 145, 150, 310, 180],
      ["Ureter", 145, 330, 340, 335],
      ["Bladder", 655, 385, 400, 410],
      ["Urethra", 655, 455, 400, 460],
      ["Renal vessels", 655, 160, 490, 160],
    ],
  );
}

function renderKidneyNephron(): VisualResult {
  return organDiagram(
    "Kidney and nephron",
    "kidney_nephron",
    `
    <path d="M260 160 C190 175, 175 330, 270 385 C350 425, 430 365, 385 285 C470 185, 360 125, 260 160 Z"
      fill="#fee2e2" stroke="#991b1b" stroke-width="4"/>
    <path d="M315 190 C250 220, 250 330, 325 360 C370 325, 370 230, 315 190 Z" fill="#fecaca" stroke="#b91c1c" stroke-width="2"/>
    <path d="M380 305 C430 330, 460 380, 450 460" stroke="#b45309" stroke-width="12" fill="none"/>
    <circle cx="545" cy="170" r="35" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
    <path d="M575 170 C640 185, 615 250, 555 250 C490 250, 490 315, 565 315 C640 315, 640 390, 555 390" fill="none" stroke="#1d4ed8" stroke-width="7"/>
    <line x1="610" y1="180" x2="610" y2="430" stroke="#7c3aed" stroke-width="8"/>
    `,
    [
      ["Kidney", 130, 170, 250, 200],
      ["Cortex", 130, 290, 265, 170],
      ["Medulla", 130, 410, 315, 300],
      ["Ureter", 375, 475, 450, 450],
      ["Bowman's capsule", 665, 140, 545, 170],
      ["Tubule", 670, 300, 555, 315],
      ["Collecting duct", 670, 420, 610, 380],
    ],
  );
}

function renderFiltrationReabsorption(): VisualResult {
  return processDiagram(
    "Filtration and reabsorption",
    "filtration_reabsorption",
    ["Blood enters glomerulus", "Small molecules filtered", "Useful substances reabsorbed", "Urine formed"],
    "Main events in a nephron.",
  );
}

function renderDialysisTubing(): VisualResult {
  const inner = `
  <rect x="150" y="145" width="500" height="210" rx="26" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
  <rect x="280" y="200" width="240" height="95" rx="40" fill="#fef3c7" stroke="#b45309" stroke-width="4" stroke-dasharray="8 5"/>
  ${[330, 370, 410, 450].map((x) => `<circle cx="${x}" cy="245" r="9" fill="#7c3aed"/>`).join("")}
  ${[210, 585, 610].map((x) => `<circle cx="${x}" cy="245" r="9" fill="#7c3aed"/>`).join("")}
  ${labelBox("Dialysis tubing", 400, 105, 400, 200)}
  ${labelBox("Small molecules pass", 655, 250, 600, 245)}
  ${labelBox("Large molecules stay", 145, 250, 330, 245)}
  `;

  return result(
    "Dialysis tubing",
    "Dialysis tubing models a selectively permeable membrane.",
    "dialysis_tubing",
    wrapSvg("Dialysis tubing", inner),
    ["Dialysis tubing", "Small molecules pass", "Large molecules stay"],
  );
}

function renderDialysisVsTransplant(): VisualResult {
  return comparisonPanel("Dialysis vs transplant", "kidney_transplant_vs_dialysis", [
    "Dialysis: filters blood regularly",
    "Transplant: replaces failed kidney",
    "Dialysis is repeated",
    "Transplant has rejection risk",
  ]);
}

function renderNervousSystem(): VisualResult {
  return processDiagram(
    "Nervous system",
    "nervous_system",
    ["Stimulus", "Receptor", "Coordinator", "Effector", "Response"],
    "Pathway for coordination and response.",
  );
}

function renderBrainParts(): VisualResult {
  return organDiagram(
    "Brain parts",
    "brain_parts",
    `
    <path d="M280 260 C240 170, 320 110, 400 130 C485 95, 560 165, 535 250 C575 330, 490 390, 410 360 C340 395, 260 345, 280 260 Z"
      fill="#ede9fe" stroke="#7c3aed" stroke-width="4"/>
    <circle cx="505" cy="305" r="42" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
    <rect x="385" y="350" width="35" height="80" rx="15" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
    <circle cx="365" cy="290" r="15" fill="#fee2e2" stroke="#b91c1c" stroke-width="3"/>
    `,
    [
      ["Cerebrum", 140, 150, 390, 190],
      ["Cerebellum", 665, 320, 505, 305],
      ["Medulla", 400, 455, 400, 385],
      ["Hypothalamus", 145, 330, 365, 290],
      ["Pituitary gland", 665, 185, 380, 315],
    ],
  );
}

function renderSensoryNeurone(): VisualResult {
  return neuroneDiagram("Sensory neurone", "sensory_neurone", "cell body on side");
}

function renderRelayNeurone(): VisualResult {
  return neuroneDiagram("Relay neurone", "relay_neurone", "short neurone in spinal cord");
}

function renderMotorNeurone(): VisualResult {
  return neuroneDiagram("Motor neurone", "motor_neurone", "cell body at one end");
}

function neuroneDiagram(title: string, visualType: string, note: string): VisualResult {
  const inner = `
  <path d="M120 250 L280 250" stroke="#111827" stroke-width="6" marker-end="url(#blackArrow)"/>
  <circle cx="350" cy="250" r="48" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
  <circle cx="350" cy="250" r="18" fill="#fde68a" stroke="#b45309" stroke-width="3"/>
  <path d="M398 250 L650 250" stroke="#111827" stroke-width="6"/>
  ${[440, 500, 560].map((x) => `<rect x="${x}" y="230" width="42" height="40" rx="12" fill="#ede9fe" stroke="#7c3aed" stroke-width="3"/>`).join("")}
  <path d="M650 250 L705 210" stroke="#111827" stroke-width="4"/>
  <path d="M650 250 L705 290" stroke="#111827" stroke-width="4"/>
  <text class="tiny" x="400" y="425" text-anchor="middle">${esc(note)}</text>
  ${labelBox("Impulse direction", 150, 180, 170, 250)}
  ${labelBox("Cell body", 350, 125, 350, 250)}
  ${labelBox("Myelin sheath", 555, 145, 520, 250)}
  ${labelBox("Axon", 640, 340, 610, 250)}
  `;

  return result(title, `${title} structure.`, visualType, wrapSvg(title, inner), [
    "Impulse direction",
    "Cell body",
    "Myelin sheath",
    "Axon",
  ]);
}

function renderReflexArc(): VisualResult {
  const inner = `
  <rect x="60" y="210" width="110" height="70" rx="16" class="yellow"/>
  <rect x="630" y="210" width="110" height="70" rx="16" class="green"/>
  <circle cx="400" cy="245" r="70" fill="#ede9fe" stroke="#7c3aed" stroke-width="4"/>
  <text class="label" x="115" y="250" text-anchor="middle">Receptor</text>
  <text class="label" x="400" y="245" text-anchor="middle">Spinal cord</text>
  <text class="label" x="685" y="250" text-anchor="middle">Effector</text>
  <path d="M170 245 C245 135, 330 140, 370 200" stroke="#1d4ed8" stroke-width="6" fill="none" marker-end="url(#blackArrow)"/>
  <path d="M430 290 C500 375, 590 350, 630 250" stroke="#b91c1c" stroke-width="6" fill="none" marker-end="url(#blackArrow)"/>
  <text class="small" x="250" y="145">Sensory neuron</text>
  <text class="small" x="500" y="380">Motor neuron</text>
  <text class="small" x="390" y="335" text-anchor="middle">Relay neuron</text>
  `;

  return result("Reflex arc", "Pathway of a reflex action.", "reflex_arc", wrapSvg("Reflex arc", inner), [
    "Receptor",
    "Sensory neuron",
    "Spinal cord",
    "Relay neuron",
    "Motor neuron",
    "Effector",
  ]);
}

function renderEye(): VisualResult {
  const inner = `
  <ellipse cx="390" cy="260" rx="185" ry="125" fill="#f8fafc" stroke="#111827" stroke-width="4"/>
  <path d="M210 260 C250 205, 250 315, 210 260 Z" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <circle cx="315" cy="260" r="44" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="3"/>
  <circle cx="315" cy="260" r="18" fill="#111827"/>
  <ellipse cx="390" cy="260" rx="35" ry="65" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <path d="M540 170 C495 230, 495 290, 540 350" stroke="#b91c1c" stroke-width="5" fill="none"/>
  <path d="M570 260 C630 255, 660 285, 710 300" stroke="#111827" stroke-width="8" fill="none"/>
  ${labelBox("Cornea", 130, 150, 220, 260)}
  ${labelBox("Iris", 130, 270, 315, 230)}
  ${labelBox("Pupil", 130, 385, 315, 260)}
  ${labelBox("Lens", 665, 145, 390, 260)}
  ${labelBox("Retina", 665, 285, 540, 260)}
  ${labelBox("Optic nerve", 665, 405, 650, 285)}
  `;

  return result("Human eye", "Main parts of the human eye.", "eye", wrapSvg("Human eye", inner), [
    "Cornea",
    "Iris",
    "Pupil",
    "Lens",
    "Retina",
    "Optic nerve",
  ]);
}

function renderPupilReflex(): VisualResult {
  return processDiagram(
    "Pupil reflex",
    "pupil_reflex",
    ["Bright light", "Retina detects light", "Circular muscles contract", "Pupil becomes smaller"],
    "Reflex action controlling pupil size.",
  );
}

function renderAntagonisticMuscles(): VisualResult {
  return organDiagram(
    "Antagonistic muscles",
    "antagonistic_muscles",
    `
    <line x1="320" y1="130" x2="320" y2="380" stroke="#f8fafc" stroke-width="28"/>
    <line x1="500" y1="130" x2="500" y2="380" stroke="#f8fafc" stroke-width="28"/>
    <path d="M320 190 C390 210, 430 250, 500 280" stroke="#b91c1c" stroke-width="18" fill="none"/>
    <path d="M320 290 C390 270, 430 230, 500 190" stroke="#1d4ed8" stroke-width="18" fill="none"/>
    <circle cx="410" cy="245" r="22" fill="#fef3c7" stroke="#b45309" stroke-width="4"/>
    `,
    [
      ["Biceps", 145, 170, 360, 205],
      ["Triceps", 665, 170, 460, 210],
      ["Elbow joint", 400, 430, 410, 245],
      ["Bone", 145, 340, 320, 300],
    ],
  );
}

function renderPhototropismSetup(): VisualResult {
  const inner = `
  <rect x="305" y="360" width="90" height="50" fill="#92400e"/>
  <path d="M350 360 C365 300, 405 260, 470 225" stroke="#166534" stroke-width="10" fill="none"/>
  <ellipse cx="455" cy="230" rx="50" ry="18" fill="#22c55e" stroke="#166534" transform="rotate(-25 455 230)"/>
  <circle cx="115" cy="180" r="42" fill="#fde68a" stroke="#b45309" stroke-width="4"/>
  <path d="M155 180 L300 250" stroke="#f59e0b" stroke-width="5" marker-end="url(#blackArrow)"/>
  ${labelBox("Light", 135, 110, 115, 180)}
  ${labelBox("Shoot bends to light", 650, 220, 470, 225)}
  ${labelBox("Auxin on shaded side", 650, 330, 380, 310)}
  `;

  return result(
    "Phototropism setup",
    "Shoot grows towards light.",
    "phototropism_setup",
    wrapSvg("Phototropism setup", inner),
    ["Light", "Shoot bends to light", "Auxin on shaded side"],
  );
}

function renderGeotropismSetup(): VisualResult {
  const inner = `
  <rect x="310" y="220" width="180" height="70" rx="35" fill="#fef3c7" stroke="#b45309" stroke-width="4"/>
  <path d="M400 220 C390 160, 360 130, 320 100" stroke="#166534" stroke-width="9" fill="none" marker-end="url(#blackArrow)"/>
  <path d="M400 290 C410 350, 440 385, 500 420" stroke="#92400e" stroke-width="9" fill="none" marker-end="url(#blackArrow)"/>
  <path d="M640 120 L640 390" stroke="#111827" stroke-width="4" marker-end="url(#blackArrow)"/>
  <text class="small" x="660" y="250">gravity</text>
  ${labelBox("Shoot grows up", 150, 120, 320, 100)}
  ${labelBox("Root grows down", 650, 430, 500, 420)}
  ${labelBox("Seed", 400, 180, 400, 250)}
  `;

  return result(
    "Geotropism setup",
    "Roots grow down and shoots grow up in response to gravity.",
    "geotropism_setup",
    wrapSvg("Geotropism setup", inner),
    ["Shoot grows up", "Root grows down", "Seed", "Gravity"],
  );
}

function renderAuxinGrowth(): VisualResult {
  return processDiagram(
    "Auxin and growth",
    "auxin_growth",
    ["Light from one side", "Auxin moves to shaded side", "Cells elongate", "Shoot bends"],
    "Auxin causes unequal growth in shoots.",
  );
}

function renderFlower(): VisualResult {
  const inner = `
  <ellipse cx="335" cy="190" rx="70" ry="105" fill="#fecdd3" stroke="#be123c" stroke-width="3" transform="rotate(-35 335 190)"/>
  <ellipse cx="465" cy="190" rx="70" ry="105" fill="#fecdd3" stroke="#be123c" stroke-width="3" transform="rotate(35 465 190)"/>
  <ellipse cx="400" cy="165" rx="70" ry="110" fill="#fbcfe8" stroke="#be123c" stroke-width="3"/>
  <path d="M330 330 C360 365, 440 365, 470 330" fill="#bbf7d0" stroke="#166534" stroke-width="3"/>
  <line x1="400" y1="180" x2="400" y2="340" stroke="#92400e" stroke-width="5"/>
  <ellipse cx="400" cy="170" rx="28" ry="18" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <ellipse cx="400" cy="340" rx="45" ry="35" fill="#fde68a" stroke="#b45309" stroke-width="3"/>
  <circle cx="388" cy="342" r="8" fill="#fff7ed" stroke="#92400e"/>
  <circle cx="412" cy="342" r="8" fill="#fff7ed" stroke="#92400e"/>
  <line x1="330" y1="230" x2="300" y2="145" stroke="#92400e" stroke-width="4"/>
  <ellipse cx="296" cy="138" rx="20" ry="12" fill="#f59e0b" stroke="#92400e"/>
  <line x1="470" y1="230" x2="505" y2="145" stroke="#92400e" stroke-width="4"/>
  <ellipse cx="509" cy="138" rx="20" ry="12" fill="#f59e0b" stroke="#92400e"/>
  ${labelBox("Petal", 125, 130, 350, 155)}
  ${labelBox("Anther", 125, 250, 296, 138)}
  ${labelBox("Filament", 125, 355, 315, 190)}
  ${labelBox("Stigma", 675, 120, 400, 170)}
  ${labelBox("Style", 675, 210, 400, 260)}
  ${labelBox("Ovary", 675, 325, 400, 340)}
  ${labelBox("Ovule", 675, 415, 412, 342)}
  ${labelBox("Sepal", 125, 430, 350, 340)}
  `;

  return result("Flower structure", "Main parts of a flower.", "flower", wrapSvg("Flower structure", inner), [
    "Petal",
    "Anther",
    "Filament",
    "Stigma",
    "Style",
    "Ovary",
    "Ovule",
    "Sepal",
  ]);
}

function renderInsectPollinatedFlower(): VisualResult {
  return comparisonPanel("Insect-pollinated flower", "insect_pollinated_flower", [
    "Large bright petals",
    "Nectar present",
    "Sticky pollen",
    "Sticky stigma",
  ]);
}

function renderWindPollinatedFlower(): VisualResult {
  return comparisonPanel("Wind-pollinated flower", "wind_pollinated_flower", [
    "Small dull petals",
    "No nectar",
    "Light pollen",
    "Feathery stigma",
  ]);
}

function renderPollenGrainComparison(): VisualResult {
  const inner = `
  <circle cx="260" cy="240" r="75" fill="#fef3c7" stroke="#b45309" stroke-width="4"/>
  ${[0, 45, 90, 135, 180, 225, 270, 315]
    .map((a) => {
      const rad = (a * Math.PI) / 180;
      return `<line x1="${260 + Math.cos(rad) * 75}" y1="${240 + Math.sin(rad) * 75}" x2="${260 + Math.cos(rad) * 100}" y2="${240 + Math.sin(rad) * 100}" stroke="#92400e" stroke-width="4"/>`;
    })
    .join("")}
  <circle cx="540" cy="240" r="75" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
  <text class="label" x="260" y="370" text-anchor="middle">Insect-pollinated</text>
  <text class="label" x="540" y="370" text-anchor="middle">Wind-pollinated</text>
  <text class="small" x="260" y="395" text-anchor="middle">sticky/spiky</text>
  <text class="small" x="540" y="395" text-anchor="middle">light/smooth</text>
  `;

  return result(
    "Pollen grain comparison",
    "Insect and wind-pollinated pollen.",
    "pollen_grain_comparison",
    wrapSvg("Pollen grain comparison", inner),
    ["Insect-pollinated", "Wind-pollinated", "Sticky pollen", "Smooth pollen"],
  );
}

function renderPollenTubeGrowth(): VisualResult {
  return processDiagram(
    "Pollen tube growth",
    "pollen_tube_growth",
    ["Pollen lands on stigma", "Tube grows down style", "Nucleus travels", "Fertilisation in ovule"],
    "Pollen tube carries male nucleus to the ovule.",
  );
}

function renderFertilisationFlower(): VisualResult {
  return processDiagram(
    "Fertilisation in flower",
    "fertilisation_flower",
    ["Pollination", "Pollen tube grows", "Male nucleus reaches ovule", "Zygote forms"],
    "Flower fertilisation sequence.",
  );
}

function renderSeedStructure(): VisualResult {
  return organDiagram(
    "Seed structure",
    "seed_structure",
    `
    <ellipse cx="400" cy="260" rx="170" ry="115" fill="#fef3c7" stroke="#92400e" stroke-width="5"/>
    <ellipse cx="400" cy="260" rx="125" ry="80" fill="#fde68a" stroke="#b45309" stroke-width="2"/>
    <path d="M365 250 C385 215, 430 225, 425 270 C420 315, 365 310, 365 250 Z" fill="#dcfce7" stroke="#166534" stroke-width="3"/>
    <path d="M390 280 L360 335" stroke="#166534" stroke-width="5"/>
    <path d="M405 255 L445 215" stroke="#166534" stroke-width="5"/>
    `,
    [
      ["Testa", 145, 140, 260, 210],
      ["Cotyledon", 660, 180, 470, 260],
      ["Embryo shoot", 660, 300, 445, 215],
      ["Embryo root", 145, 335, 360, 335],
      ["Food store", 400, 430, 380, 300],
    ],
  );
}

function renderGerminationSetup(): VisualResult {
  return processDiagram(
    "Germination",
    "germination_setup",
    ["Water absorbed", "Seed swells", "Root emerges", "Shoot grows"],
    "Seeds need water, oxygen and suitable temperature.",
  );
}

function renderMaleReproductiveSystem(): VisualResult {
  return organDiagram(
    "Male reproductive system",
    "male_reproductive_system",
    `
    <ellipse cx="355" cy="335" rx="38" ry="55" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <ellipse cx="445" cy="335" rx="38" ry="55" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <path d="M355 285 C335 210, 395 180, 400 120" stroke="#92400e" stroke-width="7" fill="none"/>
    <path d="M445 285 C465 210, 405 180, 400 120" stroke="#92400e" stroke-width="7" fill="none"/>
    <rect x="370" y="115" width="60" height="45" rx="18" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
    <line x1="400" y1="160" x2="400" y2="430" stroke="#111827" stroke-width="8"/>
    `,
    [
      ["Testis", 145, 350, 355, 335],
      ["Sperm duct", 145, 210, 370, 210],
      ["Prostate gland", 655, 145, 400, 135],
      ["Urethra", 655, 300, 400, 300],
      ["Penis", 400, 465, 400, 420],
    ],
  );
}

function renderFemaleReproductiveSystem(): VisualResult {
  return organDiagram(
    "Female reproductive system",
    "female_reproductive_system",
    `
    <path d="M310 210 C260 150, 230 160, 205 205" stroke="#b91c1c" stroke-width="10" fill="none"/>
    <path d="M490 210 C540 150, 570 160, 595 205" stroke="#b91c1c" stroke-width="10" fill="none"/>
    <circle cx="190" cy="215" r="32" fill="#fde68a" stroke="#b45309" stroke-width="4"/>
    <circle cx="610" cy="215" r="32" fill="#fde68a" stroke="#b45309" stroke-width="4"/>
    <path d="M330 210 C350 165, 450 165, 470 210 C500 300, 455 365, 400 370 C345 365, 300 300, 330 210 Z" fill="#fee2e2" stroke="#b91c1c" stroke-width="5"/>
    <rect x="375" y="365" width="50" height="60" rx="18" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
    <line x1="400" y1="425" x2="400" y2="465" stroke="#111827" stroke-width="7"/>
    `,
    [
      ["Ovary", 145, 220, 190, 215],
      ["Oviduct", 145, 145, 295, 185],
      ["Uterus", 655, 255, 400, 260],
      ["Cervix", 655, 380, 400, 390],
      ["Vagina", 400, 485, 400, 455],
    ],
  );
}

function renderMenstrualCycleGraph(): VisualResult {
  return graphDiagram(
    "Menstrual cycle",
    "menstrual_cycle_graph",
    "Days",
    "Hormone level / lining thickness",
    "M110 365 C190 340, 250 260, 310 205 C360 155, 430 155, 490 235 C550 325, 620 345, 710 310",
  );
}

function renderHumanFertilisation(): VisualResult {
  const inner = `
  <circle cx="480" cy="250" r="90" fill="#fef3c7" stroke="#b45309" stroke-width="5"/>
  <circle cx="500" cy="235" r="25" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <ellipse cx="210" cy="250" rx="42" ry="26" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <path d="M250 250 C330 210, 365 280, 430 250" stroke="#111827" stroke-width="5" fill="none" marker-end="url(#blackArrow)"/>
  <text class="label" x="210" y="330" text-anchor="middle">Sperm cell</text>
  <text class="label" x="480" y="370" text-anchor="middle">Egg cell</text>
  <text class="small" x="360" y="220">nuclei fuse</text>
  `;

  return result(
    "Human fertilisation",
    "Sperm and egg nuclei fuse to form a zygote.",
    "human_fertilisation",
    wrapSvg("Human fertilisation", inner),
    ["Sperm cell", "Egg cell", "Nucleus", "Zygote"],
  );
}

function renderFetusPlacenta(): VisualResult {
  return organDiagram(
    "Foetus and placenta",
    "fetus_placenta",
    `
    <ellipse cx="400" cy="260" rx="175" ry="130" fill="#fee2e2" stroke="#b91c1c" stroke-width="4"/>
    <ellipse cx="405" cy="275" rx="75" ry="55" fill="#fef3c7" stroke="#b45309" stroke-width="4"/>
    <path d="M440 245 C500 210, 550 190, 585 150" stroke="#7c3aed" stroke-width="8" fill="none"/>
    <ellipse cx="600" cy="145" rx="65" ry="35" fill="#fecaca" stroke="#991b1b" stroke-width="4"/>
    `,
    [
      ["Foetus", 145, 240, 405, 275],
      ["Placenta", 660, 125, 600, 145],
      ["Umbilical cord", 660, 230, 500, 210],
      ["Amniotic fluid", 145, 350, 300, 300],
      ["Uterus wall", 400, 430, 400, 390],
    ],
  );
}

function renderBirthControlTable(): VisualResult {
  return comparisonPanel("Birth control methods", "birth_control_table", [
    "Condom: barrier",
    "Pill: hormonal",
    "IUD: prevents implantation",
    "Sterilisation: surgical",
  ]);
}

function renderChromosomeGeneAllele(): VisualResult {
  return organDiagram(
    "Chromosome, gene and allele",
    "chromosome_gene_allele",
    `
    <path d="M340 130 C410 220, 410 300, 340 390" stroke="#7c3aed" stroke-width="18" fill="none"/>
    <path d="M460 130 C390 220, 390 300, 460 390" stroke="#7c3aed" stroke-width="18" fill="none"/>
    <rect x="360" y="230" width="80" height="28" rx="10" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
    <circle cx="400" cy="245" r="7" fill="#111827"/>
    `,
    [
      ["Chromosome", 145, 150, 350, 155],
      ["DNA", 660, 150, 460, 155],
      ["Gene", 145, 305, 370, 245],
      ["Allele", 660, 305, 430, 245],
      ["Locus", 400, 430, 400, 245],
    ],
  );
}

function renderMitosis(): VisualResult {
  return processDiagram(
    "Mitosis",
    "mitosis",
    ["Parent cell", "Chromosomes copied", "Nucleus divides", "Two identical cells"],
    "Mitosis produces two identical cells.",
  );
}

function renderMeiosis(): VisualResult {
  return processDiagram(
    "Meiosis",
    "meiosis",
    ["Parent cell", "Chromosomes copied", "Two divisions", "Four haploid gametes"],
    "Meiosis produces gametes.",
  );
}

function renderPunnettSquare(): VisualResult {
  const inner = `
  <rect x="220" y="115" width="360" height="300" fill="#ffffff" stroke="#111827" stroke-width="3"/>
  <line x1="220" y1="190" x2="580" y2="190" stroke="#111827" stroke-width="3"/>
  <line x1="220" y1="265" x2="580" y2="265" stroke="#111827" stroke-width="3"/>
  <line x1="220" y1="340" x2="580" y2="340" stroke="#111827" stroke-width="3"/>
  <line x1="310" y1="115" x2="310" y2="415" stroke="#111827" stroke-width="3"/>
  <line x1="445" y1="115" x2="445" y2="415" stroke="#111827" stroke-width="3"/>
  <text class="label" x="378" y="160" text-anchor="middle">A</text>
  <text class="label" x="512" y="160" text-anchor="middle">a</text>
  <text class="label" x="265" y="235" text-anchor="middle">A</text>
  <text class="label" x="265" y="310" text-anchor="middle">a</text>
  <text class="label" x="378" y="235" text-anchor="middle">AA</text>
  <text class="label" x="512" y="235" text-anchor="middle">Aa</text>
  <text class="label" x="378" y="310" text-anchor="middle">Aa</text>
  <text class="label" x="512" y="310" text-anchor="middle">aa</text>
  `;

  return result("Punnett square", "Simple monohybrid cross.", "punnett_square", wrapSvg("Punnett square", inner), [
    "A",
    "a",
    "AA",
    "Aa",
    "aa",
  ]);
}

function renderSexInheritance(): VisualResult {
  const inner = `
  <rect x="240" y="130" width="320" height="250" fill="#ffffff" stroke="#111827" stroke-width="3"/>
  <line x1="240" y1="205" x2="560" y2="205" stroke="#111827" stroke-width="3"/>
  <line x1="240" y1="290" x2="560" y2="290" stroke="#111827" stroke-width="3"/>
  <line x1="345" y1="130" x2="345" y2="380" stroke="#111827" stroke-width="3"/>
  <line x1="455" y1="130" x2="455" y2="380" stroke="#111827" stroke-width="3"/>
  <text class="label" x="400" y="175" text-anchor="middle">X</text>
  <text class="label" x="510" y="175" text-anchor="middle">Y</text>
  <text class="label" x="292" y="250" text-anchor="middle">X</text>
  <text class="label" x="292" y="335" text-anchor="middle">X</text>
  <text class="label" x="400" y="250" text-anchor="middle">XX</text>
  <text class="label" x="510" y="250" text-anchor="middle">XY</text>
  <text class="label" x="400" y="335" text-anchor="middle">XX</text>
  <text class="label" x="510" y="335" text-anchor="middle">XY</text>
  <text class="tiny" x="400" y="440" text-anchor="middle">XX = female, XY = male.</text>
  `;

  return result(
    "Sex inheritance",
    "Inheritance of biological sex using X and Y chromosomes.",
    "sex_inheritance",
    wrapSvg("Sex inheritance", inner),
    ["X", "Y", "XX", "XY"],
  );
}

function renderAboBloodGroupInheritance(): VisualResult {
  return comparisonPanel("ABO blood group inheritance", "abo_blood_group_inheritance", [
    "IA: A antigen",
    "IB: B antigen",
    "IO: no antigen",
    "IA and IB are codominant",
  ]);
}

function renderContinuousVariationGraph(): VisualResult {
  return graphDiagram(
    "Continuous variation",
    "continuous_variation_graph",
    "Value",
    "Frequency",
    "M115 405 C220 390, 280 250, 400 150 C520 250, 580 390, 710 405",
  );
}

function renderDiscontinuousVariationBarChart(): VisualResult {
  return barChartDiagram(
    "Discontinuous variation",
    "discontinuous_variation_bar_chart",
    ["A", "B", "AB", "O"],
    [95, 70, 35, 120],
  );
}

function renderNaturalSelectionFlowchart(): VisualResult {
  return processDiagram(
    "Natural selection",
    "natural_selection_flowchart",
    ["Variation", "Selection pressure", "Best adapted survive", "Reproduce", "Allele frequency changes"],
    "Natural selection changes populations over generations.",
  );
}

function renderGeneticEngineeringInsulin(): VisualResult {
  return processDiagram(
    "Genetic engineering insulin",
    "genetic_engineering_insulin",
    ["Human insulin gene", "Plasmid cut", "Gene inserted", "Bacterium transformed", "Insulin produced"],
    "Bacteria can be engineered to produce insulin.",
  );
}

function renderFoodChain(): VisualResult {
  return processDiagram(
    "Food chain",
    "food_chain",
    ["Grass", "Grasshopper", "Frog", "Snake"],
    "Arrows show direction of energy flow.",
  );
}

function renderFoodWeb(): VisualResult {
  const inner = `
  ${node("Grass", 390, 390, "#dcfce7", "#166534")}
  ${node("Grasshopper", 230, 280, "#fef3c7", "#b45309")}
  ${node("Rabbit", 520, 280, "#fef3c7", "#b45309")}
  ${node("Frog", 210, 150, "#dbeafe", "#1d4ed8")}
  ${node("Snake", 410, 150, "#fee2e2", "#b91c1c")}
  ${node("Hawk", 610, 130, "#ede9fe", "#7c3aed")}
  ${arrow(390, 360, 230, 305)}
  ${arrow(390, 360, 520, 305)}
  ${arrow(230, 255, 210, 180)}
  ${arrow(210, 150, 410, 150)}
  ${arrow(520, 255, 610, 160)}
  ${arrow(410, 125, 610, 130)}
  `;

  return result("Food web", "Multiple feeding relationships.", "food_web", wrapSvg("Food web", inner), [
    "Grass",
    "Grasshopper",
    "Rabbit",
    "Frog",
    "Snake",
    "Hawk",
  ]);
}

function renderEcologicalPyramid(): VisualResult {
  const inner = `
  <polygon points="180,410 620,410 555,325 245,325" fill="#dcfce7" stroke="#166534" stroke-width="3"/>
  <polygon points="245,325 555,325 505,245 295,245" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <polygon points="295,245 505,245 465,165 335,165" fill="#fee2e2" stroke="#b91c1c" stroke-width="3"/>
  <polygon points="335,165 465,165 435,95 365,95" fill="#ede9fe" stroke="#7c3aed" stroke-width="3"/>
  <text class="label" x="400" y="375" text-anchor="middle">Producers</text>
  <text class="label" x="400" y="290" text-anchor="middle">Primary consumers</text>
  <text class="label" x="400" y="210" text-anchor="middle">Secondary consumers</text>
  <text class="label" x="400" y="135" text-anchor="middle">Tertiary consumers</text>
  `;

  return result(
    "Ecological pyramid",
    "Trophic levels in a pyramid.",
    "ecological_pyramid",
    wrapSvg("Ecological pyramid", inner),
    ["Producers", "Primary consumers", "Secondary consumers", "Tertiary consumers"],
  );
}

function renderCarbonCycle(): VisualResult {
  const inner = `
  ${node("CO₂ in air", 400, 115, "#dbeafe", "#1d4ed8")}
  ${node("Plants", 185, 250, "#dcfce7", "#166534")}
  ${node("Animals", 615, 250, "#fef3c7", "#b45309")}
  ${node("Dead matter", 400, 390, "#f8fafc", "#334155")}
  ${arrow(370, 130, 215, 235)}
  <text class="tiny" x="235" y="160">photosynthesis</text>
  ${arrow(220, 250, 575, 250)}
  <text class="tiny" x="390" y="235">feeding</text>
  ${arrow(610, 220, 440, 125)}
  <text class="tiny" x="565" y="165">respiration</text>
  ${arrow(585, 275, 430, 375)}
  ${arrow(215, 275, 370, 375)}
  ${arrow(400, 360, 400, 145)}
  <text class="tiny" x="420" y="270">decomposition</text>
  `;

  return result(
    "Carbon cycle",
    "Carbon movement between organisms and atmosphere.",
    "carbon_cycle",
    wrapSvg("Carbon cycle", inner),
    ["CO₂ in air", "Plants", "Animals", "Dead matter"],
  );
}

function renderNitrogenCycle(): VisualResult {
  const inner = `
  ${node("Nitrogen gas", 400, 95, "#dbeafe", "#1d4ed8")}
  ${node("Nitrates in soil", 400, 385, "#dcfce7", "#166534")}
  ${node("Plants", 170, 260, "#dcfce7", "#166534")}
  ${node("Animals", 630, 260, "#fef3c7", "#b45309")}
  ${node("Decomposers", 400, 260, "#f8fafc", "#334155")}
  ${arrow(400, 125, 400, 355)}
  ${arrow(370, 385, 200, 280)}
  ${arrow(210, 260, 590, 260)}
  ${arrow(600, 285, 440, 270)}
  ${arrow(190, 285, 360, 270)}
  ${arrow(400, 285, 400, 355)}
  ${arrow(430, 365, 430, 125)}
  `;

  return result(
    "Nitrogen cycle",
    "Main stages of the nitrogen cycle.",
    "nitrogen_cycle",
    wrapSvg("Nitrogen cycle", inner),
    ["Nitrogen gas", "Nitrates in soil", "Plants", "Animals", "Decomposers"],
  );
}

function renderPopulationGrowthCurve(): VisualResult {
  return graphDiagram(
    "Population growth curve",
    "population_growth_curve",
    "Time",
    "Population size",
    "M110 395 C230 390, 280 365, 330 300 C390 210, 470 150, 710 150",
  );
}

function renderPredatorPreyGraph(): VisualResult {
  const inner = graphBase("Predator-prey graph", "Time", "Population size");
  const curves = `
  <path d="M110 330 C170 190, 240 390, 310 250 C380 110, 450 360, 520 250 C590 140, 650 340, 710 240" fill="none" stroke="#b91c1c" stroke-width="4"/>
  <path d="M125 370 C190 250, 260 420, 330 300 C400 160, 470 400, 540 300 C610 190, 665 380, 720 285" fill="none" stroke="#1d4ed8" stroke-width="4"/>
  <text class="small" x="585" y="130" fill="#b91c1c">Prey</text>
  <text class="small" x="585" y="155" fill="#1d4ed8">Predator</text>
  `;
  return result(
    "Predator-prey graph",
    "Predator and prey populations change over time.",
    "predator_prey_graph",
    wrapSvg("Predator-prey graph", inner + curves),
    ["Prey", "Predator"],
  );
}

function renderEutrophication(): VisualResult {
  return processDiagram(
    "Eutrophication",
    "eutrophication",
    ["Fertilisers enter water", "Algal bloom", "Plants die", "Bacteria decompose", "Oxygen decreases", "Fish die"],
    "Excess nitrates can cause eutrophication.",
  );
}

function renderAcidRain(): VisualResult {
  return processDiagram(
    "Acid rain",
    "acid_rain",
    ["SO₂ / NOₓ released", "Mix with water vapour", "Acid rain forms", "Damages plants/water"],
    "Acid rain forms from pollutant gases.",
  );
}

function renderGreenhouseEffect(): VisualResult {
  return processDiagram(
    "Greenhouse effect",
    "greenhouse_effect",
    ["Sunlight enters", "Earth emits heat", "Greenhouse gases trap heat", "Temperature rises"],
    "Greenhouse gases reduce heat loss.",
  );
}

function renderPollutionFlow(): VisualResult {
  return processDiagram(
    "Pollution flow",
    "pollution_flow",
    ["Pollutant released", "Spreads in environment", "Organisms affected", "Ecosystem changes"],
    "Pollution can move through ecosystems.",
  );
}

function renderSewageTreatment(): VisualResult {
  return processDiagram(
    "Sewage treatment",
    "sewage_treatment",
    ["Screening", "Sedimentation", "Aeration", "Microbes digest waste", "Clean water released"],
    "Main stages of sewage treatment.",
  );
}

function renderMicroscopeParts(): VisualResult {
  return organDiagram(
    "Microscope parts",
    "microscope_parts",
    `
    <circle cx="405" cy="105" r="28" fill="#dbeafe" stroke="#1d4ed8" stroke-width="4"/>
    <rect x="385" y="130" width="40" height="110" rx="12" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
    <circle cx="405" cy="260" r="35" fill="#ede9fe" stroke="#7c3aed" stroke-width="4"/>
    <rect x="300" y="310" width="210" height="24" rx="6" fill="#334155"/>
    <rect x="370" y="335" width="70" height="85" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
    <ellipse cx="405" cy="430" rx="120" ry="25" fill="#f8fafc" stroke="#334155" stroke-width="4"/>
    `,
    [
      ["Eyepiece", 145, 100, 405, 105],
      ["Body tube", 650, 145, 405, 175],
      ["Objective lens", 145, 260, 405, 260],
      ["Stage", 650, 310, 405, 320],
      ["Mirror/light", 145, 400, 405, 420],
    ],
  );
}

function renderSpecimenLineDrawing(): VisualResult {
  return renderBiologicalDrawing();
}

function renderMagnificationDiagram(): VisualResult {
  return processDiagram(
    "Magnification",
    "magnification_diagram",
    ["Measure image size", "Find actual size", "Use formula", "Magnification calculated"],
    "magnification = image size ÷ actual size.",
  );
}

function renderApparatusSetup(): VisualResult {
  return experimentDiagram("Apparatus setup", "apparatus_setup", [
    "Independent variable",
    "Dependent variable",
    "Control variables",
    "Repeat readings",
  ]);
}

function renderFoodTestSetups(): VisualResult {
  return renderFoodTests();
}

function renderEnzymeExperimentSetup(): VisualResult {
  return experimentDiagram("Enzyme experiment", "enzyme_experiment_setup", [
    "Enzyme solution",
    "Substrate",
    "Water bath",
    "Measure rate",
  ]);
}

function renderRespirationExperimentSetup(): VisualResult {
  return experimentDiagram("Respiration experiment", "respiration_experiment_setup", [
    "Living organisms",
    "CO₂ absorber",
    "Capillary tube",
    "Movement shows respiration rate",
  ]);
}

function renderResultsTable(): VisualResult {
  return tableDiagram("Results table", "results_table", [
    ["Trial", "Independent variable", "Result"],
    ["1", "Value 1", "Result 1"],
    ["2", "Value 2", "Result 2"],
    ["3", "Value 3", "Result 3"],
  ]);
}

function renderLineGraph(): VisualResult {
  return graphDiagram(
    "Line graph",
    "line_graph",
    "Independent variable",
    "Dependent variable",
    "M110 390 C190 360, 260 310, 330 250 C410 185, 520 150, 710 130",
  );
}

function renderBarChart(): VisualResult {
  return barChartDiagram("Bar chart", "bar_chart", ["A", "B", "C", "D"], [80, 120, 65, 105]);
}

function renderHistogram(): VisualResult {
  return barChartDiagram("Histogram", "histogram", ["0-10", "11-20", "21-30", "31-40"], [60, 110, 130, 80]);
}

function renderPracticalErrorsImprovements(): VisualResult {
  return tableDiagram("Practical errors and improvements", "practical_errors_improvements", [
    ["Problem", "Effect", "Improvement"],
    ["Small sample", "Less reliable", "Repeat more"],
    ["Uncontrolled variable", "Unfair test", "Keep constant"],
    ["Reading error", "Inaccurate", "Use correct scale"],
  ]);
}

function renderMrsGrenTable(): VisualResult {
  return tableDiagram("Characteristics of living organisms", "mrs_gren_table", [
    ["Characteristic", "Meaning", "Example"],
    ["Movement", "Change position", "Roots grow downwards"],
    ["Respiration", "Release energy", "Glucose broken down"],
    ["Sensitivity", "Respond to stimuli", "Plant bends to light"],
    ["Growth", "Increase in size", "Seedling grows"],
    ["Reproduction", "Make offspring", "Seeds / young"],
    ["Excretion", "Remove waste", "CO₂ / urea"],
    ["Nutrition", "Obtain food", "Photosynthesis / feeding"],
  ]);
}

function renderFiveKingdomsTable(): VisualResult {
  return tableDiagram("Five kingdoms", "five_kingdoms_table", [
    ["Kingdom", "Cell type", "Cell wall", "Nutrition", "Example"],
    ["Animals", "Multicellular", "Absent", "Feeds", "Human"],
    ["Plants", "Multicellular", "Cellulose", "Photosynthesis", "Maize"],
    ["Fungi", "Mostly multicellular", "Chitin", "Saprotrophic", "Mushroom"],
    ["Protoctists", "Mostly unicellular", "Variable", "Varies", "Amoeba"],
    ["Prokaryotes", "Unicellular", "Present", "Varies", "Bacteria"],
  ]);
}

function renderVertebratesTable(): VisualResult {
  return tableDiagram("Vertebrate classification", "vertebrates_table", [
    ["Class", "Body covering", "Reproduction", "Respiration", "Temp."],
    ["Fish", "Scales", "Eggs in water", "Gills", "Variable"],
    ["Amphibians", "Moist skin", "Eggs in water", "Lungs/skin", "Variable"],
    ["Reptiles", "Dry scales", "Eggs on land", "Lungs", "Variable"],
    ["Birds", "Feathers", "Eggs with shells", "Lungs", "Constant"],
    ["Mammals", "Hair/fur", "Live young mostly", "Lungs", "Constant"],
  ]);
}

function renderInvertebratesTable(): VisualResult {
  return tableDiagram("Invertebrate groups", "invertebrates_table", [
    ["Group", "Body feature", "Example"],
    ["Annelids", "Segmented worms", "Earthworm"],
    ["Nematodes", "Roundworms", "Threadworm"],
    ["Molluscs", "Soft body, often shell", "Snail"],
    ["Arthropods", "Jointed legs", "Insect"],
  ]);
}

function renderBacteriaFungiVirusesTable(): VisualResult {
  return tableDiagram("Bacteria, fungi and viruses", "bacteria_fungi_viruses_table", [
    ["Feature", "Bacteria", "Fungi", "Viruses"],
    ["Cell type", "Prokaryotic", "Eukaryotic", "Non-cellular"],
    ["Cell wall", "Present", "Chitin", "Absent"],
    ["Nutrition", "Varies", "Saprotrophic", "Uses host"],
    ["Example", "Bacterium", "Yeast/mushroom", "Flu virus"],
  ]);
}

function renderDichotomousKey(): VisualResult {
  return processDiagram(
    "Dichotomous key",
    "dichotomous_key",
    ["Start with organism", "Choose feature 1", "Choose feature 2", "Identify organism"],
    "A dichotomous key uses paired choices.",
  );
}

function renderTaxonomyHierarchy(): VisualResult {
  return processDiagram(
    "Taxonomy hierarchy",
    "taxonomy_hierarchy",
    ["Kingdom", "Phylum", "Class", "Order", "Family", "Genus", "Species"],
    "Classification from broad group to species.",
  );
}

function renderExamCard(title: string, prompt: string): VisualResult {
  const inner = `
  <rect x="80" y="120" width="640" height="250" rx="28" fill="#f8fafc" stroke="#7c3aed" stroke-width="3"/>
  <text class="label" x="400" y="185" text-anchor="middle">${esc(title)}</text>
  <text class="small" x="400" y="230" text-anchor="middle">Biology visual needed</text>
  <text class="tiny" x="400" y="270" text-anchor="middle">${esc(shortText(prompt, 70))}</text>
  <text class="tiny" x="400" y="330" text-anchor="middle">No exact visual match was found.</text>
  `;

  return result(title, "Fallback Biology exam card.", "exam_card", wrapSvg(title, inner), []);
}

function organDiagram(
  title: string,
  visualType: string,
  coreSvg: string,
  labels: [string, number, number, number, number][],
) {
  const inner = `
  ${coreSvg}
  ${labels.map(([label, x, y, tx, ty]) => labelBox(label, x, y, tx, ty)).join("")}
  `;
  return result(
    title,
    `${title} labelled diagram.`,
    visualType,
    wrapSvg(title, inner),
    labels.map((l) => l[0]),
  );
}

function processDiagram(title: string, visualType: string, steps: string[], caption: string) {
  const n = Math.min(steps.length, 7);
  const boxW = n > 5 ? 96 : 125;
  const y = 225;
  const gap = (720 - n * boxW) / Math.max(1, n - 1);

  let inner = "";
  for (let i = 0; i < n; i++) {
    const x = 40 + i * (boxW + gap);
    inner += `
    <rect x="${x}" y="${y}" width="${boxW}" height="78" rx="16" fill="#f5f3ff" stroke="#7c3aed" stroke-width="3"/>
    <text class="small" x="${x + boxW / 2}" y="${y + 35}" text-anchor="middle" font-weight="700">${esc(shortText(steps[i], 15))}</text>
    <text class="tiny" x="${x + boxW / 2}" y="${y + 54}" text-anchor="middle">step ${i + 1}</text>
    `;
    if (i < n - 1)
      inner += `<path d="M ${x + boxW} ${y + 39} L ${x + boxW + gap - 10} ${y + 39}" stroke="#7c3aed" stroke-width="4" marker-end="url(#arrow)"/>`;
  }

  inner += `<text class="tiny" x="400" y="390" text-anchor="middle">${esc(caption)}</text>`;

  return result(title, caption, visualType, wrapSvg(title, inner), steps);
}

function experimentDiagram(title: string, visualType: string, labels: string[]) {
  const inner = `
  <rect x="130" y="150" width="115" height="210" rx="18" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <path d="M165 155 L185 90 L205 155" stroke="#334155" stroke-width="5" fill="none"/>
  <rect x="320" y="210" width="160" height="115" rx="14" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
  <circle cx="400" cy="268" r="30" fill="#ffffff" stroke="#334155" stroke-width="3"/>
  <path d="M500 250 L650 250" stroke="#111827" stroke-width="5" marker-end="url(#blackArrow)"/>
  <rect x="630" y="170" width="70" height="160" rx="14" fill="#dcfce7" stroke="#166534" stroke-width="3"/>
  ${labels
    .slice(0, 4)
    .map((label, i) =>
      labelBox(label, i < 2 ? 145 : 660, 105 + i * 85, [175, 400, 400, 665][i], [160, 250, 285, 250][i]),
    )
    .join("")}
  `;
  return result(title, `${title} practical setup.`, visualType, wrapSvg(title, inner), labels);
}

function comparisonPanel(title: string, visualType: string, labels: string[]) {
  const inner = `
  <rect x="75" y="120" width="300" height="260" rx="22" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <rect x="425" y="120" width="300" height="260" rx="22" fill="#dcfce7" stroke="#166534" stroke-width="3"/>
  <text class="label" x="225" y="155" text-anchor="middle">Option / feature A</text>
  <text class="label" x="575" y="155" text-anchor="middle">Option / feature B</text>
  ${labels.map((label, i) => `<text class="small" x="${i % 2 === 0 ? 110 : 460}" y="${210 + Math.floor(i / 2) * 55}">• ${esc(label)}</text>`).join("")}
  `;
  return result(title, `${title} comparison visual.`, visualType, wrapSvg(title, inner), labels);
}

function graphBase(title: string, xLabel: string, yLabel: string) {
  return `
  <line x1="100" y1="415" x2="720" y2="415" stroke="#111827" stroke-width="3"/>
  <line x1="100" y1="415" x2="100" y2="100" stroke="#111827" stroke-width="3"/>
  ${[1, 2, 3, 4, 5].map((i) => `<line x1="100" y1="${415 - i * 55}" x2="720" y2="${415 - i * 55}" stroke="#e5e7eb"/>`).join("")}
  <text class="label" x="400" y="465" text-anchor="middle">${esc(xLabel)}</text>
  <text class="label" x="35" y="260" transform="rotate(-90 35 260)" text-anchor="middle">${esc(yLabel)}</text>
  `;
}

function graphDiagram(title: string, visualType: string, xLabel: string, yLabel: string, pathD: string) {
  const inner = `
  ${graphBase(title, xLabel, yLabel)}
  <path d="${pathD}" fill="none" stroke="#7c3aed" stroke-width="5" stroke-linecap="round"/>
  `;
  return result(title, `${title} graph.`, visualType, wrapSvg(title, inner), [xLabel, yLabel, "Trend"]);
}

function barChartDiagram(title: string, visualType: string, categories: string[], values: number[]) {
  const inner = `
  <line x1="100" y1="415" x2="720" y2="415" stroke="#111827" stroke-width="3"/>
  <line x1="100" y1="415" x2="100" y2="100" stroke="#111827" stroke-width="3"/>
  ${categories
    .map((cat, i) => {
      const x = 145 + i * 125;
      const h = values[i] || 80;
      const y = 415 - h;
      return `
      <rect x="${x}" y="${y}" width="70" height="${h}" rx="6" fill="#7c3aed"/>
      <text class="small" x="${x + 35}" y="440" text-anchor="middle">${esc(cat)}</text>
      `;
    })
    .join("")}
  <text class="label" x="400" y="470" text-anchor="middle">Categories</text>
  <text class="label" x="35" y="260" transform="rotate(-90 35 260)" text-anchor="middle">Frequency</text>
  `;
  return result(title, `${title} chart.`, visualType, wrapSvg(title, inner), categories);
}

function tableDiagram(title: string, visualType: string, rows: string[][]) {
  const cols = Math.max(...rows.map((r) => r.length), 2);
  const x0 = 35;
  const y0 = 85;
  const tableW = 730;
  const rowH = Math.min(45, 360 / rows.length);
  const colW = tableW / cols;

  let inner = `
  <rect x="${x0}" y="${y0}" width="${tableW}" height="${rowH * rows.length}" rx="14" fill="#ffffff" stroke="#7c3aed" stroke-width="2"/>
  <rect x="${x0}" y="${y0}" width="${tableW}" height="${rowH}" rx="14" fill="#ede9fe"/>
  `;

  rows.forEach((row, ri) => {
    const y = y0 + ri * rowH;
    if (ri > 0) inner += `<line x1="${x0}" y1="${y}" x2="${x0 + tableW}" y2="${y}" stroke="#c4b5fd"/>`;

    for (let ci = 1; ci < cols; ci++) {
      inner += `<line x1="${x0 + ci * colW}" y1="${y0}" x2="${x0 + ci * colW}" y2="${y0 + rowH * rows.length}" stroke="#c4b5fd"/>`;
    }

    for (let ci = 0; ci < cols; ci++) {
      const text = shortText(row[ci] || "", ci === 0 ? 18 : 20);
      inner += `<text class="${ri === 0 ? "label" : "small"}" x="${x0 + ci * colW + 9}" y="${y + rowH * 0.63}">${esc(text)}</text>`;
    }
  });

  return result(title, `${title} table.`, visualType, wrapSvg(title, inner), rows.flat());
}

function shouldUseExamLetterLabels(text: string) {
  const t = clean(text).toLowerCase();

  return (
    /\blabel\s+(the\s+)?(parts?|structures?|regions?)?\s*a\b/.test(t) ||
    /\blabel\s+a\s*(,|and|nad|&|\s)+\s*b\b/.test(t) ||
    /\ba\s*,?\s*b\s*(,|and|nad|&)\s*c\b/.test(t) ||
    /\bparts?\s+a\s*(,|and|nad|&|\s)+\s*b\b/.test(t) ||
    /\bstructures?\s+a\s*(,|and|nad|&|\s)+\s*b\b/.test(t)
  );
}

function inferLetterLabelCount(text: string) {
  const t = clean(text).toLowerCase();

  if (/\ba\s*,?\s*b\s*,?\s*c\s*,?\s*d\s*,?\s*e\s*,?\s*f\b/.test(t)) return 6;
  if (/\ba\s*,?\s*b\s*,?\s*c\s*,?\s*d\s*,?\s*e\b/.test(t)) return 5;
  if (/\ba\s*,?\s*b\s*,?\s*c\s*,?\s*d\b/.test(t)) return 4;
  if (/\ba\s*,?\s*b\s*,?\s*c\b/.test(t)) return 3;
  if (/\ba\s*(,|and|nad|&|\s)+\s*b\b/.test(t)) return 2;

  return 3;
}

function clampLabelCount(value: number) {
  if (!Number.isFinite(value)) return 3;
  return Math.max(1, Math.min(8, Math.floor(value)));
}

function supportsLetterLabels(kind: BiologyVisualKind) {
  const k = String(kind).toLowerCase();

  if (k.includes("table")) return false;
  if (k.includes("graph")) return false;
  if (k.includes("chart")) return false;
  if (k.includes("histogram")) return false;

  return !["exam_card", "results_table", "practical_errors_improvements"].includes(k);
}

function applyExamLetterLabels(result: VisualResult, kind: BiologyVisualKind, labelCount: number): VisualResult {
  if (!supportsLetterLabels(kind)) return result;

  const existingDefs: LetterLabelDef[] = (result.labels || [])
    .map((item: any) => {
      const value =
        typeof item === "string"
          ? item
          : clean(item?.answer || item?.actualName || item?.actual_name || item?.label || item?.name);

      if (!value) return null;

      return {
        visible: value,
        answer: value,
      };
    })
    .filter(Boolean) as LetterLabelDef[];

  const selected = existingDefs.slice(0, Math.min(labelCount, existingDefs.length, LETTERS.length));

  if (selected.length === 0) return result;

  let svgCode = result.svgCode;

  const labels = selected.map((def, index) => {
    const letter = LETTERS[index];
    svgCode = replaceVisibleSvgText(svgCode, def.visible, letter);

    return {
      label: letter,
      answer: def.answer,
      actual_name: def.answer,
      visible_replaced: def.visible,
      mark: 1,
    };
  });

  return {
    ...result,
    svgCode,
    labels,
    description: `${result.description} Exam labelling version: letters shown on diagram, answers stored in labels.`,
    qualityScore: scoreSvg(svgCode),
  };
}

function replaceVisibleSvgText(svg: string, visible: string, replacement: string) {
  const escapedVisible = esc(visible);
  const direct = new RegExp(`>(\\s*)${escapeRegExp(escapedVisible)}(\\s*)<`, "g");
  let updated = svg.replace(direct, `>$1${replacement}$2<`);
  if (updated !== svg) return updated;

  const raw = new RegExp(`>(\\s*)${escapeRegExp(visible)}(\\s*)<`, "g");
  updated = svg.replace(raw, `>$1${replacement}$2<`);
  return updated;
}

function escapeRegExp(value: string) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function shortText(value: unknown, max = 28) {
  const s = clean(value);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function sanitizeSvg(svg: string): string {
  let s = clean(svg);

  if (!s.includes("<svg")) throw new Error("Invalid SVG: missing <svg>");

  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "");
  s = s.replace(/javascript\s*:/gi, "");

  if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/viewBox=/.test(s)) s = s.replace(/<svg/i, '<svg viewBox="0 0 800 500"');

  return s;
}

function isBadSvg(svg: string) {
  const s = clean(svg).toLowerCase();

  return (
    s.length < 700 ||
    s.includes("...") ||
    s.includes("placeholder") ||
    s.includes("data:image") ||
    s.includes("[diagram") ||
    s.includes("[visual") ||
    s.includes("base64") ||
    s.includes("<script") ||
    s.includes("foreignobject") ||
    !s.includes("<svg") ||
    !s.includes("</svg>")
  );
}

function scoreSvg(svg: string) {
  let score = 0;

  if (svg.includes("<svg")) score += 20;
  if (svg.includes("viewBox")) score += 15;
  if ((svg.match(/<text/g) || []).length >= 3) score += 20;
  if ((svg.match(/<path|<circle|<ellipse|<rect|<line/g) || []).length >= 8) score += 20;
  if (!isBadSvg(svg)) score += 25;

  return Math.min(score, 100);
}

async function ensureBucket(supabase: any, bucketName: string) {
  const { data: buckets, error } = await supabase.storage.listBuckets();

  if (error) {
    console.error("Could not list buckets:", error.message);
    return;
  }

  if (buckets?.some((bucket: any) => bucket.name === bucketName)) return;

  const { error: createError } = await supabase.storage.createBucket(bucketName, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
  });

  if (createError) console.error("Could not create bucket:", createError.message);
}

async function uploadSvg(supabase: any, svgCode: string, hash: string) {
  await ensureBucket(supabase, "diagram-images");

  const filePath = `biology/${hash}.svg`;
  const bytes = new TextEncoder().encode(svgCode);

  const { error } = await supabase.storage.from("diagram-images").upload(filePath, bytes, {
    contentType: "image/svg+xml",
    upsert: true,
  });

  if (error) throw new Error(`SVG upload failed: ${error.message}`);

  const { data } = supabase.storage.from("diagram-images").getPublicUrl(filePath);

  if (!data?.publicUrl) throw new Error("Could not get public URL for uploaded SVG.");

  return data.publicUrl;
}
