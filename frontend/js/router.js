/**
 * Hash-роутер: адрес #<id> → разметка views/<id>.html + инициализация раздела.
 * Чтобы добавить раздел: файл в views/, запись в VIEWS (config.js),
 * при необходимости — функция в INITIALIZERS.
 */

import { DEFAULT_VIEW, VIEWS } from './config.js';
import { el } from './dom.js';
import { closeMenu } from './nav.js';
import { initHome } from './views/home.js';

const INITIALIZERS = {
    home: initHome,
};

const container = document.getElementById('view');
const navLinks = document.getElementById('nav-links');
const templates = new Map();

async function loadTemplate(viewId) {
    if (!templates.has(viewId)) {
        const response = await fetch(`views/${viewId}.html`);
        if (!response.ok) throw new Error(`Не удалось загрузить раздел «${viewId}»`);
        templates.set(viewId, await response.text());
    }
    return templates.get(viewId);
}

function currentViewId() {
    const id = location.hash.slice(1);
    return VIEWS.some((view) => view.id === id) ? id : DEFAULT_VIEW;
}

export async function renderRoute() {
    const viewId = currentViewId();
    navLinks.querySelectorAll('a').forEach((link) => {
        const isActive = link.dataset.view === viewId;
        link.classList.toggle('active', isActive);
        if (isActive) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    closeMenu();

    try {
        container.innerHTML = await loadTemplate(viewId); // локальный шаблон из папки views/
    } catch (error) {
        container.replaceChildren(el('p', 'status-text error', error.message));
        return;
    }
    container.classList.remove('is-loaded');
    void container.offsetWidth; // перезапуск анимации появления
    container.classList.add('is-loaded');
    INITIALIZERS[viewId]?.(container);
    window.scrollTo({ top: 0 });
}

let started = false;

export function startRouter() {
    if (!started) {
        VIEWS.forEach(({ id, title }) => {
            const link = el('a', '', title);
            link.href = `#${id}`;
            link.dataset.view = id;
            navLinks.append(link);
        });
        window.addEventListener('hashchange', renderRoute);
        started = true;
    }
    return renderRoute();
}
