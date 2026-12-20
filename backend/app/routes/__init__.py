"""HTTP-маршруты API, сгруппированные по сущностям.

Каждый модуль объявляет свой ``router``; ``main.py`` подключает их все из ``routers``.
"""

from app.routes import auth, favorites, movies, system

routers = (system.router, auth.router, movies.router, favorites.router)

__all__ = ["routers"]
