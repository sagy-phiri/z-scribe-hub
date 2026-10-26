# Monitoring fixes
- [ ] Redesign Questions Studio with Cambridge/LGCSE commissioning, six authoring stages, Maths diagrams, and examiner-packet export; preserve existing records/save/publish.
- [x] Fix truncated Maths video loading, custom-subtopic controls, bounded verification, and search progress; source tests passed, signed-in Maths filtering/playback/search/stop checked, and new Cognito videos saved. IGCSE Study Buddy discovery not independently observed.
- [x] Fix live Examiner question counts and target-aware all-subject autonomous rotation.
- [x] Deploy generator changes; target tests passed, no over-target pending work, signed-in page updates without Refresh, and live generation rotated from Fashion & Textiles to French. A full new question through all AI stages was not observed during the check.
- [x] Preserve physical diagram subjects when question sentences mention people or exam commands; 11 regression tests passed and function deployed (new generated images not visually tested).
- [x] Make timetable removal visible and keyboard-accessible; real phone-sized add/delete flow persisted after reload.
- [x] Keep autonomous Physics and Chemistry videos under their real subject keys; regression passed, function deployed, 81 existing clips repaired and Chemistry library verified signed in.