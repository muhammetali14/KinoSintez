/**
 * Навигация на телефоне: нижняя панель (каталог, избранное, просмотренные, аватарка)
 * и панель аккаунта, которая выезжает снизу по нажатию на аватарку.
 * На компьютере обе скрыты стилями (css/tabbar.css) — там работает обычная шапка.
 */

import { VIEWS } from '../config.js';
import { profileHref } from '../currentUser.js';
import { el } from '../dom.js';
import { ICONS } from '../icons.js';
import { currentTheme } from '../theme.js';
import { avatar, displayName } from './reviews.js';

const TABS = [
    { tab: 'catalog', label: 'Каталог', icon: ICONS.tabHome, hash: '#home' },
    { tab: 'favorites', label: 'Избранное', icon: ICONS.tabHeart, hash: '#home/favorites' },
    { tab: 'watched', label: 'Смотрел', icon: ICONS.tabEye, hash: '#home/watched' },
];

/** Разделы в панели аккаунта (кроме главной — она уже на нижней панели). */
const SHEET_ICONS = { howto: ICONS.help, project: ICONS.info, about: ICONS.user };

let bar;
let sheet;
let accountButton;
let profileCard;

function setIcon(node, svgMarkup) {
    node.innerHTML = svgMarkup; // статичная разметка из icons.js
    return node;
}

/** Какая кнопка нижней панели сейчас «горит» — по адресу страницы. */
function activeTab() {
    const [id, sub] = location.hash.slice(1).split('/');
    if (id && id !== 'home') return null;
    return ['favorites', 'watched'].includes(sub) ? sub : 'catalog';
}

function highlight(tab = activeTab()) {
    bar.querySelectorAll('[data-tab]').forEach((link) => {
        const on = link.dataset.tab === tab;
        link.classList.toggle('active', on);
        if (on) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
}

function openSheet() {
    syncThemeSwitch();
    sheet.hidden = false;
    requestAnimationFrame(() => sheet.classList.add('open'));
    accountButton.setAttribute('aria-expanded', 'true');
    sheet.querySelector('.sheet-panel').focus();
}

function closeSheet() {
    sheet.classList.remove('open');
    accountButton.setAttribute('aria-expanded', 'false');
    setTimeout(() => {
        if (!sheet.classList.contains('open')) sheet.hidden = true;
    }, 250);
}

function syncThemeSwitch() {
    const on = currentTheme() === 'dark';
    const toggle = sheet.querySelector('[data-theme-switch]');
    toggle.setAttribute('aria-checked', String(on));
}

function buildBar() {
    bar = el('nav', 'tabbar');
    bar.setAttribute('aria-label', 'Быстрая навигация');
    TABS.forEach(({ tab, label, icon, hash }) => {
        const link = el('a', 'tabbar-item');
        link.href = hash;
        link.dataset.tab = tab;
        link.append(setIcon(el('span', 'tabbar-icon'), icon), el('span', 'tabbar-label', label));
        bar.append(link);
    });
    accountButton = el('button', 'tabbar-item tabbar-account');
    accountButton.type = 'button';
    accountButton.setAttribute('aria-haspopup', 'dialog');
    accountButton.setAttribute('aria-expanded', 'false');
    accountButton.append(el('span', 'tabbar-icon'), el('span', 'tabbar-label', 'Я'));
    accountButton.addEventListener('click', openSheet);
    bar.append(accountButton);
}

function sheetRow(tag, className, icon, text) {
    const row = el(tag, `sheet-row ${className}`.trim());
    row.append(setIcon(el('span', 'sheet-row-icon'), icon), el('span', 'sheet-row-text', text));
    return row;
}

function buildSheet() {
    sheet = el('div', 'sheet');
    sheet.hidden = true;
    const backdrop = el('div', 'sheet-backdrop');
    backdrop.addEventListener('click', closeSheet);

    const panel = el('div', 'sheet-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Аккаунт и разделы');
    panel.tabIndex = -1;

    profileCard = el('a', 'sheet-profile');
    profileCard.href = '#';

    const nav = el('nav', 'sheet-group');
    VIEWS.filter(({ id }) => id !== 'home').forEach(({ id, title }) => {
        const link = sheetRow('a', '', SHEET_ICONS[id] || ICONS.info, title);
        link.href = `#${id}`;
        nav.append(link);
    });

    const theme = sheetRow('button', 'sheet-theme', ICONS.moon, 'Тёмная тема');
    theme.type = 'button';
    theme.dataset.themeSwitch = '';
    theme.setAttribute('role', 'switch');
    theme.append(el('span', 'switch'));
    theme.addEventListener('click', () => {
        document.getElementById('theme-btn').click(); // та же кнопка, что в шапке компьютера
        syncThemeSwitch();
    });

    const logout = sheetRow('button', 'sheet-logout', ICONS.logout, 'Выйти');
    logout.type = 'button';
    logout.addEventListener('click', () => {
        closeSheet();
        document.getElementById('logout-btn').click();
    });

    const settings = el('div', 'sheet-group');
    settings.append(theme, logout);
    panel.append(el('span', 'sheet-handle'), profileCard, nav, settings);
    panel.addEventListener('click', (event) => {
        if (event.target.closest('a')) closeSheet(); // перешли в раздел — панель закрываем
    });
    sheet.append(backdrop, panel);
}

/** Создаёт нижнюю панель и панель аккаунта внутри экрана приложения. */
export function initTabbar(appRoot) {
    if (bar) return;
    buildBar();
    buildSheet();
    appRoot.append(bar, sheet);
    highlight();
    window.addEventListener('hashchange', () => highlight());
    window.addEventListener('catalog:tab', (event) => highlight(event.detail));
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !sheet.hidden) closeSheet();
    });
}

/** Подставляет аватарку и имя текущего пользователя. */
export function setTabbarUser(me) {
    if (!bar) return;
    accountButton.querySelector('.tabbar-icon').replaceChildren(avatar(me, 'avatar-tab'));
    accountButton.setAttribute('aria-label', `${displayName(me)}: аккаунт и разделы`);
    profileCard.href = profileHref(me.username);
    const text = el('span', 'sheet-profile-text');
    text.append(el('strong', '', displayName(me)), el('span', '', `@${me.username}`));
    const go = el('span', 'sheet-profile-go', 'Профиль');
    go.append(setIcon(el('span', ''), ICONS.chevronRight));
    profileCard.replaceChildren(avatar(me, 'avatar-sheet'), text, go);
}
