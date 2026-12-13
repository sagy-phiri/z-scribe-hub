import { describe, expect, it } from "vitest";
import { applyHubStreamEvent, createHubStreamState, finishHubStream } from "./hubStreamState";

const questionEvent = (questionId: string) => ({
  type: "question",
  question: {
    question_id: questionId,
    question_number: questionId,
    question_text: `Question ${questionId}`,
    max_marks: 1,
    mark_scheme_answer: "Answer",
    topic_code: "UNSORTED",
    subtopic_code: "UNSORTED",
  },
});

describe("Hub classification stream state", () => {
  it("applies progress and incremental question events", () => {
    let state = createHubStreamState();
    state = applyHubStreamEvent(state, {
      type: "progress", pct: 42, message: "Working", current: "1", done: 0, total: 3,
    }, "upload");
    state = applyHubStreamEvent(state, questionEvent("q1"), "upload");
    expect(state).toMatchObject({ progress: 42, current: "1", done: 0, total: 3 });
    expect(state.questions).toHaveLength(1);
  });

  it("does not clear an error when done follows it", () => {
    let state = applyHubStreamEvent(createHubStreamState(), {
      type: "error", friendly: "One part could not be classified.",
    }, "upload");
    state = applyHubStreamEvent(state, { type: "done", total: 0 }, "upload");
    expect(finishHubStream(state)).toMatchObject({ state: "failed", error: "One part could not be classified." });
  });

  it("keeps questions and reports a partial result after a stream error", () => {
    let state = applyHubStreamEvent(createHubStreamState(), questionEvent("q1"), "upload");
    state = applyHubStreamEvent(state, { type: "error", friendly: "Stopped early." }, "upload");
    state = applyHubStreamEvent(state, { type: "done", total: 2 }, "upload");
    expect(finishHubStream(state)).toMatchObject({ state: "partial", progress: 0, error: "Stopped early." });
  });

  it("marks EOF without done interrupted", () => {
    const state = applyHubStreamEvent(createHubStreamState(), questionEvent("q1"), "upload");
    expect(finishHubStream(state, true)).toMatchObject({ state: "interrupted", progress: 0 });
  });

  it("supports cache-hit question and done events without progress", () => {
    let state = applyHubStreamEvent(createHubStreamState(), questionEvent("q1"), "upload");
    state = applyHubStreamEvent(state, { type: "done", total: 1 }, "upload");
    expect(finishHubStream(state)).toMatchObject({ state: "completed", progress: 100 });
  });

  it("deduplicates repeated question events by Hub question_id", () => {
    let state = applyHubStreamEvent(createHubStreamState(), questionEvent("q1"), "upload");
    state = applyHubStreamEvent(state, questionEvent("q1"), "upload");
    expect(state.questions).toHaveLength(1);
  });
});
