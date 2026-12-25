"""ORM-модели таблиц базы данных."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    LargeBinary,
    Numeric,
    String,
    Text,
    UniqueConstraint,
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
    "Документальный",
    "Короткометражка",
)

CONTENT_TYPES_SQL = ", ".join(f"'{t}'" for t in CONTENT_TYPES)

#: Жанры, которые пользователь может отметить как любимые в профиле.
GENRES: tuple[str, ...] = (
    "Фантастика",
    "Драма",
    "Боевик",
    "Триллер",
    "Криминал",
    "Комедия",
    "Приключения",
    "Фэнтези",
    "Детектив",
    "Мелодрама",
    "Ужасы",
    "Мультфильмы",
    "Аниме",
)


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
        CheckConstraint(f"type IN ({CONTENT_TYPES_SQL})", name="ck_movies_type"),
        # Один фильм или сериал TMDB — одна запись в нашей базе.
        Index("uq_movies_tmdb", "tmdb_id", "media_type", unique=True),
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
    # Связь с TMDB: id и раздел ("movie" или "tv"). У записей из movies.json, ещё не
    # найденных в TMDB, — пусто. Рейтинг TMDB и id на IMDb приходят оттуда же.
    tmdb_id: Mapped[int | None]
    media_type: Mapped[str | None] = mapped_column(String(10))
    tmdb_rating: Mapped[Decimal | None] = mapped_column(Numeric(3, 1))
    tmdb_votes: Mapped[int | None]
    imdb_id: Mapped[str | None] = mapped_column(String(20))

    favorites: Mapped[list["Favorite"]] = relationship(
        back_populates="movie", cascade="all, delete-orphan", passive_deletes=True
    )
    watched: Mapped[list["Watched"]] = relationship(
        back_populates="movie", cascade="all, delete-orphan", passive_deletes=True
    )
    reviews: Mapped[list["Review"]] = relationship(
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
    # Настройки приватности: что другие пользователи видят в профиле.
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")
    show_favorites: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    show_watched: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    # Оформление профиля. Логин (username) не меняется, меняется имя на сайте.
    display_name: Mapped[str | None] = mapped_column(String(50))
    tagline: Mapped[str | None] = mapped_column(String(60))
    bio: Mapped[str | None] = mapped_column(String(200))
    accent_color: Mapped[str | None] = mapped_column(String(7))
    favorite_genres: Mapped[str | None] = mapped_column(String(200))  # через запятую
    avatar_url: Mapped[str | None] = mapped_column(String(255))
    cover_url: Mapped[str | None] = mapped_column(String(255))

    favorites: Mapped[list["Favorite"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    watched: Mapped[list["Watched"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    reviews: Mapped[list["Review"]] = relationship(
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


class Watched(Base):
    """Просмотренный фильм пользователя (вторая связь M:N между users и movies)."""

    __tablename__ = "watched"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    movie_id: Mapped[int] = mapped_column(
        ForeignKey("movies.id", ondelete="CASCADE"), primary_key=True
    )
    watched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped[User] = relationship(back_populates="watched")
    movie: Mapped[Movie] = relationship(back_populates="watched", lazy="joined")


class Review(Base):
    """Публичный отзыв: оценка 1–10 и необязательный комментарий.

    Один пользователь — один отзыв на фильм; передумал — изменяет свой отзыв.
    """

    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("user_id", "movie_id", name="uq_reviews_user_movie"),
        CheckConstraint("rating BETWEEN 1 AND 10", name="ck_reviews_rating"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    movie_id: Mapped[int] = mapped_column(
        ForeignKey("movies.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rating: Mapped[int] = mapped_column(nullable=False)
    text: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(back_populates="reviews", lazy="joined")
    movie: Mapped[Movie] = relationship(back_populates="reviews", lazy="joined")


class StoredImage(Base):
    """Фото профиля или обложка, сохранённые прямо в базе.

    На бесплатном хостинге диск сервера временный: файлы стираются при перезапуске.
    База постоянная, поэтому картинки пользователей лежат здесь, а не в папке media.
    """

    __tablename__ = "images"

    # Случайный ключ вместо номера: по адресу нельзя перебрать чужие картинки.
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(10), nullable=False)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
