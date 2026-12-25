"""Первичное наполнение базы: каталог из JSON и демо-аккаунт."""

import json
import logging
from pathlib import Path

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.config import settings
from app.crud import UserCRUD
from app.images import import_media_files
from app.models import CONTENT_TYPES_SQL, Movie

logger = logging.getLogger(__name__)


def seed_movies(db: Session, path: str | Path = settings.seed_file) -> int:
    """Добавляет из JSON фильмы, которых ещё нет в базе (сверка по id).

    Так новые записи в ``movies.json`` попадают в уже работающую базу без её пересоздания,
    а существующие фильмы, избранное и пользователи не трогаются. Возвращает число добавленных.
    """
    items = json.loads(Path(path).read_text(encoding="utf-8"))
    existing = set(db.scalars(select(Movie.id)))
    new_items = [item for item in items if item["id"] not in existing]
    if not new_items:
        return 0

    db.add_all(Movie(**item) for item in new_items)
    db.commit()

    # Записи вставлены с явными id — сдвигаем счётчик, чтобы новые id не конфликтовали.
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        db.execute(
            text(
                "SELECT setval(pg_get_serial_sequence('movies', 'id'), "
                "(SELECT MAX(id) FROM movies))"
            )
        )
        db.commit()

    logger.info("В каталог добавлено записей: %s", len(new_items))
    return len(new_items)


def seed_demo_user(db: Session) -> None:
    """Создаёт демо-аккаунт, если он включён в настройках и ещё не существует."""
    if not settings.demo_enabled:
        return
    users = UserCRUD(db)
    if users.get_by_username(settings.demo_username) is None:
        users.create(settings.demo_username, settings.demo_email, settings.demo_password)
        logger.info("Создан демо-аккаунт %s", settings.demo_username)


# Колонки, добавленные после первой версии. create_all() создаёт только новые таблицы,
# а в уже существующую таблицу users колонки нужно добавить отдельно.
_NEW_COLUMNS = (
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT true",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS show_favorites BOOLEAN NOT NULL DEFAULT false",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS show_watched BOOLEAN NOT NULL DEFAULT false",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name VARCHAR(50)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS tagline VARCHAR(60)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS bio VARCHAR(200)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS accent_color VARCHAR(7)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS favorite_genres VARCHAR(200)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(255)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS cover_url VARCHAR(255)",
    # Каталог из TMDB
    "ALTER TABLE movies ADD COLUMN IF NOT EXISTS tmdb_id INTEGER",
    "ALTER TABLE movies ADD COLUMN IF NOT EXISTS media_type VARCHAR(10)",
    "ALTER TABLE movies ADD COLUMN IF NOT EXISTS tmdb_rating NUMERIC(3, 1)",
    "ALTER TABLE movies ADD COLUMN IF NOT EXISTS tmdb_votes INTEGER",
    "ALTER TABLE movies ADD COLUMN IF NOT EXISTS imdb_id VARCHAR(20)",
    "CREATE UNIQUE INDEX IF NOT EXISTS uq_movies_tmdb ON movies (tmdb_id, media_type)",
    # Появились типы «Документальный» и «Короткометражка» — обновляем проверку
    "ALTER TABLE movies DROP CONSTRAINT IF EXISTS ck_movies_type",
    f"ALTER TABLE movies ADD CONSTRAINT ck_movies_type CHECK (type IN ({CONTENT_TYPES_SQL}))",
)


def upgrade_schema(db: Session) -> None:
    """Добавляет новые колонки в базу, созданную старой версией приложения."""
    for statement in _NEW_COLUMNS:
        db.execute(text(statement))
    db.commit()


def seed_database(db: Session) -> None:
    upgrade_schema(db)
    import_media_files(db)
    seed_movies(db)
    seed_demo_user(db)
