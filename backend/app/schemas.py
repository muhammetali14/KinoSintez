"""Pydantic-схемы: что API принимает и что возвращает."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ORMModel(BaseModel):
    """Базовая схема, которую можно собрать из ORM-объекта."""

    model_config = ConfigDict(from_attributes=True)


# --- Фильмы ---------------------------------------------------------------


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


# --- Пользователи и авторизация ------------------------------------------


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    email: EmailStr
    # bcrypt учитывает только первые 72 байта пароля.
    password: str = Field(min_length=8, max_length=72)


class UserResponse(ORMModel):
    id: int
    username: str
    email: str
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


# --- Избранное -----------------------------------------------------------


class FavoriteCreate(BaseModel):
    movie_id: int = Field(gt=0)


class FavoriteResponse(ORMModel):
    user_id: int
    movie_id: int
    added_at: datetime
    movie: MovieResponse


# --- Служебные -----------------------------------------------------------


class Message(BaseModel):
    message: str


class HealthResponse(BaseModel):
    status: str
