"""Каталог из TMDB: запросы списков, приведение к нашей модели, карточка с фактами.

Фильм из TMDB при первом показе попадает в нашу таблицу ``movies`` (как кэш) —
поэтому избранное, просмотренные и отзывы работают с ним так же, как с фильмами
из ``movies.json``. Наши 105 фильмов привязываются к TMDB по названию и году.
"""

from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Movie
from app.tmdb import DETAILS_TTL, TMDBClient

PAGE_SIZE = 20
POSTER_SIZE = "w500"

# --- Жанры TMDB -------------------------------------------------------------
# Названия совпадают с жанрами нашего каталога, чтобы фильтр работал одинаково.
GENRE_NAMES: dict[int, str] = {
    28: "Боевик", 12: "Приключения", 16: "Мультфильм", 35: "Комедия", 80: "Криминал",
    99: "Документальный", 18: "Драма", 10751: "Семейный", 14: "Фэнтези", 36: "История",
    27: "Ужасы", 10402: "Музыка", 9648: "Детектив", 10749: "Мелодрама", 878: "Фантастика",
    10770: "Телефильм", 53: "Триллер", 10752: "Военный", 37: "Вестерн",
    # жанры сериалов
    10759: "Боевик, Приключения", 10762: "Детский", 10763: "Новости", 10764: "Реалити-шоу",
    10765: "Фантастика, Фэнтези", 10766: "Мыльная опера", 10767: "Ток-шоу",
    10768: "Война и политика",
}  # fmt: skip

# Жанр из фильтра сайта → id жанра TMDB. У сериалов свой, более крупный список жанров.
GENRE_FILTER: dict[str, dict[str, int]] = {
    "Фантастика": {"movie": 878, "tv": 10765},
    "Драма": {"movie": 18, "tv": 18},
    "Боевик": {"movie": 28, "tv": 10759},
    "Триллер": {"movie": 53, "tv": 9648},
    "Криминал": {"movie": 80, "tv": 80},
    "Комедия": {"movie": 35, "tv": 35},
    "Приключения": {"movie": 12, "tv": 10759},
    "Фэнтези": {"movie": 14, "tv": 10765},
    "Детектив": {"movie": 9648, "tv": 9648},
    "Мелодрама": {"movie": 10749, "tv": 18},
    "Ужасы": {"movie": 27, "tv": 9648},
}

ANIMATION, DOCUMENTARY = 16, 99
ANIME_KEYWORD = 210024  # ключевое слово «anime» в TMDB

# Тип контента сайта → раздел TMDB и параметры /discover
TYPE_SPECS: dict[str, tuple[str, dict[str, Any]]] = {
    "Фильм": ("movie", {"without_genres": "16,99", "with_runtime.gte": 41}),
    "Сериал": ("tv", {"without_genres": "16,99,10763,10764,10767"}),
    "Мультфильм": ("movie", {"with_genres": "16", "without_keywords": ANIME_KEYWORD}),
    "Мультсериал": ("tv", {"with_genres": "16", "without_keywords": ANIME_KEYWORD}),
    "Аниме": ("movie", {"with_genres": "16", "with_original_language": "ja"}),
    "Аниме-сериал": ("tv", {"with_genres": "16", "with_original_language": "ja"}),
    "Документальный": ("movie", {"with_genres": "99"}),
    "Короткометражка": ("movie", {"with_runtime.lte": 40, "without_genres": "99"}),
}

SORTS = ("popular", "rating", "new")


def _sort_params(media: str, sort: str) -> dict[str, Any]:
    date_field = "primary_release_date" if media == "movie" else "first_air_date"
    if sort == "rating":
        return {"sort_by": "vote_average.desc", "vote_count.gte": 300 if media == "movie" else 200}
    if sort == "new":
        return {
            "sort_by": f"{date_field}.desc",
            f"{date_field}.lte": date.today().isoformat(),
            "vote_count.gte": 20,
        }
    return {"sort_by": "popularity.desc"}


@dataclass(frozen=True)
class CatalogQuery:
    search: str | None = None
    genre: str | None = None
    year: int | None = None
    type: str | None = None
    sort: str = "popular"
    page: int = 1


# --- Запросы к TMDB ---------------------------------------------------------


def _discover(tmdb: TMDBClient, media: str, q: CatalogQuery, extra: dict[str, Any]) -> list[dict]:
    params: dict[str, Any] = {"page": q.page, "include_adult": "false", **extra}
    params.update(_sort_params(media, q.sort))
    if q.genre in GENRE_FILTER:
        genre_id = GENRE_FILTER[q.genre][media]
        params["with_genres"] = ",".join(filter(None, [params.get("with_genres"), str(genre_id)]))
    if q.year:
        params["primary_release_year" if media == "movie" else "first_air_date_year"] = q.year
    data = tmdb.get(f"/discover/{media}", **params)
    return [{**item, "media_type": media} for item in data.get("results", [])]


