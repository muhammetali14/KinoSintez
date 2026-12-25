/**
 * Клиент REST API. Единственное место, где вызывается fetch:
 * токен, разбор ошибок и реакция на 401 обрабатываются здесь один раз.
 */

import { API_URL, FIELD_HINTS, IS_LOCAL } from './config.js';
import { clearSession, getToken } from './session.js';

export class ApiError extends Error {
    constructor(message, status) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

const SERVER_DOWN_MESSAGE = IS_LOCAL
    ? 'Сервер недоступен. Запустите backend (docker compose up -d) и обновите страницу.'
    : 'Сервер не отвечает. Проверьте интернет и обновите страницу через минуту.';

/*
 * Бесплатный хостинг усыпляет сервер, если к нему долго не обращались. Первый запрос
 * после паузы ждёт, пока сервер проснётся (до минуты). Чтобы это не выглядело как
 * ошибка, показываем плашку «Сервер просыпается…» и повторяем запрос, пока он не ответит.
 */
const WAKE_HINT_AFTER_MS = 4000; // запрос дольше этого — показываем плашку
const WAKE_LIMIT_MS = 120000; // дольше двух минут не ждём
const WAKE_RETRY_MS = 3000;
const WAKING_STATUSES = new Set([502, 503, 504]); // так хостинг отвечает, пока сервер стартует

let wakingRequests = 0;
let wakeBanner = null;

function setWaking(delta) {
    wakingRequests += delta;
    if (!wakeBanner) {
        wakeBanner = document.createElement('div');
        wakeBanner.className = 'wake-banner';
        wakeBanner.setAttribute('role', 'status');
        wakeBanner.innerHTML =
            '<span class="wake-spinner" aria-hidden="true"></span>' +
            '<span><b>Сервер просыпается…</b> Первый запуск после паузы занимает до минуты.</span>';
        document.body.append(wakeBanner);
    }
    wakeBanner.classList.toggle('visible', wakingRequests > 0);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * fetch, который дожидается спящего сервера. Ошибку сети повторяем только для GET:
 * повтор POST после обрыва мог бы, например, дважды добавить отзыв.
 */
async function fetchWaiting(url, init) {
    if (IS_LOCAL) return fetch(url, init);

    const started = Date.now();
    let shown = false;
    const show = () => {
        if (!shown) {
            shown = true;
            setWaking(+1);
        }
    };
    const timer = setTimeout(show, WAKE_HINT_AFTER_MS);
    try {
        for (;;) {
            const late = Date.now() - started > WAKE_LIMIT_MS;
            try {
                const response = await fetch(url, init);
                if (!WAKING_STATUSES.has(response.status) || late) return response;
            } catch (error) {
                if (init.method !== 'GET' || late) throw error;
            }
            show();
            await sleep(WAKE_RETRY_MS);
        }
    } finally {
        clearTimeout(timer);
        if (shown) setWaking(-1);
    }
}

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
        response = await fetchWaiting(url, { method, headers, body });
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
