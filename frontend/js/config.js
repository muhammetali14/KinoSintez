/**
 * Настройки фронтенда. Всё, что может меняться, собрано здесь,
 * а не разбросано по коду.
 */

/** Адрес backend в интернете (сервис kinosintez-api на Render.com). */
export const PRODUCTION_API_URL = 'https://kinosintez-api.onrender.com';

/** Сайт открыт на своём компьютере (разработка) — тогда backend тоже локальный. */
export const IS_LOCAL = ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

/**
 * Адрес backend: локально — http://localhost:8000, в интернете — PRODUCTION_API_URL.
 * Для другого сервера задайте window.KS_API_URL до загрузки модулей.
 */
export const API_URL = (
    window.KS_API_URL || (IS_LOCAL ? 'http://localhost:8000' : PRODUCTION_API_URL)
).replace(/\/$/, '');

/** Сколько живёт сессия на клиенте (совпадает со сроком JWT на сервере). */
export const SESSION_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export const STORAGE_KEYS = {
    token: 'access_token',
    loginTime: 'login_time',
};

/** Демо-аккаунт создаётся backend при первом запуске. */
export const DEMO_ACCOUNT = { username: 'demo', password: 'demo12345' };

/** Разделы сайта: id совпадает с файлом views/<id>.html и адресом #<id>. */
export const VIEWS = [
    { id: 'home', title: 'Главная' },
    { id: 'howto', title: 'Как пользоваться' },
    { id: 'project', title: 'О проекте' },
    { id: 'about', title: 'Обо мне' },
];
export const DEFAULT_VIEW = 'home';

/** Кнопки-фильтры по типу: value — значение поля type в БД. */
export const CONTENT_TYPES = [
    { value: '', label: 'Все' },
    { value: 'Фильм', label: 'Фильмы' },
    { value: 'Сериал', label: 'Сериалы' },
    { value: 'Мультфильм', label: 'Мультфильмы' },
    { value: 'Мультсериал', label: 'Мультсериалы' },
    { value: 'Аниме', label: 'Аниме' },
    { value: 'Аниме-сериал', label: 'Аниме-сериалы' },
    { value: 'Документальный', label: 'Документальные' },
    { value: 'Короткометражка', label: 'Короткометражки' },
];

/** Сортировка каталога: value — параметр sort в GET /movies. */
export const SORTS = [
    { value: 'popular', label: 'Сначала популярные' },
    { value: 'rating', label: 'Высокий рейтинг' },
    { value: 'new', label: 'Сначала новые' },
];

export const GENRES = [
    'Фантастика', 'Драма', 'Боевик', 'Триллер', 'Криминал', 'Комедия',
    'Приключения', 'Фэнтези', 'Детектив', 'Мелодрама', 'Ужасы',
];

/** Жанры, которые можно отметить как любимые в профиле (тот же список на сервере). */
export const PROFILE_GENRES = [...GENRES, 'Мультфильмы', 'Аниме'];

/** Понятные подсказки к ошибкам валидации (422) по имени поля. */
export const FIELD_HINTS = {
    username: 'Логин: от 3 до 50 символов — латиница, цифры, «_», «.», «-»',
    email: 'Введите корректный email',
    password: 'Пароль: от 8 до 72 символов',
};
