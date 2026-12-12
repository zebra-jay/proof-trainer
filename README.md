# Proof Trainer

A local desktop Socratic tutor for proof-based math. It decides what you practice today, how much, and when to stop; you do the work. Problems come from real textbooks you add; spaced repetition (FSRS) brings them back.

Status: milestones 1 and 2 (usable core and PDF import). Full design in [SPEC.md](SPEC.md).

## What works now

- Add problems by hand (statement, optional book solution, techniques, difficulty). LaTeX in `$...$`.
- Import from a textbook PDF: pick the file, choose a page range (at most 25 pages) and optionally the answers pages, review and edit the extracted problems, then add them. Solutions are matched to problems by number. Needs the API key.
- Daily queue within a time budget: due reviews first (a sibling problem of the same technique, not the same proof), then interleaved problems at your level, then at most one stretch. A hard stop when the budget is used.
- Each problem: name the technique and commit to a plan first; Socratic tutor chat; hint ladder (concept, first step, outline, full solution) enforced by the app; stuck cap raises the hint level automatically.
- Step-by-step grading against the book solution. Hints cap the outcome (level 1 = partial, level 2+ = miss). Self-grade is recorded before the verdict and tracked for overconfidence.
- Misses come back as worked examples. Two misses of the same kind in a day switch the rest of the day to worked examples.
- Per-technique ladder that keeps your no-hint success in the 50-85% band.

## Not built yet

Tutor-written reference solutions for problems with no book solution (those are self-graded only), slice cap and unlock rules, fading, weekly cold test (M3), coding quota. Without an API key the app still runs; the tutor and verdicts are offline and your self-grade stands.

## Install

When a release exists, download the installer for your system from the Releases page. Open it, paste your Anthropic API key in Settings, and add problems in Library. Your data stays in a local SQLite file in the app's user-data folder.

## Develop

```
npm install
npm test
npm start
```
