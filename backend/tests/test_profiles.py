"""Профили и приватность: скрытое сервер не отдаёт чужим пользователям."""

import pytest


@pytest.fixture(scope="module")
def guest_auth(client):
    client.post(
        "/register",
        json={"username": "guest", "email": "guest@example.com", "password": "secret123"},
    )
    token = client.post("/login", data={"username": "guest", "password": "secret123"}).json()
    return {"Authorization": f"Bearer {token['access_token']}"}


def test_profile_requires_token(client):
    assert client.get("/users/tester").status_code == 401


def test_defaults_hide_lists(client, auth, guest_auth):
    client.post("/favorites", json={"movie_id": 8}, headers=auth)
    me = client.get("/me", headers=auth).json()
    assert me["is_public"] is True and me["show_favorites"] is False

    seen_by_guest = client.get("/users/tester", headers=guest_auth).json()
    assert seen_by_guest["is_owner"] is False
    assert seen_by_guest["reviews"] is not None  # отзывы видны в открытом профиле
    assert seen_by_guest["favorites"] is None
    assert seen_by_guest["watched"] is None

    seen_by_owner = client.get("/users/tester", headers=auth).json()
    assert seen_by_owner["is_owner"] is True
    assert any(m["id"] == 8 for m in seen_by_owner["favorites"])


def test_privacy_settings(client, auth, guest_auth):
    response = client.patch("/me/privacy", json={"show_favorites": True}, headers=auth)
    assert response.status_code == 200
    assert response.json()["show_favorites"] is True
    assert client.get("/users/tester", headers=guest_auth).json()["favorites"] is not None

    client.patch("/me/privacy", json={"is_public": False}, headers=auth)
    closed = client.get("/users/tester", headers=guest_auth).json()
    assert closed["is_public"] is False
    assert closed["reviews"] is None and closed["favorites"] is None

    client.patch("/me/privacy", json={"is_public": True, "show_favorites": False}, headers=auth)


def test_unknown_user(client, auth):
    assert client.get("/users/nobody_here", headers=auth).status_code == 404
