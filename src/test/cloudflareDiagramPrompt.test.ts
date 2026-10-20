import { describe, expect, it } from "vitest";
import { buildCloudflareDiagramPrompt, extractCloudflareFigureSubject, CLOUDFLARE_PROMPT_LIMIT } from "../../supabase/functions/generate-diagram/cloudflare-prompt";

const wrap = (question: string, request: string, labels = "") => `Question text, if available:\n${question}\nDiagram request:\n${request}\nHard requirements:\n${labels}`;

describe("Cloudflare physical figure extraction", () => {
  it.each([
    ["Fig. 3.1 shows the apparatus a student used to investigate photosynthesis.", "apparatus used to investigate photosynthesis"],
    ["The diagram shows apparatus used by a student to collect oxygen.", "apparatus used to collect oxygen"],
    ["Fig. 1 shows a student heating a beaker over a Bunsen burner.", "heating a beaker over a Bunsen burner"],
    ["The figure shows a circuit with a battery and resistor; identify the resistor.", "circuit with a battery and resistor"],
    ["Fig. 2 shows a device used to identify gases.", "device used to identify gases"],
  ])("keeps the actual physical subject from %s", (question, expected) => {
    const result = extractCloudflareFigureSubject(wrap(question, "Draw the figure this exam question refers to."));
    expect(result).toContain(expected);
    expect(result).not.toMatch(/student|teacher|physical apparatus or structure referenced/);
  });

  it("extracts the depicted cross-section without the character story or answer task", () => {
    const result = extractCloudflareFigureSubject(wrap(
      "Thabo is a student visiting a village. Fig. 2.1 shows a cross-section of a kidney. Identify the part labelled A.",
      "Draw the figure this exam question refers to."
    ));
    expect(result).toContain("cross-section of a kidney");
    expect(result).not.toMatch(/Thabo|student|village|Identify/);
  });

  it.each([
    ["The graph shows current against voltage. The axes have units A and V.", "current against voltage", "axes have units"],
    ["The apparatus consists of a flask and a delivery tube. The tube is connected to a beaker.", "a flask and a delivery tube", "connected to a beaker"],
    ["The circuit represents a battery and two resistors. The resistors are connected in parallel.", "a battery and two resistors", "connected in parallel"],
  ])("retains physical relationships from %s", (question, subject, detail) => {
    const result = extractCloudflareFigureSubject(wrap(question, "Draw the figure this exam question refers to."));
    expect(result).toContain(subject);
    expect(result).toContain(detail);
  });

  it("retains explicit letter-only label instructions even after a long subject is capped", () => {
    const rule = "The question asks for letter labels. Put ONLY these letters on the diagram: A, B, C. Do NOT write the real names of those labelled parts next to the letters.";
    const result = buildCloudflareDiagramPrompt(wrap("", `Diagram showing a leaf with ${"thin veins ".repeat(400)}.`, rule));
    expect(Array.from(result).length).toBeLessThanOrEqual(CLOUDFLARE_PROMPT_LIMIT);
    expect(result).toContain(rule);
  });

  it("preserves requested named labels without bringing back background scenery", () => {
    const result = buildCloudflareDiagramPrompt(wrap("", "Draw a diagram of a plant cell. Label the nucleus and cell wall. Add decorative background scenery."));
    expect(result).toContain("Label the nucleus and cell wall");
    expect(result).not.toContain("decorative background scenery");
  });
});