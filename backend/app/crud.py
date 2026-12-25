"""Классы доступа к данным (CRUD).

Каждый класс отвечает за одну сущность и получает сессию БД в конструкторе,
поэтому маршруты не работают с SQLAlchemy напрямую.
"""

from dataclasses import dataclass

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Favorite, Movie, Review, User, Watched
from app.security import hash_password


@dataclass(frozen=True)
class MovieFilters:
    """Параметры поиска и фильтрации каталога."""

    search: str | None = None
    genre: str | None = None
    year: int | None = None
    type: str | None = None
    sort: str = "popular"  # popular — порядок каталога, rating — по рейтингу, new — новые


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

        if filters.sort == "rating":
            rating = func.coalesce(Movie.tmdb_rating, Movie.rating)
            query = query.order_by(rating.desc().nulls_last(), Movie.id)
        elif filters.sort == "new":
            query = query.order_by(Movie.release_year.desc(), Movie.id)
        else:
            query = query.order_by(Movie.id)
        query = query.offset(skip).limit(limit)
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


class UserListCRUD(BaseCRUD):
    """Общая логика личных списков пользователя (избранное, просмотренные).

    Наследник задаёт модель связи «пользователь — фильм» и поле с датой добавления.
    """

    model: type[Favorite] | type[Watched]
    date_field: str

    def get(self, user_id: int, movie_id: int):
        return self.db.get(self.model, {"user_id": user_id, "movie_id": movie_id})

    def list(self, user_id: int) -> list:
        query = (
            select(self.model)
            .where(self.model.user_id == user_id)
            .order_by(getattr(self.model, self.date_field).desc())
        )
        return list(self.db.scalars(query).unique())

    def add(self, user_id: int, movie_id: int) -> tuple[Favorite | Watched, bool]:
        """Добавляет фильм в список.

        Возвращает запись и признак того, была ли она создана сейчас
        (повторное добавление не создаёт дубль).
        """
        existing = self.get(user_id, movie_id)
        if existing is not None:
            return existing, False

        item = self.model(user_id=user_id, movie_id=movie_id)
        self.db.add(item)
        self.db.commit()
        self.db.refresh(item)
        return item, True

    def remove(self, user_id: int, movie_id: int) -> bool:
        """Удаляет фильм из списка. Возвращает ``False``, если записи не было."""
        item = self.get(user_id, movie_id)
        if item is None:
            return False
        self.db.delete(item)
        self.db.commit()
        return True


class FavoriteCRUD(UserListCRUD):
    """Избранное пользователя."""

    model = Favorite
    date_field = "added_at"


class WatchedCRUD(UserListCRUD):
    """Просмотренные фильмы пользователя."""

    model = Watched
    date_field = "watched_at"


class ReviewCRUD(BaseCRUD):
    """Публичные отзывы: один отзыв пользователя на фильм."""

    def get(self, review_id: int) -> Review | None:
        return self.db.get(Review, review_id)

    def get_by_user_movie(self, user_id: int, movie_id: int) -> Review | None:
        query = select(Review).where(Review.user_id == user_id, Review.movie_id == movie_id)
        return self.db.scalars(query).first()

    def list_for_movie(self, movie_id: int) -> list[Review]:
        query = select(Review).where(Review.movie_id == movie_id).order_by(Review.created_at.desc())
        return list(self.db.scalars(query).unique())

    def list_for_user(self, user_id: int) -> list[Review]:
        query = select(Review).where(Review.user_id == user_id).order_by(Review.created_at.desc())
        return list(self.db.scalars(query).unique())

    def create(self, user_id: int, movie_id: int, rating: int, text: str | None) -> Review:
        review = Review(user_id=user_id, movie_id=movie_id, rating=rating, text=text)
        self.db.add(review)
        self.db.commit()
        self.db.refresh(review)
        return review

    def update(self, review: Review, changes: dict) -> Review:
        for field, value in changes.items():
            setattr(review, field, value)
        review.updated_at = func.now()
        self.db.commit()
        self.db.refresh(review)
        return review

    def delete(self, review: Review) -> None:
        self.db.delete(review)
        self.db.commit()

    def summary(self, movie_ids: list[int]) -> dict[int, tuple[float, int]]:
        """Средняя оценка и число отзывов для каждого фильма из списка."""
        if not movie_ids:
            return {}
        query = (
            select(Review.movie_id, func.avg(Review.rating), func.count(Review.id))
            .where(Review.movie_id.in_(movie_ids))
            .group_by(Review.movie_id)
        )
        return {
            movie_id: (round(float(avg), 1), count)
            for movie_id, avg, count in self.db.execute(query)
        }
