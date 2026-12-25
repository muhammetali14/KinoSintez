/** Всплывающая плашка внизу экрана с кнопкой «Отменить». */

import { el } from '../dom.js';

let current = null;

function hide() {
    if (!current) return;
    clearTimeout(current.timer);
    current.node.remove();
    current = null;
}

/**
 * @param {string} text
 * @param {{actionLabel?: string, onAction?: () => void, timeout?: number}} [options]
 */
export function showToast(text, { actionLabel, onAction, timeout = 5000 } = {}) {
    hide(); // одновременно показывается только одна плашка
    const node = el('div', 'toast');
    node.setAttribute('role', 'status');
    node.append(el('span', 'toast-text', text));
    if (actionLabel && onAction) {
        const button = el('button', 'toast-action', actionLabel);
        button.type = 'button';
        button.addEventListener('click', () => {
            hide();
            onAction();
        });
        node.append(button);
    }
    document.body.append(node);
    current = { node, timer: setTimeout(hide, timeout) };
}