def _genre_from_query(text: str) -> str | None:
    """Жанр, если запрос — это его название: «комедия», «комедии», «Ужасы»."""
    word = text.strip().lower()
    if len(word) < 4 or " " in word:
        return None
    for genre in GENRE_FILTER:
        stem = genre.lower()[:-1]  # «комеди», «драм», «ужас»
        if word.startswith(stem) or (len(word) >= 5 and stem.startswith(word)):
            return genre
    return None


# Передачи, где человек играет самого себя: ток-шоу, новости, реалити
NOT_ROLES = {10763, 10764, 10767}
SELF_ROLES = ("self", "himself", "herself", "камео", "в роли себя")


def _person(tmdb: TMDBClient, text: str) -> dict | None:
    """Человек, если TMDB на первом месте нашёл именно его («дикаприо», «нолан»)."""
    data = tmdb.get("/search/multi", query=text, page=1, include_adult="false")
    results = data.get("results", [])
    if results and results[0].get("media_type") == "person":
        return results[0]
    return None


def _filmography(tmdb: TMDBClient, person: dict) -> list[dict]:
    """Фильмы и сериалы человека: роли актёра или режиссёрские работы."""
    data = tmdb.get(f"/person/{person['id']}/combined_credits", ttl=DETAILS_TTL)
    if person.get("known_for_department") == "Directing":
        credits = [c for c in data.get("crew", []) if c.get("job") == "Director"]
    else:
        credits = [
            c
            for c in data.get("cast", [])
            if not NOT_ROLES & set(c.get("genre_ids", []))
            and not (c.get("character") or "").lower().startswith(SELF_ROLES)
        ]
    seen: set[tuple[str, int]] = set()
    items = []
    for c in sorted(credits, key=lambda c: c.get("popularity") or 0, reverse=True):
        key = (c.get("media_type"), c.get("id"))
        if key[0] in ("movie", "tv") and key not in seen:
            seen.add(key)
            items.append(c)
    return items


def _search(tmdb: TMDBClient, q: CatalogQuery) -> list[dict]:
    person = _person(tmdb, q.search)
    if person:
        items = _filmography(tmdb, person)
        if q.sort != "popular":
            items.sort(key=_sort_key(q.sort), reverse=True)
        items = _sift(items, q, "multi")
        start = (q.page - 1) * PAGE_SIZE
        return items[start : start + PAGE_SIZE]

    media = TYPE_SPECS[q.type][0] if q.type in TYPE_SPECS else "multi"
    params: dict[str, Any] = {"query": q.search, "page": q.page, "include_adult": "false"}
    if q.year and media == "movie":
        params["primary_release_year"] = q.year
    if q.year and media == "tv":
        params["first_air_date_year"] = q.year
    data = tmdb.get(f"/search/{media}", **params)
    items = [
        {**item, "media_type": item.get("media_type", media)}
        for item in data.get("results", [])
        if item.get("media_type", media) in ("movie", "tv")
    ]
    return _sift(items, q, media)


def _sift(items: list[dict], q: CatalogQuery, media: str) -> list[dict]:
    """Поиск TMDB не умеет фильтровать по жанру и типу — досеиваем сами."""
    if q.genre in GENRE_FILTER:
        ids = GENRE_FILTER[q.genre]
        items = [i for i in items if ids[i["media_type"]] in i.get("genre_ids", [])]
    if q.year and media == "multi":
        items = [i for i in items if _year(i) == q.year]
    if q.type in TYPE_SPECS and q.type != "Короткометражка":
        items = [i for i in items if detect_type(i) == q.type]
    return items


def fetch_page(tmdb: TMDBClient, q: CatalogQuery) -> list[dict]:
    """Страница каталога TMDB в виде словарей для :func:`upsert`."""
    genre = _genre_from_query(q.search) if q.search and not q.genre else None
    if genre:
        # «комедия» в строке поиска — это подборка жанра, а не фильмы со словом в названии
        q = replace(q, search=None, genre=genre)
    if q.search:
        raw = _search(tmdb, q)
    elif q.type in TYPE_SPECS:
        media, extra = TYPE_SPECS[q.type]
        raw = _discover(tmdb, media, q, extra)
    elif q.sort == "popular" and not q.genre and not q.year:
        data = tmdb.get("/trending/all/week", page=q.page)
        raw = [i for i in data.get("results", []) if i.get("media_type") in ("movie", "tv")]
    else:
        # «Все» с фильтрами: фильмы и сериалы вместе, сортировка общая
        raw = _discover(tmdb, "movie", q, {}) + _discover(tmdb, "tv", q, {})
        raw.sort(key=_sort_key(q.sort), reverse=True)

    hint = q.type if q.type == "Короткометражка" else None
    items = [normalize(item, hint) for item in raw]
    return [item for item in items if item is not None]


