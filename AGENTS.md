# Project architecture rules

- Render all learner-facing generated text through `StudentText`; one formatter prevents inconsistent maths and science notation.
- Use `src/data/subjects.ts` as the canonical frontend subject catalogue; admin coverage tools must not maintain a smaller hardcoded list.
- Autonomous summary jobs retry incomplete AI output at most three times and report terminal failures separately from successful completion.