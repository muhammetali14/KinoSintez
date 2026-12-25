/** Модальное окно с подробной информацией о фильме. */

import { api, mediaUrl } from '../api.js';
import { el, formatRating } from '../dom.js';
import { ICONS } from '../icons.js';
import { setFavoriteState } from './movieCard.js';
import { renderReviews } from './reviews.js';

const modal = document.getElementById('movie-modal');
const lightbox = document.getElementById('poster-lightbox');

const lightboxImg = lightbox.querySelector('.lightbox-img');
const field = (name) => modal.querySelector(`[data-field="${name}"]`);

/** Постер и кнопка-обёртка (открывает его во весь экран) скрываются вместе. */
function setPosterVisible(poster, visible) {
    poster.hidden = !visible;
    poster.closest('[data-open-lightbox]').hidden = !visible;
}

/** «КиноСинтез: 8.4 (12 оценок)» — средняя оценка пользователей сайта. */
const votesWord = (n) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return 'оценка';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'оценки';
    return 'оценок';
};

function showSiteRating(movie) {
    const votes = movie.site_votes || 0;
    field('site-rating').textContent = votes ? formatRating(movie.site_rating) : '—';
    field('site-votes').textContent = votes ? `(${votes} ${votesWord(votes)})` : '(нет оценок)';
}

/** Число голосов TMDB: «37 812 голосов». */
const tmdbVotesWord = (n) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return 'голос';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'голоса';
    return 'голосов';
};

/**
 * Ссылки на Кинопоиск, IMDb и TMDB. Рейтинги этих сайтов мы не показываем
 * (их нельзя законно брать для каталога) — пользователь смотрит их на самом сайте.
 */
function externalLinks(movie) {
    const query = encodeURIComponent(`${movie.title} ${movie.release_year ?? ''}`.trim());
    return {
        imdb: movie.imdb_id ? `https://www.imdb.com/title/${movie.imdb_id}/` : `https://www.imdb.com/find/?q=${query}`,
        kinopoisk: `https://www.kinopoisk.ru/index.php?kp_query=${query}`,
        tmdb: movie.tmdb_id ? `https://www.themoviedb.org/${movie.media_type || 'movie'}/${movie.tmdb_id}` : null,
    };
}

/** Заполняет всё, что зависит от данных фильма (вызывается дважды: сразу и после загрузки карточки). */
function fillMovie(movie) {
    // Длительность и жанр показываем, только если они известны (у новинок TMDB их может не быть)
    const duration = movie.duration_minutes ? `${movie.duration_minutes} мин` : null;
    field('title').textContent = movie.title;
    field('meta').textContent = [movie.release_year, duration, movie.genre].filter(Boolean).join(' • ');
    showSiteRating(movie);
    field('actors').textContent = movie.actors || 'Информация отсутствует';
    field('description').textContent = movie.description || 'Описание отсутствует';

    const tmdbBadge = modal.querySelector('.rating-badge.tmdb');
    tmdbBadge.hidden = movie.tmdb_rating == null;
    field('tmdb-rating').textContent = formatRating(movie.tmdb_rating);
    const votes = movie.tmdb_votes || 0;
    field('tmdb-votes').textContent = votes ? `(${votes.toLocaleString('ru-RU')} ${tmdbVotesWord(votes)})` : '';

    const links = externalLinks(movie);
    modal.querySelectorAll('[data-link]').forEach((link) => {
        link.href = links[link.dataset.link] || '#';
    });
}

/** Блок фактов под постером; пустой — скрывается (например, без TMDB). */
function fillFacts(facts = []) {
    const box = modal.querySelector('[data-facts]');
    box.replaceChildren(
        ...facts.map(({ label, value }) => {
            const row = el('div', 'fact');
            row.append(el('dt', '', label), el('dd', '', value));
            return row;
        }),
    );
    box.hidden = !facts.length;
}

// --- Кнопки «В избранное» и «Смотрел» в окне --------------------------------

const LIST_API = {
    favorites: { add: api.addFavorite, remove: api.removeFavorite },
    watched: { add: api.addWatched, remove: api.removeWatched },
};

function setModalWatched(button, isWatched) {
    button.dataset.active = String(isWatched);
    button.classList.toggle('is-watched', isWatched);
    button.setAttribute('aria-pressed', String(isWatched));
    button.innerHTML = isWatched
        ? `${ICONS.watchedDone} <span>Просмотрено</span>`
        : `${ICONS.watched} <span>Смотрел</span>`;
}

function setListButton(list, active) {
    const button = modal.querySelector(`[data-modal-list="${list}"]`);
    if (list === 'favorites') setFavoriteState(button, active);
    else setModalWatched(button, active);
}

