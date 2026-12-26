import type { MindMapNode } from './model';

export interface TaskRollup {
  /** Completed tasks in the subtree. */
  readonly done: number;
  /** All tasks in the subtree. */
  readonly total: number;
  /** `done / total` as a rounded percentage; 0 when there are no tasks. */
  readonly percent: number;
}

/**
 * Count tasks in the subtree rooted at `node` (the node itself included).
 * Nodes with task state `none` are ignored.
 */
export function rollupTasks(node: MindMapNode): TaskRollup {
  let done = 0;
  let total = 0;

  const visit = (current: MindMapNode): void => {
    if (current.task !== 'none') {
      total += 1;
      if (current.task === 'done') done += 1;
    }
    for (const child of current.children) visit(child);
  };

  visit(node);
  return {
    done,
    total,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}
