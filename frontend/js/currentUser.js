/** Текущий пользователь: запрашивается один раз и кешируется до выхода. */

import { api } from './api.js';

let cached = null;

export function getCurrentUser() {
    cached ??= api.me().catch((error) => {
        cached = null;
        throw error;
    });
    return cached;
}

export function resetCurrentUser() {
    cached = null;
}

/** Адрес страницы профиля. */
export const profileHref = (username) => `#user/${encodeURIComponent(username)}`;
