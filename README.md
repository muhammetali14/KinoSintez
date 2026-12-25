# КиноСинтез — каталог фильмов

Учебный MVP веб-приложения: каталог из 105 фильмов, сериалов, мультфильмов и аниме
с поиском, фильтрами, карточкой фильма, личным избранным и списком просмотренных.
Есть тёмная и светлая тема.

**Стек:** Python 3.11 · FastAPI · SQLAlchemy 2.0 · PostgreSQL 15 · JWT · Docker Compose ·
HTML/CSS/JavaScript (ES-модули) · nginx.

## Быстрый старт

Нужны только [Git](https://git-scm.com/) и [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/muhammetali14/KinoSintez.git
cd KinoSintez
docker compose up -d --build
```

| Что            | Адрес                           |
|----------------|---------------------------------|
| Сайт           | http://localhost:8080           |
| API            | http://localhost:8000           |
| Документация   | http://localhost:8000/docs      |

При первом запуске backend сам создаёт таблицы, загружает каталог из
`backend/data/movies.json` и создаёт **демо-аккаунт**:

- логин `demo`
- пароль `demo12345`

На экране входа есть кнопка «Войти как демо-пользователь».

Остановить проект: `docker compose down`. Удалить вместе с базой: `docker compose down -v`.

### Настройки

Без файла `.env` используются значения для разработки. Для своих паролей:

```bash
cp .env.example .env   # и отредактируйте значения
```

### Каталог из TMDB

Если задать токен [TMDB](https://www.themoviedb.org/) (API Read Access Token), каталог
берётся оттуда: фильмы, сериалы, мультфильмы, аниме, документальные и короткометражки.
Токен кладётся в `.env` в корне проекта (файл не попадает в Git):

```
TMDB_API_TOKEN=eyJ...
```

- Браузер не обращается к TMDB напрямую: данные и постеры идут через наш сервер
  (`/movies`, `/tmdb/img/<размер>/<файл>`), постеры кэшируются в `backend/media/tmdb/`.
- Фильм из TMDB при первом показе сохраняется в таблицу `movies`, поэтому избранное,
  просмотренные и отзывы работают как раньше. Фильмы из `movies.json` привязываются
  к TMDB автоматически — по названию и году.
- Без токена или при недоступности TMDB сайт работает на своём каталоге (105 записей).
- Условия TMDB: некоммерческое использование и атрибуция. В подвале сайта и в «О проекте»
  указан источник и фраза «This product uses the TMDB API but is not endorsed or certified
  by TMDB». Официальный логотип положите в `frontend/assets/img/tmdb-logo.svg`
  (скачивается на странице TMDB «Logos & Attribution»); без файла показывается надпись.

### Постеры

Картинки не хранятся в Git. Backend раздаёт их из папки `backend/media/posters/`
по адресу `http://localhost:8000/media/posters/<id>.jpg`. Скачать постеры:

```bash
cd backend
pip install imdbinfo
python scripts/fetch_posters.py
```

Если поле `poster_url` содержит полную ссылку (`https://...`), сайт берёт картинку по ней.
Без постера карточка показывается без изображения.

## Структура

```
.
├── docker-compose.yml        # db + backend + frontend (nginx)
├── .env.example              # шаблон переменных окружения
├── backend/
│   ├── app/
│   │   ├── main.py           # создание приложения, CORS, подключение роутеров
│   │   ├── config.py         # настройки из переменных окружения
│   │   ├── database.py       # подключение к БД, сессии
│   │   ├── models.py         # ORM-модели: Movie, User, Favorite
│   │   ├── schemas.py        # Pydantic-схемы запросов и ответов
│   │   ├── security.py       # bcrypt и JWT
│   │   ├── dependencies.py   # зависимости FastAPI: сессия, CRUD, текущий пользователь
│   │   ├── crud.py           # MovieCRUD, UserCRUD, FavoriteCRUD, WatchedCRUD
│   │   ├── seed.py           # загрузка каталога и демо-аккаунта
│   │   └── routes/           # маршруты по сущностям
│   │       ├── system.py     #   /, /health
│   │       ├── auth.py       #   /register, /login, /me
│   │       ├── movies.py     #   /movies
│   │       ├── favorites.py  #   /favorites
│   │       ├── watched.py    #   /watched
│   │       ├── reviews.py    #   отзывы: /movies/{id}/reviews, /reviews/{id}
│   │       └── users.py      #   профили /users/{логин}, /me/profile, /me/privacy, /me/avatar, /me/cover
│   ├── data/movies.json      # исходные данные каталога
│   ├── media/posters/        # постеры (не в Git)
│   ├── scripts/fetch_posters.py
│   └── tests/                # pytest
└── frontend/
    ├── index.html            # каркас: вход, меню, модальное окно
    ├── views/                # разделы: home, howto, project, about
    ├── css/                  # стили по назначению
    ├── js/
    │   ├── main.js           # точка входа
    │   ├── config.js         # адрес API, разделы, типы контента
    │   ├── api.js            # единственное место с fetch
    │   ├── session.js        # токен в localStorage
    │   ├── auth.js           # вход, регистрация, демо-вход
    │   ├── router.js         # hash-роутер (#home, #howto, ...)
    │   ├── nav.js            # бургер-меню
    │   ├── theme.js          # тёмная / светлая тема
    │   ├── components/       # карточка фильма, модальное окно
    │   └── views/            # home.js — каталог и списки, about.js — «Обо мне»
    └── assets/img/
```

## API

| Метод  | Адрес                   | Описание                          | JWT |
|--------|-------------------------|-----------------------------------|-----|
| GET    | `/health`               | Проверка сервера                  |     |
| POST   | `/register`             | Регистрация (JSON)                |     |
| POST   | `/login`                | Вход (form-data), выдаёт JWT      |     |
| GET    | `/me`                   | Текущий пользователь              | ✓   |
| GET    | `/movies`               | Каталог: `page` (по 20), `sort` (`popular`/`rating`/`new`), `search`, `genre`, `year`, `type`; без `page` — `skip`, `limit` | |
| GET    | `/movies/types`         | Список типов контента             |     |
| GET    | `/movies/source`        | Источник каталога: `tmdb` или `local` |  |
| GET    | `/movies/{id}`          | Один фильм (с фактами из TMDB)    |     |
| GET    | `/tmdb/img/{size}/{file}` | Постер TMDB через сервер (с кэшем) |   |
| GET    | `/favorites`            | Избранное                         | ✓   |
| POST   | `/favorites`            | Добавить (`{"movie_id": 1}`)      | ✓   |
| DELETE | `/favorites/{movie_id}` | Удалить                           | ✓   |
| GET    | `/watched`              | Просмотренные                     | ✓   |
| POST   | `/watched`              | Отметить (`{"movie_id": 1}`)      | ✓   |
| DELETE | `/watched/{movie_id}`   | Снять отметку                     | ✓   |
| GET    | `/movies/{id}/reviews`  | Отзывы о фильме                   |     |
| POST   | `/movies/{id}/reviews`  | Оставить отзыв (`{"rating": 8, "text": "..."}`) | ✓ |
| PATCH  | `/reviews/{id}`         | Изменить свой отзыв               | ✓   |
| DELETE | `/reviews/{id}`         | Удалить свой отзыв                | ✓   |
| GET    | `/users/{username}`     | Профиль (скрытое не отдаётся)     | ✓   |
| PATCH  | `/me/profile`           | Имя, подпись, «о себе», цвет, жанры | ✓ |
| PATCH  | `/me/privacy`           | Настройки приватности             | ✓   |
| POST   | `/me/avatar`, `/me/cover` | Загрузить фото / обложку (JPG, PNG, WebP до 5 МБ) | ✓ |
| DELETE | `/me/avatar`, `/me/cover` | Удалить фото / обложку          | ✓   |

## Разработка без Docker

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql://movie_user:movie_pass@localhost:5432/movie_db
uvicorn app.main:app --reload
```

Фронтенд использует ES-модули, поэтому открывать его нужно через веб-сервер, а не двойным кликом:

```bash
cd frontend
python -m http.server 8080
```

### Тесты и стиль кода

Тестам нужна отдельная база PostgreSQL (по умолчанию `movie_test`, адрес задаётся `TEST_DATABASE_URL`):

```bash
cd backend
ruff format . && ruff check .   # PEP 8
pytest
```

Те же проверки запускаются в GitHub Actions (`.github/workflows/tests.yml`).

## Публикация фронтенда

Workflow `.github/workflows/pages.yml` публикует папку `frontend` на GitHub Pages.
В настройках репозитория выберите **Settings → Pages → Source: GitHub Actions**.
Опубликованная страница обращается к backend в интернете (`PRODUCTION_API_URL`
в `frontend/js/config.js`), а открытая локально — к `http://localhost:8000`.

## Сайт в интернете (бесплатно)

| Часть | Где | Цена |
|---|---|---|
| Сайт (папка `frontend`) | GitHub Pages | 0 ₽ |
| Backend | Render.com, файл `render.yaml` | 0 ₽ |
| База данных | Neon.tech | 0 ₽ |

1. **Neon.tech**: создать проект и скопировать строку подключения (`postgresql://...`).
2. **Render.com**: New → Blueprint → этот репозиторий. Render прочитает `render.yaml`
   и попросит ввести `DATABASE_URL` (строка из Neon) и `TMDB_API_TOKEN`.
   `SECRET_KEY` Render создаст сам. При первом запуске backend создаст таблицы и каталог.
3. Адрес backend прописан в `frontend/js/config.js` (`PRODUCTION_API_URL`).
   Если Render выдал другой адрес, поменяйте его там.

Особенности бесплатного тарифа:

- backend засыпает, если к нему 15 минут нет запросов; первый запрос после паузы ждёт
  примерно минуту, и сайт показывает плашку «Сервер просыпается…»;
- диск сервера временный, поэтому фото профилей хранятся в базе (таблица `images`),
  а кеш постеров TMDB при перезапуске просто скачивается заново.

## Автор

Гелдимухаммедов Мухамметали, 2026 · [GitHub](https://github.com/muhammetali14)
