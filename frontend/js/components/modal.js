/** Модальное окно с подробной информацией о фильме. */

import { api, mediaUrl } from '../api.js';
import { formatRating } from '../dom.js';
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

function externalLinks(title) {
    const query = encodeURIComponent(title);
    return {
        imdb: `https://www.imdb.com/find/?q=${query}`,
        kinopoisk: `https://www.kinopoisk.ru/index.php?kp_query=${query}`,
    };
}

export function openMovieModal(movie) {
    const poster = field('poster');
    const posterSrc = mediaUrl(movie.poster_url);
    setPosterVisible(poster, Boolean(posterSrc));
    if (posterSrc) {
        poster.src = posterSrc;
        poster.alt = movie.title;
    }

    const duration = movie.duration_minutes ? `${movie.duration_minutes} мин` : '—';
    field('title').textContent = movie.title;
    field('meta').textContent = [movie.release_year, duration, movie.genre || 'Жанр не указан'].join(' • ');
    field('rating').textContent = formatRating(movie.rating);
    field('imdb').textContent = formatRating(movie.imdb_rating);
    showSiteRating(movie);
    field('actors').textContent = movie.actors || 'Информация отсутствует';
    field('description').textContent = movie.description || 'Описание отсутствует';

    const links = externalLinks(movie.title);
    modal.querySelectorAll('[data-link]').forEach((link) => {
        link.href = links[link.dataset.link];
    });

    // После изменения отзыва обновляем оценку КиноСинтеза в окне и на карточках
    renderReviews(modal.querySelector('[data-reviews]'), movie, async () => {
        const fresh = await api.getMovie(movie.id).catch(() => null);
        if (!fresh) return;
        showSiteRating(fresh);
        window.dispatchEvent(new CustomEvent('movie:rating', { detail: fresh }));
    });

    modal.hidden = false;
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
        if (opener) openLightbox(poster.src, poster.alt, opener);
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
