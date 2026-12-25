"""HTTP-маршруты API, сгруппированные по сущностям.

Каждый модуль объявляет свой ``router``; ``main.py`` подключает их все из ``routers``.
"""

from app.routes import auth, favorites, movies, reviews, system, users, watched

routers = (
    system.router,
    auth.router,
    users.router,
    movies.router,
    favorites.router,
    watched.router,
    reviews.router,
)

__all__ = ["routers"]
