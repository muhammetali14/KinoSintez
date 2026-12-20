"""Служебный скрипт: скачивает постеры для каталога.

Это не часть приложения, а утилита администратора, поэтому лежит в ``scripts/``.
Скрипт ищет каждый фильм из ``data/movies.json`` на IMDb (библиотека imdbinfo)
и сохраняет постер на сервер в ``media/posters/<id>.jpg``. Папка ``media``
не хранится в Git: картинки раздаёт backend по адресу ``/media/posters/<id>.jpg``.

Запуск из папки backend:

    pip install imdbinfo
    python scripts/fetch_posters.py            # скачать недостающие постеры
    python scripts/fetch_posters.py --remote   # не скачивать, а записать в JSON ссылки
"""

import argparse
import json
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MOVIES_FILE = BASE_DIR / "data" / "movies.json"
POSTERS_DIR = BASE_DIR / "media" / "posters"
POSTER_FIELDS = ("cover_url", "poster_url", "image_url")


def find_poster_url(title: str, year: int | None) -> str | None:
    """Возвращает ссылку на постер с IMDb или ``None``."""
    from imdbinfo import search_title  # импорт здесь: библиотека нужна только этому скрипту

    try:
        results = search_title(title, year=year)
    except TypeError:  # старые версии imdbinfo не принимают year
        results = search_title(title)
    titles = getattr(results, "titles", None) or []
    if not titles:
        return None
    best = titles[0]
    for field in POSTER_FIELDS:
        value = getattr(best, field, None)
        if value:
            return value
    return None


def download(url: str, target: Path) -> None:
    with urllib.request.urlopen(url, timeout=20) as response:  # noqa: S310 — URL с IMDb
        target.write_bytes(response.read())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--remote", action="store_true", help="сохранить в JSON ссылки вместо скачивания"
    )
    args = parser.parse_args()

    movies = json.loads(MOVIES_FILE.read_text(encoding="utf-8"))
    POSTERS_DIR.mkdir(parents=True, exist_ok=True)
    done = 0

    for movie in movies:
        local_file = POSTERS_DIR / f"{movie['id']}.jpg"
        if not args.remote and local_file.exists():
            continue
        try:
            url = find_poster_url(movie["title"], movie.get("release_year"))
            if url is None:
                print(f"[{movie['id']}] {movie['title']}: постер не найден")
                continue
            if args.remote:
                movie["poster_url"] = url
            else:
                download(url, local_file)
                movie["poster_url"] = f"posters/{local_file.name}"
            done += 1
            print(f"[{movie['id']}] {movie['title']}: готово")
        except Exception as exc:  # сеть, формат ответа и т. п. — переходим к следующему
            print(f"[{movie['id']}] {movie['title']}: ошибка {exc}")

    MOVIES_FILE.write_text(json.dumps(movies, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Обработано постеров: {done}")


if __name__ == "__main__":
    main()
