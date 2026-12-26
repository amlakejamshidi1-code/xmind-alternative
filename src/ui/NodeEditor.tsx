import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { NodeId, NodeLayout } from '../core';
import { buildCardContentHtml } from '../editor/nodeTemplate';

interface NodeEditorProps {
  nodeId: NodeId;
  initialText: string;
  rect: NodeLayout;
  onDraft: (text: string) => void;
  onCommit: (text: string) => void;
  onCancel: () => void;
}

const EDITOR_MIN_WIDTH = 332;
const EDITOR_MAX_TEXT_HEIGHT = 190;

/**
 * Single inline editor mounted only for the node being edited. The preview
 * renders the same safe Markdown pipeline as the node card, so headings and
 * inline formatting appear as soon as their Markdown prefix is typed.
 */
export function NodeEditor({
  nodeId,
  initialText,
  rect,
  onDraft,
  onCommit,
  onCancel,
}: NodeEditorProps) {
  const [value, setValue] = useState(initialText);
  const valueRef = useRef(initialText);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const finishedRef = useRef(false);

  const previewHtml = useMemo(() => buildCardContentHtml(value, rect.kind), [value, rect.kind]);
  const editorWidth = Math.min(380, Math.max(rect.width, EDITOR_MIN_WIDTH));

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, EDITOR_MAX_TEXT_HEIGHT)}px`;
  }, [value]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus({ preventScroll: true });
    const end = textarea.value.length;
    textarea.setSelectionRange(end, end);
  }, []);

  const finish = (action: 'commit' | 'cancel') => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (action === 'commit') onCommit(valueRef.current);
    else onCancel();
  };

  const handleChange = (next: string) => {
    valueRef.current = next;
    setValue(next);
    onDraft(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      finish('cancel');
      return;
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      finish('commit');
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    const target = event.target as HTMLElement;
    if (!target.closest('textarea')) event.preventDefault();
  };

  // The overlay layer is transformed by the canvas; place the editor so its
  // inline-end edge lines up with the node card's inline-end edge.
  const style: CSSProperties = {
    left: rect.x + rect.width - editorWidth,
    top: rect.y,
    width: editorWidth,
  };

  return (
    <div
      ref={rootRef}
      className="node-editor"
      style={style}
      data-editing-node={nodeId}
      dir="rtl"
      onPointerDown={handlePointerDown}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="node-editor-head">
        <span className="node-editor-title">ویرایش گره</span>
        <span className="node-editor-badge">Markdown زنده</span>
      </div>

      <div className="mm-live-preview" aria-label="پیش‌نمایش زندهٔ متن">
        <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
      </div>

      <textarea
        ref={textareaRef}
        className="node-editor-input"
        dir="auto"
        lang="fa"
        rows={2}
        spellCheck={false}
        value={value}
        aria-label="متن گره به Markdown"
        placeholder="متن را با Markdown بنویسید…"
        onChange={(event) => handleChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={(event) => {
          const nextFocus = event.relatedTarget as Node | null;
          if (nextFocus && rootRef.current?.contains(nextFocus)) return;
          finish('commit');
        }}
      />

      <div className="node-editor-foot">
        <span>Enter خط جدید</span>
        <span>Ctrl+Enter تأیید · Esc انصراف</span>
      </div>
    </div>
  );
}
