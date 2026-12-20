def test_list_all(client):
    response = client.get("/movies")
    assert response.status_code == 200
    assert len(response.json()) == 100


def test_search_case_insensitive(client):
    titles = {m["title"] for m in client.get("/movies", params={"search": "дикаприо"}).json()}
    assert "Начало" in titles
    assert len(titles) == 7


def test_filter_by_type_is_exact(client):
    movies = client.get("/movies", params={"type": "Сериал"}).json()
    assert len(movies) == 14
    assert {m["type"] for m in movies} == {"Сериал"}


def test_filters_combine(client):
    movies = client.get("/movies", params={"genre": "Фантастика", "year": 1990}).json()
    assert {m["title"] for m in movies} == {"Назад в будущее 3", "Вспомнить всё"}


def test_pagination(client):
    first = client.get("/movies", params={"limit": 10}).json()
    second = client.get("/movies", params={"skip": 10, "limit": 10}).json()
    assert len(first) == len(second) == 10
    assert first[-1]["id"] < second[0]["id"]


def test_invalid_limit(client):
    assert client.get("/movies", params={"limit": 0}).status_code == 422


def test_get_movie(client):
    response = client.get("/movies/1")
    assert response.status_code == 200
    assert response.json()["title"] == "Интерстеллар"


def test_get_movie_not_found(client):
    assert client.get("/movies/9999").status_code == 404


def test_types(client):
    assert "Аниме" in client.get("/movies/types").json()
