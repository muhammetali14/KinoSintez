/** Модальное окно с подробной информацией о фильме. */

import { mediaUrl } from '../api.js';
import { formatRating } from '../dom.js';

const modal = document.getElementById('movie-modal');
const field = (name) => modal.querySelector(`[data-field="${name}"]`);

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
    poster.hidden = !posterSrc;
    if (posterSrc) {
        poster.src = posterSrc;
        poster.alt = movie.title;
    }

    const duration = movie.duration_minutes ? `${movie.duration_minutes} мин` : '—';
    field('title').textContent = movie.title;
    field('meta').textContent = [movie.release_year, duration, movie.genre || 'Жанр не указан'].join(' • ');
    field('rating').textContent = formatRating(movie.rating);
    field('imdb').textContent = formatRating(movie.imdb_rating);
    field('actors').textContent = movie.actors || 'Информация отсутствует';
    field('description').textContent = movie.description || 'Описание отсутствует';

    const links = externalLinks(movie.title);
    modal.querySelectorAll('[data-link]').forEach((link) => {
        link.href = links[link.dataset.link];
    });

    modal.hidden = false;
    modal.querySelector('[data-close-modal]').focus();
}

export function closeMovieModal() {
    modal.hidden = true;
}

export function initModal() {
    field('poster').addEventListener('error', (event) => {
        event.target.hidden = true; // файла постера нет на сервере
    });
    modal.addEventListener('click', (event) => {
        if (event.target === modal || event.target.closest('[data-close-modal]')) closeMovieModal();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !modal.hidden) closeMovieModal();
    });
}
