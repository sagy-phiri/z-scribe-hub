import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLiveQuestions, markAnswer, markUploadedAnswer, runEngine } from './engine';
import { clearActivity, getActivitySnapshot, getConnectionSnapshot } from './ActivityReporter';
import type { PaperQuestion } from './model';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

describe('live Paper Practice API', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    invoke.mockReset();
  });

  it('fetches and validates live questions through the authenticated server proxy', async () => {
    const liveResult = [{
      paperId: 'paper-1', questionNumber: '2(a)', questionText: 'Define osmosis.', maxMarks: 2,
      diagramUrl: null, topicCode: 'cells', subtopicCode: 'osmosis',
      subject: { code: 'BIO', title: 'Biology' },
    }, {
      paperId: 'paper-1', questionNumber: '3', text: 'Name a cell structure.', marks: 1,
    }];
    invoke.mockResolvedValue({ data: { result: liveResult }, error: null });

    const questions = await fetchLiveQuestions();
    expect(questions).toHaveLength(2);
    expect(questions[0]).toMatchObject({
      questionText: 'Define osmosis.', maxMarks: 2, text: 'Define osmosis.', marks: 2,
      subject: { code: 'BIO', title: 'Biology' },
    });
    expect(questions[1]).toMatchObject({ text: 'Name a cell structure.', marks: 1 });
    expect(invoke).toHaveBeenCalledWith('paper-practice-ai', expect.objectContaining({
      body: expect.objectContaining({ action: 'live-questions' }),
    }));
  });

  it('posts live answers through the authenticated server proxy and maps the result to a grade', async () => {
    invoke.mockResolvedValue({ data: { result: {
      marksAwarded: 1, totalMarks: 2, verdict: 'Partially correct.',
      pointsMatched: ['Water moves by osmosis.'], pointsMissed: ['Across a partially permeable membrane.'],
      suggestedImprovement: 'Mention the membrane.',
    } }, error: null });

    await expect(markAnswer('paper-1', '2(a)', 'Water moves.')).resolves.toEqual({
      awarded: 1, maximum: 2, credited: ['Water moves by osmosis.'],
      missing: ['Across a partially permeable membrane.'],
      feedback: 'Partially correct.\n\nMention the membrane.',
    });
    expect(invoke).toHaveBeenCalledWith('paper-practice-ai', expect.objectContaining({
      body: expect.objectContaining({
        action: 'live-mark',
        paperId: 'paper-1',
        questionNumber: '2(a)',
        studentAnswer: 'Water moves.',
      }),
    }));
  });

  it('surfaces server-side key configuration errors', async () => {
    invoke.mockResolvedValue({
      data: { error: 'The live question service is not configured.' },
      error: null,
    });
    await expect(fetchLiveQuestions()).rejects.toThrow('The live question service is not configured.');
  });

  it('logs outbound and inbound events and records live connection status', async () => {
    clearActivity();
    invoke.mockResolvedValue({ data: { result: [] }, error: null });

    await fetchLiveQuestions();

    const events = getActivitySnapshot().filter(event => event.endpoint === '/api/public/v1/questions');
    expect(events.map(event => event.kind)).toEqual(['pending', 'success']);
    expect(events[1]).toMatchObject({ method: 'GET', status: 200, summary: 'Received 0 catalogue question(s)' });
    expect(getConnectionSnapshot()).toMatchObject({ state: 'connected', status: 200 });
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
