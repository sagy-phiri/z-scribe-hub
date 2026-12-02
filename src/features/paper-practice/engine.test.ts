import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLiveQuestions, getPaperPracticeApiKey, hasCustomApiKey, markAnswer, setPaperPracticeApiKey } from './engine';
import { clearActivity, getActivitySnapshot, getConnectionSnapshot } from './ActivityReporter';

describe('live Paper Practice API', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    localStorage.removeItem('zscribe_paper_practice_api_key');
  });

  it('resolves the API key from the build environment before local storage', () => {
    setPaperPracticeApiKey('saved-key');
    vi.stubEnv('VITE_PAPER_PRACTICE_API_KEY', 'build-key');

    expect(getPaperPracticeApiKey()).toBe('build-key');
    expect(hasCustomApiKey()).toBe(true);
  });

  it('uses the saved browser key when the build environment key is absent', () => {
    vi.stubEnv('VITE_PAPER_PRACTICE_API_KEY', '');
    setPaperPracticeApiKey('saved-key');

    expect(getPaperPracticeApiKey()).toBe('saved-key');
    expect(hasCustomApiKey()).toBe(true);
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
    localStorage.removeItem('zscribe_paper_practice_api_key');
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLiveQuestions()).rejects.toThrow('VITE_PAPER_PRACTICE_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('logs outbound and inbound events and records live connection status', async () => {
    clearActivity();
    vi.stubEnv('VITE_PAPER_PRACTICE_API_KEY', 'test-api-key');
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify([]), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    await fetchLiveQuestions();

    const events = getActivitySnapshot().filter(event => event.endpoint === '/api/public/v1/questions');
    expect(events.map(event => event.kind)).toEqual(['pending', 'success']);
    expect(events[1]).toMatchObject({ method: 'GET', status: 200, summary: 'Received 0 catalogue question(s)' });
    expect(getConnectionSnapshot()).toMatchObject({ state: 'connected', status: 200 });
  });
});
