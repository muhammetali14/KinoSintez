"""Каталог: список с поиском и фильтрами, карточка фильма."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from app.crud import MovieFilters, ReviewCRUD
from app.dependencies import Movies, Reviews
from app.models import CONTENT_TYPES, Movie
from app.schemas import MovieResponse

router = APIRouter(prefix="/movies", tags=["Movies"])


def with_site_rating(items: list[Movie], reviews: ReviewCRUD) -> list[MovieResponse]:
    """Добавляет к фильмам оценку пользователей КиноСинтеза (один запрос на весь список)."""
    summary = reviews.summary([movie.id for movie in items])
    result = []
    for movie in items:
        data = MovieResponse.model_validate(movie)
        if movie.id in summary:
            data.site_rating, data.site_votes = summary[movie.id]
        result.append(data)
    return result


@router.get("", response_model=list[MovieResponse])
def list_movies(
    movies: Movies,
    reviews: Reviews,
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
    search: Annotated[str | None, Query(max_length=100)] = None,
    genre: Annotated[str | None, Query(max_length=100)] = None,
    year: Annotated[int | None, Query(ge=1888, le=2100)] = None,
    type: Annotated[str | None, Query(max_length=50)] = None,  # noqa: A002 — имя параметра API
) -> list[MovieResponse]:
    filters = MovieFilters(search=search, genre=genre, year=year, type=type)
    return with_site_rating(movies.list(filters, skip, limit), reviews)


@router.get("/types", response_model=list[str])
def list_types() -> list[str]:
    """Список допустимых типов контента (для кнопок-фильтров на сайте)."""
    return list(CONTENT_TYPES)


@router.get("/{movie_id}", response_model=MovieResponse)
def get_movie(movie_id: int, movies: Movies, reviews: Reviews) -> MovieResponse:
    movie = movies.get(movie_id)
    if movie is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильм не найден")
    return with_site_rating([movie], reviews)[0]
