# Offline problem-pack format

Proof Trainer accepts JSON problem packs so that exercise extraction and profiling can be done in any chat or editor without an API key in the app.

## Workflow

1. Create the subject in **Library → Subjects and techniques** if it is custom.
2. Generate a JSON file using the schema in [problem-import.schema.json](./problem-import.schema.json).
3. Choose **Import problems from file** in the Import tab.
4. Review the book, subject, section, exercise statements, reference solutions and profiles.
5. Confirm the import. The section becomes one material slice and obeys the global three-active-slice cap.

See [problem-import.example.json](./problem-import.example.json) for a complete example.

## Prompt for a chat model

Upload one textbook section and its corresponding solutions, then provide the JSON Schema and use this instruction:

> Create one Proof Trainer problem pack in JSON using the supplied schema. Transcribe every exercise in this section faithfully, preserving exercise numbers, subparts and mathematical notation in LaTeX. Match each reference solution by exercise number; use null when no solution is supplied. For every exercise, estimate difficulty on the cross-book 0–100 scale and profile solution steps, solution word count, argument types, named theorems, atomic skills, prerequisites, confidence and a concise rationale. When appropriate, also include the optional `format` (`fluency_drill`, `recall_discrimination`, `example_counterexample`, `method_selection`, `proof_fragment`, `proof_diagnosis`, `full_proof`, `transfer`) and canonical `topics`. Do not invent missing solution steps, theorems or prerequisites. Use only technique IDs from the selected subject's technique list. Keep the section as one pack, use the exact subjectId, and return JSON only without Markdown fences. If a field is uncertain, lower confidence and explain the uncertainty rather than guessing.

Before importing, compare a sample of transcribed statements and solutions with the source pages. Scanned math can be misread; the app validates structure, not mathematical transcription.

## Important details

- The root `subjectId` must match a built-in subject ID or a custom subject already present in the app.
- Each `techniques` entry must be a technique ID belonging to that subject. Labels are not accepted in place of IDs.
- Optional `format` tags the exercise type (`fluency_drill`, `recall_discrimination`, `example_counterexample`, `method_selection`, `proof_fragment`, `proof_diagnosis`, `full_proof`, `transfer`). When omitted, Proof Trainer infers one from the statement and `argumentTypes`.
- Optional `topics` adds canonical topic/concept links across problems, and optional `templateGroup` links near-duplicate variants so they are not repeated back-to-back.
- `profile.difficulty` uses the cross-book 0–100 scale. The app maps it to its existing 1–5 scheduler difficulty while preserving the original 0–100 value in the profile.
- `solutionSteps` and `solutionWords` are null when no reference solution is available.
- `argumentTypes` must use the enumerated values in the schema.
- Theorems, skills and prerequisites should be canonical concise names. Keep prerequisites distinct from skills exercised by the problem.
- Confidence records the reliability of the profile, not the difficulty.
- A JSON pack can contain up to 1,000 problems and is limited to 5 MB.
- Exercise numbers must be unique within a pack. Existing exercises in the same book—or exact statement duplicates already imported from another book—are skipped while recording multi-book source provenance.

The app validates the file before showing a preview and validates it again before saving. A malformed or unknown technique is not silently accepted.
