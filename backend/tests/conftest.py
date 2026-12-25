"""Тесты запускаются на отдельной БД PostgreSQL (TEST_DATABASE_URL)."""

import os
import tempfile

os.environ["DATABASE_URL"] = os.getenv(
    "TEST_DATABASE_URL", "postgresql://movie_user:movie_pass@localhost:5432/movie_test"
)
os.environ.setdefault("SECRET_KEY", "test-secret")
# Тесты не ходят в настоящий TMDB: по умолчанию каталог локальный, TMDB подменяется в test_tmdb.py
os.environ["TMDB_API_TOKEN"] = ""
# Загруженные в тестах картинки складываются во временную папку, а не в media проекта.
os.environ["MEDIA_DIR"] = tempfile.mkdtemp(prefix="kinosintez-media-")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app) as test_client:  # lifespan создаёт таблицы и наполняет каталог
        yield test_client
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="session")
def token(client):
    client.post(
        "/register",
        json={"username": "tester", "email": "tester@example.com", "password": "secret123"},
    )
    response = client.post("/login", data={"username": "tester", "password": "secret123"})
    return response.json()["access_token"]


@pytest.fixture
def auth(token):
    return {"Authorization": f"Bearer {token}"}
