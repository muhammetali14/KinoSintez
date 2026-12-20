"""Служебные маршруты: проверка работы сервера."""

from fastapi import APIRouter

from app.schemas import HealthResponse, Message

router = APIRouter(tags=["System"])


@router.get("/", response_model=Message)
def read_root() -> Message:
    return Message(message="Каталог фильмов работает!")


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(status="ok")
