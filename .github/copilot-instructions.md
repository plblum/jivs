# Copilot instructions for Jivs

## User interaction
For implementation work, proceed task-by-task through the selected planning document unless the user asks otherwise.

Ask all questions directly in the normal chat response, and wait for my reply in chat. Do not use a question tool, form, modal, or predefined-answer UI unless I explicitly request it. This applies even to simple yes/no or multiple-choice questions.

Number mid-task questions sequentially as `Q01`, `Q02`, and so on. This numbering applies within the active task or discussion; restart only for a new, explicitly separate task or discussion.

## Review feedback
Number individual findings or suggestions for evaluation as `P01`, `P02`, and so on. Continue the sequence within the active discussion so each point can be referenced unambiguously; keep these identifiers distinct from numbering in the material under review.

When reviewing a document or source comment, identify the precise location and use its existing section or case numbers where available. For a proposed wording change, quote the relevant original text and show the suggested replacement so the author can readily compare them. Explain the concern and its consequences; for conceptual findings without a specific replacement, provide enough evidence and context to locate and evaluate the point.

## Writing or reviewing user documentation
Before writing or reviewing user-facing documentation, read and apply:

- `docs/assets/Jivs-Documentation-Authoring-Style.md`
- `docs/assets/Jivs-Documentation-Writing-Guidance-for-ChatGPT.md`
- `docs/assets/Jivs-Learning-Documentation-Principles.md` when the work concerns the Learning series
- `docs/assets/Jivs-API-Documentation-Structure-and-Style.md` when the work concerns `docs/API`

Review both the relevant Markdown and source code. Keep user documentation focused on digestible major concepts and workflows; document detailed API contracts and extension points in code comments for TypeDoc.

## Writing or modifying library code
Before writing or changing library code, read `docs/assets/Jivs-Library-Code-and-API-Documentation-Guide.md` and follow it. Library source comments are user-facing TypeDoc documentation; document API contracts and extension points, not just implementation details.

## Writing or modifying unit tests (any package)
Before writing, changing, or reviewing any unit test, read `docs/assets/Testing_Approach.md` and follow it. It defines the owner's ground rules (one class at a time, `expect()` with Jest 30, near-full coverage with edge cases, mandatory logging assertions, teaching-oriented comments), the test layout, mocking style (hand-written fakes and `Publicify_` subclasses, not `jest.fn`), and a jsdom/event primer for jivs-dom.

Tests run with Jest; run jivs-dom tests from `packages/jivs-dom`. Packages import jivs-engine through `@plblum/jivs-engine/build/...`, so the repo must be compiled (`npm run compile` at the root) first.

## More
[Other Chat guidannce](../planning/ChatGPT%20Guidelines.md)