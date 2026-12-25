/** Раздел «Обо мне»: фото с брейка, мои любимые фильмы из каталога и музыка. */

import { api } from '../api.js';
import { createMovieCard } from '../components/movieCard.js';
import { openLightbox, openMovieModal } from '../components/modal.js';
import { initMusicPlayer } from '../components/musicPlayer.js';

/** id фильмов из data/movies.json — в порядке показа. */
const FAVORITE_MOVIE_IDS = [107, 108, 109, 110, 111, 15];

export function initAbout(root) {
    root.querySelector('[data-gallery]').addEventListener('click', (event) => {
        const button = event.target.closest('[data-photo]');
        if (!button) return;
        const img = button.querySelector('img');
        openLightbox(img.src, img.alt, button);
    });

    loadFavoriteMovies(root);
    initMusicPlayer(root);
}

async function loadFavoriteMovies(root) {
    const grid = root.querySelector('[data-favorite-movies]');
    const status = root.querySelector('[data-status]');
    // Если какого-то фильма нет в базе, просто пропускаем его.
    const results = await Promise.allSettled(FAVORITE_MOVIE_IDS.map((id) => api.getMovie(id)));
    const movies = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (!movies.length) {
        status.textContent = 'Не удалось загрузить фильмы';
        status.hidden = false;
        return;
    }
    const byId = new Map(movies.map((movie) => [movie.id, movie]));
    grid.replaceChildren(...movies.map((movie) => createMovieCard(movie, { actions: false })));

    grid.addEventListener('click', (event) => {
        const card = event.target.closest('.movie-card');
        if (card) openMovieModal(byId.get(Number(card.dataset.movieId)));
    });
    grid.addEventListener('keydown', (event) => {
        const card = event.target.closest('.movie-card');
        if (card && event.target === card && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openMovieModal(byId.get(Number(card.dataset.movieId)));
        }
    });
}
