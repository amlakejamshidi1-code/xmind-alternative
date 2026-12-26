/** Imperative maxGraph canvas: nodes, curved edges, selection styles, pan and zoom. */

import { Graph, Point, type Cell, type CellStyle } from '@maxgraph/core';
import {
  ancestorRollup,
  layoutMindMap,
  type MindMapDocument,
  type MindMapLayout,
  type NodeId,
  type NodeKind,
  type NodeSize,
  type TaskRollup,
  type TaskState,
} from '../core';
import { buildNodeLabelHtml } from './nodeTemplate';
import {
  fitTransform,
  overlayOffset,
  panTransformByPixels,
  revealTransform,
  screenToWorld,
  zoomTransformAround,
  type ViewTransform,
} from './viewMath';

export interface CanvasCallbacks {
  onZoomChange?: (percent: number) => void;
}

export const MIN_SCALE = 0.2;
export const MAX_SCALE = 2.5;
const FIT_MAX_SCALE = 1.05;
const FIT_PADDING = 72;
const GRID_SIZE = 24;

const FONT_FAMILY = "'Vazirmatn', 'Segoe UI', Tahoma, 'Noto Sans Arabic', system-ui, sans-serif";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function currentView(view: { scale: number; translate: { x: number; y: number } }): ViewTransform {
  return { scale: view.scale, x: view.translate.x, y: view.translate.y };
}

function vertexCellId(id: NodeId): string {
  return `v:${id}`;
}

function edgeCellId(childId: NodeId): string {
  return `e:${childId}`;
}

function vertexStyle(): CellStyle {
  // The maxGraph vertex is an invisible geometry box; the visible card is the
  // HTML label (so Markdown typography, borders and shadows live in CSS).
  return {
    shape: 'rectangle',
    fillColor: 'none',
    strokeColor: 'none',
    strokeWidth: 0,
    whiteSpace: 'wrap',
    overflow: 'hidden',
    spacing: 0,
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    align: 'center',
    verticalAlign: 'middle',
    shadow: false,
    glass: false,
    movable: false,
    resizable: false,
    editable: false,
    deletable: false,
    rotatable: false,
    bendable: false,
  };
}

function edgeStyle(highlighted: boolean): CellStyle {
  return {
    curved: true,
    rounded: true,
    strokeColor: highlighted ? '#1f6f5c' : '#96b9b0',
    strokeWidth: highlighted ? 2.5 : 2,
    startArrow: 'none',
    endArrow: 'none',
    exitX: 0,
    exitY: 0.5,
    exitDx: 0,
    exitDy: 0,
    exitPerimeter: false,
    entryX: 1,
    entryY: 0.5,
    entryDx: 0,
    entryDy: 0,
    entryPerimeter: false,
    sourcePerimeterSpacing: 0,
    targetPerimeterSpacing: 0,
    movable: false,
    editable: false,
    deletable: false,
    bendable: false,
  };
}

/**
 * Thin wrapper around maxGraph. React never renders nodes: this class owns the
 * graph, keeps the layout, and keeps the editor overlay in sync with the view.
 */
export class MindMapCanvas {
  private readonly graph: Graph;
  private readonly viewport: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly callbacks: CanvasCallbacks;

  private currentLayout: MindMapLayout = {
    nodes: new Map(),
    bounds: { x: 0, y: 0, width: 0, height: 0 },
  };
  private selectedId: NodeId | null = null;
  private readonly kinds = new Map<NodeId, NodeKind>();
  private readonly nodeTexts = new Map<NodeId, string>();
  private readonly taskStates = new Map<NodeId, TaskState>();
  private readonly rollups = new Map<NodeId, TaskRollup | null>();
  private readonly vertexCells = new Map<NodeId, Cell>();
  private readonly edges = new Map<NodeId, { cell: Cell; parentId: NodeId }>();
  private readonly edgeHighlight = new Map<NodeId, boolean>();
  private lastReportedZoom = -1;

  constructor(
    host: HTMLElement,
    viewport: HTMLElement,
    overlay: HTMLElement,
    callbacks: CanvasCallbacks = {},
  ) {
    this.viewport = viewport;
    this.overlay = overlay;
    this.callbacks = callbacks;
    this.graph = new Graph(host);
    this.configureGraph();
  }

