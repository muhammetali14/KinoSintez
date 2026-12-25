"""Раздача фото профилей и обложек, которые хранятся в базе."""

from fastapi import APIRouter, HTTPException, Response, status

from app.dependencies import DbSession
from app.images import image_key
from app.models import StoredImage

router = APIRouter(tags=["Images"])


@router.get("/images/{name}", response_class=Response)
def get_image(name: str, db: DbSession) -> Response:
    """Отдаёт картинку по адресу ``/images/<ключ>.jpg``."""
    key = image_key(f"/images/{name}")
    stored = db.get(StoredImage, key) if key else None
    if stored is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Картинка не найдена")
    # Содержимое по одному адресу никогда не меняется: браузер может кешировать надолго.
    return Response(
        stored.data,
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
