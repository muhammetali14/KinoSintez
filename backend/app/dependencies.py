"""Общие зависимости FastAPI, которые подключаются в маршрутах."""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.crud import FavoriteCRUD, MovieCRUD, ReviewCRUD, UserCRUD, WatchedCRUD
from app.database import get_db
from app.models import User
from app.security import decode_access_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/login")

DbSession = Annotated[Session, Depends(get_db)]


def get_movie_crud(db: DbSession) -> MovieCRUD:
    return MovieCRUD(db)


def get_user_crud(db: DbSession) -> UserCRUD:
    return UserCRUD(db)


def get_favorite_crud(db: DbSession) -> FavoriteCRUD:
    return FavoriteCRUD(db)


def get_watched_crud(db: DbSession) -> WatchedCRUD:
    return WatchedCRUD(db)


def get_review_crud(db: DbSession) -> ReviewCRUD:
    return ReviewCRUD(db)


Movies = Annotated[MovieCRUD, Depends(get_movie_crud)]
Reviews = Annotated[ReviewCRUD, Depends(get_review_crud)]
Users = Annotated[UserCRUD, Depends(get_user_crud)]
Favorites = Annotated[FavoriteCRUD, Depends(get_favorite_crud)]
WatchedList = Annotated[WatchedCRUD, Depends(get_watched_crud)]


def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], users: Users) -> User:
    """Определяет пользователя по JWT из заголовка Authorization."""
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Неверный или просроченный токен",
        headers={"WWW-Authenticate": "Bearer"},
    )
    username = decode_access_token(token)
    if username is None:
        raise credentials_error
    user = users.get_by_username(username)
    if user is None:
        raise credentials_error
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
