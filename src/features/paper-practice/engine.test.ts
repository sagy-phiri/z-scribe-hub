import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLiveQuestions, markAnswer, markUploadedAnswer, runEngine } from './engine';
import type { PaperQuestion } from './model';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

describe('live Paper Practice API', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    invoke.mockReset();
  });

  it('fetches and validates the live question list with the API key header', async () => {
    vi.stubEnv('VITE_PAPER_PRACTICE_API_KEY', 'test-api-key');
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([{
      paperId: 'paper-1', questionNumber: '2(a)', questionText: 'Define osmosis.', maxMarks: 2,
      diagramUrl: null, topicCode: 'cells', subtopicCode: 'osmosis',
      subject: { code: 'BIO', title: 'Biology' },
    }, {
      paperId: 'paper-1', questionNumber: '3', text: 'Name a cell structure.', marks: 1,
    }]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const questions = await fetchLiveQuestions();
    expect(questions).toHaveLength(2);
    expect(questions[0]).toMatchObject({
      questionText: 'Define osmosis.', maxMarks: 2, text: 'Define osmosis.', marks: 2,
      subject: { code: 'BIO', title: 'Biology' },
    });
    expect(questions[1]).toMatchObject({ text: 'Name a cell structure.', marks: 1 });
    expect(fetchMock).toHaveBeenCalledWith('https://zscribe-s.lovable.app/api/public/v1/questions', expect.objectContaining({
      method: 'GET',
      headers: { 'x-api-key': 'test-api-key' },
    }));
  });

  it('posts the selected answer and maps the API result to the practice grade', async () => {
    vi.stubEnv('VITE_PAPER_PRACTICE_API_KEY', 'test-api-key');
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      marksAwarded: 1, totalMarks: 2, verdict: 'Partially correct.',
      pointsMatched: ['Water moves by osmosis.'], pointsMissed: ['Across a partially permeable membrane.'],
      suggestedImprovement: 'Mention the membrane.',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(markAnswer('paper-1', '2(a)', 'Water moves.')).resolves.toEqual({
      awarded: 1, maximum: 2, credited: ['Water moves by osmosis.'],
      missing: ['Across a partially permeable membrane.'],
      feedback: 'Partially correct.\n\nMention the membrane.',
    });
    expect(fetchMock).toHaveBeenCalledWith('https://zscribe-s.lovable.app/api/public/v1/mark', expect.objectContaining({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'test-api-key' },
      body: JSON.stringify({ paperId: 'paper-1', questionNumber: '2(a)', studentAnswer: 'Water moves.' }),
    }));
  });

  it('reports missing API configuration instead of silently falling back to Supabase', async () => {
    vi.stubEnv('VITE_PAPER_PRACTICE_API_KEY', '');
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLiveQuestions()).rejects.toBeInstanceOf(Error);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

const uploaded: PaperQuestion = { id: 'saved-local-1', number: '1(a)', text: 'State the function of red blood cells.', marks: 1,
  markScheme: 'Transport oxygen.', page: 1, topic: '', subtopic: '', contentPoint: '', modelAnswer: '', figure: false, classified: false };

it('marks uploaded questions with their source evidence, not an unknown external catalogue ID', async () => {
  const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
  invoke.mockResolvedValue({ data: { result: { awarded: 1, maximum: 1, credited: ['Transport oxygen'], missing: [], feedback: 'Correct.' } }, error: null });
  const result = await markUploadedAnswer('biology', uploaded, 'They carry oxygen.');
  expect(result.awarded).toBe(1);
  expect(invoke).toHaveBeenCalledWith('paper-practice-ai', expect.objectContaining({ body: expect.objectContaining({
    action: 'mark', subject: 'biology', question: { id: 'saved-local-1', text: uploaded.text, marks: 1, markScheme: 'Transport oxygen.' }, answer: 'They carry oxygen.',
  }) }));
  expect(fetchMock).not.toHaveBeenCalled();
});

it('keeps a failed API request traceable and never reports a successful response', async () => {
  invoke.mockResolvedValue({ data: null, error: { context: new Response(JSON.stringify({ code: 'WORKER_RESOURCE_LIMIT' }), { status: 546 }) } });
  const report = vi.fn();
  await expect(runEngine('classify', 'biology', [uploaded], report)).rejects.toMatchObject({ status: 546 });
  expect(report.mock.calls.map(([event]) => event.kind)).toEqual(['pending', 'error']);
  expect(report.mock.calls[0][0].requestId).toBe(report.mock.calls[1][0].requestId);
});
