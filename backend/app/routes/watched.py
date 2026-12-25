"""Просмотренные фильмы текущего пользователя. Все маршруты требуют JWT."""

from fastapi import APIRouter, HTTPException, Response, status

from app.dependencies import CurrentUser, Movies, WatchedList
from app.schemas import WatchedCreate, WatchedResponse

router = APIRouter(prefix="/watched", tags=["Watched"])


@router.get("", response_model=list[WatchedResponse])
def list_watched(user: CurrentUser, watched: WatchedList) -> list[WatchedResponse]:
    return [WatchedResponse.model_validate(w) for w in watched.list(user.id)]


@router.post(
    "",
    response_model=WatchedResponse,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Фильм уже отмечен как просмотренный"}},
)
def add_watched(
    data: WatchedCreate,
    response: Response,
    user: CurrentUser,
    watched: WatchedList,
    movies: Movies,
) -> WatchedResponse:
    if movies.get(data.movie_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильм не найден")
    item, created = watched.add(user.id, data.movie_id)
    if not created:
        response.status_code = status.HTTP_200_OK
    return WatchedResponse.model_validate(item)


@router.delete("/{movie_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_watched(movie_id: int, user: CurrentUser, watched: WatchedList) -> Response:
    if not watched.remove(user.id, movie_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильма нет в просмотренных")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
