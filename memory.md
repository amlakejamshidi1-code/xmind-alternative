# memory.md — Xmind Alternative

Living project memory. Read together with `AGENTS.md` and `ROADMAP.md` at the start of every session.
Sync rules live in `AGENTS.md` §2–§5. Keep entries short, newest first, one topic per entry.

## Goal
- An open-source, RTL-first diagram and mind-map editor for Windows and Linux, modeled on `jgraph/drawio` and customized with the user's changes; Xmind Pro features offered free (macOS is out of scope for now).
- Confirmed v1 changes (2026-12-26; scope for now is only these):
  1. Full RTL / Persian support in all text editing and rendering.
  2. Markdown while typing inside a box (`## ` becomes a heading, etc.).
  3. Tasks inside any box the user creates, like Xmind.
  4. Equivalents of all paid Xmind features, for free (list to be finalized before Phase 5).
  5. Opening a `.md` file directly and showing it as a mind map.
  6. Nothing beyond these for now.
- Non-functional requirement: fast and lightweight (budgets to be confirmed; see Open questions).
- Business model: completely free on Windows and Linux.

## Current status
- 2026-12-26: **Phase 2 (RTL mind-map editor) complete.** **Phase 3 (Tasks in any node) is next and not started.**
- React chrome in `src/ui/`, maxGraph canvas integration in `src/editor/`, and layout/persistence in `src/core/`; 84 Vitest tests (`npm test`) and `npm run build` pass; full browser flow verified against dev and production preview on desktop and mobile with no console errors.
- Repository: public GitHub repo `amlakejamshidi1-code/xmind-alternative`. Launch shows an 8-node Persian starter map; save downloads `mindmap.mindmap.json`.
- To continue: start a new session for Phase 3 (see `ROADMAP.md`).

## Stack
- Chosen (approved 2026-12-26); rules and folder layout live in `AGENTS.md` §6: TypeScript + React + Vite, `@maxgraph/core` 0.25.3 (Apache-2.0) as diagram engine, Tauri 2 in Phase 7; targets Windows + Linux.
- Markdown rendering: `marked` 18.4.4 with a custom allowlisting renderer; `jsdom` 28 is a dev dependency for DOM safety tests.

## Decision log

| Date | Decision | Reason | Status |
|---|---|---|---|
| 2026-12-26 | Phase 2 editor architecture: imperative maxGraph with HTML labels; transparent vertex shapes, visible `.mm-node-card` cards in CSS; off-screen DOM card measurement + pure `layoutMindMap` in `src/core/layout.ts`; React only for chrome in `src/ui/` and one `NodeEditor` | Keeps rendering fast, layout testable, and Markdown safe while using maxGraph for edges/view transform | Active |
| 2026-12-26 | Own document format `.mindmap.json`: `{ "format": "mindmap-json", "version": 1, "root": ... }`, pretty-printed JSON with trailing newline; parser validates format, version, node shape, duplicate IDs and limits; save filename `mindmap.mindmap.json` | Stable Phase 2 persistence with clear errors; `.md` and other formats stay in Phase 4+ | Active |
| 2026-12-26 | Keyboard/edit UX: `Enter` sibling (root gets a child), `Tab` child, `Shift+Tab` outdent, `Space`/`F2` edit, `Delete` removes subtree, arrows navigate; structural creation opens the editor; drafts update the doc live; `Ctrl/Cmd+Enter` or blur commits, `Escape` restores the original text | Matches Phase 2 keyboard requirements and Xmind-style flow with live Markdown feedback | Active |
| 2026-12-26 | `.md` ↔ tree mapping: first H1 is root (else `fallbackTitle`), H2–H6 nest by level, list items nest by indentation, `[ ]`/`[x]` map to task state; serializer writes root as H1 and other nodes as nested bullets | Round-trip for Phase 4 and predictable mind-map import/export | Active |
| 2026-12-26 | Markdown renderer: `marked` 18 with a custom renderer; raw HTML escaped, images reduced to alt text, links allowlisted to http/https/mailto | Mature GFM parsing (emphasis, code, lists, tasks) without HTML/link injection | Active |
| 2026-12-26 | License: MIT (`LICENSE` in repo since Phase 0) | Public repo needs an OSS license; MIT is the simplest default | Active |
| 2026-12-26 | Phase-based workflow: `ROADMAP.md` defines phases, one phase per session; after each phase ask the user to start a new session | User request to progress step by step | Active |
| 2026-12-26 | Stack approved: TypeScript + React + Vite + `@maxgraph/core`; Tauri 2 shell in Phase 7 | User approval after evaluation | Active |
| 2026-12-26 | Public GitHub repository `amlakejamshidi1-code/xmind-alternative` is the project origin; commit and push after every phase | User request | Active |
| 2026-12-26 | v1 scope fixed to the six changes listed under Goal | User requirements | Active |
| 2026-12-26 | Product reference set to `jgraph/drawio`: build a drawio-like editor with user-defined changes (replaces the earlier "Xmind alternative" framing; see Goal) | User direction | Active |
| 2026-12-26 | Target platforms: Windows and Linux only, both completely free; macOS dropped and its trial/paid plan dropped with it | User decision | Active |
| 2026-12-26 | Session protocol established: read `AGENTS.md`, `memory.md`, `ROADMAP.md` at session start and update them after important decisions | Keep context consistent across sessions without duplication or contradiction | Active |
| 2026-12-26 | Split of roles: `AGENTS.md` rules, `memory.md` state and decisions, `ROADMAP.md` phases | Single source of truth, prevents drift | Active |

## Open questions
- Which Xmind paid features matter most (final prioritized list needed before Phase 5)?
- Is drawio-style free diagramming (shapes, connectors) part of v1 or a later phase?
- Beyond own `.mindmap.json` + `.md` (Phase 2/4), is `.xmind` or `.drawio` compatibility needed?
- Product name (draw.io and Xmind names/logos cannot be used).
- Confirm performance budgets (proposal: smooth pan/zoom at ~1,000 nodes, cold start under ~3 s, RAM under ~150 MB, installer under ~20 MB).

## Next steps
- Start a new session and run Phase 3 per `ROADMAP.md` (read `AGENTS.md`, `memory.md`, `ROADMAP.md` first).
