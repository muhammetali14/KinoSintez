"""ORM-модели таблиц базы данных."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

#: Допустимые типы контента в каталоге.
CONTENT_TYPES: tuple[str, ...] = (
    "Фильм",
    "Сериал",
    "Мультфильм",
    "Мультсериал",
    "Аниме",
    "Аниме-сериал",
)

_types_sql = ", ".join(f"'{t}'" for t in CONTENT_TYPES)


class Movie(Base):
    """Запись каталога: фильм, сериал, мультфильм или аниме."""

    __tablename__ = "movies"
    __table_args__ = (
        CheckConstraint("release_year BETWEEN 1888 AND 2100", name="ck_movies_year"),
        CheckConstraint("rating IS NULL OR rating BETWEEN 0 AND 10", name="ck_movies_rating"),
        CheckConstraint(
            "imdb_rating IS NULL OR imdb_rating BETWEEN 0 AND 10",
            name="ck_movies_imdb_rating",
        ),
        CheckConstraint(
            "duration_minutes IS NULL OR duration_minutes > 0",
            name="ck_movies_duration",
        ),
        CheckConstraint(f"type IN ({_types_sql})", name="ck_movies_type"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    release_year: Mapped[int] = mapped_column(nullable=False, index=True)
    rating: Mapped[Decimal | None] = mapped_column(Numeric(3, 1))
    imdb_rating: Mapped[Decimal | None] = mapped_column(Numeric(3, 1))
    poster_url: Mapped[str | None] = mapped_column(String(500))
    # Для сериалов — средняя длительность одной серии.
    duration_minutes: Mapped[int | None]
    genre: Mapped[str | None] = mapped_column(String(100))
    actors: Mapped[str | None] = mapped_column(String(255))
    type: Mapped[str] = mapped_column(
        String(50), nullable=False, default="Фильм", server_default="Фильм", index=True
    )

    favorites: Mapped[list["Favorite"]] = relationship(
        back_populates="movie", cascade="all, delete-orphan", passive_deletes=True
    )


class User(Base):
    """Зарегистрированный пользователь."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    email: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    favorites: Mapped[list["Favorite"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class Favorite(Base):
    """Фильм в избранном пользователя (связь M:N между users и movies)."""

    __tablename__ = "favorites"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    movie_id: Mapped[int] = mapped_column(
        ForeignKey("movies.id", ondelete="CASCADE"), primary_key=True
    )
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped[User] = relationship(back_populates="favorites")
    movie: Mapped[Movie] = relationship(back_populates="favorites", lazy="joined")
