import { mapperSubjectCode, SyllabusMapperApiError } from "./taxonomy-catalog.ts";

type MapperQuestionInput = {
  id?: string;
  number?: string;
  page?: number;
  text: string;
  marks?: number;
};

type MapperQuestion = {
  question_number?: unknown;
  topic_code?: unknown;
  topic_title?: unknown;
  subtopic_code?: unknown;
  subtopic_title?: unknown;
  content_point?: unknown;
  mark_scheme_answer?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function mapperErrorMessage(body: unknown, status: number): string {
  if (status === 401 || status === 403) {
    return "The syllabus mapper rejected its server API key. Check SYLLABUS_MAPPER_API_KEY.";
  }
  if (status === 429) return "The syllabus mapper is rate-limited; retry shortly.";
  if (isRecord(body) && typeof body.error === "string") return body.error;
  if (status === 400) return "The syllabus mapper could not read this paper or subject.";
  return "The syllabus mapper could not classify this paper.";
}

function questionField(question: MapperQuestion, field: keyof MapperQuestion): string | undefined {
  const value = question[field];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function classifyWithMapper(
  subject: string,
  taxonomy: unknown,
  questions: MapperQuestionInput[],
  markScheme: string,
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<Array<Record<string, unknown>>> {
  if (!baseUrl || !apiKey) {
    throw new SyllabusMapperApiError(
      "The syllabus mapper is not configured on the server. Set SYLLABUS_MAPPER_BASE_URL and SYLLABUS_MAPPER_API_KEY.",
    );
  }

  let endpoint: URL;
  try {
    endpoint = new URL(`${baseUrl.replace(/\/+$/, "")}/api/public/v1/classify-stream`);
  } catch {
    throw new SyllabusMapperApiError("The syllabus mapper URL is not configured correctly.");
  }
  if (!["http:", "https:"].includes(endpoint.protocol)) {
    throw new SyllabusMapperApiError("The syllabus mapper URL must use HTTP or HTTPS.");
  }

  try {
    const response = await fetch(endpoint.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        subject: mapperSubjectCode(subject),
        taxonomy,
        questions: questions.map((question) => ({
          questionNumber: question.number ?? question.id ?? "",
          questionText: question.text,
          page: question.page ?? 1,
        })),
        markSchemeText: markScheme,
      }),
      signal,
    });

    const responseText = await response.text();
    if (!response.ok) {
      let body: unknown;
      try {
        body = JSON.parse(responseText);
      } catch {
        body = undefined;
      }
      throw new SyllabusMapperApiError(mapperErrorMessage(body, response.status), response.status);
    }

    if (responseText.length > 1_000_000) {
      throw new SyllabusMapperApiError("The syllabus mapper returned an oversized classification.", 502);
    }

    const classified: MapperQuestion[] = [];
    let completed = false;
    for (const line of responseText.split(/\r?\n/)) {
      if (!line.trim()) continue;
      let event: unknown;
      try {
        event = JSON.parse(line);
      } catch {
        throw new SyllabusMapperApiError("The syllabus mapper returned invalid classification data.", 502);
      }
      if (!isRecord(event) || typeof event.type !== "string") continue;
      if (event.type === "error") {
        const message = typeof event.friendly === "string"
          ? event.friendly
          : "The syllabus mapper could not classify this paper.";
        throw new SyllabusMapperApiError(message, 502);
      }
      if (event.type === "question" && isRecord(event.question)) {
        classified.push(event.question as MapperQuestion);
      }
      if (event.type === "done") completed = true;
    }

    if (!completed || classified.length !== questions.length) {
      throw new SyllabusMapperApiError(
        `The syllabus mapper returned ${classified.length} result(s) for ${questions.length} question(s). Retry sorting.`,
        502,
      );
    }

    return classified.map((question, index) => {
      const input = questions[index];
      const topicCode = questionField(question, "topic_code");
      const subtopicCode = questionField(question, "subtopic_code");
      const topic = questionField(question, "topic_title");
      const subtopic = questionField(question, "subtopic_title");
      const contentPoint = questionField(question, "content_point");
      if (
        !topicCode || topicCode === "UNSORTED"
        || !subtopicCode || subtopicCode === "UNSORTED"
        || !topic || topic === "Unsorted"
        || !subtopic || subtopic.startsWith("Unsorted")
        || !contentPoint
      ) {
        throw new SyllabusMapperApiError(
          `The syllabus mapper could not match question ${input.number ?? index + 1} to a syllabus objective. Retry sorting.`,
          422,
        );
      }
      return {
        id: input.id ?? `question-${index + 1}`,
        topic: topic.slice(0, 160),
        subtopic: subtopic.slice(0, 160),
        subtopicCode: subtopicCode.slice(0, 160),
        contentPoint: contentPoint.slice(0, 4000),
        markSchemeAnswer: (questionField(question, "mark_scheme_answer") ?? "").slice(0, 2000),
      };
    });
  } catch (error) {
    if (error instanceof SyllabusMapperApiError) throw error;
    if (signal?.aborted) {
      throw new SyllabusMapperApiError("The syllabus mapper request timed out or was cancelled.", 504);
    }
    throw new SyllabusMapperApiError("The syllabus mapper could not be reached. Check its URL and network access.");
  }
}
