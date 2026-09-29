# Fix student text and autonomous summary coverage

## What will change

- Add one shared student-text renderer that formats inline and display maths clearly, including fractions, powers, roots, set notation, equations, units, and common escaped symbols.
- Use that renderer across summaries, practice questions, assessment questions, answers, feedback, and exam papers so formulas are consistent throughout the student experience.
- Show finished Live Writer output directly in the full student-summary layout instead of asking the admin to press “Open student view”.
- Expand Summary Studio coverage and subject selection from the current three syllabus providers to every configured app subject.
- Make coverage count only usable saved summaries as complete, show failed/missing items accurately, retry failed subtopics, and prevent a job from being marked done while failures remain.
- Queue every missing subtopic for every subject and keep processing subjects fairly rather than finishing only the first few.

## Technical details

- Reuse the installed KaTeX package through a small safe React renderer; no raw HTML from generated content.
- Replace the three-provider subject list with the canonical app subject list and deduplicate subject entries.
- Adjust batch job selection to round-robin across subjects, reclaim failed items with bounded retries, and derive completion from all item states.
- Deploy the summary dispatcher, start the all-subject queue through Summary Studio, then verify database counts and the visible student preview.

## Verification

- Check the uploaded Sets example renders its union/intersection formula as readable mathematics.
- Confirm Mathematics shows its two missing/failed subtopics rather than 100% complete.
- Confirm all configured subjects appear in Summary Studio and receive queued subtopics.
- Confirm the live student preview is visible without an extra open-preview button.