def _sort_key(sort: str):
    if sort == "rating":
        return lambda i: i.get("vote_average") or 0
    if sort == "new":
        return lambda i: i.get("release_date") or i.get("first_air_date") or ""
    return lambda i: i.get("popularity") or 0


# --- Приведение к нашей модели ---------------------------------------------


def _year(item: dict) -> int | None:
    value = item.get("release_date") or item.get("first_air_date") or ""
    return int(value[:4]) if value[:4].isdigit() else None


def detect_type(item: dict, hint: str | None = None) -> str:
    """Тип контента сайта по жанрам и языку записи TMDB."""
    media = item.get("media_type", "movie")
    genres = set(item.get("genre_ids") or [g["id"] for g in item.get("genres", [])])
    if ANIMATION in genres:
        anime = item.get("original_language") == "ja"
        if media == "tv":
            return "Аниме-сериал" if anime else "Мультсериал"
        return "Аниме" if anime else "Мультфильм"
    if media == "tv":
        return "Сериал"
    if DOCUMENTARY in genres:
        return "Документальный"
    return hint or "Фильм"


def poster_path(path: str | None, size: str = POSTER_SIZE) -> str | None:
    """Путь к постеру через наш сервер: /tmdb/img/w500/<файл>."""
    return f"/tmdb/img/{size}/{path.lstrip('/')}" if path else None


def normalize(item: dict, hint: str | None = None) -> dict | None:
    year = _year(item)
    title = item.get("title") or item.get("name")
    if not title or year is None or not 1888 <= year <= 2100:
        return None  # без названия или даты запись в каталог не попадает
    genres = [GENRE_NAMES[g] for g in item.get("genre_ids", []) if g in GENRE_NAMES]
    rating = item.get("vote_average")
    return {
        "tmdb_id": item["id"],
        "media_type": item.get("media_type", "movie"),
        "title": title[:200],
        "description": item.get("overview") or "",
        "release_year": year,
        "poster_url": poster_path(item.get("poster_path")),
        "genre": ", ".join(genres)[:100] or None,
        "type": detect_type(item, hint),
        "tmdb_rating": Decimal(str(round(rating, 1))) if rating else None,
        "tmdb_votes": item.get("vote_count") or 0,
    }


# --- Сохранение в нашу базу -------------------------------------------------


def upsert(db: Session, items: list[dict]) -> list[Movie]:
    """Находит или создаёт записи ``movies`` для фильмов TMDB (порядок сохраняется)."""
    for attempt in range(2):
        try:
            movies = _upsert(db, items)
            db.commit()
            return movies
        except IntegrityError:
            db.rollback()  # параллельный запрос уже вставил тот же фильм — повторяем
            if attempt:
                raise
    return []


def _upsert(db: Session, items: list[dict]) -> list[Movie]:
    if not items:
        return []
    keys = {(i["tmdb_id"], i["media_type"]) for i in items}
    linked = {
        (m.tmdb_id, m.media_type): m
        for m in db.scalars(select(Movie).where(Movie.tmdb_id.in_([k[0] for k in keys])))
        if (m.tmdb_id, m.media_type) in keys
    }
    # Наши фильмы из movies.json, ещё не привязанные к TMDB: ищем по названию и году
    titles = {i["title"].lower() for i in items if (i["tmdb_id"], i["media_type"]) not in linked}
    unlinked: dict[tuple[str, int], Movie] = {}
    if titles:
        query = select(Movie).where(Movie.tmdb_id.is_(None), func.lower(Movie.title).in_(titles))
        for movie in db.scalars(query):
            unlinked.setdefault((movie.title.lower(), movie.release_year), movie)

    result = []
    for item in items:
        key = (item["tmdb_id"], item["media_type"])
        movie = linked.get(key) or unlinked.pop((item["title"].lower(), item["release_year"]), None)
        if movie is None:
            movie = Movie(**item)
            db.add(movie)
        else:
            movie.tmdb_id, movie.media_type = key
            movie.tmdb_rating, movie.tmdb_votes = item["tmdb_rating"], item["tmdb_votes"]
            own_poster = movie.poster_url and not movie.poster_url.startswith("/tmdb/")
            if item["poster_url"] and not own_poster:
                movie.poster_url = item["poster_url"]
            if not movie.description:
                movie.description = item["description"]
        linked[key] = movie
        result.append(movie)
    db.flush()
    return result


# --- Карточка фильма --------------------------------------------------------

MONTHS = ("января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа",
          "сентября", "октября", "ноября", "декабря")  # fmt: skip

