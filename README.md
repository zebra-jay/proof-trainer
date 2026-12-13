# Proof Trainer

A local-first Socratic tutor for proof-based math, available as a desktop app or a private browser app served from your own computer. It decides what you practice today, how much, and when to stop; you do the work. Problems come from real textbooks you add; spaced repetition (FSRS) brings them back.

Status: offline-first practice, five subject curricula, custom subjects, profiled JSON imports and the three-slice lifecycle are implemented. Full design in [SPEC.md](SPEC.md).

## What works now

- Add problems by hand (statement, optional book solution, techniques, difficulty). LaTeX in `$...$`.
- Offline JSON import: generate a problem pack in any chat, choose it in Import, review every statement, solution and profile, then add it. No API key is needed. See [the JSON format and example](docs/offline-import.md).
- Optional PDF extraction: pick a subject, file and page range (at most 25 pages), then let the Anthropic API extract and profile it. Requires an API key.
- Five subject curricula: abstract algebra, linear algebra, real analysis, game theory and discrete mathematics. Each problem's subject is determined by its primary technique; the session offers techniques from that subject only.
- Structured exercise profiles: cross-book difficulty (0–100), solution step/word counts, argument types, theorems, skills, prerequisites and confidence. Profiles are estimates and are not yet calibrated against your performance.
- Offline hint ladder: without an API key, deterministic hints are assembled from each problem's theorem, skill and argument metadata. These are scaffolds, not AI proof checking.
- Three-slice lifecycle: no more than three active sections across all subjects; queued sections activate as active slices become stable or are retired.
- Automatic updates: packaged builds check GitHub Releases at startup, download updates in the background and install them on quit.
- Daily queue within a time budget: due reviews first (a sibling problem of the same technique, not the same proof), then interleaved problems at your level, then at most one stretch. A hard stop when the budget is used.
- Each problem: name the technique and commit to a plan first; optional Socratic tutor chat; hint ladder (concept, first step, outline, full solution) enforced by the app; stuck cap raises the hint level automatically.
- Step-by-step grading against the book solution. Hints cap the outcome (level 1 = partial, level 2+ = miss). Self-grade is recorded before the verdict and tracked for overconfidence.
- Misses come back as worked examples. Two misses of the same kind in a day switch the rest of the day to worked examples.
- Per-technique ladder that keeps your no-hint success in the 50-85% band.

## Private local web mode\n\nThe web mode runs only on your own computer and binds to `127.0.0.1`; it does not create an account, expose a hosted service, or require a cloud database. It uses the same local SQLite data directory as the desktop app (`~/.proof-trainer/proof-trainer.db`).\n\nRequirements: Node.js 22 or newer and the native `better-sqlite3` dependency installed for your platform. From the repository directory, run:\n\n```\nnpm install\nnpm run start:web\n```\n\nThen open `http://127.0.0.1:4179`. To enable AI tutoring and automated grading, set `ANTHROPIC_API_KEY` in the environment before starting the server. For example, in PowerShell: `$env:ANTHROPIC_API_KEY=\"your-key\"; npm run start:web`. The key is read by the local server and is not stored in browser settings. Without it, offline practice, hints, self-grading and review scheduling remain available.\n\nThe browser build supports the existing JSON problem-pack import. The desktop PDF picker and PDF extraction flow are not yet available in web mode; browser file upload is a separate follow-up. Keep the server bound to loopback and do not expose port 4179 to a network.\n\nTo build without immediately starting the server, run `npm run build:web`. The existing `npm start` and packaged Electron build remain unchanged.\n\n## Not built yet

Prerequisite-aware scheduling, measured difficulty calibration, fading, weekly cold test, tutor-written reference solutions for problems without book solutions, and coding quota. Without an API key the app still runs; the tutor and automated verdicts are offline, but local hints, self-grading and spaced repetition continue to work.

## Install

When a release exists, download the installer for your system from the Releases page. Open it, then import an offline JSON pack or add problems in Library. An Anthropic API key is optional; add one in Settings only if you want chat tutoring, PDF extraction or automated grading. Your data stays in a local SQLite file in the app's user-data folder.

## Develop

```
npm install
npm test
npm start
```
