/**
 * Тема оформления: тёмная (по умолчанию) или светлая.
 * Выбор хранится в localStorage; если его нет — берётся системная настройка.
 * Начальная тема ставится inline-скриптом в <head>, чтобы не было «мигания».
 */

import { ICONS } from './icons.js';

const STORAGE_KEY = 'kinosintez-theme';
const root = document.documentElement;

export function currentTheme() {
    return root.dataset.theme === 'light' ? 'light' : 'dark';
}

function applyTheme(theme, button) {
    root.dataset.theme = theme;
    const next = theme === 'light' ? 'тёмную' : 'светлую';
    button.innerHTML = theme === 'light' ? ICONS.moon : ICONS.sun;
    button.setAttribute('aria-label', `Включить ${next} тему`);
    button.title = `Включить ${next} тему`;
}

export function initThemeToggle(button) {
    applyTheme(currentTheme(), button);
    button.addEventListener('click', () => {
        const theme = currentTheme() === 'light' ? 'dark' : 'light';
        applyTheme(theme, button);
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch {
            /* хранилище недоступно — тема просто не запомнится */
        }
    });
}
