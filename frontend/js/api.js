/**
 * Клиент REST API. Единственное место, где вызывается fetch:
 * токен, разбор ошибок и реакция на 401 обрабатываются здесь один раз.
 */

import { API_URL, FIELD_HINTS } from './config.js';
import { clearSession, getToken } from './session.js';

export class ApiError extends Error {
    constructor(message, status) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

const SERVER_DOWN_MESSAGE =
    'Сервер недоступен. Запустите backend (docker compose up -d) и обновите страницу.';

function errorMessage(data, status) {
    const detail = data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
        const fields = detail.map((item) => item.loc?.at(-1));
        const hints = [...new Set(fields)].map((field) => FIELD_HINTS[field]).filter(Boolean);
        if (hints.length) return hints.join('. ');
        return 'Проверьте правильность введённых данных';
    }
    return `Ошибка сервера (${status})`;
}

async function request(path, { method = 'GET', json, form, files, params, auth = false } = {}) {
    const url = new URL(API_URL + path);
    Object.entries(params || {}).forEach(([key, value]) => {
        if (value !== '' && value !== null && value !== undefined) url.searchParams.set(key, value);
    });

    const headers = {};
    let body;
    if (json !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(json);
    } else if (form !== undefined) {
        body = new URLSearchParams(form); // /login принимает form-data (стандарт OAuth2)
    } else if (files !== undefined) {
        body = files; // FormData с картинкой; заголовок с границей браузер поставит сам
    }
    if (auth) headers.Authorization = `Bearer ${getToken()}`;

    let response;
    try {
        response = await fetch(url, { method, headers, body });
    } catch {
        throw new ApiError(SERVER_DOWN_MESSAGE, 0);
    }

    if (response.status === 401 && auth) {
        clearSession();
        window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    if (response.status === 204) return null;

    const data = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(errorMessage(data, response.status), response.status);
    return data;
}

export const api = {
    login: (username, password) => request('/login', { method: 'POST', form: { username, password } }),
    register: (user) => request('/register', { method: 'POST', json: user }),
    me: () => request('/me', { auth: true }),

    // limit с запасом: каталог больше 100 записей (по умолчанию сервер отдаёт 100)
    /** Страница каталога (по 20): page, sort, search, genre, year, type. */
    getMovies: (filters = {}) => request('/movies', { params: { page: 1, ...filters } }),
    /** Откуда каталог: { source: 'tmdb' | 'local' }. */
    getCatalogSource: () => request('/movies/source'),
    getMovie: (id) => request(`/movies/${id}`),

    getFavorites: () => request('/favorites', { auth: true }),
    addFavorite: (movieId) =>
        request('/favorites', { method: 'POST', json: { movie_id: movieId }, auth: true }),
    removeFavorite: (movieId) => request(`/favorites/${movieId}`, { method: 'DELETE', auth: true }),

    getWatched: () => request('/watched', { auth: true }),
    addWatched: (movieId) =>
        request('/watched', { method: 'POST', json: { movie_id: movieId }, auth: true }),
    removeWatched: (movieId) => request(`/watched/${movieId}`, { method: 'DELETE', auth: true }),

    getReviews: (movieId) => request(`/movies/${movieId}/reviews`),
    addReview: (movieId, review) =>
        request(`/movies/${movieId}/reviews`, { method: 'POST', json: review, auth: true }),
    updateReview: (reviewId, changes) =>
        request(`/reviews/${reviewId}`, { method: 'PATCH', json: changes, auth: true }),
    deleteReview: (reviewId) => request(`/reviews/${reviewId}`, { method: 'DELETE', auth: true }),

    getProfile: (username) => request(`/users/${encodeURIComponent(username)}`, { auth: true }),
    updatePrivacy: (settings) => request('/me/privacy', { method: 'PATCH', json: settings, auth: true }),
    updateProfile: (changes) => request('/me/profile', { method: 'PATCH', json: changes, auth: true }),
    /** kind: 'avatar' | 'cover' */
    uploadImage: (kind, file) => {
        const data = new FormData();
        data.append('file', file);
        return request(`/me/${kind}`, { method: 'POST', files: data, auth: true });
    },
    deleteImage: (kind) => request(`/me/${kind}`, { method: 'DELETE', auth: true }),
};

/**
 * Адрес картинки. Полные http-ссылки — как есть; «/tmdb/img/...» — постеры TMDB через наш
 * сервер; остальное — файлы из папки media на сервере.
 * @param {string} path
 * @param {string} [size] — размер постера TMDB: w342 (карточка), w500 (окно), w780 (во весь экран)
 */
export function mediaUrl(path, size) {
    if (!path) return null;
    if (/^https?:\/\//.test(path)) return path;
    if (path.startsWith('/')) {
        const sized = size ? path.replace(/^\/tmdb\/img\/w\d+\//, `/tmdb/img/${size}/`) : path;
        return `${API_URL}${sized}`;
    }
    return `${API_URL}/media/${path}`;
}
