-- Seed the unified LGCSE Physical Science syllabus.
-- One row represents one selectable chapter/subtopic block. The raw objective
-- is preserved verbatim so the local summary engine can format it without AI.
INSERT INTO public.syllabus_content_points (
  subject_key,
  topic_id,
  subtopic,
  code,
  content_point_text,
  objective_text,
  sort_order,
  is_active
)
VALUES
('LGCSE Physical Science (0181)', 'C1', 'C1.1 States of Matter & Diffusion', 'C1.1', 'C1.1 States of Matter & Diffusion', 'All learners should be able to:
(a) Describe the states of matter and explain interconversions using kinetic particle theory.
(b) Describe and explain diffusion in terms of kinetic particle theory.', 1, true),
('LGCSE Physical Science (0181)', 'C2', 'C2.1 Measurement & Purification', 'C2.1', 'C2.1 Measurement & Purification', 'All learners should be able to:
(a) Name appropriate apparatus for measurement of time, temperature, mass, and volume.
(b) Describe methods of purification and paper chromatography.', 2, true),
('LGCSE Physical Science (0181)', 'C3', 'C3.1 Atomic Structure & Bonding', 'C3.1', 'C3.1 Atomic Structure & Bonding', 'All learners should be able to:
(a) Describe atomic structure, proton number, and nucleon number.
(b) Describe ionic, covalent, and metallic bonding principles.', 3, true),
('LGCSE Physical Science (0181)', 'C4', 'C4.1 Chemical Formulae & Equations', 'C4.1', 'C4.1 Chemical Formulae & Equations', 'All learners should be able to:
(a) Construct word equations and balanced chemical equations.
(b) Calculate relative formula masses and mole quantities.', 4, true),
('LGCSE Physical Science (0181)', 'C5', 'C5.1 Electrolysis Principles', 'C5.1', 'C5.1 Electrolysis Principles', 'All learners should be able to:
(a) Describe electrolysis of molten compounds and aqueous solutions.
(b) Predict products formed at anode and cathode during electrolysis.', 5, true),
('LGCSE Physical Science (0181)', 'P1', 'P1.1 Motion, Mass, Weight & Density', 'P1.1', 'P1.1 Motion, Mass, Weight & Density', 'All learners should be able to:
(a) Measure length, time, volume, and mass accurately.
(b) Calculate speed, velocity, acceleration, weight ($W = mg$), and density ($\rho = m/V$).', 6, true),
('LGCSE Physical Science (0181)', 'P2', 'P2.1 Force Interactions & Energy Transfers', 'P2.1', 'P2.1 Force Interactions & Energy Transfers', 'All learners should be able to:
(a) Describe Hooke''s law, resultant forces, and equilibrium.
(b) Calculate work done ($W = Fd$), kinetic energy ($KE = \frac{1}{2}mv^2$), potential energy ($PE = mgh$), and power ($P = W/t$).', 7, true),
('LGCSE Physical Science (0181)', 'P3', 'P3.1 Thermal Expansion & Heat Transfer', 'P3.1', 'P3.1 Thermal Expansion & Heat Transfer', 'All learners should be able to:
(a) Describe molecular structure in solids, liquids, and gases during thermal expansion.
(b) Explain conduction, convection, and radiation heat transfer pathways.', 8, true),
('LGCSE Physical Science (0181)', 'P4', 'P4.1 Light and Sound Waves', 'P4.1', 'P4.1 Light and Sound Waves', 'All learners should be able to:
(a) State wave equation $v = f\lambda$.
(b) Describe reflection, refraction, and total internal reflection of light.
(c) Describe sound wave propagation and compression/rarefaction.', 9, true),
('LGCSE Physical Science (0181)', 'P5', 'P5.1 Circuits & Electrostatics', 'P5.1', 'P5.1 Circuits & Electrostatics', 'All learners should be able to:
(a) Draw and interpret circuit diagrams containing resistors, switches, and ammeters/voltmeters.
(b) Apply Ohm''s law ($V = IR$) and calculate electrical energy and power.', 10, true),
('LGCSE Physical Science (0181)', 'P6', 'P6.1 Radioactivity & Decay', 'P6.1', 'P6.1 Radioactivity & Decay', 'All learners should be able to:
(a) Describe alpha, beta, and gamma emissions and their ionizing effects.
(b) Calculate half-life decay rates from data grids.', 11, true)
ON CONFLICT (subject_key, code) DO UPDATE SET
  topic_id = EXCLUDED.topic_id,
  subtopic = EXCLUDED.subtopic,
  content_point_text = EXCLUDED.content_point_text,
  objective_text = EXCLUDED.objective_text,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();