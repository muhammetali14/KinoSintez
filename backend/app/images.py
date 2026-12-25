"""Загрузка фото профиля и обложки.

Картинка проверяется и пересохраняется сервером: так в папку media попадает
только настоящее изображение нужного размера, без метаданных (EXIF с геолокацией).
"""

import secrets
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}

#: Итоговые размеры: аватар — квадрат, обложка — широкая полоса 16:5.
SIZES = {"avatars": (400, 400), "covers": (1600, 500)}


class ImageError(ValueError):
    """Файл не является подходящей картинкой."""


def save_image(data: bytes, kind: str, owner_id: int) -> str:
    """Проверяет, обрезает и сохраняет картинку. Возвращает путь внутри media."""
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

    folder = Path(settings.media_dir) / kind
    folder.mkdir(parents=True, exist_ok=True)
    # Случайная часть имени: после замены фото браузер не покажет старое из кеша.
    name = f"{owner_id}_{secrets.token_hex(4)}.jpg"
    image.save(folder / name, "JPEG", quality=85, optimize=True)
    return f"{kind}/{name}"


def delete_image(relative_path: str | None) -> None:
    """Удаляет старую картинку пользователя (если она есть)."""
    if not relative_path:
        return
    media = Path(settings.media_dir).resolve()
    path = (media / relative_path).resolve()
    if media in path.parents and path.is_file():  # только внутри папки media
        path.unlink()
