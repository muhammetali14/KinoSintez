"""Каталог: список с поиском, фильтрами и сортировкой, карточка фильма.

Если задан токен TMDB, страницы каталога приходят из TMDB (весь мировой каталог),
иначе — из нашей базы (data/movies.json). При сбое TMDB сайт отдаёт то,
что уже есть в нашей базе, — каталог не пропадает.
"""

import logging
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app import catalog
from app.crud import MovieFilters, ReviewCRUD
from app.dependencies import DbSession, Movies, Reviews
from app.models import CONTENT_TYPES, Movie
from app.schemas import CatalogSource, MovieResponse
from app.tmdb import TMDBClient, TMDBError, get_tmdb

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/movies", tags=["Movies"])

TMDB = Annotated[TMDBClient, Depends(get_tmdb)]
Sort = Literal["popular", "rating", "new"]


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
    db: DbSession,
    movies: Movies,
    reviews: Reviews,
    tmdb: TMDB,
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
    page: Annotated[int | None, Query(ge=1, le=500)] = None,
    sort: Sort = "popular",
    search: Annotated[str | None, Query(max_length=100)] = None,
    genre: Annotated[str | None, Query(max_length=100)] = None,
    year: Annotated[int | None, Query(ge=1888, le=2100)] = None,
    type: Annotated[str | None, Query(max_length=50)] = None,  # noqa: A002 — имя параметра API
) -> list[MovieResponse]:
    """Каталог. С параметром ``page`` — постранично (по 20), без него — skip/limit."""
    search = search.strip() if search else None
    if page is not None:
        skip, limit = (page - 1) * catalog.PAGE_SIZE, catalog.PAGE_SIZE
        if tmdb.enabled:
            query = catalog.CatalogQuery(search, genre, year, type, sort, page)
            try:
                items = catalog.upsert(db, catalog.fetch_page(tmdb, query))
                return with_site_rating(items, reviews)
            except TMDBError:
                logger.warning("TMDB недоступен — отдаём каталог из нашей базы")

    filters = MovieFilters(search=search, genre=genre, year=year, type=type, sort=sort)
    return with_site_rating(movies.list(filters, skip, limit), reviews)


@router.get("/types", response_model=list[str])
def list_types() -> list[str]:
    """Список допустимых типов контента (для кнопок-фильтров на сайте)."""
    return list(CONTENT_TYPES)


@router.get("/source", response_model=CatalogSource)
def catalog_source(tmdb: TMDB) -> CatalogSource:
    """Откуда берётся каталог — сайт показывает атрибуцию TMDB только когда нужно."""
    return CatalogSource(source="tmdb" if tmdb.enabled else "local")


@router.get("/{movie_id}", response_model=MovieResponse)
def get_movie(
    movie_id: int, db: DbSession, movies: Movies, reviews: Reviews, tmdb: TMDB
) -> MovieResponse:
    movie = movies.get(movie_id)
    if movie is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильм не найден")

    facts = []
    if tmdb.enabled:
        try:
            if movie.tmdb_id is None:
                # Фильм из movies.json ещё не привязан к TMDB — ищем по названию и году
                query = catalog.CatalogQuery(search=movie.title, year=movie.release_year)
                catalog.upsert(db, catalog.fetch_page(tmdb, query))
            if movie.tmdb_id is not None:
                facts = catalog.load_details(db, tmdb, movie)
        except TMDBError:
            db.rollback()  # без фактов: окно фильма покажет то, что есть в нашей базе

    data = with_site_rating([movie], reviews)[0]
    data.facts = facts
    return data
