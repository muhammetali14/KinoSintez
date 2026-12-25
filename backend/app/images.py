"""Загрузка фото профиля и обложки.

Картинка проверяется и пересохраняется сервером: в базу попадает только настоящее
изображение нужного размера, без метаданных (EXIF с геолокацией).

Картинки хранятся в таблице ``images``, а не файлами: на бесплатном хостинге диск
сервера временный и стирается при перезапуске, а база постоянная. Адрес картинки —
``/images/<ключ>.jpg``. Старые адреса вида ``avatars/1_ab.jpg`` (файлы в папке media)
при запуске переносятся в базу функцией :func:`import_media_files`.
"""

import logging
import re
import secrets
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import StoredImage, User

logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}

#: Итоговые размеры: аватар — квадрат, обложка — широкая полоса 16:5.
SIZES = {"avatars": (400, 400), "covers": (1600, 500)}

URL_PREFIX = "/images/"
_URL_RE = re.compile(r"^/images/([0-9a-f]{32})\.jpg$")


class ImageError(ValueError):
    """Файл не является подходящей картинкой."""


def prepare_image(data: bytes, kind: str) -> bytes:
    """Проверяет картинку, обрезает до нужного размера и возвращает JPEG."""
    if len(data) > MAX_UPLOAD_BYTES:
        raise ImageError("Файл больше 5 МБ")
    try:
        image = Image.open(BytesIO(data))
        image_format = image.format
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ImageError("Это не картинка или файл повреждён") from exc
    if image_format not in ALLOWED_FORMATS:
        raise ImageError("Подходят только JPG, PNG и WebP")

    image = ImageOps.exif_transpose(image).convert("RGB")  # учёт поворота с телефона
    image = ImageOps.fit(image, SIZES[kind], method=Image.Resampling.LANCZOS)
    out = BytesIO()
    image.save(out, "JPEG", quality=85, optimize=True)
    return out.getvalue()


def store_image(db: Session, jpeg: bytes, kind: str, owner_id: int) -> str:
    """Кладёт готовый JPEG в базу (без commit). Возвращает адрес картинки."""
    # Новый случайный ключ при каждой замене: браузер не покажет старое фото из кеша.
    key = secrets.token_hex(16)
    db.add(StoredImage(id=key, user_id=owner_id, kind=kind, data=jpeg))
    return f"{URL_PREFIX}{key}.jpg"


def save_image(db: Session, data: bytes, kind: str, owner_id: int) -> str:
    """Проверяет, обрезает и сохраняет картинку. Возвращает её адрес."""
    return store_image(db, prepare_image(data, kind), kind, owner_id)


def image_key(url: str | None) -> str | None:
    """Ключ картинки из адреса ``/images/<ключ>.jpg`` (или ``None``)."""
    match = _URL_RE.match(url or "")
    return match.group(1) if match else None


def delete_image(db: Session, url: str | None) -> None:
    """Удаляет старую картинку пользователя (если она есть), без commit."""
    if not url:
        return
    key = image_key(url)
    if key:
        stored = db.get(StoredImage, key)
        if stored is not None:
            db.delete(stored)
        return
    _delete_media_file(url)


def _media_file(relative_path: str) -> Path | None:
    """Файл старого формата внутри папки media (или ``None``, если путь чужой)."""
    media = Path(settings.media_dir).resolve()
    path = (media / relative_path).resolve()
    return path if media in path.parents else None


def _delete_media_file(relative_path: str) -> None:
    path = _media_file(relative_path)
    if path is not None and path.is_file():
        path.unlink()


def import_media_files(db: Session) -> None:
    """Переносит в базу фото, загруженные старой версией (файлами в папку media)."""
    fields = {"avatar_url": "avatars", "cover_url": "covers"}
    users = db.scalars(
        select(User).where(User.avatar_url.is_not(None) | User.cover_url.is_not(None))
    )
    moved = 0
    for user in users:
        for field, kind in fields.items():
            url = getattr(user, field)
            if not url or url.startswith("/"):
                continue
            path = _media_file(url)
            if path is None or not path.is_file():
                continue  # файла нет — адрес оставляем как был
            setattr(user, field, store_image(db, path.read_bytes(), kind, user.id))
            moved += 1
    if moved:
        db.commit()
        logger.info("Перенесено в базу фото профилей: %s", moved)
