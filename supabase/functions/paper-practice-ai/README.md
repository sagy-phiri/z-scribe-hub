# PaperPractice classification

The classifier fetches syllabus taxonomy data from the Syllabus Mapper public API, then classifies each question part through the shared AI provider router and the app's central AI Settings. Question text and mark schemes are not sent to the mapper service. Configure these server-side secrets for the `classify-paper-api` function:

- `SYLLABUS_MAPPER_BASE_URL`: the mapper deployment origin, without an API path.
- `SYLLABUS_MAPPER_API_KEY`: an active API key created by the mapper.

Biology questions use syllabus `0180`, because that is the mapper's available Biology syllabus. Cambridge IGCSE `0610` papers therefore receive an approximate `0180` match; the PaperPractice page shows this notice. Do not expose the mapper API key to the browser.
