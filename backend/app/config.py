"""Настройки приложения.

Все значения читаются из переменных окружения (или файла ``.env``).
Значения по умолчанию подходят только для локальной разработки.
"""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Параметры конфигурации backend."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "КиноСинтез API"
    database_url: str = "postgresql://movie_user:movie_pass@db:5432/movie_db"

    secret_key: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 3  # 3 дня

    cors_origins: list[str] = ["*"]

    media_dir: str = "media"
    seed_file: str = "data/movies.json"

    # Каталог из TMDB: без токена сайт работает на локальном каталоге (data/movies.json)
    tmdb_api_token: str = ""
    tmdb_timeout: float = 8.0
    # Адреса TMDB можно заменить (например, на свой прокси-сервер)
    tmdb_api_url: str = "https://api.themoviedb.org/3"
    tmdb_image_url: str = "https://image.tmdb.org/t/p"
    # Прокси только для запросов к TMDB (например, локальный прокси VPN-приложения):
    # http://host.docker.internal:10809 или socks5://host.docker.internal:10808
    tmdb_proxy: str = ""

    @field_validator("database_url")
    @classmethod
    def _postgresql_scheme(cls, value: str) -> str:
        """Некоторые хостинги дают адрес вида postgres://, а SQLAlchemy ждёт postgresql://."""
        if value.startswith("postgres://"):
            return "postgresql://" + value.removeprefix("postgres://")
        return value

    demo_enabled: bool = True
    demo_username: str = "demo"
    demo_email: str = "demo@kinosintez.ru"
    demo_password: str = "demo12345"


@lru_cache
def get_settings() -> Settings:
    """Возвращает настройки (создаются один раз за время работы процесса)."""
    return Settings()


settings = get_settings()
