import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  MINDMAP_FILE_EXTENSION,
  MindMapFileError,
  MARKDOWN_FILE_EXTENSION,
  addChild,
  addSibling,
  applyTaskMarker,
  countNodes,
  createDocument,
  cycleTaskState,
  deleteSubtree,
  findNode,
  findParent,
  listTasks,
  moveNode,
  normalizeDocumentTasks,
  parseDocumentFile,
  rollupTasks,
  serializeMarkdown,
  serializeMindMap,
  setNodeText,
  setTaskState,
  type MindMapDocument,
  type MindMapFileErrorCode,
  type MindMapLayout,
  type NodeId,
} from '../core';
import { MindMapCanvas } from '../editor/MindMapCanvas';
import { measureNodeCards } from '../editor/measure';
import { NodeEditor } from './NodeEditor';
import { TaskPanel } from './TaskPanel';

interface ToastState {
  readonly kind: 'success' | 'error' | 'info';
  readonly text: string;
}

const EMPTY_LAYOUT: MindMapLayout = {
  nodes: new Map(),
  bounds: { x: 0, y: 0, width: 0, height: 0 },
};

const FILE_ERROR_MESSAGES: Readonly<Record<MindMapFileErrorCode, string>> = {
  'invalid-json': 'فایل JSON معتبر نیست.',
  'invalid-format': 'این فایل یک سند نقشهٔ ذهنی (mindmap-json) نیست.',
  'unsupported-version': 'نسخهٔ این فایل پشتیبانی نمی‌شود.',
  'invalid-root': 'گرهٔ ریشه در فایل پیدا نشد.',
  'invalid-node': 'ساختار یکی از گره‌ها نامعتبر است.',
  'duplicate-id': 'شناسهٔ تکراری در گره‌های فایل وجود دارد.',
  'too-large': 'فایل برای بازکردن بیش از حد بزرگ است.',
  'too-deep': 'عمق شاخه‌های این نقشه بیش از حد مجاز است.',
  'unsupported-type': 'این نوع فایل پشتیبانی نمی‌شود؛ فایل ‎.mindmap.json یا ‎.md را باز کنید.',
  'binary-content': 'محتوای این فایل متن معتبر نیست و نمی‌توان آن را به نقشه تبدیل کرد.',
};

const MAX_FILE_BYTES = 60_000_000;
const ZOOM_STEP = 1.2;

/** A small starter map that shows Persian text and Markdown inside nodes. */
function createInitialDocument(): MindMapDocument {
  let doc = createDocument('# نقشهٔ ذهنی من', { id: 'root' });
  doc = addChild(doc, 'root', '## ایده‌ها', { id: 'ideas' }).document;
  doc = addChild(doc, 'ideas', 'شروع با یک عنوان فارسی', { id: 'idea-1' }).document;
  doc = addChild(doc, 'ideas', '**Markdown** زنده در هر گره', { id: 'idea-2' }).document;
  doc = addChild(doc, 'root', '## برنامه‌ریزی', { id: 'plan' }).document;
  doc = addChild(doc, 'plan', 'کارها را به شاخه‌های کوچک‌تر تقسیم کن', { id: 'plan-1', task: 'todo' }).document;
  doc = addChild(doc, 'root', '## مرور', { id: 'review' }).document;
  doc = addChild(doc, 'review', 'ذخیره و بازکردن با `.mindmap.json`', { id: 'review-1', task: 'done' }).document;
  return doc;
}

