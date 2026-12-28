"""Каталог из TMDB. Настоящий TMDB подменяется — тесты не зависят от сети."""

import pytest

from app.main import app
from app.tmdb import TMDBError, get_tmdb


def item(tmdb_id, title, date, media="movie", genres=(28,), lang="en", **extra):
    key = "title" if media == "movie" else "name"
    date_key = "release_date" if media == "movie" else "first_air_date"
    return {
        "id": tmdb_id, key: title, date_key: date, "media_type": media,
        "genre_ids": list(genres), "original_language": lang, "overview": f"Описание {title}",
        "poster_path": f"/poster{tmdb_id}.jpg", "vote_average": 7.84, "vote_count": 1200,
        "popularity": 100 - tmdb_id % 50, **extra,
    }  # fmt: skip


TRENDING = [
    item(27205, "Начало", "2010-07-15"),  # есть в movies.json — должен привязаться
    item(900001, "Новый фильм", "2025-03-01"),
    item(900002, "Новый сериал", "2024-01-10", media="tv", genres=(18,)),
    item(900003, "Аниме-сериал", "2023-04-01", media="tv", genres=(16,), lang="ja"),
    item(900004, "Без даты", ""),  # без даты в каталог не попадает
]

DETAILS = {
    "id": 27205, "title": "Начало", "overview": "Кобб — талантливый вор.", "runtime": 148,
    "genres": [{"id": 878, "name": "фантастика"}, {"id": 28, "name": "боевик"}],
    "vote_average": 8.37, "vote_count": 37000, "release_date": "2010-07-15", "budget": 160000000,
    "production_countries": [{"iso_3166_1": "US"}, {"iso_3166_1": "GB"}],
    "credits": {
        "cast": [{"name": "Леонардо ДиКаприо"}, {"name": "Джозеф Гордон-Левитт"}],
        "crew": [{"name": "Кристофер Нолан", "job": "Director"}, {"name": "X", "job": "Writer"}],
    },
    "external_ids": {"imdb_id": "tt1375666"},
    "release_dates": {
        "results": [{"iso_3166_1": "US", "release_dates": [{"certification": "PG-13"}]}]
    },
}  # fmt: skip


PERSON = {
    "id": 6193,
    "media_type": "person",
    "name": "Леонардо ДиКаприо",
    "known_for_department": "Acting",
}
CREDITS = {
    "cast": [
        item(27205, "Начало", "2010-07-15", character="Cobb", popularity=80),
        item(900010, "Титаник", "1997-11-18", genres=(18, 10749), character="Jack", popularity=95),
        item(900011, "Вечернее шоу", "2015-01-01", media="tv", genres=(10767,), character="Self"),
        item(900012, "Документалка", "2019-01-01", genres=(99,), character="Himself"),
        item(900010, "Титаник", "1997-11-18", genres=(18, 10749), character="Jack", popularity=95),
    ],
    "crew": [],
}  # fmt: skip


class FakeTMDB:
    enabled = True

    def __init__(self):
        self.calls = []
        self.images = 0
        self.fail = False

    def get(self, path, ttl=0, **params):
        self.calls.append((path, params))
        if self.fail:
            raise TMDBError("нет сети")
        if path == "/trending/all/week":
            return {"results": TRENDING}
        if path.startswith("/discover/"):
            media = path.rsplit("/", 1)[1]
            return {"results": [i for i in TRENDING if i["media_type"] == media]}
        if path == "/search/multi" and params["query"].lower() == "дикаприо":
            return {"results": [PERSON, item(900099, "Дикаприо в названии", "2015-01-01")]}
        if path == "/person/6193/combined_credits":
            return CREDITS
        if path.startswith("/search/"):
            q = params["query"].lower()
            found = [i for i in TRENDING if q in (i.get("title") or i.get("name")).lower()]
            return {"results": found}
        if path == "/movie/27205":
            return DETAILS
        raise TMDBError("Не найдено в TMDB")

    def image(self, size, name):
        self.images += 1
        return b"\xff\xd8fake-jpeg"


@pytest.fixture
def tmdb(client):
    fake = FakeTMDB()
    app.dependency_overrides[get_tmdb] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_tmdb, None)


def test_source(client, tmdb):
    assert client.get("/movies/source").json() == {"source": "tmdb"}
    app.dependency_overrides.pop(get_tmdb)
    assert client.get("/movies/source").json() == {"source": "local"}


def test_catalog_from_tmdb_links_our_movies(client, tmdb):
    local = {m["title"]: m for m in client.get("/movies", params={"limit": 200}).json()}
    movies = client.get("/movies", params={"page": 1}).json()
    titles = [m["title"] for m in movies]
    assert titles == ["Начало", "Новый фильм", "Новый сериал", "Аниме-сериал"]

    inception = movies[0]
    assert inception["id"] == local["Начало"]["id"]  # тот же фильм — отзывы и списки на месте
    assert inception["tmdb_id"] == 27205 and inception["tmdb_rating"] == 7.8
    assert [m["type"] for m in movies[1:]] == ["Фильм", "Сериал", "Аниме-сериал"]
    assert movies[1]["poster_url"] == "/tmdb/img/w500/poster900001.jpg"

    again = client.get("/movies", params={"page": 1}).json()
    assert [m["id"] for m in again] == [m["id"] for m in movies]  # без дублей


