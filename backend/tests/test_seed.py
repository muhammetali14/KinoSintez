"""Загрузка каталога: новые фильмы из JSON добавляются в уже заполненную базу."""

import json

import pytest

from app.database import SessionLocal
from app.models import Movie
from app.seed import seed_movies


@pytest.fixture
def db_session(client):  # client: таблицы созданы и каталог загружен
    with SessionLocal() as session:
        yield session


def test_seed_adds_only_missing_movies(db_session, tmp_path):
    before = db_session.query(Movie).count()
    existing = db_session.query(Movie).first()
    new_id = db_session.query(Movie.id).order_by(Movie.id.desc()).first()[0] + 1

    data = [
        {"id": existing.id, "title": "Изменённое название"},  # уже есть — не трогаем
        {
            "id": new_id,
            "title": "Новый фильм",
            "description": "Описание",
            "release_year": 2024,
            "type": "Фильм",
        },
    ]
    path = tmp_path / "movies.json"
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    assert seed_movies(db_session, path) == 1
    assert db_session.query(Movie).count() == before + 1
    db_session.refresh(existing)
    assert existing.title != "Изменённое название"
    assert db_session.get(Movie, new_id).title == "Новый фильм"

    assert seed_movies(db_session, path) == 0  # повторный запуск ничего не добавляет

    db_session.delete(db_session.get(Movie, new_id))  # не влияем на остальные тесты
    db_session.commit()
