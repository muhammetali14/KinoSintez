"""HTTP-маршруты API, сгруппированные по сущностям.

Каждый модуль объявляет свой ``router``; ``main.py`` подключает их все из ``routers``.
"""

from app.routes import (
    auth,
    favorites,
    movies,
    reviews,
    system,
    tmdb_images,
    user_images,
    users,
    watched,
)

routers = (
    system.router,
    auth.router,
    users.router,
    movies.router,
    favorites.router,
    watched.router,
    reviews.router,
    tmdb_images.router,
    user_images.router,
)

__all__ = ["routers"]
