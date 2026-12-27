# ROADMAP.md — Xmind Alternative (working title)

Single source of truth for the development phases and their status. Status values: `Done`, `Next` (the next phase to start), `Planned`. `memory.md` records current-state details and decisions, not the phase list.

## How we work

- One phase per session. A session never starts work on the next phase.
- Session start: read `AGENTS.md`, `memory.md`, and this file; the phase marked `Next` in the index below is the current phase.
- A phase is done when its "Done when" criteria are met, checks pass, its status here changes to `Done` and the following phase to `Next`, `memory.md` is updated, and the work is committed and pushed.
- After a phase is done, stop and ask the user to start a new session for the next phase.
- Scope changes go through the user first: edit this file, then record the decision in `memory.md`. Rules live in `AGENTS.md`.

## Phase index

| Phase | Title | Outcome | Status |
|---|---|---|---|
| 0 | Foundation | Public repo, docs, runnable skeleton | Done |
| 1 | Core model & markdown engine | Pure TS core: tree model, .md ↔ mind map, markdown rendering, task rollup, tests | Done |
| 2 | RTL mind-map editor (first usable milestone) | Build/edit Persian mind maps with the keyboard, live markdown in nodes, save/open | Done |
| 3 | Tasks in any node | Checkbox in any node, progress rollup, task overview | Done |
| 4 | Open .md as mind map | Open/drag-drop `.md` → mind map, export back to `.md` | Done |
| 5 | Xmind-style features A: structure & content | Layouts, themes, markers/icons, notes, relationships/boundaries/summaries | Next |
| 6 | Xmind-style features B: modes & export | Outline, ZEN mode, search, export PNG/SVG/PDF/MD/OPML, `.xmind` if feasible | Planned |
| 7 | Desktop packaging (Windows, Linux) | Tauri 2 shell, file associations, CI builds and releases | Planned |
| 8 | Performance, polish, v1.0 | Budgets verified, 1,000-node smoothness, docs, v1.0 | Planned |

## Phase 0 — Foundation

Goal: repository, documents, and a runnable skeleton.

Deliverables:
- Public GitHub repository with `.gitignore`, `README.md`, `LICENSE` (MIT).
- `AGENTS.md`, `memory.md`, `ROADMAP.md`.
- Vite + React + TypeScript skeleton with an RTL placeholder page and scripts (`dev`, `build`, `test`).

Done when: `npm run build` passes and the initial commit is pushed.

## Phase 1 — Core model & markdown engine

Goal: framework-free `src/core` that every later phase builds on.

Deliverables:
- Document model: mind map = tree of nodes (id, markdown text, children, task state) with operations: add child/sibling, delete subtree, move, reorder.
- Inline markdown → safe HTML (headings, bold, italic, code, links, lists, task items; raw HTML escaped).
- `.md` parser (headings, nested lists, task lists → tree) and serializer (tree → Markdown outline).
- Task rollup: per-subtree done/total and percent.
- Vitest unit tests, including Persian/RTL and round-trip cases.

Done when: `npm test` and `npm run build` pass and the core covers the cases above.

## Phase 2 — RTL mind-map editor (first usable milestone)

Goal: a person can build and save a Persian mind map.

Deliverables:
- Canvas with pan/zoom/select and node cards (RTL-first), balanced layout.
- Keyboard: Enter = sibling, Tab = child, Shift+Tab = outdent, Space/F2 = edit, Delete = remove.
- Inline node editor: Persian typing; live markdown while typing (`## ` turns the line into a heading, etc.); node card shows rendered markdown.
- Save/open the app's own document format (`.mindmap.json`).

Done when: build and tests pass, and create → edit Persian text with markdown → save → open works in the browser build (checked in a browser).

## Phase 3 — Tasks in any node

Goal: Xmind-style tasks inside any box the user creates.

Deliverables:
- Task toggle on any node; done state visible on the node card.
- Progress rollup shown on ancestor nodes.
- `- [ ]` / `- [x]` in node text maps to tasks.
- Task overview panel listing open tasks; clicking one jumps to its node.

Done when: build and tests pass and the full task flow works in the browser build.

## Phase 4 — Open .md as mind map

Goal: requirement 5 end-to-end.

Deliverables:
- Open a `.md` file from disk and via drag-drop (browser build).
- Conversion rules: headings/lists → tree; root = first H1, else file name; clear errors for unsupported input.
- Export the current map to `.md` (round-trip with the Phase 1 serializer).

Done when: sample `.md` files open as mind maps and export keeps the structure.

## Phase 5 — Xmind-style features A: structure & content

Before starting: finalize the prioritized list of Xmind Pro features with the user (see Open questions in `memory.md`).

Candidate scope: extra layouts (logic chart, tree, org chart), themes, markers/icons, notes, labels, relationships/boundaries/summaries.

## Phase 6 — Xmind-style features B: modes & export

Candidate scope: outline view, ZEN mode, search/filter, export PNG/SVG/PDF/Markdown/OPML, `.xmind` import/export if feasible. Final list set when Phase 5 starts.

## Phase 7 — Desktop packaging (Windows, Linux)

Deliverables: Tauri 2 shell in `src-tauri/`, file associations for `.md` and the app format, icons, GitHub Actions builds for Windows and Linux, release artifacts. Note: building Tauri needs Rust plus system webview libraries, so this phase may need CI or the user's machine rather than the cloud workspace.

## Phase 8 — Performance, polish, v1.0

- Verify performance budgets (confirm exact numbers with user): smooth pan/zoom at ~1,000 nodes, cold start under ~3 s, RAM under ~150 MB, installer under ~20 MB.
- Lazy-load heavy modules, basic accessibility, docs, v1.0 release.
