"""Постеры TMDB через наш сервер.

Браузер берёт картинку у нас (/tmdb/img/w500/<файл>.jpg), сервер один раз скачивает её
с image.tmdb.org и хранит на диске (папка media/tmdb, не попадает в Git).
Так постеры видны и там, где TMDB напрямую недоступен, и не пропадают при его сбоях.
"""

import re
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.config import settings
from app.tmdb import TMDBClient, TMDBError, get_tmdb

router = APIRouter(prefix="/tmdb", tags=["TMDB"])

SIZES = {"w185", "w342", "w500", "w780"}
NAME = re.compile(r"^[A-Za-z0-9_-]{5,64}\.(jpg|jpeg|png)$")
CACHE_HEADERS = {"Cache-Control": "public, max-age=2592000, immutable"}  # 30 дней


@router.get("/img/{size}/{name}", include_in_schema=False)
def tmdb_image(
    size: str, name: str, tmdb: Annotated[TMDBClient, Depends(get_tmdb)]
) -> FileResponse:
    # Только размеры и имена файлов TMDB — сервер не превращается в открытый прокси
    if size not in SIZES or not NAME.match(name):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Изображение не найдено")

    path = Path(settings.media_dir) / "tmdb" / size / name
    if not path.exists():
        try:
            content = tmdb.image(size, name)
        except TMDBError as exc:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Постер недоступен") from exc
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".part")
        tmp.write_bytes(content)
        tmp.replace(path)  # запись целиком — никто не получит полуфайл
    return FileResponse(path, headers=CACHE_HEADERS)