COUNTRIES = {
    "US": "США", "GB": "Великобритания", "RU": "Россия", "SU": "СССР", "FR": "Франция",
    "DE": "Германия", "IT": "Италия", "ES": "Испания", "JP": "Япония", "KR": "Южная Корея",
    "CN": "Китай", "HK": "Гонконг", "TW": "Тайвань", "IN": "Индия", "CA": "Канада",
    "AU": "Австралия", "NZ": "Новая Зеландия", "IE": "Ирландия", "BE": "Бельгия",
    "NL": "Нидерланды", "SE": "Швеция", "NO": "Норвегия", "DK": "Дания", "FI": "Финляндия",
    "PL": "Польша", "CZ": "Чехия", "HU": "Венгрия", "AT": "Австрия", "CH": "Швейцария",
    "PT": "Португалия", "BR": "Бразилия", "MX": "Мексика", "AR": "Аргентина", "TR": "Турция",
    "UA": "Украина", "BY": "Беларусь", "KZ": "Казахстан", "IL": "Израиль", "ZA": "ЮАР",
    "TH": "Таиланд", "ID": "Индонезия", "PH": "Филиппины", "IS": "Исландия", "GR": "Греция",
}  # fmt: skip


def _date(value: str | None) -> str | None:
    try:
        d = date.fromisoformat(value or "")
    except ValueError:
        return None
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def _money(value: int | None) -> str | None:
    if not value:
        return None
    if value >= 1_000_000_000:
        return f"${value / 1_000_000_000:.1f} млрд".replace(".0 ", " ")
    if value >= 1_000_000:
        return f"${value / 1_000_000:.0f} млн"
    return f"${value:,}".replace(",", " ")


def _age(results: list[dict], field: str) -> str | None:
    """Возрастной рейтинг: российский, а если его нет — американский с пометкой."""
    by_country = {r.get("iso_3166_1"): r for r in results}
    for country, suffix in (("RU", ""), ("US", " (США)")):
        entry = by_country.get(country)
        if not entry:
            continue
        values = (
            [entry.get(field)]
            if field == "rating"
            else [d.get("certification") for d in entry.get("release_dates", [])]
        )
        value = next((v for v in values if v), None)
        if value:
            return f"{value}{suffix}"
    return None


def _countries(data: dict) -> str | None:
    codes = [c.get("iso_3166_1") for c in data.get("production_countries", [])]
    codes = codes or data.get("origin_country", [])
    names = [COUNTRIES.get(code, code) for code in codes if code]
    return ", ".join(names[:3]) or None


def load_details(db: Session, tmdb: TMDBClient, movie: Movie) -> list[dict[str, str]]:
    """Дополняет запись данными карточки TMDB и возвращает факты для окна фильма."""
    media = movie.media_type or "movie"
    extra = "release_dates" if media == "movie" else "content_ratings"
    data = tmdb.get(
        f"/{media}/{movie.tmdb_id}",
        ttl=DETAILS_TTL,
        append_to_response=f"credits,external_ids,{extra}",
    )

    if data.get("overview"):
        movie.description = data["overview"]
    runtime = data.get("runtime") or next(iter(data.get("episode_run_time") or []), None)
    if runtime:
        movie.duration_minutes = runtime
    genres = [GENRE_NAMES.get(g["id"], g["name"]) for g in data.get("genres", [])]
    if genres:
        movie.genre = ", ".join(genres)[:100]
    cast = [person["name"] for person in data.get("credits", {}).get("cast", [])[:4]]
    if cast:
        movie.actors = ", ".join(cast)[:255]
    movie.imdb_id = data.get("external_ids", {}).get("imdb_id") or data.get("imdb_id") or None
    if data.get("vote_average"):
        movie.tmdb_rating = Decimal(str(round(data["vote_average"], 1)))
        movie.tmdb_votes = data.get("vote_count") or 0
    if media == "movie" and movie.type == "Фильм" and runtime and runtime <= 40:
        movie.type = "Короткометражка"
    db.commit()

    crew = data.get("credits", {}).get("crew", [])
    if media == "movie":
        directors = [p["name"] for p in crew if p.get("job") == "Director"][:2]
        facts = [
            ("Режиссёр", ", ".join(directors)),
            ("Страна", _countries(data)),
            ("Премьера", _date(data.get("release_date"))),
            ("Бюджет", _money(data.get("budget"))),
            ("Возраст", _age(data.get("release_dates", {}).get("results", []), "certification")),
        ]
    else:
        seasons, episodes = data.get("number_of_seasons"), data.get("number_of_episodes")
        facts = [
            ("Создатели", ", ".join(p["name"] for p in data.get("created_by", [])[:2])),
            ("Страна", _countries(data)),
            ("Премьера", _date(data.get("first_air_date"))),
            ("Сезоны", f"{seasons} ({episodes} серий)" if seasons and episodes else None),
            ("Возраст", _age(data.get("content_ratings", {}).get("results", []), "rating")),
        ]
    return [{"label": label, "value": value} for label, value in facts if value]