  private configureGraph(): void {
    const graph = this.graph;
    graph.setHtmlLabels(true);
    graph.setTooltips(false);
    graph.setPanning(false);
    graph.setConnectable(false);
    graph.setCellsSelectable(false);
    graph.setCellsMovable(false);
    graph.setCellsEditable(false);
    graph.setCellsResizable(false);
    graph.setCellsBendable(false);
    graph.setCellsDeletable(false);
    graph.setCellsCloneable(false);
    graph.setAllowDanglingEdges(false);
    // All pointer and keyboard interactions are handled by the React chrome
    // around the canvas, so maxGraph's own gesture handling stays off.
    graph.setEnabled(false);
  }

  /** Rebuild graph cells for the document, reusing the current pan/zoom view. */
  render(
    document: MindMapDocument,
    sizes: ReadonlyMap<NodeId, NodeSize>,
    selectedId: NodeId,
  ): MindMapLayout {
    const layout = layoutMindMap(document, sizes);
    this.currentLayout = layout;
    this.selectedId = selectedId;
    this.kinds.clear();
    this.nodeTexts.clear();
    this.taskStates.clear();
    this.rollups.clear();
    this.vertexCells.clear();
    this.edges.clear();
    this.edgeHighlight.clear();

    // Clearing the model resets the view transform, so remember the current
    // pan/zoom and restore it after rebuilding the cells.
    const view = this.graph.getView();
    const savedScale = view.scale;
    const savedTx = view.translate.x;
    const savedTy = view.translate.y;

    const model = this.graph.getDataModel();
    model.beginUpdate();
    try {
      model.clear();

      const visit = (node: MindMapDocument['root'], parentId: NodeId | null): void => {
        const rect = layout.nodes.get(node.id);
        if (!rect) return;

        const rollup = ancestorRollup(node);
        this.kinds.set(node.id, rect.kind);
        this.nodeTexts.set(node.id, node.text);
        this.taskStates.set(node.id, node.task);
        this.rollups.set(node.id, rollup);
        const selected = node.id === selectedId;
        const value = buildNodeLabelHtml(node.id, node.text, rect.kind, selected, node.task, rollup);
        const cell = this.graph.insertVertex(
          null,
          vertexCellId(node.id),
          value,
          rect.x,
          rect.y,
          rect.width,
          rect.height,
          vertexStyle(),
        );
        this.vertexCells.set(node.id, cell);

        if (parentId !== null) {
          const parentCell = this.vertexCells.get(parentId);
          const parentRect = layout.nodes.get(parentId);
          if (parentCell && parentRect) {
            const highlighted = selected || parentId === selectedId;
            const edge = this.graph.insertEdge(
              null,
              edgeCellId(node.id),
              '',
              parentCell,
              cell,
              edgeStyle(highlighted),
            );
            const geometry = edge.getGeometry();
            if (geometry) {
              const midX = (parentRect.x + rect.x + rect.width) / 2;
              geometry.points = [
                new Point(midX, parentRect.y + parentRect.height / 2),
                new Point(midX, rect.y + rect.height / 2),
              ];
              model.setGeometry(edge, geometry);
            }
            this.edges.set(node.id, { cell: edge, parentId });
            this.edgeHighlight.set(node.id, highlighted);
          }
        }

        for (const child of node.children) visit(child, node.id);
      };

      visit(document.root, null);
    } finally {
      model.endUpdate();
    }

    view.scaleAndTranslate(savedScale, savedTx, savedTy);
    this.syncView();
    return layout;
  }

  /** Update selected styles in place without rebuilding the graph. */
  setSelected(selectedId: NodeId): void {
    const previousId = this.selectedId;
    if (previousId === selectedId) return;
    this.selectedId = selectedId;

    // Vertex styles are selection-independent, so rewrite the two affected
    // HTML labels to move the is-selected class (and its focus ring).
    for (const id of [previousId, selectedId]) {
      if (id === null) continue;
      const kind = this.kinds.get(id);
      const text = this.nodeTexts.get(id);
      const task = this.taskStates.get(id) ?? 'none';
      const rollup = this.rollups.get(id) ?? null;
      const cell = this.vertexCells.get(id);
      if (kind === undefined || text === undefined || !cell) continue;
      this.graph.cellLabelChanged(
        cell,
        buildNodeLabelHtml(id, text, kind, id === selectedId, task, rollup),
        false,
      );
    }
    for (const [childId, { cell, parentId }] of this.edges) {
      const highlighted = childId === selectedId || parentId === selectedId;
      if (this.edgeHighlight.get(childId) === highlighted) continue;
      this.edgeHighlight.set(childId, highlighted);
      this.graph.setCellStyle(edgeStyle(highlighted), [cell]);
    }
    this.graph.view.validate();
  }

  getLayout(): MindMapLayout {
    return this.currentLayout;
  }

