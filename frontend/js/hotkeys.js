/**
 * Горячие клавиши (компьютер). Клавиши определяются по месту на клавиатуре (event.code),
 * поэтому работают и на русской раскладке: F = А, W = Ц, S = Ы, T = Е.
 * Пока курсор в поле ввода (поиск, отзыв), клавиши не перехватываются — кроме Esc.
 */

import { el } from './dom.js';
import { getCurrentMovieId } from './components/modal.js';
import { showToast } from './components/toast.js';

export const HOTKEYS = [
    ['/', 'Поиск по каталогу'],
    ['Esc', 'Закрыть окно или меню, выйти из поиска'],
    ['← →', 'Предыдущий / следующий фильм в открытом окне'],
    ['F', 'В избранное (в окне фильма)'],
    ['W', 'Отметить «Смотрел» (в окне фильма)'],
    ['S', 'Поделиться (в окне фильма)'],
    ['1 2 3 4', 'Вид: плитка, компактно, список, постеры'],
    ['T', 'Сменить тему'],
    ['?', 'Это окно'],
];

const HINT_KEY = 'kinosintez-hotkeys-hint';
const VIEW_KEYS = { Digit1: 'tile', Digit2: 'compact', Digit3: 'list', Digit4: 'posters' };

const modal = document.getElementById('movie-modal');
const app = document.getElementById('main-content');

let helpOverlay = null;

function isTyping(target) {
    return target.closest?.('input, textarea, select, [contenteditable="true"]');
}

/** Кнопка видна и доступна — иначе клавишу просто игнорируем (например, гостю). */
function press(button) {
    if (!button || button.disabled || !button.offsetParent) return false;
    button.click();
    return true;
}

function closeHelp() {
    if (!helpOverlay) return false;
    helpOverlay.remove();
    helpOverlay = null;
    return true;
}

export function openHotkeysHelp() {
    if (helpOverlay) return;
    const overlay = el('div', 'dialog-overlay');
    const box = el('div', 'dialog-box hotkeys-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'hotkeys-title');
    const title = el('h3', '', 'Горячие клавиши');
    title.id = 'hotkeys-title';
    const list = el('dl', 'hotkeys-list');
    HOTKEYS.forEach(([keys, text]) => {
        const dt = el('dt');
        keys.split(' ').forEach((key) => dt.append(el('kbd', '', key)));
        list.append(dt, el('dd', '', text));
    });
    const ok = el('button', 'btn-submit dialog-ok', 'Понятно');
    ok.type = 'button';
    box.append(title, list, el('p', 'hotkeys-note', 'Работают и на русской раскладке.'), ok);
    overlay.append(box);
    document.body.append(overlay);
    ok.focus();
    ok.addEventListener('click', closeHelp);
    overlay.addEventListener('click', (event) => event.target === overlay && closeHelp());
    helpOverlay = overlay;
}

/** Соседний фильм в текущем списке карточек: открываем его так же, как кликом. */
function openNeighbour(step) {
    const id = getCurrentMovieId();
    const cards = [...document.querySelectorAll('#view .movie-grid .movie-card')];
    const index = cards.findIndex((card) => card.dataset.movieId === String(id));
    const next = cards[index + step];
    if (index < 0 || !next) return;
    next.querySelector('.movie-title')?.click();
    next.scrollIntoView({ block: 'nearest' });
}

function focusSearch() {
    const input = document.getElementById('search-input');
    if (input?.offsetParent) {
        input.focus();
        input.select();
        return;
    }
    // Не на каталоге (или открыта вкладка «Избранное») — переходим в каталог
    location.hash = '#home';
    setTimeout(() => document.getElementById('search-input')?.focus(), 300);
}

function onKeydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Escape') {
        if (closeHelp()) {
            event.preventDefault();
            event.stopImmediatePropagation(); // окно фильма под справкой не закрываем
            return;
        }
        if (isTyping(event.target) && event.target.id === 'search-input') event.target.blur();
        return; // окно фильма и меню закрывают свои обработчики
    }

    if (isTyping(event.target) || (app.hidden && modal.hidden)) return;
    if (helpOverlay) return;

    const inModal = !modal.hidden;
    const handled = (() => {
        if (event.code === 'Slash' && event.shiftKey) return (openHotkeysHelp(), true);
        if (event.shiftKey) return false;
        if (event.code === 'Slash' && !inModal) return (focusSearch(), true);
        if (event.code === 'KeyT') return press(document.getElementById('theme-btn'));
        if (inModal) {
            if (event.code === 'ArrowLeft') return (openNeighbour(-1), true);
            if (event.code === 'ArrowRight') return (openNeighbour(1), true);
            if (event.code === 'KeyF') return press(modal.querySelector('[data-modal-list="favorites"]'));
            if (event.code === 'KeyW') return press(modal.querySelector('[data-modal-list="watched"]'));
            if (event.code === 'KeyS') return press(modal.querySelector('[data-share]'));
            return false;
        }
        if (VIEW_KEYS[event.code]) {
            return press(document.querySelector(`.view-btn[data-view="${VIEW_KEYS[event.code]}"]`));
        }
        return false;
    })();
    if (handled) event.preventDefault();
}

/** Один раз подсказываем про «?» — только на компьютере (с мышью). */
export function maybeShowHotkeysHint() {
    if (!window.matchMedia('(pointer: fine) and (min-width: 651px)').matches) return;
    try {
        if (localStorage.getItem(HINT_KEY)) return;
        localStorage.setItem(HINT_KEY, '1');
    } catch {
        return;
    }
    setTimeout(() => {
        showToast('Совет: нажмите ? — список горячих клавиш', {
            actionLabel: 'Показать',
            onAction: openHotkeysHelp,
            timeout: 7000,
        });
    }, 1500);
}

export function initHotkeys() {
    // Фаза перехвата: справка закрывается по Esc раньше, чем окно фильма под ней
    document.addEventListener('keydown', onKeydown, true);
}
