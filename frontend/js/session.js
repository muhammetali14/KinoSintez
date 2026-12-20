/** Хранение токена в localStorage. */

import { SESSION_TTL_MS, STORAGE_KEYS } from './config.js';

export function getToken() {
    return localStorage.getItem(STORAGE_KEYS.token);
}

export function saveSession(token) {
    localStorage.setItem(STORAGE_KEYS.token, token);
    localStorage.setItem(STORAGE_KEYS.loginTime, String(Date.now()));
}

export function clearSession() {
    localStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.loginTime);
}

export function hasValidSession() {
    const loginTime = Number(localStorage.getItem(STORAGE_KEYS.loginTime));
    const isFresh = loginTime > 0 && Date.now() - loginTime < SESSION_TTL_MS;
    if (getToken() && isFresh) return true;
    clearSession();
    return false;
}
