import { useState } from 'react';
import {
  plainTextSummary,
  type NodeId,
  type TaskEntry,
  type TaskRollup,
} from '../core';

interface TaskPanelProps {
  readonly openTasks: readonly TaskEntry[];
  readonly doneTasks: readonly TaskEntry[];
  readonly summary: TaskRollup;
  readonly selectedId: NodeId;
  readonly onJump: (id: NodeId) => void;
  readonly onToggle: (id: NodeId) => void;
  readonly onClose: () => void;
}

const faNumber = (value: number): string => value.toLocaleString('fa-IR');

function nodeTitle(text: string, max = 86): string {
  return plainTextSummary(text, max) || 'گرهٔ بدون عنوان';
}

function CheckIcon({ checked }: { readonly checked: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="8.25" fill={checked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" />
      {checked ? (
        <path d="m6.2 10.3 2.5 2.5 4.9-5.2" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      ) : null}
    </svg>
  );
}

/** Task overview: open tasks on top, jumping to a node when a row is clicked. */
export function TaskPanel({
  openTasks,
  doneTasks,
  summary,
  selectedId,
  onJump,
  onToggle,
  onClose,
}: TaskPanelProps) {
  const [showDone, setShowDone] = useState(false);
  const doneVisible = showDone || (openTasks.length === 0 && doneTasks.length > 0);
  const percent = Math.max(0, Math.min(100, summary.percent));

  const renderRow = (task: TaskEntry) => {
    const done = task.task === 'done';
    const toggleLabel = done ? 'علامت‌زدن به‌عنوان انجام‌نشده' : 'علامت‌زدن به‌عنوان انجام‌شده';
    return (
      <li
        key={task.id}
        className={`task-row${done ? ' is-done' : ''}${task.id === selectedId ? ' is-selected' : ''}`}
      >
        <button
          type="button"
          className={`task-check${done ? ' is-checked' : ''}`}
          role="checkbox"
          aria-checked={done}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => onToggle(task.id)}
        >
          <CheckIcon checked={done} />
        </button>
        <button
          type="button"
          className="task-main"
          title="رفتن به این گره"
          onClick={() => onJump(task.id)}
        >
          <span className="task-title">{nodeTitle(task.text)}</span>
          {task.ancestors.length > 0 ? (
            <span className="task-path">
              {task.ancestors.map((item) => plainTextSummary(item.text, 26) || '…').join(' / ')}
            </span>
          ) : null}
        </button>
      </li>
    );
  };

  return (
    <aside id="task-panel" className="task-panel" aria-label="فهرست کارها">
      <header className="task-panel-head">
        <div>
          <h2 className="task-panel-title">کارها</h2>
          <p className="task-panel-count">
            {summary.total === 0
              ? 'هنوز تسکی نداری'
              : `${faNumber(summary.done)} از ${faNumber(summary.total)} انجام شده`}
          </p>
        </div>
        <button type="button" className="task-panel-close" onClick={onClose} aria-label="بستن فهرست کارها" title="بستن">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
            <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {summary.total > 0 ? (
        <div className="task-progress" role="img" aria-label={`پیشرفت کلی: ${faNumber(percent)} درصد`}>
          <span className="task-progress-track" aria-hidden="true">
            <span className="task-progress-fill" style={{ inlineSize: `${percent}%` }} />
          </span>
          <span className="task-progress-percent">{faNumber(percent)}٪</span>
        </div>
      ) : null}

      <div className="task-panel-body">
        {summary.total === 0 ? (
          <div className="task-empty">
            <p>هر گره می‌تواند یک تسک باشد.</p>
            <p>
              یک گره را روی بوم انتخاب کن و کلید <kbd>T</kbd> را بزن، یا در متن گره
              <code dir="ltr">- [ ]</code> بنویس.
            </p>
          </div>
        ) : null}

        {openTasks.length > 0 ? (
          <section aria-label="کارهای باز">
            <h3 className="task-section-title">
              باز <span className="task-section-count">{faNumber(openTasks.length)}</span>
            </h3>
            <ul className="task-list">{openTasks.map(renderRow)}</ul>
          </section>
        ) : null}

        {summary.total > 0 && openTasks.length === 0 ? (
          <p className="task-done-all">همهٔ کارها انجام شده‌اند.</p>
        ) : null}

        {doneTasks.length > 0 ? (
          <section aria-label="کارهای انجام‌شده">
            <button
              type="button"
              className="task-section-toggle"
              aria-expanded={doneVisible}
              onClick={() => setShowDone((value) => !value)}
            >
              <span>انجام‌شده‌ها</span>
              <span className="task-section-count">{faNumber(doneTasks.length)}</span>
              <svg
                className={`task-chevron${doneVisible ? ' is-open' : ''}`}
                viewBox="0 0 20 20"
                width="14"
                height="14"
                fill="none"
                aria-hidden="true"
              >
                <path d="m5 8 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {doneVisible ? <ul className="task-list task-list--done">{doneTasks.map(renderRow)}</ul> : null}
          </section>
        ) : null}
      </div>

      <footer className="task-panel-foot">
        <span><kbd>T</kbd> افزودن یا تغییر وضعیت تسک گرهٔ انتخاب‌شده</span>
      </footer>
    </aside>
  );
}
