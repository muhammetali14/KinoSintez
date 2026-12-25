"""Pydantic-схемы: что API принимает и что возвращает."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class ORMModel(BaseModel):
    """Базовая схема, которую можно собрать из ORM-объекта."""

    model_config = ConfigDict(from_attributes=True)


# --- Фильмы ---------------------------------------------------------------


class Fact(BaseModel):
    """Строка блока фактов в окне фильма: «Режиссёр — Кристофер Нолан»."""

    label: str
    value: str


class MovieResponse(ORMModel):
    id: int
    title: str
    description: str
    release_year: int
    rating: float | None = None
    imdb_rating: float | None = None
    poster_url: str | None = None
    duration_minutes: int | None = None
    genre: str | None = None
    actors: str | None = None
    type: str
    # Оценка пользователей КиноСинтеза: средняя по отзывам и их число.
    site_rating: float | None = None
    site_votes: int = 0
    # Данные TMDB (если фильм найден там)
    tmdb_id: int | None = None
    media_type: str | None = None
    tmdb_rating: float | None = None
    tmdb_votes: int | None = None
    imdb_id: str | None = None
    # Факты для окна фильма: только в ответе GET /movies/{id}
    facts: list[Fact] = []


class CatalogSource(BaseModel):
    """Откуда берётся каталог: ``tmdb`` или ``local`` (data/movies.json)."""

    source: str


# --- Пользователи и авторизация ------------------------------------------


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    email: EmailStr
    # bcrypt учитывает только первые 72 байта пароля.
    password: str = Field(min_length=8, max_length=72)


class PrivacySettings(BaseModel):
    is_public: bool
    show_favorites: bool
    show_watched: bool


class PrivacyUpdate(BaseModel):
    """Частичное изменение: передаются только те настройки, которые меняются."""

    is_public: bool | None = None
    show_favorites: bool | None = None
    show_watched: bool | None = None


def split_genres(value: object) -> list[str]:
    """В базе жанры хранятся строкой через запятую, в API — списком."""
    if isinstance(value, str):
        return [genre for genre in value.split(",") if genre]
    return list(value or [])


class ProfileLook(ORMModel):
    """Публичное оформление профиля."""

    display_name: str | None = None
    tagline: str | None = None
    bio: str | None = None
    accent_color: str | None = None
    favorite_genres: list[str] = []
    avatar_url: str | None = None
    cover_url: str | None = None

    _genres = field_validator("favorite_genres", mode="before")(split_genres)


class ProfileUpdate(BaseModel):
    """Частичное изменение оформления: передаются только меняющиеся поля."""

    display_name: str | None = Field(default=None, max_length=50)
    tagline: str | None = Field(default=None, max_length=60)
    bio: str | None = Field(default=None, max_length=200)
    accent_color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    favorite_genres: list[str] | None = Field(default=None, max_length=5)


class UserResponse(ProfileLook):
    id: int
    username: str
    email: str
    created_at: datetime
    is_public: bool
    show_favorites: bool
    show_watched: bool


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


# --- Избранное и просмотренные -----------------------------------------------------------


class FavoriteCreate(BaseModel):
    movie_id: int = Field(gt=0)


class FavoriteResponse(ORMModel):
    user_id: int
    movie_id: int
    added_at: datetime
    movie: MovieResponse


class WatchedCreate(BaseModel):
    movie_id: int = Field(gt=0)


class WatchedResponse(ORMModel):
    user_id: int
    movie_id: int
    watched_at: datetime
    movie: MovieResponse


# --- Отзывы и профиль ---------------------------------------------------


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=10)
    text: str | None = Field(default=None, max_length=1000)


class ReviewUpdate(BaseModel):
    """Частичное изменение отзыва: можно поменять оценку, текст или оба поля."""

    rating: int | None = Field(default=None, ge=1, le=10)
    text: str | None = Field(default=None, max_length=1000)


class ReviewAuthor(ORMModel):
    username: str
    display_name: str | None = None
    avatar_url: str | None = None
    accent_color: str | None = None
    is_public: bool


class ReviewMovie(ORMModel):
    id: int
    title: str
    release_year: int
    poster_url: str | None = None


class ReviewResponse(ORMModel):
    id: int
    movie_id: int
    rating: int
    text: str | None = None
    created_at: datetime
    updated_at: datetime | None = None
    author: ReviewAuthor = Field(validation_alias="user")
    movie: ReviewMovie


class UserProfile(ProfileLook):
    """Публичная страница пользователя. Скрытые разделы приходят как null."""

    username: str
    created_at: datetime
    is_public: bool
    is_owner: bool
    reviews_count: int
    average_rating: float | None = None
    reviews: list[ReviewResponse] | None = None
    favorites: list[MovieResponse] | None = None
    watched: list[MovieResponse] | None = None


# --- Служебные -----------------------------------------------------------


class Message(BaseModel):
    message: str


class HealthResponse(BaseModel):
    status: str