function downloadTextFile(fileName: string, contents: string, mimeType: string): void {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const faNumber = (value: number): string => value.toLocaleString('fa-IR');

export default function Editor() {
  const [doc, setDoc] = useState<MindMapDocument>(createInitialDocument);
  const docRef = useRef(doc);
  const selectedRef = useRef<NodeId>(doc.root.id);

  const [editingId, setEditingId] = useState<NodeId | null>(null);
  const editingRef = useRef<{ id: NodeId; original: string } | null>(null);

  const [layout, setLayout] = useState<MindMapLayout>(EMPTY_LAYOUT);
  const layoutRef = useRef<MindMapLayout>(EMPTY_LAYOUT);

  const [selectedId, setSelectedId] = useState<NodeId>(doc.root.id);
  const [taskPanelOpen, setTaskPanelOpen] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const dragDepthRef = useRef(0);

  const [viewPercent, setViewPercent] = useState(100);
  const [canvasVersion, setCanvasVersion] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const graphHostRef = useRef<HTMLDivElement>(null);
  const overlayLayerRef = useRef<HTMLDivElement>(null);
  const measureLayerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<MindMapCanvas | null>(null);
  const dragRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);

  const pendingFitRef = useRef(true);
  const pendingRevealRef = useRef<NodeId | null>(null);
  const didUserNavigateRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const setDocument = (next: MindMapDocument): void => {
    docRef.current = next;
    setDoc(next);
  };

  const showToast = (kind: ToastState['kind'], text: string): void => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ kind, text });
    toastTimerRef.current = window.setTimeout(
      () => {
        setToast(null);
        toastTimerRef.current = null;
      },
      kind === 'error' ? 6500 : 3600,
    );
  };

  const focusViewport = (): void => {
    window.requestAnimationFrame(() => viewportRef.current?.focus({ preventScroll: true }));
  };

  // Graph lifecycle: create the imperative maxGraph canvas once on mount.
  useEffect(() => {
    const host = graphHostRef.current;
    const viewport = viewportRef.current;
    const overlay = overlayLayerRef.current;
    if (!host || !viewport || !overlay) return;

    const controller = new MindMapCanvas(host, viewport, overlay, {
      onZoomChange: setViewPercent,
    });
    canvasRef.current = controller;
    pendingFitRef.current = true;
    pendingRevealRef.current = null;
    setCanvasVersion((version) => version + 1);

    const observer = new ResizeObserver(() => {
      if (!didUserNavigateRef.current) controller.fit();
    });
    observer.observe(viewport);

    return () => {
      observer.disconnect();
      controller.destroy();
      host.replaceChildren();
      canvasRef.current = null;
    };
  }, []);

  // Render the document to the graph whenever the document or canvas changes.
  useEffect(() => {
    const controller = canvasRef.current;
    const measureRoot = measureLayerRef.current;
    if (!controller || !measureRoot) return;

    const sizes = measureNodeCards(doc, measureRoot);
    let selected = selectedRef.current;
    if (!findNode(doc.root, selected)) {
      selected = doc.root.id;
      selectedRef.current = selected;
      setSelectedId(selected);
    }

    const nextLayout = controller.render(doc, sizes, selected);
    layoutRef.current = nextLayout;
    setLayout(nextLayout);

    if (pendingFitRef.current) {
      pendingFitRef.current = false;
      didUserNavigateRef.current = false;
      controller.fit();
    }

    const reveal = pendingRevealRef.current;
    if (reveal !== null) {
      pendingRevealRef.current = null;
      controller.ensureVisible(reveal);
    }
  }, [doc, canvasVersion]);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  // Wheel zoom is registered natively so preventDefault works (passive: false).
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onWheel = (event: WheelEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('.node-editor')) return;
      const controller = canvasRef.current;
      if (!controller) return;

      event.preventDefault();
      didUserNavigateRef.current = true;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      const factor = Math.exp(-delta * 0.0015);
      controller.zoomAtClientPoint(event.clientX, event.clientY, factor);
    };

    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, []);

  const selectNode = (id: NodeId, focus = true): void => {
    if (!findNode(docRef.current.root, id)) return;
    if (selectedRef.current !== id) {
      selectedRef.current = id;
      setSelectedId(id);
      canvasRef.current?.setSelected(id);
    }
    if (focus) viewportRef.current?.focus({ preventScroll: true });
  };

  const closeEditor = (): void => {
    editingRef.current = null;
    setEditingId(null);
    focusViewport();
  };

  const startEditing = (id: NodeId): void => {
    const node = findNode(docRef.current.root, id);
    if (!node) return;
    if (editingRef.current) {
      if (editingRef.current.id === id) return;
      closeEditor();
    }
    editingRef.current = { id, original: node.text };
    setEditingId(id);
  };

  // maxGraph stops dblclick bubbling inside its SVG, so listen in the capture
  // phase on the viewport before the event reaches the graph container.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onDoubleClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('.node-editor') || target?.closest('.mm-task-toggle')) return;
      const controller = canvasRef.current;
      if (!controller) return;
      const nodeId = controller.hitTest(event.clientX, event.clientY);
      if (nodeId) {
        event.preventDefault();
        startEditing(nodeId);
      }
    };

    viewport.addEventListener('dblclick', onDoubleClick, { capture: true });
    return () => viewport.removeEventListener('dblclick', onDoubleClick, { capture: true });
  }, []);

  /** Commit the live draft that is already stored in the document. */
  const commitCurrentEditing = (): void => {
    const active = editingRef.current;
    if (!active) return;
    setDocument(applyTaskMarker(docRef.current, active.id));
    pendingRevealRef.current = active.id;
    closeEditor();
  };

  const draftEdit = (text: string): void => {
    const active = editingRef.current;
    if (!active) return;
    setDocument(setNodeText(docRef.current, active.id, text));
  };

  const commitEdit = (text: string): void => {
    const active = editingRef.current;
    if (!active) return;
    const withText = setNodeText(docRef.current, active.id, text);
    setDocument(applyTaskMarker(withText, active.id));
    pendingRevealRef.current = active.id;
    closeEditor();
  };

  const cancelEdit = (): void => {
    const active = editingRef.current;
    if (!active) return;
    setDocument(setNodeText(docRef.current, active.id, active.original));
    closeEditor();
  };

  const createNode = (mode: 'sibling' | 'child'): void => {
    const current = docRef.current;
    const selected = selectedRef.current;
    const result =
      mode === 'child' || selected === current.root.id
        ? addChild(current, selected, '')
        : addSibling(current, selected, 'after', '');

    setDocument(result.document);
    selectedRef.current = result.node.id;
    setSelectedId(result.node.id);
    pendingRevealRef.current = result.node.id;
    startEditing(result.node.id);
  };

  const outdentSelected = (): void => {
    const current = docRef.current;
    const selected = selectedRef.current;
    const parent = findParent(current.root, selected);
    if (!parent) return;
    const grandParent = findParent(current.root, parent.id);
    if (!grandParent) return;

    const parentIndex = grandParent.children.findIndex((child) => child.id === parent.id);
    try {
      const next = moveNode(current, selected, grandParent.id, parentIndex + 1);
      setDocument(next);
      pendingRevealRef.current = selected;
    } catch {
      // Moving is impossible only for malformed state; keep the document intact.
    }
  };

  const deleteSelected = (): void => {
    const current = docRef.current;
    const selected = selectedRef.current;
    if (selected === current.root.id) return;
    const parent = findParent(current.root, selected);
    if (!parent) return;

    const index = parent.children.findIndex((child) => child.id === selected);
    const next = deleteSubtree(current, selected);
    const nextSelected =
      parent.children[index + 1]?.id ?? parent.children[index - 1]?.id ?? parent.id;
    selectedRef.current = nextSelected;
    setSelectedId(nextSelected);
    setDocument(next);
    pendingRevealRef.current = nextSelected;
  };

  /** Mark a task node done or open again (used by card and panel checkboxes). */
  const toggleTask = (id: NodeId): void => {
    const node = findNode(docRef.current.root, id);
    if (!node || node.task === 'none') return;
    setDocument(setTaskState(docRef.current, id, node.task === 'done' ? 'todo' : 'done'));
  };

  /** Cycle the selected node: no task -> open task -> done task -> no task. */
  const cycleSelectedTask = (): void => {
    const current = docRef.current;
    const node = findNode(current.root, selectedRef.current);
    if (!node) return;
    setDocument(setTaskState(current, node.id, cycleTaskState(node.task)));
    focusViewport();
  };

  /** Jump to a task's node from the task overview panel. */
  const jumpToTask = (id: NodeId): void => {
    if (!findNode(docRef.current.root, id)) return;
    selectNode(id, true);
    canvasRef.current?.ensureVisible(id);
    if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 680px)').matches) {
      setTaskPanelOpen(false);
    }
  };

  const moveSelectionBySibling = (delta: -1 | 1): void => {
    const current = docRef.current;
    const selected = selectedRef.current;
    const parent = findParent(current.root, selected);
    if (!parent) return;
    const index = parent.children.findIndex((child) => child.id === selected);
    const next = parent.children[index + delta];
    if (next) selectNode(next.id);
  };

  const handleCanvasKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (editingRef.current) return;

    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveDocument();
      }
      return;
    }
    if (event.altKey) return;

    const selected = selectedRef.current;

    switch (event.key) {
      case 'Enter':
        event.preventDefault();
        createNode('sibling');
        break;
      case 'Tab':
        event.preventDefault();
        if (event.shiftKey) outdentSelected();
        else createNode('child');
        break;
      case ' ':
      case 'F2':
        event.preventDefault();
        startEditing(selected);
        break;
      case 't':
      case 'T':
      case 'ف':
        event.preventDefault();
        cycleSelectedTask();
        break;
      case 'Delete':
      case 'Backspace':
        event.preventDefault();
        deleteSelected();
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveSelectionBySibling(-1);
        break;
      case 'ArrowDown':
        event.preventDefault();
        moveSelectionBySibling(1);
        break;
      case 'ArrowRight': {
        event.preventDefault();
        const parent = findParent(docRef.current.root, selected);
        if (parent) selectNode(parent.id);
        break;
      }
      case 'ArrowLeft': {
        event.preventDefault();
        const node = findNode(docRef.current.root, selected);
        const firstChild = node?.children[0];
        if (firstChild) selectNode(firstChild.id);
        break;
      }
      default:
        break;
    }
  };

  const saveDocument = (): void => {
    if (editingRef.current) {
      pendingRevealRef.current = editingRef.current.id;
      closeEditor();
    }
    const fileName = `mindmap${MINDMAP_FILE_EXTENSION}`;
    try {
      downloadTextFile(fileName, serializeMindMap(docRef.current), 'application/json;charset=utf-8');
      showToast('success', `فایل «${fileName}» ذخیره شد.`);
    } catch {
      showToast('error', 'ساخت فایل ذخیره ناموفق بود.');
    }
  };

  const openFileDialog = (): void => {
    if (editingRef.current) commitCurrentEditing();
    fileInputRef.current?.click();
  };

  /** Open a .mindmap.json or .md file from the file picker or a drag-drop. */
  const openFile = async (file: File): Promise<void> => {
    if (file.size > MAX_FILE_BYTES) {
      showToast('error', FILE_ERROR_MESSAGES['too-large']);
      return;
    }

    try {
      const source = await file.text();
      const opened = normalizeDocumentTasks(parseDocumentFile(file.name, source));

      if (editingRef.current) {
        editingRef.current = null;
        setEditingId(null);
      }
      pendingFitRef.current = true;
      pendingRevealRef.current = null;
      didUserNavigateRef.current = false;
      selectedRef.current = opened.root.id;
      setSelectedId(opened.root.id);
      setDocument(opened);
      showToast('success', `فایل «${file.name}» باز شد.`);
      focusViewport();
    } catch (error) {
      const text =
        error instanceof MindMapFileError
          ? FILE_ERROR_MESSAGES[error.code]
          : 'خواندن فایل ناموفق بود.';
      showToast('error', text);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void openFile(file);
  };

  const exportMarkdown = (): void => {
    if (editingRef.current) {
      pendingRevealRef.current = editingRef.current.id;
      closeEditor();
    }
    const fileName = `mindmap${MARKDOWN_FILE_EXTENSION}`;
    try {
      downloadTextFile(fileName, serializeMarkdown(docRef.current), 'text/markdown;charset=utf-8');
      showToast('success', `فایل «${fileName}» با ساختار نقشه ساخته شد.`);
    } catch {
      showToast('error', 'ساخت خروجی Markdown ناموفق بود.');
    }
    focusViewport();
  };

  const isFileDrag = (event: ReactDragEvent<HTMLElement>): boolean =>
    Array.from(event.dataTransfer?.types ?? []).includes('Files');

  const handleDragEnter = (event: ReactDragEvent<HTMLDivElement>): void => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>): void => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (): void => {
    if (dragDepthRef.current === 0) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFiles(false);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>): void => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (editingRef.current) {
      pendingRevealRef.current = editingRef.current.id;
      closeEditor();
    }
    void openFile(file);
  };

  const zoomBy = (factor: number): void => {
    didUserNavigateRef.current = true;
    canvasRef.current?.zoomBy(factor);
    focusViewport();
  };

  const zoomToActual = (): void => {
    didUserNavigateRef.current = true;
    canvasRef.current?.setZoom(1);
    focusViewport();
  };

  const fitView = (): void => {
    didUserNavigateRef.current = false;
    canvasRef.current?.fit();
    focusViewport();
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 && event.button !== 1) return;
    const controller = canvasRef.current;
    if (!controller) return;

    const toggle = (event.target as Element | null)?.closest?.('.mm-task-toggle') as HTMLElement | null;
    if (toggle && event.button === 0) {
      event.preventDefault();
      if (editingRef.current) commitCurrentEditing();
      const nodeId = toggle.getAttribute('data-task-toggle');
      if (nodeId) {
        selectNode(nodeId, false);
        toggleTask(nodeId);
      }
      focusViewport();
      return;
    }

    if (editingRef.current) commitCurrentEditing();

    const nodeId = controller.hitTest(event.clientX, event.clientY);
    if (nodeId && event.button === 0) {
      selectNode(nodeId);
      return;
    }

    // Empty background (or middle button): drag to pan.
    event.preventDefault();
    didUserNavigateRef.current = true;
    dragRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPanning(true);
    viewportRef.current?.focus({ preventScroll: true });
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    canvasRef.current?.panBy(dx, dy);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsPanning(false);
  };

  const nodeCount = useMemo(() => countNodes(doc.root), [doc]);
  const taskSummary = useMemo(() => rollupTasks(doc.root), [doc]);
  const openTasks = useMemo(() => listTasks(doc.root, 'open'), [doc]);
  const doneTasks = useMemo(() => listTasks(doc.root, 'done'), [doc]);
  const editingNode = editingId ? findNode(doc.root, editingId) : undefined;
  const editingRect = editingId ? layout.nodes.get(editingId) : undefined;

  const selectedTask = findNode(doc.root, selectedId)?.task ?? 'none';
  const taskButtonLabel =
    selectedTask === 'none' ? 'تسک' : selectedTask === 'todo' ? 'انجام شد' : 'حذف تسک';
  const taskButtonTitle =
    selectedTask === 'none'
      ? 'افزودن تسک به گرهٔ انتخاب‌شده (T)'
      : selectedTask === 'todo'
        ? 'علامت‌زدن به‌عنوان انجام‌شده (T)'
        : 'حذف تسک از گرهٔ انتخاب‌شده (T)';

  return (
    <div
      className="editor-app"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="26" height="26" fill="none">
              <rect x="19" y="11" width="10" height="10" rx="3" fill="currentColor" />
              <rect x="3" y="3" width="9" height="8" rx="2.5" stroke="currentColor" strokeWidth="2" />
              <rect x="3" y="21" width="9" height="8" rx="2.5" stroke="currentColor" strokeWidth="2" />
              <path d="M19 16h-3.5c-2 0-2 0-2-5.5v-.5m5.5 6h-3.5c-2 0-2 0-2 5.5v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          <div className="brand-copy">
            <h1 className="brand-title">نقشهٔ ذهنی</h1>
            <p className="brand-subtitle">ویرایشگر راست‌به‌چپ · متن‌باز</p>
          </div>
        </div>

        <div className="topbar-actions">
          <button type="button" className="btn btn--primary" onClick={saveDocument} title="ذخیره (Ctrl+S)" aria-label="ذخیره (Ctrl+S)">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
              <path d="M12 4v10m0 0 4-4m-4 4-4-4M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="btn-label">ذخیره</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={openFileDialog}
            title="بازکردن فایل ‎.mindmap.json یا ‎.md (یا فایل را روی بوم رها کنید)"
            aria-label="بازکردن فایل ‎.mindmap.json یا ‎.md"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
              <path d="M4 8.5V18a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18V9.5A1.5 1.5 0 0 0 18.5 8H12l-2-2.5H5.5A1.5 1.5 0 0 0 4 7v1.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            </svg>
            <span className="btn-label">بازکردن</span>
          </button>
          <button
            type="button"
            className="btn btn--export"
            onClick={exportMarkdown}
            title="خروجی Markdown (‎.md)"
            aria-label="خروجی Markdown با پسوند ‎.md"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
              <path d="M12 15V5m0 10 3.5-3.5M12 15l-3.5-3.5M5 19h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="btn-label">خروجی ‎.md</span>
          </button>
          <button
            type="button"
            className={`btn btn--task is-${selectedTask}`}
            onClick={cycleSelectedTask}
            title={taskButtonTitle}
            aria-label={taskButtonTitle}
            data-task-state={selectedTask}
          >
            {selectedTask === 'done' ? (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
                <path d="m8.5 8.5 7 7m0-7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
                {selectedTask === 'todo' ? (
                  <path d="m8 12.3 2.8 2.8 5.4-5.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                ) : null}
              </svg>
            )}
            <span className="btn-label">{taskButtonLabel}</span>
          </button>
          <button
            type="button"
            className={`btn btn--tasks${taskPanelOpen ? ' is-active' : ''}`}
            onClick={() => setTaskPanelOpen((open) => !open)}
            aria-expanded={taskPanelOpen}
            aria-controls="task-panel"
            title="فهرست کارها"
            aria-label={`فهرست کارها، ${faNumber(openTasks.length)} کار باز`}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
              <path d="m4 7.5 1.6 1.6L8.5 6M4 16l1.6 1.6L8.5 14.5M11.5 7.5H20m-8.5 8.5H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="btn-label">کارها</span>
            <span className={`btn-badge${openTasks.length === 0 ? ' is-zero' : ''}`} aria-hidden="true">
              {faNumber(openTasks.length)}
            </span>
          </button>
          <input
            ref={fileInputRef}
            className="visually-hidden"
            type="file"
            accept=".mindmap.json,.json,.md,.markdown,application/json,text/markdown,text/plain"
            onChange={handleFileChange}
            aria-label="بازکردن پروندهٔ نقشهٔ ذهنی یا Markdown"
          />
        </div>
      </header>

      <main className="canvas-shell">
        <div
          ref={viewportRef}
          className={`canvas-viewport${isPanning ? ' is-panning' : ''}`}
          tabIndex={0}
          role="application"
          aria-label="بوم نقشهٔ ذهنی. با کلیدهای Enter، Tab، Shift+Tab، Space یا F2، T برای تسک، Delete و کلیدهای جهت‌دار کار کنید."
          onKeyDown={handleCanvasKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={() => {
            dragRef.current = null;
            setIsPanning(false);
          }}
        >
          <div ref={graphHostRef} className="graph-host" />
          <div ref={overlayLayerRef} className="editor-layer">
            {editingId && editingNode && editingRect ? (
              <NodeEditor
                key={editingId}
                nodeId={editingId}
                initialText={editingNode.text}
                rect={editingRect}
                onDraft={draftEdit}
                onCommit={commitEdit}
                onCancel={cancelEdit}
              />
            ) : null}
          </div>
          <div ref={measureLayerRef} className="measure-layer" aria-hidden="true" />
        </div>

        {taskPanelOpen ? (
          <TaskPanel
            openTasks={openTasks}
            doneTasks={doneTasks}
            summary={taskSummary}
            selectedId={selectedId}
            onJump={jumpToTask}
            onToggle={toggleTask}
            onClose={() => {
              setTaskPanelOpen(false);
              focusViewport();
            }}
          />
        ) : null}

        <div className="canvas-meta" aria-hidden="true">
          <span>{faNumber(nodeCount)} گره</span>
          <span className="meta-dot" />
          <span>{faNumber(viewPercent)}٪</span>
        </div>

        <div className="zoom-toolbar" role="toolbar" aria-label="کنترل بزرگ‌نمایی">
          <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} aria-label="کوچک‌نمایی" title="کوچک‌نمایی">
            −
          </button>
          <button type="button" className="zoom-value" onClick={zoomToActual} aria-label="بزرگ‌نمایی ۱۰۰ درصد" title="بزرگ‌نمایی ۱۰۰ درصد">
            {faNumber(viewPercent)}٪
          </button>
          <button type="button" onClick={() => zoomBy(ZOOM_STEP)} aria-label="بزرگ‌نمایی" title="بزرگ‌نمایی">
            +
          </button>
          <span className="zoom-divider" aria-hidden="true" />
          <button type="button" className="zoom-fit" onClick={fitView} title="نمایش کل نقشه">
            تناسب
          </button>
        </div>

        <div className="shortcut-hint" aria-label="میان‌برهای صفحه‌کلید">
          <span><kbd>Enter</kbd> خواهر</span>
          <span><kbd>Tab</kbd> فرزند</span>
          <span><kbd>Shift</kbd>+<kbd>Tab</kbd> ارتقا</span>
          <span><kbd>Space</kbd> / <kbd>F2</kbd> ویرایش</span>
          <span><kbd>T</kbd> تسک</span>
          <span><kbd>Delete</kbd> حذف</span>
        </div>

        {isDraggingFiles ? (
          <div className="drop-overlay" role="status" aria-live="polite">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" aria-hidden="true">
              <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>فایل ‎.md یا ‎.mindmap.json را اینجا رها کنید</span>
          </div>
        ) : null}

        {toast ? (
          <div
            className={`toast toast--${toast.kind}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
          >
            {toast.text}
          </div>
        ) : null}
      </main>
    </div>
  );
}
