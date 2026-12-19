import os
import json
import urllib.request
from imdbinfo import search_title

API_URL = "http://localhost:8000/movies?limit=200"
POSTERS_DIR = os.path.join("..", "my-site", "posters")
SQL_FILE = "update_posters.sql"

os.makedirs(POSTERS_DIR, exist_ok=True)

with urllib.request.urlopen(API_URL, timeout=30) as resp:
    movies = json.loads(resp.read().decode("utf-8"))

print(f"Фильмов получено: {len(movies)}")

def extract_poster(best):
    for attr in ("cover_url", "poster_url", "image_url"):
        val = getattr(best, attr, None)
        if val:
            return val
    try:
        gallery = best.get_media_gallery()
        for item in gallery:
            if getattr(item, "type", "") == "poster":
                return item.url
    except Exception:
        pass
    try:
        d = best.model_dump() if hasattr(best, "model_dump") else best.dict()
        for key in ("cover_url", "poster_url", "image_url"):
            if d.get(key):
                return d[key]
    except Exception:
        pass
    return None

sql_lines = []
ok = 0

for movie in movies:
    mid = movie["id"]
    title = movie["title"]
    year = movie.get("release_year")
    print(f"[{mid}] {title} ({year})")

    try:
        try:
            results = search_title(title, year=year)
        except TypeError:
            results = search_title(title)

        titles = getattr(results, "titles", None) or []
        if not titles and year:
            try:
                results = search_title(title)
                titles = getattr(results, "titles", None) or []
            except Exception:
                pass

        if not titles:
            print("   не найдено")
            continue

        best = titles[0]
        poster_url = extract_poster(best)
        if not poster_url:
            print("   постер не найден")
            continue

        data = urllib.request.urlopen(poster_url, timeout=20).read()
        filename = f"{mid}.jpg"
        path = os.path.join(POSTERS_DIR, filename)
        with open(path, "wb") as f:
            f.write(data)

        sql_lines.append(
            f"UPDATE public.movies SET poster_url = 'posters/{filename}' WHERE id = {mid};"
        )
        ok += 1
        print(f"   сохранён: {filename}")

    except Exception as e:
        print(f"   ошибка: {e}")

with open(SQL_FILE, "w", encoding="utf-8") as f:
    f.write("\n".join(sql_lines) + "\n")

print(f"\nГотово. Постеров скачано: {ok}. SQL: {SQL_FILE}")