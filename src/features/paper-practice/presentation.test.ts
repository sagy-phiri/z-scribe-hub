import { describe, expect, it } from 'vitest';
import { cleanQuestionText, readableQuestion, questionContent, questionStep } from './presentation';
describe('paper practice presentation rules', () => {
  it('separates the actual prompt from its supporting context without dropping information', () => {
    expect(questionContent('A student investigated enzymes.\n(a)(ii) Predict the results for test-tubes 1 and 2.\nExplain your prediction.', '2(a)(ii)')).toEqual({ context: 'A student investigated enzymes.', prompt: 'Predict the results for test-tubes 1 and 2.\n\nExplain your prediction.' });
    expect(questionContent('Name the nucleus.', '1')).toEqual({ context: '', prompt: 'Name the nucleus.' });
  });
  it('reflows wrapped prose and removes inline margin notices and totals', () => {
    expect(readableQuestion('A student investigated the effect of surface area on the time taken for\nhydrochloric acid to move through cubes of agar jelly.\nTable 1.1 shows the results. DO NOT WRITE IN THIS MARGIN\n(b)(ii) Predict the effect of temperature.\n[Total: 13]\n, ,', '1(b)(ii)')).toBe('A student investigated the effect of surface area on the time taken for hydrochloric acid to move through cubes of agar jelly.\n\nTable 1.1 shows the results.\n\nPredict the effect of temperature.');
  });
  it('does not show later subparts in the current question', () => {
    const output = readableQuestion('Shared context.\n(b)(i) Describe results.\n(b)(ii) Predict temperature effects.\n(c) Describe plant cells.', '1(b)(i)');
    expect(output).toContain('Describe results.');
    expect(output).not.toContain('temperature');
    expect(output).not.toContain('plant cells');
  });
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