"""Клиент TMDB (The Movie Database, https://www.themoviedb.org).

Сайт обращается к TMDB только через наш сервер: браузеры пользователей не ходят
на api.themoviedb.org и image.tmdb.org напрямую (из России они недоступны).
Ответы кэшируются в памяти, постеры — на диске (см. routes/tmdb_images.py).
Данные и изображения предоставлены TMDB; атрибуция — в подвале сайта и в «О проекте».
"""

import logging
import threading
import time
from typing import Any

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

LANGUAGE = "ru-RU"

RETRY_AFTER = 60  # после сбоя сети не ждём таймаут на каждом запросе минуту
LIST_TTL = 10 * 60  # списки и поиск: 10 минут
DETAILS_TTL = 24 * 60 * 60  # карточка фильма: сутки


class TMDBError(Exception):
    """TMDB недоступен или ответил ошибкой."""


class _TTLCache:
    """Простой кэш в памяти с временем жизни записей."""

    def __init__(self, max_items: int = 2000) -> None:
        self._items: dict[Any, tuple[float, Any]] = {}
        self._lock = threading.Lock()
        self._max_items = max_items

    def get(self, key: Any) -> Any | None:
        with self._lock:
            item = self._items.get(key)
            if item is None:
                return None
            expires, value = item
            if expires < time.monotonic():
                del self._items[key]
                return None
            return value

    def set(self, key: Any, value: Any, ttl: float) -> None:
        with self._lock:
            if len(self._items) >= self._max_items:
                # Выбрасываем самую старую запись (dict хранит порядок добавления)
                self._items.pop(next(iter(self._items)))
            self._items[key] = (time.monotonic() + ttl, value)

    def clear(self) -> None:
        with self._lock:
            self._items.clear()


class TMDBClient:
    """Запросы к API TMDB v3 с токеном «API Read Access Token»."""

    def __init__(
        self,
        token: str,
        timeout: float = 8.0,
        api_url: str = settings.tmdb_api_url,
        image_url: str = settings.tmdb_image_url,
        proxy: str = settings.tmdb_proxy,
    ) -> None:
        self.token = token
        self.image_url = image_url.rstrip("/")
        self._down_until = 0.0
        self._proxy = proxy or None
        self._cache = _TTLCache()
        self._http = httpx.Client(
            base_url=api_url.rstrip("/"),
            timeout=httpx.Timeout(timeout, connect=min(timeout, 4.0)),
            proxy=self._proxy,
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
        )

    @property
    def enabled(self) -> bool:
        return bool(self.token)

    def _check_available(self) -> None:
        """Если TMDB недавно был недоступен, сразу отказываем — сайт берёт данные из своей базы."""
        if time.monotonic() < self._down_until:
            raise TMDBError("TMDB временно недоступен")

    def _mark_down(self, exc: Exception) -> None:
        logger.warning("TMDB недоступен (%s), %s с работаем без него", exc, RETRY_AFTER)
        self._down_until = time.monotonic() + RETRY_AFTER

    def get(self, path: str, ttl: float = LIST_TTL, **params: Any) -> dict:
        """GET-запрос к API. Параметры со значением ``None`` не передаются."""
        params = {key: value for key, value in params.items() if value is not None}
        params.setdefault("language", LANGUAGE)
        key = (path, tuple(sorted(params.items())))
        cached = self._cache.get(key)
        if cached is not None:
            return cached
        self._check_available()
        try:
            response = self._http.get(path, params=params)
        except httpx.HTTPError as exc:
            self._mark_down(exc)
            raise TMDBError("TMDB недоступен") from exc
        if response.status_code == 404:
            raise TMDBError("Не найдено в TMDB")
        if response.status_code >= 400:
            logger.warning("TMDB ответил %s на %s", response.status_code, path)
            raise TMDBError(f"TMDB ответил {response.status_code}")
        data = response.json()
        self._cache.set(key, data, ttl)
        return data

    def image(self, size: str, name: str) -> bytes:
        """Скачивает изображение с CDN TMDB (токен не нужен)."""
        self._check_available()
        try:
            response = httpx.get(
                f"{self.image_url}/{size}/{name}", timeout=self._http.timeout, proxy=self._proxy
            )
        except httpx.HTTPError as exc:
            self._mark_down(exc)
            raise TMDBError("Постер недоступен") from exc
        if response.status_code != 200:
            raise TMDBError(f"Постер недоступен ({response.status_code})")
        return response.content


_client: TMDBClient | None = None


def get_tmdb() -> TMDBClient:
    """Один клиент на всё приложение (зависимость FastAPI; в тестах подменяется)."""
    global _client
    if _client is None:
        _client = TMDBClient(settings.tmdb_api_token, settings.tmdb_timeout)
    return _client
