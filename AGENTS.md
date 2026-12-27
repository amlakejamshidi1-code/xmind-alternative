# AGENTS.md — Xmind Alternative

Project instructions for every AI agent working in this workspace.
Scope: the whole repository. Do not copy these rules into subfolders.

## 1. Session start protocol (mandatory)

Before any other action in a new session — before reading source files, running commands, or writing code:

1. Read `AGENTS.md` (this file) completely.
2. Read `memory.md` completely.
3. Read `ROADMAP.md` (phase definitions and the current phase's scope).
4. Use `memory.md` as the source of truth for project state and this file as the source of truth for working rules; `ROADMAP.md` owns the phase definitions.
5. If files conflict, apply the conflict rule in §6 and fix them first.

If a session starts and any of the three files is missing or empty, recreate it from the format defined here before continuing.

## 2. File roles (single source of truth)

| File | Holds | Does not hold |
|---|---|---|
| `AGENTS.md` | Durable rules: how to work, conventions, guardrails, verification steps | Task status, dated history, phase definitions |
| `memory.md` | Living state: goal, stack pointer, detailed current-work state, confirmed decisions with dates, open questions, next steps | Working rules, phase definitions, phase status |
| `ROADMAP.md` | Phase definitions, each phase's scope and "Done when" criteria, and the phase-status column (Done / Next / Planned) | Dated decisions, work details |

- Never copy the same fact into more than one file. Put it in the file that owns it; if a pointer is needed, name the other file only.
- No other file in the project may redefine these rules. If a rule needs to change, edit it here.

## 3. Phase workflow (one phase per session)

- Work proceeds phase by phase, one phase per session. `ROADMAP.md` defines the phases and their status; `memory.md` records detailed current-work state.
- Start of session: the current phase is the one marked `Next` in `ROADMAP.md` (details in `memory.md`). Work only within its scope. Do not start implementing a later phase, even if the current one finishes early.
- A phase is complete only when its "Done when" criteria in `ROADMAP.md` are met, the relevant checks pass, its status in the phase index becomes `Done` and the following phase becomes `Next`, `memory.md` is updated, and the work is committed and pushed.
- As soon as a phase is complete: report what was done, then ask the user to start a new session for the next phase. Do not begin the next phase in the same session.
- If the user asks for work outside the current phase's scope, say so and ask whether to fold it into the current phase or record it in `ROADMAP.md` for a later phase.
- Scope changes are made in `ROADMAP.md` first, then reflected in `memory.md`.

## 4. Automatic update after important decisions

An important decision is any choice that changes future work: stack or library choice, architecture or data model, folder structure conventions, file/persistence format, scope (feature added, removed, or deferred), UX behavior users will rely on, an approach dropped or replaced, or a convention future work must follow.

When one is made — in the same turn, before ending the reply:

1. Search both files for an existing entry on the topic: `rg -n "<topic>" AGENTS.md memory.md ROADMAP.md`.
2. If an entry exists: update it in place (new date, new wording). Never append a second entry about the same topic.
3. If it is new:
   - rule, convention, or guardrail → add it to the relevant section of `AGENTS.md`;
   - state fact or dated decision → add one row to the Decision log in `memory.md`;
   - phase scope or ordering → edit `ROADMAP.md`.
4. If a decision replaces an older one: mark the old row `Superseded by <date>` (or delete it when nothing active needs it). Never leave two active, conflicting entries.
5. Keep the existing format. One line per entry, no essays, no repetition of what another file already says.

Also update `memory.md` when a milestone is finished, the next steps change, or an open question is answered.

## 5. Conflict and duplication rules

- One topic, one place. If information appears in more than one file, keep it in its owning file (§2) and delete the copy.
- Active entries must never contradict each other. On conflict: the latest confirmed decision wins; rewrite the older entry as superseded, then remove it once nothing references it.
- The Decision log in `memory.md` is newest-first. Delete old rows once no active work or explanation depends on them.
- Never record a guess as a decision. Unconfirmed ideas go under "Open questions" in `memory.md`.
- No secrets, tokens, keys, or credentials in any tracked file.

## 6. Project guardrails

- Platform: Windows and Linux desktop (Tauri 2 shell, added in Phase 7) plus a browser build for development. macOS is out of scope for now. No payments, accounts, or licensing.
- Stack (approved 2026-12-26): TypeScript (strict) + React + Vite; diagram engine `@maxgraph/core`; desktop shell Tauri 2 (Phase 7).
- Folder layout: `src/core/` pure domain logic (no React or DOM imports); `src/editor/` canvas and maxGraph integration; `src/ui/` React chrome; `src-tauri/` desktop shell (Phase 7).
- RTL: Persian/RTL is the default everywhere; use logical CSS properties (`margin-inline-start`, etc.); never hard-code left/right.
- Performance: React only for UI chrome (toolbar, panels, menus), never per-node graph rendering; the rich-text editor is mounted only for the node being edited; heavy modules (rich-text editor, export, markdown parser) are lazy-loaded; the core model stays independent of the renderer.
- Markdown: node text is stored as Markdown source; rendering goes through the core renderer; raw HTML in Markdown is escaped, never injected.
- maxGraph integration: keep the engine imperative in `src/editor/MindMapCanvas.ts`; build node labels only through `src/editor/nodeTemplate.ts` (it strips newlines outside `<pre>` because maxGraph converts newlines to `<br>`); vertex shapes stay transparent with visuals in `.mm-node-card` CSS; use native capture listeners on the viewport where maxGraph intercepts events (wheel, dblclick); view-transform math goes through `src/editor/viewMath.ts` (maxGraph maps world to screen as `screen = scale * (world + translate)` with translate in world units; the CSS overlay offset is `translate * scale`).
- Verification: `src/core` logic has Vitest unit tests; run `npm test` and `npm run build` before claiming a change works. Report browser/visual checks separately from automated checks.
- Git: repository is public on GitHub; commit and push at the end of every completed phase. Never commit `node_modules` or build output. Do not rewrite pushed history.

## 7. Formats

- `memory.md` sections, in order: Goal, Current status, Stack, Decision log, Open questions, Next steps.
- Decision log table columns: `Date | Decision | Reason | Status` (Status: Active or Superseded by <date>).
- `ROADMAP.md` holds: phase index table, then one section per phase with Goal, Deliverables, and Done when.
- Dates use `YYYY-MM-DD`.