  /**
   * Node under a client (mouse) point, or null for the background.
   * maxGraph maps world to screen as `screen = scale * (world + translate)`.
   */
  hitTest(clientX: number, clientY: number): NodeId | null {
    const bounds = this.viewport.getBoundingClientRect();
    const world = screenToWorld(
      currentView(this.graph.getView()),
      clientX - bounds.left,
      clientY - bounds.top,
    );
    const worldX = world.x;
    const worldY = world.y;

    for (const [id, rect] of this.currentLayout.nodes) {
      if (
        worldX >= rect.x &&
        worldX <= rect.x + rect.width &&
        worldY >= rect.y &&
        worldY <= rect.y + rect.height
      ) {
        return id;
      }
    }
    return null;
  }

  /** Zoom around the viewport center. */
  zoomBy(factor: number): void {
    const vw = this.viewport.clientWidth || 800;
    const vh = this.viewport.clientHeight || 600;
    this.zoomAtPoint(vw / 2, vh / 2, factor);
  }

  /** Zoom around a mouse event's client position. */
  zoomAtClientPoint(clientX: number, clientY: number, factor: number): void {
    const bounds = this.viewport.getBoundingClientRect();
    this.zoomAtPoint(clientX - bounds.left, clientY - bounds.top, factor);
  }

  private zoomAtPoint(px: number, py: number, factor: number): void {
    const view = this.graph.getView();
    const previousScale = view.scale;
    const nextScale = clamp(previousScale * factor, MIN_SCALE, MAX_SCALE);
    if (nextScale === previousScale) return;

    const next = zoomTransformAround(currentView(view), nextScale, px, py);
    view.scaleAndTranslate(next.scale, next.x, next.y);
    this.syncView();
  }

  /** Set an absolute zoom level around the viewport center. */
  setZoom(scale: number): void {
    this.zoomBy(clamp(scale, MIN_SCALE, MAX_SCALE) / this.graph.getView().scale);
  }

  /** Pan by a delta in screen pixels. */
  panBy(dx: number, dy: number): void {
    const view = this.graph.getView();
    const next = panTransformByPixels(currentView(view), dx, dy);
    view.setTranslate(next.x, next.y);
    this.syncView();
  }

  /** Fit the whole map in the viewport and center it. */
  fit(padding = FIT_PADDING): void {
    const vw = this.viewport.clientWidth || 800;
    const vh = this.viewport.clientHeight || 600;
    const bounds = this.currentLayout.bounds;
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const fitScale = Math.min(
      (vw - padding * 2) / bounds.width,
      (vh - padding * 2) / bounds.height,
    );
    const scale = clamp(Math.min(fitScale, FIT_MAX_SCALE), MIN_SCALE, MAX_SCALE);
    const next = fitTransform(bounds, vw, vh, scale);
    this.graph.getView().scaleAndTranslate(next.scale, next.x, next.y);
    this.syncView();
  }

  /** Pan just enough to bring a node (with margin) into the viewport. */
  ensureVisible(nodeId: NodeId, margin = 72): void {
    const rect = this.currentLayout.nodes.get(nodeId);
    if (!rect) return;

    const view = this.graph.getView();
    const vw = this.viewport.clientWidth || 800;
    const vh = this.viewport.clientHeight || 600;
    const pad = Math.min(margin, Math.max(24, Math.min(vw, vh) * 0.14));

    const before = currentView(view);
    const next = revealTransform(before, rect, vw, vh, pad);
    if (next.x !== before.x || next.y !== before.y) {
      view.setTranslate(next.x, next.y);
      this.syncView();
    }
  }

  /** Keep the single inline editor overlay aligned with the graph transform. */
  private syncView(): void {
    const view = this.graph.getView();
    const scale = view.scale;
    const { x, y } = view.translate;

    // CSS maps points as `scale * world + X`, while maxGraph stores translate
    // in world units, so the overlay offset must be scaled by the zoom too.
    const offset = overlayOffset({ scale, x, y });
    this.overlay.style.transform = `translate(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px) scale(${scale})`;
    this.viewport.style.setProperty('--grid-size', `${(GRID_SIZE * scale).toFixed(2)}px`);
    this.viewport.style.setProperty('--grid-x', `${offset.x.toFixed(2)}px`);
    this.viewport.style.setProperty('--grid-y', `${offset.y.toFixed(2)}px`);

    const percent = Math.round(scale * 100);
    if (percent !== this.lastReportedZoom) {
      this.lastReportedZoom = percent;
      this.callbacks.onZoomChange?.(percent);
    }
  }

  destroy(): void {
    this.graph.destroy();
  }
}
