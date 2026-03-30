# IT Skill Assessment Generator

Local-first web app built with `Vite + React + TypeScript` to generate technical quizzes from `itskill.yml`, run them in small chapter/topic-based sessions, evaluate open answers with local `Ollama`, and export results.

## What it does

- boots from the bundled `itskill.yml` taxonomy; no YAML upload is required in the current app flow
- creates quiz sessions by chapter or by single topic
- generates 4 questions per topic with Ollama:
  - base
  - comprehension
  - application
  - troubleshooting
- supports multiple choice and open answers
- caches generated quiz packs locally
- stores sessions, reports, and settings locally
- shows the correct answer, explanation, semantic evaluation, and a guided "risposta da 100" flow
- exports reports and sessions as JSON or printable HTML

## Current product flow

- `Home` - entry point and quick resume
- `Dashboard` - progress, recent sessions, recent reports
- `Capitoli` - quiz by chapter or by single topic (for example `angular`, `nginx`, `nas`)
- `Domande` - autosaved quiz runner with open-answer hints
- `Esito` - semantic review, criteria coverage, missing details, validated improved answer
- `Export` - JSON and printable HTML
- `Settings` - Ollama configuration, connection check, model list, optional web grounding

## Stack

- `React 19`
- `TypeScript`
- `Vite`
- `react-router-dom`
- `js-yaml`
- `zod`
- `idb`
- `jsonrepair`

## Local persistence

- `localStorage`
  - Ollama settings
  - last session id
  - bootstrap flags
- `IndexedDB`
  - taxonomy
  - quiz packs by topic
  - sessions
  - reports

## Open-answer evaluation model

The app no longer treats open answers as exact-text matches.

Open questions carry structured semantic metadata such as:
- `coreConcepts`
- `detailConcepts`
- `acceptanceCriteria`
- `criticalMistakes`

Evaluation is based on semantic criteria coverage, not on reproducing the exact expected answer.

Practical meaning:
- a semantically equivalent answer can reach `100%`
- details refine the feedback, but they should not block a full score when the core concept is fully covered
- the result view distinguishes between:
  - semantic equivalence
  - technical solidity
  - detail coverage
  - covered/missing criteria

## Ollama requirements

You need a reachable Ollama instance, typically on:

```text
http://localhost:11434
```

The app uses:
- `GET /api/tags` for connection checks and model listing
- `POST /api/generate` for quiz generation, open-answer evaluation, and improved-answer generation

Recommended setup:
- start Ollama locally
- pull a reasonably capable model
- configure the base URL and model in the app Settings page

Example:

```bash
ollama serve
ollama pull llama3.1:8b
```

## Development

Install dependencies:

```bash
npm install
```

Start the dev server:

```bash
npm run dev
```

Build the app:

```bash
npm run build
```

Run lint:

```bash
npm run lint
```

Preview the production build:

```bash
npm run preview
```

## Important files

- `itskill.yml` - bundled taxonomy seed
- `prd.md` - original product requirements document
- `IMPLEMENTATION_PLAN.md` - internal implementation checklist
- `src/lib/taxonomy.ts` - taxonomy parsing and chapter grouping
- `src/lib/storage.ts` - local persistence and quiz-pack normalization
- `src/lib/ollama.ts` - Ollama integration, quiz generation, semantic evaluation, improved answers
- `src/lib/scoring.ts` - deterministic report aggregation
- `src/pages/QuizPage.tsx` - quiz runner
- `src/pages/ResultsPage.tsx` - semantic review and "risposta da 100"

## Notes on caching and regeneration

- quiz generation is lazy; the app does not pre-generate the full taxonomy
- quiz packs are cached by topic locally
- you can regenerate a quiz session from the quiz page
- migrated older cached open questions are normalized into the newer semantic schema when loaded

## Known constraints

- the app depends on Ollama output quality and local availability
- older cached reports may reflect previous scoring logic; regenerate important quiz packs if you want the newest open-answer evaluation behavior
- web grounding is best-effort and may vary depending on public source availability

## Project status

This repository is an actively evolving MVP focused on:
- local-first usage
- semantically robust evaluation of open answers
- transparent review of what is missing to improve an answer

The current direction is to keep moving away from lexical/keyword scoring and toward structured criteria-based semantic evaluation.
