/** Measure rendered node cards off-screen so layout matches real content height. */

import {
  NODE_CARD_LIMITS,
  ancestorRollup,
  getNodeKind,
  type MindMapDocument,
  type MindMapNode,
  type NodeId,
  type NodeSize,
} from '../core';
import { buildCardInnerHtml } from './nodeTemplate';

/** Measure every node card in the document using the shared card CSS. */
export function measureNodeCards(
  mindMap: MindMapDocument,
  measureRoot: HTMLElement,
): Map<NodeId, NodeSize> {
  const sizes = new Map<NodeId, NodeSize>();

  const visit = (node: MindMapNode, depth: number): void => {
    const kind = getNodeKind(node, depth);
    const limits = NODE_CARD_LIMITS[kind];
    const card = window.document.createElement('div');
    card.className = `mm-node-card kind-${kind} mm-node-card--measure`;
    card.dir = 'rtl';
    card.style.width = 'max-content';
    card.style.minWidth = `${limits.minWidth}px`;
    card.style.maxWidth = `${limits.maxWidth}px`;
    card.style.height = 'auto';
    card.innerHTML = buildCardInnerHtml(node.id, node.text, kind, node.task, ancestorRollup(node));
    measureRoot.appendChild(card);

    const rect = card.getBoundingClientRect();
    sizes.set(node.id, {
      width: Math.ceil(rect.width) + 2,
      height: Math.ceil(rect.height) + 2,
    });
    measureRoot.removeChild(card);

    for (const child of node.children) visit(child, depth + 1);
  };

  visit(mindMap.root, 0);
  return sizes;
}
