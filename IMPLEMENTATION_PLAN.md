# Implementation Plan - IT Skill Assessment Generator

## Goal

Build a local-first web app in `Vite + React + TypeScript` that uses `itskill.yml` as the internal taxonomy seed, generates quizzes with `Ollama`, stores progress locally, splits the assessment into smaller chapter-based quiz sessions, and always shows the correct answer with an explanation.

## Scope

- `itskill.yml` is the built-in source of topics
- no YAML upload in the MVP
- local persistence with `localStorage` + `IndexedDB`
- settings page for Ollama with connection check and model listing
- UI flow:
  - Home
  - Dashboard
  - Chapters
  - Questions
  - Results
  - Export
  - Explanation

## Functional Checklist

- [x] Bootstrap taxonomy from `itskill.yml`
- [x] Normalize leaf topics with stable dotted IDs
- [x] Cache normalized taxonomy locally
- [x] Create chapter-based quiz sessions
- [x] Generate 4 weighted questions per topic
- [x] Support multiple choice and open answers
- [x] Save sessions, attempts, reports locally
- [x] Score by question, topic, chapter, macro area, final
- [x] Show correct answer and explanation in the results flow
- [x] Add Ollama settings with connection test and model list
- [x] Export report and quiz data as JSON or printable HTML

## Notes

- Question generation is lazy and cached: the app never generates the whole taxonomy at once.
- If Ollama is unreachable or returns invalid JSON, the app falls back to local safe quiz generation and keyword-based open-answer evaluation.
- The UI is intentionally simple, readable, and optimized for a chapter-by-chapter workflow.
