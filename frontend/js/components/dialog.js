/** Простое окно-сообщение поверх страницы (например, «В отзыве есть недопустимые слова»). */

import { el } from '../dom.js';

export function showDialog(title, text) {
    const previous = document.activeElement;
    const overlay = el('div', 'dialog-overlay');
    const box = el('div', 'dialog-box');
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'dialog-title');

    const icon = el('div', 'dialog-icon', '!');
    const heading = el('h3', '', title);
    heading.id = 'dialog-title';
    const ok = el('button', 'btn-submit dialog-ok', 'Понятно');
    ok.type = 'button';
    box.append(icon, heading, el('p', '', text), ok);
    overlay.append(box);
    document.body.append(overlay);
    ok.focus();

    const close = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKey, true);
        previous?.focus?.();
    };
    function onKey(event) {
        if (event.key === 'Escape' || event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation(); // Esc не должен закрыть ещё и окно фильма
            close();
        }
    }
    ok.addEventListener('click', close);
    overlay.addEventListener('click', (event) => event.target === overlay && close());
    document.addEventListener('keydown', onKey, true);
}
