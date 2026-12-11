# PaperPractice classification

PaperPractice sends each locally extracted question part and its matched mark-scheme text to the Syllabus Mapper's authenticated `POST /api/public/v1/classify-stream` endpoint. The edge function fetches the mapper's current syllabus taxonomy, forwards it with the question and mark-scheme text, then validates and returns the mapper's streamed classification. Original PDF files remain in account-scoped local storage and are not uploaded to the mapper. Configure these server-side secrets for the `classify-paper-api` function:

- `SYLLABUS_MAPPER_BASE_URL`: the mapper deployment origin, without an API path.
- `SYLLABUS_MAPPER_API_KEY`: an active API key created by the mapper. If this is unset, the function uses `ZSCRIBE_CLASSIFIER_API_KEY` as a compatibility fallback; that key must also be authorized by the mapper.

Marking student answers remains on the app's authenticated PaperPractice service and shared AI provider. Biology questions use syllabus `0180`, because that is the mapper's available Biology syllabus. Cambridge IGCSE `0610` papers therefore receive an approximate `0180` match; the PaperPractice page shows this notice. Do not expose the mapper API key to the browser.
