"""Регистрация, вход и данные текущего пользователя."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError

from app.dependencies import CurrentUser, Users
from app.schemas import Token, UserCreate, UserResponse
from app.security import create_access_token, verify_password

router = APIRouter(tags=["Auth"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, users: Users) -> UserResponse:
    if users.get_by_username(data.username):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Пользователь уже существует")
    if users.get_by_email(data.email):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Email уже зарегистрирован")
    try:
        user = users.create(data.username, data.email, data.password)
    except IntegrityError as exc:  # одновременная регистрация с теми же данными
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Пользователь уже существует") from exc
    return UserResponse.model_validate(user)


@router.post("/login", response_model=Token)
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], users: Users) -> Token:
    user = users.get_by_username(form.username)
    if user is None or not verify_password(form.password, user.password_hash):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Неверный логин или пароль",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return Token(access_token=create_access_token(user.username))


@router.get("/me", response_model=UserResponse)
def read_me(user: CurrentUser) -> UserResponse:
    return UserResponse.model_validate(user)