async function loadListStates(movieId, token) {
    const buttons = modal.querySelectorAll('[data-modal-list]');
    buttons.forEach((button) => (button.disabled = true));
    const [favorites, watched] = await Promise.all([
        api.getFavorites().catch(() => []),
        api.getWatched().catch(() => []),
    ]);
    if (token !== openToken) return;
    setListButton('favorites', favorites.some((item) => item.movie_id === movieId));
    setListButton('watched', watched.some((item) => item.movie_id === movieId));
    buttons.forEach((button) => (button.disabled = false));
}

async function toggleList(button) {
    const list = button.dataset.modalList;
    const active = button.dataset.active === 'true';
    button.disabled = true;
    try {
        if (active) await LIST_API[list].remove(currentMovieId);
        else await LIST_API[list].add(currentMovieId);
    } catch (error) {
        if (!(error.status === 404 && active)) {
            alert(error.message);
            button.disabled = false;
            return;
        }
    }
    button.disabled = false;
    setListButton(list, !active);
    window.dispatchEvent(
        new CustomEvent('movie:list', { detail: { movieId: currentMovieId, list, active: !active } }),
    );
}

let openToken = 0;
let currentMovieId = null;

export function openMovieModal(movie) {
    const token = ++openToken;
    currentMovieId = movie.id;

    const poster = field('poster');
    const posterSrc = mediaUrl(movie.poster_url, 'w500');
    setPosterVisible(poster, Boolean(posterSrc));
    if (posterSrc) {
        poster.src = posterSrc;
        poster.alt = movie.title;
        poster.dataset.full = mediaUrl(movie.poster_url, 'w780');
    }

    fillMovie(movie);
    fillFacts(movie.facts);
    loadListStates(movie.id, token);

    // Полная карточка (факты, актёры, id на IMDb) приходит отдельным запросом
    if (!movie.facts?.length) {
        api.getMovie(movie.id)
            .then((full) => {
                if (token !== openToken) return;
                fillMovie(full);
                fillFacts(full.facts);
                // Свежий рейтинг TMDB из карточки фильма — сразу и на карточке в каталоге
                window.dispatchEvent(new CustomEvent('movie:rating', { detail: full }));
            })
            .catch(() => {});
    }

    // После изменения отзыва обновляем оценку КиноСинтеза в окне и на карточках
    renderReviews(modal.querySelector('[data-reviews]'), movie, async () => {
        const fresh = await api.getMovie(movie.id).catch(() => null);
        if (!fresh) return;
        showSiteRating(fresh);
        window.dispatchEvent(new CustomEvent('movie:rating', { detail: fresh }));
    });

    modal.hidden = false;
    modal.querySelector('.modal-content').scrollTop = 0;
    modal.querySelector('[data-close-modal]').focus();
}

export function closeMovieModal() {
    closeLightbox();
    modal.hidden = true;
}

let lightboxReturnFocus = null;

/**
 * Картинка во весь экран: постер из окна фильма или фото со страницы «Обо мне».
 * @param {string} src
 * @param {string} alt
 * @param {HTMLElement} [returnFocus] — куда вернуть фокус после закрытия
 */
export function openLightbox(src, alt, returnFocus = null) {
    if (!src) return;
    lightboxImg.src = src;
    lightboxImg.alt = alt;
    lightboxReturnFocus = returnFocus;
    lightbox.hidden = false;
    lightbox.querySelector('[data-close-lightbox]').focus();
}

function closeLightbox() {
    if (lightbox.hidden) return false;
    lightbox.hidden = true;
    lightboxReturnFocus?.focus();
    lightboxReturnFocus = null;
    return true;
}

export function initModal() {
    field('poster').addEventListener('error', (event) => {
        setPosterVisible(event.target, false); // файла постера нет на сервере
    });
    modal.addEventListener('click', (event) => {
        const opener = event.target.closest('[data-open-lightbox]');
        const poster = field('poster');
        const listButton = event.target.closest('[data-modal-list]');
        if (listButton) toggleList(listButton);
        else if (opener) openLightbox(poster.dataset.full || poster.src, poster.alt, opener);
        else if (event.target === modal || event.target.closest('[data-close-modal]')) closeMovieModal();
    });
    // Переход на другую страницу (например, по имени автора отзыва) закрывает окно
    window.addEventListener('hashchange', () => {
        if (!modal.hidden) closeMovieModal();
    });
    // Клик по фону, по самому постеру или по крестику закрывает только лайтбокс.
    lightbox.addEventListener('click', closeLightbox);
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        if (closeLightbox()) return; // Esc сначала закрывает постер, потом окно
        if (!modal.hidden) closeMovieModal();
    });
}
