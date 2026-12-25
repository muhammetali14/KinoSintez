def test_requires_token(client):
    assert client.get("/watched").status_code == 401
    assert client.post("/watched", json={"movie_id": 1}).status_code == 401


def test_add_list_remove(client, auth):
    created = client.post("/watched", json={"movie_id": 4}, headers=auth)
    assert created.status_code == 201
    assert created.json()["movie"]["title"] == "Матрица"

    again = client.post("/watched", json={"movie_id": 4}, headers=auth)
    assert again.status_code == 200  # дубль не создаётся

    ids = [w["movie_id"] for w in client.get("/watched", headers=auth).json()]
    assert ids.count(4) == 1

    assert client.delete("/watched/4", headers=auth).status_code == 204
    assert client.delete("/watched/4", headers=auth).status_code == 404


def test_add_unknown_movie(client, auth):
    assert client.post("/watched", json={"movie_id": 9999}, headers=auth).status_code == 404


def test_independent_from_favorites(client, auth):
    client.post("/favorites", json={"movie_id": 5}, headers=auth)
    client.post("/watched", json={"movie_id": 6}, headers=auth)
    favorites = [f["movie_id"] for f in client.get("/favorites", headers=auth).json()]
    watched = [w["movie_id"] for w in client.get("/watched", headers=auth).json()]
    assert 5 in favorites and 6 not in favorites
    assert 6 in watched and 5 not in watched
