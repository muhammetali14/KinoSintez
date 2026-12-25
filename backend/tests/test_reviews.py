"""Отзывы: CRUD, права автора, фильтр мата и оценка КиноСинтеза."""

import pytest

MOVIE_ID = 2  # «Начало»


@pytest.fixture(scope="module")
def other_auth(client):
    client.post(
        "/register",
        json={"username": "critic", "email": "critic@example.com", "password": "secret123"},
    )
    token = client.post("/login", data={"username": "critic", "password": "secret123"}).json()
    return {"Authorization": f"Bearer {token['access_token']}"}


def test_create_requires_token(client):
    assert client.post(f"/movies/{MOVIE_ID}/reviews", json={"rating": 8}).status_code == 401


def test_full_crud_and_rating(client, auth, other_auth):
    created = client.post(
        f"/movies/{MOVIE_ID}/reviews", json={"rating": 8, "text": "  Сильный фильм  "}, headers=auth
    )
    assert created.status_code == 201
    review = created.json()
    assert review["text"] == "Сильный фильм"
    assert review["author"]["username"] == "tester"

    # второй отзыв на тот же фильм нельзя — только изменить первый
    again = client.post(f"/movies/{MOVIE_ID}/reviews", json={"rating": 3}, headers=auth)
    assert again.status_code == 409

    client.post(f"/movies/{MOVIE_ID}/reviews", json={"rating": 10}, headers=other_auth)
    movie = client.get(f"/movies/{MOVIE_ID}").json()
    assert movie["site_votes"] == 2
    assert movie["site_rating"] == 9.0

    listed = client.get(f"/movies/{MOVIE_ID}/reviews").json()
    assert {r["author"]["username"] for r in listed} == {"tester", "critic"}

    updated = client.patch(f"/reviews/{review['id']}", json={"rating": 6}, headers=auth)
    assert updated.status_code == 200
    assert updated.json()["rating"] == 6
    assert updated.json()["text"] == "Сильный фильм"  # текст не трогали
    assert updated.json()["updated_at"] is not None

    assert client.delete(f"/reviews/{review['id']}", headers=auth).status_code == 204
    assert client.get(f"/movies/{MOVIE_ID}").json()["site_votes"] == 1


def test_only_author_can_change(client, auth, other_auth):
    review = client.post("/movies/3/reviews", json={"rating": 9}, headers=auth).json()
    assert (
        client.patch(f"/reviews/{review['id']}", json={"rating": 1}, headers=other_auth).status_code
        == 403
    )
    assert client.delete(f"/reviews/{review['id']}", headers=other_auth).status_code == 403
    assert client.delete("/reviews/999999", headers=auth).status_code == 404


def test_rating_bounds(client, auth):
    assert client.post("/movies/4/reviews", json={"rating": 11}, headers=auth).status_code == 422
    assert client.post("/movies/4/reviews", json={"rating": 0}, headers=auth).status_code == 422
    assert (
        client.post("/movies/999999/reviews", json={"rating": 5}, headers=auth).status_code == 404
    )


def test_profanity_is_rejected(client, auth):
    bad = client.post("/movies/5/reviews", json={"rating": 2, "text": "Полная хуйня"}, headers=auth)
    assert bad.status_code == 422
    assert "недопустимые слова" in bad.json()["detail"]

    # критика и слова, похожие на мат, разрешены
    ok = client.post(
        "/movies/5/reviews",
        json={"rating": 2, "text": "Скучно, колебался до конца — худший фильм года"},
        headers=auth,
    )
    assert ok.status_code == 201
    review_id = ok.json()["id"]
    assert (
        client.patch(f"/reviews/{review_id}", json={"text": "бля"}, headers=auth).status_code == 422
    )
