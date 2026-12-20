"""Классы доступа к данным (CRUD).

Каждый класс отвечает за одну сущность и получает сессию БД в конструкторе,
поэтому маршруты не работают с SQLAlchemy напрямую.
"""

from dataclasses import dataclass

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Favorite, Movie, User
from app.security import hash_password


@dataclass(frozen=True)
class MovieFilters:
    """Параметры поиска и фильтрации каталога."""

    search: str | None = None
    genre: str | None = None
    year: int | None = None
    type: str | None = None


class BaseCRUD:
    def __init__(self, db: Session) -> None:
        self.db = db


class MovieCRUD(BaseCRUD):
    """Чтение каталога."""

    def get(self, movie_id: int) -> Movie | None:
        return self.db.get(Movie, movie_id)

    def list(self, filters: MovieFilters, skip: int = 0, limit: int = 100) -> list[Movie]:
        query = select(Movie)

        if filters.search:
            pattern = f"%{filters.search.strip()}%"
            query = query.where(
                or_(
                    Movie.title.ilike(pattern),
                    Movie.actors.ilike(pattern),
                    Movie.genre.ilike(pattern),
                )
            )
        if filters.genre:
            query = query.where(Movie.genre.ilike(f"%{filters.genre}%"))
        if filters.year:
            query = query.where(Movie.release_year == filters.year)
        if filters.type:
            query = query.where(Movie.type.ilike(filters.type))

        query = query.order_by(Movie.id).offset(skip).limit(limit)
        return list(self.db.scalars(query))


class UserCRUD(BaseCRUD):
    """Пользователи."""

    def get_by_username(self, username: str) -> User | None:
        return self.db.scalar(select(User).where(User.username == username))

    def get_by_email(self, email: str) -> User | None:
        return self.db.scalar(select(User).where(User.email == email.lower()))

    def create(self, username: str, email: str, password: str) -> User:
        """Создаёт пользователя. При конфликте уникальности бросает ``IntegrityError``."""
        user = User(username=username, email=email.lower(), password_hash=hash_password(password))
        self.db.add(user)
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            raise
        self.db.refresh(user)
        return user


class FavoriteCRUD(BaseCRUD):
    """Избранное пользователя."""

    def get(self, user_id: int, movie_id: int) -> Favorite | None:
        return self.db.get(Favorite, {"user_id": user_id, "movie_id": movie_id})

    def list(self, user_id: int) -> list[Favorite]:
        query = (
            select(Favorite).where(Favorite.user_id == user_id).order_by(Favorite.added_at.desc())
        )
        return list(self.db.scalars(query).unique())

    def add(self, user_id: int, movie_id: int) -> tuple[Favorite, bool]:
        """Добавляет фильм в избранное.

        Возвращает запись и признак того, была ли она создана сейчас
        (повторное добавление не создаёт дубль).
        """
        existing = self.get(user_id, movie_id)
        if existing is not None:
            return existing, False

        favorite = Favorite(user_id=user_id, movie_id=movie_id)
        self.db.add(favorite)
        self.db.commit()
        self.db.refresh(favorite)
        return favorite, True

    def remove(self, user_id: int, movie_id: int) -> bool:
        """Удаляет фильм из избранного. Возвращает ``False``, если записи не было."""
        favorite = self.get(user_id, movie_id)
        if favorite is None:
            return False
        self.db.delete(favorite)
        self.db.commit()
        return True
