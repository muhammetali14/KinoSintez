/** Карточка фильма — одна функция для каталога и для избранного. */

import { mediaUrl } from '../api.js';
import { el, formatRating } from '../dom.js';
import { ICONS } from '../icons.js';

export function setFavoriteState(button, isFavorite) {
    button.dataset.favorite = String(isFavorite);
    button.classList.toggle('is-fav', isFavorite);
    button.setAttribute('aria-pressed', String(isFavorite));
    button.innerHTML = isFavorite
        ? `${ICONS.heartFilled} <span>В избранном</span>`
        : `${ICONS.heartOutline} <span>В избранное</span>`;
}

/**
 * @param {object} movie — фильм из API
 * @param {{mode?: 'catalog'|'favorites', isFavorite?: boolean}} options
 */
export function createMovieCard(movie, { mode = 'catalog', isFavorite = false } = {}) {
    const card = el('article', 'movie-card');
    card.dataset.movieId = movie.id;
    card.tabIndex = 0;
    card.setAttribute('aria-label', `${movie.title}, открыть подробности`);

    const posterSrc = mediaUrl(movie.poster_url);
    if (posterSrc) {
        const img = el('img', 'movie-poster');
        img.src = posterSrc;
        img.alt = movie.title;
        img.loading = 'lazy';
        img.addEventListener('error', () => img.remove()); // нет файла — карточка без постера
        card.append(img);
    }

    const top = el('div', 'card-top');
    top.append(
        el('span', 'movie-year', movie.release_year ?? '—'),
        el('span', 'movie-rating', `★ ${formatRating(movie.rating)}`),
    );

    const footer = el('div', 'card-footer');
    const button = el('button', 'btn-fav');
    button.type = 'button';

    if (mode === 'favorites') {
        footer.append(el('span', 'movie-tag is-fav-tag', 'В избранном'));
        button.classList.add('btn-remove');
        button.dataset.action = 'remove';
        button.innerHTML = `${ICONS.trash} <span>Удалить</span>`;
    } else {
        footer.append(el('span', 'movie-tag', movie.type || 'Фильм'));
        button.dataset.action = 'toggle';
        setFavoriteState(button, isFavorite);
    }
    footer.append(button);

    card.append(top, el('h3', 'movie-title', movie.title), footer);
    return card;
}
