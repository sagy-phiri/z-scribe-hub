import { describe, expect, it } from 'vitest';
import { cleanQuestionText, questionStep } from './presentation';
describe('paper practice presentation rules', () => {
  it('removes answer lines, trace furniture and corrupt glyphs while retaining the question', () => {
    expect(cleanQuestionText('(b) Starch is a carbohydrate.\nState the elements that are in all carbohydrates.\n................................ [1]\nĬÕĊ®Ġ´íÈõÏĪÅĊÝú¸Ā×\nTrace ID: PC-E₉₀FC54A7C\nLicensed for hosting on papacambridge.com only.\nDownloaded from PapaCambridge - https://papacambridge.com/\nDFD\n0000800000005 * ,\u0001\u0006,')).toBe('(b) Starch is a carbohydrate.\nState the elements that are in all carbohydrates.');
    expect(cleanQuestionText('Calculate 3.14 × 5 cm². [2]\nCO₂ + H₂O → glucose\n0.001 mol')).toBe('Calculate 3.14 × 5 cm².\nCO₂ + H₂O → glucose\n0.001 mol');
  });
  it('navigates one question with each arrow and stays within the paper', () => {
    expect(questionStep('ArrowRight', 0, 3, false, false)).toBe(1);
    expect(questionStep('ArrowLeft', 1, 3, false, false)).toBe(0);
    expect(questionStep('ArrowLeft', 0, 3, false, false)).toBe(0);
    expect(questionStep('ArrowRight', 2, 3, false, false)).toBe(2);
  });
  it('does not hijack typing or navigate during marking/diagram viewing', () => {
    expect(questionStep('ArrowRight', 0, 3, true, false)).toBe(0);
    expect(questionStep('ArrowRight', 0, 3, false, true)).toBe(0);
  });
});