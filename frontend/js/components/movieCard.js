/** Карточка фильма — одна функция для каталога и для личных списков. */

import { mediaUrl } from '../api.js';
import { el, formatRating } from '../dom.js';
import { ICONS } from '../icons.js';

export function setFavoriteState(button, isFavorite) {
    button.dataset.active = String(isFavorite);
    button.classList.toggle('is-fav', isFavorite);
    button.setAttribute('aria-pressed', String(isFavorite));
    button.innerHTML = isFavorite
        ? `${ICONS.heartFilled} <span>В избранном</span>`
        : `${ICONS.heartOutline} <span>В избранное</span>`;
}

export function setWatchedState(button, isWatched) {
    button.dataset.active = String(isWatched);
    button.classList.toggle('is-watched', isWatched);
    button.setAttribute('aria-pressed', String(isWatched));
    const label = isWatched ? 'Просмотрено — снять отметку' : 'Отметить как просмотренный';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.innerHTML = isWatched ? ICONS.watchedDone : ICONS.watched;
}

function actionButton(className, action) {
    const button = el('button', className);
    button.type = 'button';
    button.dataset.action = action;
    return button;
}

/**
 * Одна и та же карточка в каталоге и в личных списках:
 * на ней всегда две кнопки — «просмотрено» и «в избранное».
 * @param {object} movie — фильм из API
 * @param {{isFavorite?: boolean, isWatched?: boolean, actions?: boolean}} [options]
 *   actions: false — карточка-витрина без кнопок (страница «Обо мне»)
 */
export function createMovieCard(movie, { isFavorite = false, isWatched = false, actions: withActions = true } = {}) {
    const card = el('article', 'movie-card');
    card.dataset.movieId = movie.id;
    card.tabIndex = 0;
    card.setAttribute('aria-label', `${movie.title}, открыть подробности`);

    const posterSrc = mediaUrl(movie.poster_url, 'w342');
    if (posterSrc) {
        const img = el('img', 'movie-poster');
        img.src = posterSrc;
        img.alt = movie.title;
        img.loading = 'lazy';
        // Постер не загрузился — ставим заглушку того же размера, чтобы ряды не «прыгали»
        img.addEventListener('error', () => img.replaceWith(posterStub()));
        card.append(img);
    } else {
        card.append(posterStub());
    }

    const top = el('div', 'card-top');
    top.append(
        el('span', 'movie-year', movie.release_year ?? '—'),
        el('span', 'movie-rating', ratingLabel(movie)),
    );

    const footer = el('div', 'card-footer');
    footer.append(el('span', 'movie-tag', movie.type || 'Фильм'));
    if (withActions) {
        const actions = el('div', 'card-actions');
        const watched = actionButton('btn-icon', 'toggle-watched');
        setWatchedState(watched, isWatched);
        const favorite = actionButton('btn-fav', 'toggle-favorite');
        setFavoriteState(favorite, isFavorite);
        actions.append(watched, favorite);
        footer.append(actions);
    }

    const site = el('div', 'movie-site-rating');
    setSiteRating(site, movie);

    card.append(top, el('h3', 'movie-title', movie.title), site, footer);
    return card;
}

function posterStub() {
    const stub = el('div', 'movie-poster poster-stub');
    stub.innerHTML = ICONS.film;
    return stub;
}

/** Рейтинг на карточке: TMDB, если фильм найден там, иначе рейтинг из нашего каталога. */
function ratingLabel(movie) {
    if (movie.tmdb_rating != null) return `TMDB ★ ${formatRating(movie.tmdb_rating)}`;
    return `★ ${formatRating(movie.rating)}`;
}

/** Строка «КиноСинтез 8.4 · 12» — оценка пользователей сайта. */
function setSiteRating(node, movie) {
    const votes = movie.site_votes || 0;
    node.replaceChildren();
    node.classList.toggle('is-empty', !votes);
    if (!votes) {
        // Строка остаётся и без оценок — так карточки в ряду одной высоты
        node.append(el('span', 'site-label', 'КиноСинтез'), el('span', 'site-votes', 'нет оценок'));
        node.title = 'Пользователи КиноСинтеза ещё не оценили';
        return;
    }
    node.append(el('span', 'site-label', 'КиноСинтез'), el('b', '', formatRating(movie.site_rating)), el('span', 'site-votes', `· ${votes}`));
    node.title = `Средняя оценка пользователей КиноСинтеза (${votes})`;
}

// Отзыв изменили или открыли окно фильма — обновляем оценки на всех карточках этого фильма
window.addEventListener('movie:rating', (event) => {
    const movie = event.detail;
    document.querySelectorAll(`.movie-card[data-movie-id="${movie.id}"]`).forEach((card) => {
        const site = card.querySelector('.movie-site-rating');
        if (site) setSiteRating(site, movie);
        const rating = card.querySelector('.movie-rating');
        if (rating) rating.textContent = ratingLabel(movie);
    });
});

// Избранное/просмотренное изменили в окне фильма — обновляем кнопки на карточках
window.addEventListener('movie:list', (event) => {
    const { movieId, list, active } = event.detail;
    const action = list === 'favorites' ? 'toggle-favorite' : 'toggle-watched';
    const setState = list === 'favorites' ? setFavoriteState : setWatchedState;
    document
        .querySelectorAll(`.movie-card[data-movie-id="${movieId}"] [data-action="${action}"]`)
        .forEach((button) => setState(button, active));
});
