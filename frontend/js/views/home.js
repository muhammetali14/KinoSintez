/**
 * Раздел «Главная»: каталог, поиск, фильтры и избранное.
 * Получает корневой элемент раздела от роутера.
 */

import { api } from '../api.js';
import { createMovieCard, setFavoriteState } from '../components/movieCard.js';
import { openMovieModal } from '../components/modal.js';
import { CONTENT_TYPES, GENRES } from '../config.js';
import { el } from '../dom.js';

export function initHome(root) {
    const grid = root.querySelector('[data-grid]');
    const status = root.querySelector('[data-status]');
    const filtersForm = root.querySelector('[data-filters]');
    const typeBar = root.querySelector('[data-type-filters]');
    const tabs = root.querySelectorAll('[data-tab]');

    const state = { tab: 'catalog', type: '', movies: new Map(), requestId: 0 };

    // --- Отрисовка элементов управления ---------------------------------
    CONTENT_TYPES.forEach(({ value, label }) => {
        const button = el('button', 'type-btn', label);
        button.type = 'button';
        button.dataset.type = value;
        button.classList.toggle('active', value === state.type);
        typeBar.append(button);
    });

    const genreSelect = filtersForm.elements.genre;
    genreSelect.append(new Option('Все жанры', ''));
    GENRES.forEach((genre) => genreSelect.append(new Option(genre, genre)));

    // --- Состояния интерфейса -------------------------------------------
    function showStatus(text, isError = false) {
        status.hidden = !text;
        status.textContent = text || '';
        status.classList.toggle('error', isError);
    }

    function showEmpty(text) {
        grid.replaceChildren(el('div', 'empty-state', text));
    }

    function setTab(tab) {
        state.tab = tab;
        tabs.forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
        const isCatalog = tab === 'catalog';
        filtersForm.hidden = !isCatalog;
        typeBar.hidden = !isCatalog;
        return isCatalog ? loadCatalog() : loadFavorites();
    }

    function currentFilters() {
        const data = new FormData(filtersForm);
        return {
            search: data.get('search').trim(),
            genre: data.get('genre'),
            year: data.get('year'),
            type: state.type,
        };
    }

    // --- Загрузка данных ------------------------------------------------
    async function loadCatalog() {
        const requestId = ++state.requestId; // отбрасываем ответы устаревших запросов
        showStatus('⏳ Загрузка данных с сервера...');
        grid.replaceChildren();
        try {
            const [movies, favorites] = await Promise.all([
                api.getMovies(currentFilters()),
                api.getFavorites().catch(() => []),
            ]);
            if (requestId !== state.requestId) return;

            const favoriteIds = new Set(favorites.map((fav) => fav.movie_id));
            state.movies = new Map(movies.map((movie) => [movie.id, movie]));
            showStatus('');
            if (!movies.length) {
                showEmpty('Ничего не найдено. Попробуйте изменить фильтры.');
                return;
            }
            grid.replaceChildren(
                ...movies.map((movie) => createMovieCard(movie, { isFavorite: favoriteIds.has(movie.id) })),
            );
        } catch (error) {
            if (requestId === state.requestId) showStatus(error.message, true);
        }
    }

    async function loadFavorites() {
        const requestId = ++state.requestId;
        showStatus('⏳ Загрузка избранного...');
        grid.replaceChildren();
        try {
            const favorites = await api.getFavorites();
            if (requestId !== state.requestId) return;

            state.movies = new Map(favorites.map((fav) => [fav.movie.id, fav.movie]));
            showStatus('');
            if (!favorites.length) {
                showEmpty('У вас пока нет избранных фильмов');
                return;
            }
            grid.replaceChildren(...favorites.map((fav) => createMovieCard(fav.movie, { mode: 'favorites' })));
        } catch (error) {
            if (requestId === state.requestId) showStatus(error.message, true);
        }
    }

    // --- Действия с избранным -------------------------------------------
    async function toggleFavorite(button, movieId) {
        const isFavorite = button.dataset.favorite === 'true';
        button.disabled = true;
        try {
            if (isFavorite) await api.removeFavorite(movieId);
            else await api.addFavorite(movieId);
            setFavoriteState(button, !isFavorite);
        } catch (error) {
            if (error.status === 404 && isFavorite) setFavoriteState(button, false);
            else alert(error.message);
        } finally {
            button.disabled = false;
        }
    }

    async function removeFavorite(button, movieId) {
        button.disabled = true;
        try {
            await api.removeFavorite(movieId);
        } catch (error) {
            if (error.status !== 404) {
                alert(error.message);
                button.disabled = false;
                return;
            }
        }
        button.closest('.movie-card').remove();
        if (!grid.children.length) showEmpty('У вас пока нет избранных фильмов');
    }

    // --- Обработчики событий (делегирование) ----------------------------
    tabs.forEach((button) => button.addEventListener('click', () => setTab(button.dataset.tab)));

    typeBar.addEventListener('click', (event) => {
        const button = event.target.closest('[data-type]');
        if (!button) return;
        state.type = button.dataset.type;
        typeBar.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('active', b === button));
        loadCatalog();
    });

    filtersForm.addEventListener('submit', (event) => {
        event.preventDefault();
        loadCatalog();
    });

    filtersForm.addEventListener('reset', () => {
        state.type = '';
        typeBar.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('active', b.dataset.type === ''));
        setTimeout(loadCatalog); // поля формы очищаются после события reset
    });

    grid.addEventListener('click', (event) => {
        const card = event.target.closest('.movie-card');
        if (!card) return;
        const movieId = Number(card.dataset.movieId);
        const actionButton = event.target.closest('[data-action]');

        if (actionButton?.dataset.action === 'toggle') toggleFavorite(actionButton, movieId);
        else if (actionButton?.dataset.action === 'remove') removeFavorite(actionButton, movieId);
        else openMovieModal(state.movies.get(movieId));
    });

    grid.addEventListener('keydown', (event) => {
        const card = event.target.closest('.movie-card');
        if (card && event.target === card && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openMovieModal(state.movies.get(Number(card.dataset.movieId)));
        }
    });

    loadCatalog();
}
