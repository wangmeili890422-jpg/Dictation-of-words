# Dictation Tool Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local-first study tool for school English, KET English, Chinese write-required characters, Chinese read-required characters, and Chinese words, with upload, daily practice, and Ebbinghaus-style wrong-item review.

**Architecture:** Use a static single-page web app with browser localStorage persistence. Keep scheduling, parsing, and answer checking in `src/core.mjs` so the UI can stay simple and the review engine can be tested with Node.

**Tech Stack:** HTML, CSS, vanilla JavaScript modules, Web Speech API, localStorage, Node built-in test runner.

## Global Constraints

- No backend or account system in MVP.
- All study data is stored locally in the browser.
- The wrong-item book is a first-class module, using 1, 2, 4, 7, 15, and 30 day review stages.
- Chinese handwriting in MVP is parent-judged, not OCR-judged.
- First screen should be the usable daily study dashboard, not a landing page.

---

### Task 1: Core Learning Engine

**Files:**
- Create: `src/core.test.mjs`
- Create: `src/core.mjs`

**Interfaces:**
- Produces: `CONTENT_TYPES`, `REVIEW_INTERVALS`, `parseUploadText`, `createItem`, `buildTodayTasks`, `advanceReview`, `normalizeAnswer`, `checkAnswer`

- [x] Write failing tests for upload parsing, task generation, answer normalization, and review-stage progression.
- [x] Run `node --test src/core.test.mjs` and verify it fails before implementation.
- [x] Implement the core engine.
- [x] Run `node --test src/core.test.mjs` and verify it passes.

### Task 2: Static App Shell

**Files:**
- Create: `index.html`
- Create: `src/styles.css`
- Create: `src/app.mjs`

**Interfaces:**
- Consumes: `src/core.mjs`
- Produces: local-first browser app with dashboard, upload, practice, wrong book, and records screens.

- [x] Create the app shell and warm classroom visual style.
- [x] Wire localStorage persistence.
- [x] Add seeded sample data for first run.
- [x] Implement daily tasks, practice cards, upload forms, wrong-book review, and record display.

### Task 3: Verification

**Files:**
- Modify: `index.html`
- Modify: `src/app.mjs`
- Modify: `src/styles.css`

- [x] Run Node tests.
- [x] Start a local static server.
- [x] Inspect the UI in browser automation and confirm the app renders.
