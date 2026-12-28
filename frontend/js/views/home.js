/**
 * Раздел «Главная»: каталог, поиск, фильтры и личные списки
 * («Моё избранное», «Просмотренные»). Получает корневой элемент раздела от роутера.
 */

import { api } from '../api.js';
import { createMovieCard, setFavoriteState, setWatchedState } from '../components/movieCard.js';
import { openMovieModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { CONTENT_TYPES, GENRES, SORTS } from '../config.js';
import { el } from '../dom.js';
import { ICONS } from '../icons.js';

/** Личные списки пользователя: всё, чем они отличаются, описано здесь. */
const LISTS = {
    favorites: {
        load: api.getFavorites,
        add: api.addFavorite,
        remove: api.removeFavorite,
        removed: 'Фильм убран из избранного',
        loading: '⏳ Загрузка избранного...',
        empty: 'У вас пока нет избранных фильмов',
        setState: setFavoriteState,
    },
    watched: {
        load: api.getWatched,
        add: api.addWatched,
        remove: api.removeWatched,
        removed: 'Фильм убран из просмотренных',
        loading: '⏳ Загрузка просмотренных...',
        empty: 'Здесь появятся фильмы, которые вы отметили как просмотренные',
        setState: setWatchedState,
    },
};

/** Подпись и заголовок над каталогом для каждой вкладки. */
const TAB_TITLES = {
    catalog: ['Фильмы · Сериалы · Мультфильмы · Аниме · Документальные', 'Каталог фильмов'],
    favorites: ['Ваш список', 'Моё избранное'],
    watched: ['Ваш список', 'Просмотренные'],
};

/** Виды карточек. Выбор запоминается в браузере; по умолчанию на телефоне — «Компактно». */
const VIEWS = [
    { value: 'tile', label: 'Плитка', icon: ICONS.viewTile },
    { value: 'compact', label: 'Компактно', icon: ICONS.viewCompact },
    { value: 'list', label: 'Список', icon: ICONS.viewList },
    { value: 'posters', label: 'Только постеры', icon: ICONS.viewPosters },
];
const VIEW_KEY = 'kinosintez-view';

function savedView() {
    try {
        const saved = localStorage.getItem(VIEW_KEY);
        if (VIEWS.some((view) => view.value === saved)) return saved;
    } catch {
        // хранилище недоступно — берём вид по умолчанию
    }
    return window.matchMedia('(max-width: 650px)').matches ? 'compact' : 'tile';
}

/** Кнопка на карточке → список, которым она управляет. */
const TOGGLE_ACTIONS = { 'toggle-favorite': 'favorites', 'toggle-watched': 'watched' };

export function initHome(root, param = null) {
    const grid = root.querySelector('[data-grid]');
    const status = root.querySelector('[data-status]');
    const filtersForm = root.querySelector('[data-filters]');
    const typeBar = root.querySelector('[data-type-filters]');
    const tabs = root.querySelectorAll('[data-tab]');
    const loadMore = root.querySelector('[data-load-more]');
    const loadMoreButton = loadMore.querySelector('button');
    const controls = root.querySelector('[data-controls]');
    const sentinel = root.querySelector('[data-controls-sentinel]');
    const filtersToggle = root.querySelector('[data-filters-toggle]');
    const heading = root.querySelector('.section-header h2');
    const headingTag = root.querySelector('.section-header .section-tag');

    /** page — последняя загруженная страница каталога (по 20 фильмов). */
    const state = { tab: 'catalog', type: '', movies: new Map(), requestId: 0, page: 1 };
    const PAGE_SIZE = 20;

    // --- Отрисовка элементов управления ---------------------------------
    CONTENT_TYPES.forEach(({ value, label }) => {
        const button = el('button', 'type-btn', label);
        button.type = 'button';
        button.dataset.type = value;
        button.classList.toggle('active', value === state.type);
        typeBar.append(button);
    });

    const viewSwitch = root.querySelector('[data-view-switch]');
    function setView(value, remember = false) {
        VIEWS.forEach(({ value: v }) => grid.classList.toggle(`view-${v}`, v === value));
        viewSwitch.querySelectorAll('button').forEach((button) => {
            button.setAttribute('aria-checked', String(button.dataset.view === value));
        });
        if (remember) {
            try {
                localStorage.setItem(VIEW_KEY, value);
            } catch {
                // не запомнили — не страшно
            }
        }
    }
    VIEWS.forEach(({ value, label, icon }) => {
        const button = el('button', 'view-btn');
        button.type = 'button';
        button.dataset.view = value;
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-label', label);
        button.title = label;
        button.innerHTML = icon;
        button.addEventListener('click', () => setView(value, true));
        viewSwitch.append(button);
    });
    setView(savedView());

    const genreSelect = filtersForm.elements.genre;
    genreSelect.append(new Option('Все жанры', ''));
    GENRES.forEach((genre) => genreSelect.append(new Option(genre, genre)));
    SORTS.forEach(({ value, label }) => filtersForm.elements.sort.append(new Option(label, value)));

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
        // Адрес вкладки (#home/favorites) — без перезагрузки раздела; нижняя панель телефона его читает
        const hash = tab === 'catalog' ? '#home' : `#home/${tab}`;
        if (location.hash !== hash) history.replaceState(null, '', hash);
        window.dispatchEvent(new CustomEvent('catalog:tab', { detail: tab }));
        tabs.forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
        const isCatalog = tab === 'catalog';
        const [tag, title] = TAB_TITLES[tab];
        heading.textContent = title;
        headingTag.textContent = tag;
        // В личных списках поиска и фильтров нет, а переключатель вида остаётся
        filtersForm.hidden = !isCatalog;
        typeBar.hidden = !isCatalog;
        loadMore.hidden = true;
        return isCatalog ? loadCatalog() : loadList(tab);
    }

    function currentFilters() {
        const data = new FormData(filtersForm);
        return {
            search: data.get('search').trim(),
            genre: data.get('genre'),
            year: data.get('year'),
            sort: data.get('sort'),
            type: state.type,
        };
    }

    const idsOf = (items) => new Set(items.map((item) => item.movie_id));

    // --- Загрузка данных ------------------------------------------------
    const cardFor = (movie, favoriteIds, watchedIds) =>
        createMovieCard(movie, { isFavorite: favoriteIds.has(movie.id), isWatched: watchedIds.has(movie.id) });

    /** Первая страница каталога (при смене фильтров) или следующая («Показать ещё»). */
    async function loadCatalog({ more = false } = {}) {
        const requestId = ++state.requestId; // отбрасываем ответы устаревших запросов
        const page = more ? state.page + 1 : 1;
        if (more) {
            loadMoreButton.disabled = true;
            loadMoreButton.textContent = '⏳ Загрузка...';
        } else {
            showStatus('⏳ Загрузка данных с сервера...');
            grid.replaceChildren();
            loadMore.hidden = true;
        }
        try {
            const [movies, favorites, watched] = await Promise.all([
                api.getMovies({ ...currentFilters(), page }),
                LISTS.favorites.load().catch(() => []),
                LISTS.watched.load().catch(() => []),
            ]);
            if (requestId !== state.requestId) return;

            state.page = page;
            const favoriteIds = idsOf(favorites);
            const watchedIds = idsOf(watched);
            // Фильмы, уже показанные на прошлых страницах, не дублируем
            const fresh = movies.filter((movie) => !(more && state.movies.has(movie.id)));
            if (!more) state.movies = new Map();
            fresh.forEach((movie) => state.movies.set(movie.id, movie));
            showStatus('');
            loadMore.hidden = movies.length < PAGE_SIZE;
            if (!more && !movies.length) {
                showEmpty('Ничего не найдено. Попробуйте изменить фильтры.');
                return;
            }
            grid.append(...fresh.map((movie) => cardFor(movie, favoriteIds, watchedIds)));
        } catch (error) {
            if (requestId !== state.requestId) return;
            if (more) alert(error.message);
            else showStatus(error.message, true);
        } finally {
            loadMoreButton.disabled = false;
            loadMoreButton.textContent = 'Показать ещё';
        }
    }

    async function loadList(name) {
        const list = LISTS[name];
        const requestId = ++state.requestId;
        showStatus(list.loading);
        grid.replaceChildren();
        try {
            const [favorites, watched] = await Promise.all([
                LISTS.favorites.load(),
                LISTS.watched.load(),
            ]);
            if (requestId !== state.requestId) return;

            const items = name === 'favorites' ? favorites : watched;
            const favoriteIds = idsOf(favorites);
            const watchedIds = idsOf(watched);
            state.movies = new Map(items.map((item) => [item.movie.id, item.movie]));
            showStatus('');
            if (!items.length) {
                showEmpty(list.empty);
                return;
            }
            grid.replaceChildren(
                ...items.map((item) =>
                    createMovieCard(item.movie, {
                        isFavorite: favoriteIds.has(item.movie.id),
                        isWatched: watchedIds.has(item.movie.id),
                    }),
                ),
            );
        } catch (error) {
            if (requestId === state.requestId) showStatus(error.message, true);
        }
    }

    // --- Действия со списками -------------------------------------------
    async function toggleInList(button, movieId, list) {
        const isActive = button.dataset.active === 'true';
        button.disabled = true;
        try {
            if (isActive) await list.remove(movieId);
            else await list.add(movieId);
            list.setState(button, !isActive);
        } catch (error) {
            if (error.status === 404 && isActive) list.setState(button, false);
            else alert(error.message);
        } finally {
            button.disabled = false;
        }
    }

    /**
     * Во вкладке списка снятая отметка убирает карточку из вкладки.
     * Плашка «Отменить» возвращает фильм обратно — на случай случайного нажатия.
     */
    async function removeFromCurrentList(button, movieId, list) {
        const card = button.closest('.movie-card');
        const next = card.nextElementSibling;
        button.disabled = true;
        try {
            await list.remove(movieId);
        } catch (error) {
            if (error.status !== 404) {
                alert(error.message);
                button.disabled = false;
                return;
            }
        }
        button.disabled = false;
        list.setState(button, false);
        card.remove();
        if (!grid.querySelector('.movie-card')) showEmpty(list.empty);

        showToast(list.removed, {
            actionLabel: 'Отменить',
            onAction: async () => {
                try {
                    await list.add(movieId);
                } catch (error) {
                    alert(error.message);
                    return;
                }
                list.setState(button, true);
                if (!grid.contains(card)) {
                    grid.querySelector('.empty-state')?.remove();
                    grid.insertBefore(card, next && grid.contains(next) ? next : null);
                }
            },
        });
    }

    // --- «Липкая» панель фильтров ---------------------------------------
    // Пустой элемент-«датчик» стоит над панелью. Когда он уходит под шапку,
    // панель уже прилипла: добавляем ей фон и тень, а на телефоне сворачиваем.
    const navHeight = () => document.querySelector('.navbar')?.offsetHeight || 0;
    let observer;
    function watchSticky() {
        document.documentElement.style.setProperty('--nav-h', `${navHeight()}px`);
        observer?.disconnect();
        observer = new IntersectionObserver(
            ([entry]) => {
                const stuck = !entry.isIntersecting && entry.boundingClientRect.top < navHeight();
                controls.classList.toggle('is-stuck', stuck);
                if (!stuck) setExpanded(false);
            },
            { rootMargin: `-${navHeight()}px 0px 0px 0px` },
        );
        observer.observe(sentinel);
    }
    function setExpanded(expanded) {
        controls.classList.toggle('expanded', expanded);
        filtersToggle.setAttribute('aria-expanded', String(expanded));
    }
    /** После смены фильтров из прилипшей панели — к началу результатов. */
    function scrollToResults() {
        setExpanded(false);
        if (!controls.classList.contains('is-stuck')) return;
        const top = sentinel.getBoundingClientRect().top + window.scrollY - navHeight();
        window.scrollTo({ top, behavior: 'smooth' });
    }
    watchSticky();
    window.addEventListener('resize', watchSticky);
    filtersToggle.addEventListener('click', () => setExpanded(!controls.classList.contains('expanded')));

    // --- Обработчики событий (делегирование) ----------------------------
    tabs.forEach((button) => button.addEventListener('click', () => setTab(button.dataset.tab)));

    typeBar.addEventListener('click', (event) => {
        const button = event.target.closest('[data-type]');
        if (!button) return;
        state.type = button.dataset.type;
        typeBar.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('active', b === button));
        scrollToResults();
        loadCatalog();
    });

    loadMoreButton.addEventListener('click', () => loadCatalog({ more: true }));

    // Сортировка применяется сразу, без кнопки «Найти»
    filtersForm.elements.sort.addEventListener('change', () => {
        scrollToResults();
        loadCatalog();
    });

    filtersForm.addEventListener('submit', (event) => {
        event.preventDefault();
        scrollToResults();
        loadCatalog();
    });

    filtersForm.addEventListener('reset', () => {
        state.type = '';
        typeBar.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('active', b.dataset.type === ''));
        scrollToResults();
        setTimeout(loadCatalog); // поля формы очищаются после события reset
    });

    grid.addEventListener('click', (event) => {
        const card = event.target.closest('.movie-card');
        if (!card) return;
        const movieId = Number(card.dataset.movieId);
        const button = event.target.closest('[data-action]');
        const action = button?.dataset.action;

        if (action in TOGGLE_ACTIONS) {
            const listName = TOGGLE_ACTIONS[action];
            const isActive = button.dataset.active === 'true';
            if (listName === state.tab && isActive) removeFromCurrentList(button, movieId, LISTS[listName]);
            else toggleInList(button, movieId, LISTS[listName]);
        } else {
            openMovieModal(state.movies.get(movieId));
        }
    });

    grid.addEventListener('keydown', (event) => {
        const card = event.target.closest('.movie-card');
        if (card && event.target === card && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openMovieModal(state.movies.get(Number(card.dataset.movieId)));
        }
    });

    setTab(['favorites', 'watched'].includes(param) ? param : 'catalog');
}
