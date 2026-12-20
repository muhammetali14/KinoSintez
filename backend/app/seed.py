"""Первичное наполнение базы: каталог из JSON и демо-аккаунт."""

import json
import logging
from pathlib import Path

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.config import settings
from app.crud import UserCRUD
from app.models import Movie

logger = logging.getLogger(__name__)


def seed_movies(db: Session, path: str | Path = settings.seed_file) -> int:
    """Загружает каталог из JSON, если таблица movies пуста. Возвращает число записей."""
    if db.scalar(select(Movie.id).limit(1)) is not None:
        return 0

    items = json.loads(Path(path).read_text(encoding="utf-8"))
    db.add_all(Movie(**item) for item in items)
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

    logger.info("Каталог загружен: %s записей", len(items))
    return len(items)


def seed_demo_user(db: Session) -> None:
    """Создаёт демо-аккаунт, если он включён в настройках и ещё не существует."""
    if not settings.demo_enabled:
        return
    users = UserCRUD(db)
    if users.get_by_username(settings.demo_username) is None:
        users.create(settings.demo_username, settings.demo_email, settings.demo_password)
        logger.info("Создан демо-аккаунт %s", settings.demo_username)


def seed_database(db: Session) -> None:
    seed_movies(db)
    seed_demo_user(db)
