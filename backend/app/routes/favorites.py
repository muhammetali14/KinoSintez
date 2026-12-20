"""Избранное текущего пользователя. Все маршруты требуют JWT."""

from fastapi import APIRouter, HTTPException, Response, status

from app.dependencies import CurrentUser, Favorites, Movies
from app.schemas import FavoriteCreate, FavoriteResponse

router = APIRouter(prefix="/favorites", tags=["Favorites"])


@router.get("", response_model=list[FavoriteResponse])
def list_favorites(user: CurrentUser, favorites: Favorites) -> list[FavoriteResponse]:
    return [FavoriteResponse.model_validate(f) for f in favorites.list(user.id)]


@router.post(
    "",
    response_model=FavoriteResponse,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Фильм уже был в избранном"}},
)
def add_favorite(
    data: FavoriteCreate,
    response: Response,
    user: CurrentUser,
    favorites: Favorites,
    movies: Movies,
) -> FavoriteResponse:
    # Пользователь берётся из токена, а не из тела запроса.
    if movies.get(data.movie_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильм не найден")
    favorite, created = favorites.add(user.id, data.movie_id)
    if not created:
        response.status_code = status.HTTP_200_OK
    return FavoriteResponse.model_validate(favorite)


@router.delete("/{movie_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(movie_id: int, user: CurrentUser, favorites: Favorites) -> Response:
    if not favorites.remove(user.id, movie_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильма нет в избранном")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
