/**
 * Hash-роутер: адрес #<id> → разметка views/<id>.html + инициализация раздела.
 * Профиль пользователя открывается по адресу #user/<имя> (раздела нет в меню).
 * Чтобы добавить раздел: файл в views/, запись в VIEWS (config.js),
 * при необходимости — функция в INITIALIZERS.
 */

import { DEFAULT_VIEW, VIEWS } from './config.js';
import { el } from './dom.js';
import { closeMenu } from './nav.js';
import { initAbout } from './views/about.js';
import { initHome } from './views/home.js';
import { initProfile } from './views/profile.js';

const INITIALIZERS = {
    home: initHome,
    about: initAbout,
    profile: initProfile,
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

/**
 * Разбирает адрес: #home → раздел home; #user/<имя> → страница профиля с параметром.
 */
function currentRoute() {
    const [id, ...rest] = location.hash.slice(1).split('/');
    if (id === 'user' && rest.length) {
        return { viewId: 'profile', param: decodeURIComponent(rest.join('/')) };
    }
    if (id === 'home' && rest.length) {
        return { viewId: 'home', param: rest[0] }; // #home/favorites, #home/watched
    }
    return { viewId: VIEWS.some((view) => view.id === id) ? id : DEFAULT_VIEW, param: null };
}

export async function renderRoute() {
    const { viewId, param } = currentRoute();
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
    INITIALIZERS[viewId]?.(container, param);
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