def test_tmdb_movie_works_with_lists(client, tmdb, auth):
    movie = client.get("/movies", params={"page": 1}).json()[1]
    added = client.post("/favorites", json={"movie_id": movie["id"]}, headers=auth)
    assert added.status_code == 201
    assert movie["id"] in {f["movie_id"] for f in client.get("/favorites", headers=auth).json()}
    client.delete(f"/favorites/{movie['id']}", headers=auth)


def test_type_and_filters_go_to_discover(client, tmdb):
    client.get("/movies", params={"page": 2, "type": "Аниме", "genre": "Фантастика", "year": 2020})
    path, params = tmdb.calls[-1]
    assert path == "/discover/movie"
    assert params["with_original_language"] == "ja"
    assert params["with_genres"] == "16,878"
    assert params["primary_release_year"] == 2020 and params["page"] == 2

    client.get("/movies", params={"page": 1, "type": "Сериал", "sort": "rating"})
    path, params = tmdb.calls[-1]
    assert path == "/discover/tv" and params["sort_by"] == "vote_average.desc"


def test_search_filters_by_type(client, tmdb):
    movies = client.get("/movies", params={"page": 1, "search": "сериал", "type": "Сериал"}).json()
    assert [m["title"] for m in movies] == ["Новый сериал"]
    assert tmdb.calls[-1][0] == "/search/tv"


def test_details_facts(client, tmdb):
    movie_id = client.get("/movies", params={"page": 1}).json()[0]["id"]
    movie = client.get(f"/movies/{movie_id}").json()
    facts = {f["label"]: f["value"] for f in movie["facts"]}
    assert facts == {
        "Режиссёр": "Кристофер Нолан",
        "Страна": "США, Великобритания",
        "Премьера": "15 июля 2010",
        "Бюджет": "$160 млн",
        "Возраст": "PG-13 (США)",
    }
    assert movie["imdb_id"] == "tt1375666" and movie["duration_minutes"] == 148
    assert movie["actors"] == "Леонардо ДиКаприо, Джозеф Гордон-Левитт"


def test_tmdb_down_falls_back_to_local(client, tmdb):
    tmdb.fail = True
    response = client.get("/movies", params={"page": 1})
    assert response.status_code == 200 and len(response.json()) == 20
    detail = client.get(f"/movies/{response.json()[0]['id']}")
    assert detail.status_code == 200 and detail.json()["facts"] == []


def test_local_pages_and_sort(client):
    first = client.get("/movies", params={"page": 1}).json()
    second = client.get("/movies", params={"page": 2}).json()
    assert len(first) == len(second) == 20
    assert not {m["id"] for m in first} & {m["id"] for m in second}
    newest = client.get("/movies", params={"page": 1, "sort": "new"}).json()
    years = [m["release_year"] for m in newest]
    assert years == sorted(years, reverse=True)


def test_image_proxy(client, tmdb):
    assert client.get("/tmdb/img/w9999/poster1.jpg").status_code == 404
    assert client.get("/tmdb/img/w500/..%2Fsecret.jpg").status_code == 404
    first = client.get("/tmdb/img/w342/poster12345.jpg")
    assert first.status_code == 200 and first.content == b"\xff\xd8fake-jpeg"
    assert "max-age" in first.headers["cache-control"]
    client.get("/tmdb/img/w342/poster12345.jpg")
    assert tmdb.images == 1  # второй раз — с диска


def test_client_backs_off_after_network_error(monkeypatch):
    import httpx

    from app.tmdb import TMDBClient

    client = TMDBClient("token", api_url="http://127.0.0.1:9/3", image_url="http://127.0.0.1:9/t/p")
    calls = []

    def broken(*args, **kwargs):
        calls.append(1)
        raise httpx.ConnectError("нет сети")

    monkeypatch.setattr(client._http, "get", broken)
    for _ in range(3):
        with pytest.raises(TMDBError):
            client.get("/trending/all/week")
    assert len(calls) == 1  # после первого сбоя запросы не ждут таймаут


def test_search_by_actor_shows_filmography(client, tmdb):
    movies = client.get("/movies", params={"page": 1, "search": "дикаприо"}).json()
    # фильмы актёра по популярности, без ток-шоу, ролей «самого себя» и повторов
    assert [m["title"] for m in movies] == ["Титаник", "Начало"]
    assert ("/person/6193/combined_credits", {}) in [(p, {}) for p, _ in tmdb.calls]
    drama = client.get("/movies", params={"page": 1, "search": "дикаприо", "genre": "Мелодрама"})
    assert [m["title"] for m in drama.json()] == ["Титаник"]
    assert client.get("/movies", params={"page": 2, "search": "дикаприо"}).json() == []


def test_search_by_genre_name_opens_genre(client, tmdb):
    client.get("/movies", params={"page": 1, "search": "Комедии"})
    discover = [params for path, params in tmdb.calls if path.startswith("/discover/")]
    assert discover and all("35" in str(p["with_genres"]) for p in discover)
    assert not [path for path, _ in tmdb.calls if path.startswith("/search/")]
