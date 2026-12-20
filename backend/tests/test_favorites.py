def test_requires_token(client):
    assert client.get("/favorites").status_code == 401
    assert client.post("/favorites", json={"movie_id": 1}).status_code == 401


def test_add_list_remove(client, auth):
    created = client.post("/favorites", json={"movie_id": 2}, headers=auth)
    assert created.status_code == 201
    assert created.json()["movie"]["title"] == "Начало"

    again = client.post("/favorites", json={"movie_id": 2}, headers=auth)
    assert again.status_code == 200  # дубль не создаётся

    ids = [f["movie_id"] for f in client.get("/favorites", headers=auth).json()]
    assert ids.count(2) == 1

    assert client.delete("/favorites/2", headers=auth).status_code == 204
    assert client.delete("/favorites/2", headers=auth).status_code == 404
    assert client.get("/favorites", headers=auth).json() == []


def test_add_unknown_movie(client, auth):
    response = client.post("/favorites", json={"movie_id": 9999}, headers=auth)
    assert response.status_code == 404


def test_user_id_in_body_is_ignored(client, auth):
    response = client.post("/favorites", json={"movie_id": 3, "user_id": 999}, headers=auth)
    me = client.get("/me", headers=auth).json()
    assert response.json()["user_id"] == me["id"]
