# Xmind Alternative (working title)

Open-source, RTL-first diagram and mind-map editor for Windows and Linux — modeled on drawio, with Xmind-style features, built to be fast and lightweight.

**Status:** Phase 2 (RTL mind-map editor) complete. Next: Phase 3 (tasks in any node). See [ROADMAP.md](ROADMAP.md).

## Stack

TypeScript · React · Vite · [@maxgraph/core](https://github.com/maxGraph/maxGraph) · Tauri 2 (desktop shell, Phase 7)

## Getting started

```bash
npm install
npm run dev      # development server
npm run build    # type-check and production build
npm test         # unit tests (Vitest)
```

## Core (Phase 1)

`src/core/` is framework-free and covered by Vitest:

- `model.ts`, `document.ts` — immutable tree model and add/move/reorder/delete operations
- `markdown.ts` — safe Markdown → HTML (headings, emphasis, code, links, lists, tasks; raw HTML escaped)
- `md-tree.ts` — Markdown outline ↔ mind map parser and serializer
- `tasks.ts` — per-subtree task rollup (done/total/percent)
- `layout.ts`, `persistence.ts` — balanced RTL tree layout and `.mindmap.json` save/open format (Phase 2)

## Editor (Phase 2)

`src/ui/` holds the React editor chrome and `src/editor/` the imperative maxGraph canvas integration. The first usable RTL mind-map editor includes:

- Pan (drag empty canvas), wheel zoom, fit, zoom controls, click selection, arrow-key navigation.
- Keyboard: `Enter` sibling, `Tab` child, `Shift+Tab` outdent, `Space` / `F2` edit, `Delete` remove, `Ctrl+S` save.
- Inline editor with Persian typing and live Markdown preview; `Ctrl/Cmd+Enter` or blur commits, `Escape` cancels.
- Save/open the app's own `.mindmap.json` document format.

## Docs

- [ROADMAP.md](ROADMAP.md) — phases, scope, and done criteria
- [AGENTS.md](AGENTS.md) — working rules for every session/agent
- [memory.md](memory.md) — current state, decisions, open questions

## License

[MIT](LICENSE)
