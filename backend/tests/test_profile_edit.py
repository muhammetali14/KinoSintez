"""Оформление профиля: имя, подпись, цвет, жанры, фото и обложка."""

from io import BytesIO
from pathlib import Path

from PIL import Image


def picture(size=(800, 600), fmt="PNG") -> bytes:
    buffer = BytesIO()
    Image.new("RGB", size, (200, 30, 40)).save(buffer, fmt)
    return buffer.getvalue()


def test_update_profile(client, auth):
    response = client.patch(
        "/me/profile",
        json={
            "display_name": "  Тестер  ",
            "tagline": "b-boy",
            "bio": "Люблю кино",
            "accent_color": "#18E0FF",
            "favorite_genres": ["Фантастика", "Боевик", "Фантастика"],
        },
        headers=auth,
    )
    assert response.status_code == 200
    me = response.json()
    assert me["display_name"] == "Тестер"
    assert me["accent_color"] == "#18e0ff"
    assert me["favorite_genres"] == ["Фантастика", "Боевик"]
    assert me["username"] == "tester"  # логин не меняется

    profile = client.get("/users/tester", headers=auth).json()
    assert profile["display_name"] == "Тестер" and profile["bio"] == "Люблю кино"


def test_profile_validation(client, auth):
    assert (
        client.patch("/me/profile", json={"accent_color": "red"}, headers=auth).status_code == 422
    )
    assert (
        client.patch(
            "/me/profile", json={"favorite_genres": ["Неизвестный"]}, headers=auth
        ).status_code
        == 422
    )
    too_many = ["Фантастика", "Драма", "Боевик", "Триллер", "Криминал", "Комедия"]
    assert (
        client.patch("/me/profile", json={"favorite_genres": too_many}, headers=auth).status_code
        == 422
    )
    assert client.patch("/me/profile", json={"bio": "x" * 201}, headers=auth).status_code == 422
    bad = client.patch("/me/profile", json={"bio": "сука"}, headers=auth)
    assert bad.status_code == 422 and "недопустимые" in bad.json()["detail"]


def test_upload_and_remove_avatar(client, auth):
    files = {"file": ("me.png", picture(), "image/png")}
    response = client.post("/me/avatar", files=files, headers=auth)
    assert response.status_code == 200
    url = response.json()["avatar_url"]
    assert url.startswith("/images/") and url.endswith(".jpg")  # картинка в базе

    saved = client.get(url)
    assert saved.status_code == 200 and saved.headers["content-type"] == "image/jpeg"
    assert "immutable" in saved.headers["cache-control"]
    assert Image.open(BytesIO(saved.content)).size == (400, 400)  # обрезано до квадрата

    # Новое фото — новый адрес, старое удаляется из базы
    newer = client.post("/me/avatar", files=files, headers=auth).json()["avatar_url"]
    assert newer != url and client.get(url).status_code == 404

    assert client.delete("/me/avatar", headers=auth).json()["avatar_url"] is None
    assert client.get(newer).status_code == 404
    assert client.get("/images/../etc.jpg").status_code == 404
    assert client.get("/images/" + "0" * 32 + ".jpg").status_code == 404


def test_upload_cover_size(client, auth):
    files = {"file": ("cover.jpg", picture((3000, 1000), "JPEG"), "image/jpeg")}
    url = client.post("/me/cover", files=files, headers=auth).json()["cover_url"]
    assert Image.open(BytesIO(client.get(url).content)).size == (1600, 500)


def test_old_media_files_move_to_db(client):
    """Фото, загруженное старой версией (файлом в media), при запуске переезжает в базу."""
    from app.config import settings
    from app.database import SessionLocal
    from app.images import import_media_files
    from app.models import User

    folder = Path(settings.media_dir) / "avatars"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "old.jpg").write_bytes(picture(fmt="JPEG"))
    with SessionLocal() as db:
        user = User(username="olduser", email="old@example.com", password_hash="x")
        user.avatar_url = "avatars/old.jpg"
        user.cover_url = "covers/missing.jpg"  # файла нет — адрес не трогаем
        db.add(user)
        db.commit()
        import_media_files(db)
        db.refresh(user)
        url, cover = user.avatar_url, user.cover_url
    assert url.startswith("/images/") and cover == "covers/missing.jpg"
    assert client.get(url).status_code == 200


def test_upload_rejects_bad_files(client, auth):
    text = {"file": ("note.png", b"not an image", "image/png")}
    assert client.post("/me/avatar", files=text, headers=auth).status_code == 422
    gif = {"file": ("a.gif", picture(fmt="GIF"), "image/gif")}
    assert client.post("/me/avatar", files=gif, headers=auth).status_code == 422
    huge = {"file": ("big.png", b"0" * (5 * 1024 * 1024 + 10), "image/png")}
    assert client.post("/me/avatar", files=huge, headers=auth).status_code == 413
    assert client.post("/me/banner", files=text, headers=auth).status_code in (404, 405, 422)
    assert (
        client.post("/me/avatar", files={"file": ("a.png", picture(), "image/png")}).status_code
        == 401
    )
