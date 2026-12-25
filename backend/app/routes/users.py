"""Профили пользователей и настройки приватности.

Скрытые разделы сервер вообще не отдаёт чужим пользователям —
их нельзя подсмотреть, даже обратившись к API напрямую.
"""

from typing import Literal

from fastapi import APIRouter, File, HTTPException, UploadFile, status

from app.dependencies import CurrentUser, Favorites, Reviews, Users, WatchedList
from app.images import MAX_UPLOAD_BYTES, ImageError, delete_image, save_image
from app.models import GENRES
from app.moderation import has_profanity
from app.routes.movies import with_site_rating
from app.schemas import (
    PrivacyUpdate,
    ProfileLook,
    ProfileUpdate,
    ReviewResponse,
    UserProfile,
    UserResponse,
)

router = APIRouter(tags=["Users"])

IMAGE_FIELDS = {"avatar": ("avatar_url", "avatars"), "cover": ("cover_url", "covers")}


@router.patch("/me/profile", response_model=UserResponse)
def update_profile(data: ProfileUpdate, user: CurrentUser, users: Users) -> UserResponse:
    """Имя на сайте, подпись, «о себе», цвет профиля и любимые жанры."""
    changes = data.model_dump(exclude_unset=True)
    for field in ("display_name", "tagline", "bio"):
        if field in changes:
            text = (changes[field] or "").strip() or None
            if has_profanity(text):
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_ENTITY, "В профиле есть недопустимые слова"
                )
            changes[field] = text
    if "favorite_genres" in changes:
        genres = list(dict.fromkeys(changes["favorite_genres"] or []))  # без повторов
        if any(genre not in GENRES for genre in genres):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Неизвестный жанр")
        changes["favorite_genres"] = ",".join(genres) or None
    if "accent_color" in changes and changes["accent_color"]:
        changes["accent_color"] = changes["accent_color"].lower()

    for field, value in changes.items():
        setattr(user, field, value)
    users.db.commit()
    users.db.refresh(user)
    return UserResponse.model_validate(user)


@router.post("/me/{kind}", response_model=UserResponse)
async def upload_image(
    kind: Literal["avatar", "cover"],
    user: CurrentUser,
    users: Users,
    file: UploadFile = File(...),
) -> UserResponse:
    """Загружает фото профиля или обложку (JPG, PNG, WebP до 5 МБ)."""
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    field, folder = IMAGE_FIELDS[kind]
    try:
        path = save_image(users.db, data, folder, user.id)
    except ImageError as exc:
        code = (
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
            if len(data) > MAX_UPLOAD_BYTES
            else status.HTTP_422_UNPROCESSABLE_ENTITY
        )
        raise HTTPException(code, str(exc)) from exc
    delete_image(users.db, getattr(user, field))
    setattr(user, field, path)
    users.db.commit()
    users.db.refresh(user)
    return UserResponse.model_validate(user)


@router.delete("/me/{kind}", response_model=UserResponse)
def remove_image(kind: Literal["avatar", "cover"], user: CurrentUser, users: Users) -> UserResponse:
    field, _ = IMAGE_FIELDS[kind]
    delete_image(users.db, getattr(user, field))
    setattr(user, field, None)
    users.db.commit()
    users.db.refresh(user)
    return UserResponse.model_validate(user)


@router.patch("/me/privacy", response_model=UserResponse)
def update_privacy(data: PrivacyUpdate, user: CurrentUser, users: Users) -> UserResponse:
    for field, value in data.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(user, field, value)
    users.db.commit()
    users.db.refresh(user)
    return UserResponse.model_validate(user)


@router.get("/users/{username}", response_model=UserProfile)
def get_profile(
    username: str,
    viewer: CurrentUser,
    users: Users,
    reviews: Reviews,
    favorites: Favorites,
    watched: WatchedList,
) -> UserProfile:
    owner = users.get_by_username(username)
    if owner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Пользователь не найден")

    is_owner = owner.id == viewer.id
    user_reviews = reviews.list_for_user(owner.id)
    ratings = [review.rating for review in user_reviews]
    look = ProfileLook.model_validate(owner).model_dump()
    profile = UserProfile(
        **look,
        username=owner.username,
        created_at=owner.created_at,
        is_public=owner.is_public,
        is_owner=is_owner,
        reviews_count=len(ratings),
        average_rating=round(sum(ratings) / len(ratings), 1) if ratings else None,
    )
    if not (owner.is_public or is_owner):
        # Закрытый профиль: имя, аватар, обложка и цвет видны (они есть и в отзывах),
        # а «о себе», жанры и списки — нет.
        profile.bio = None
        profile.favorite_genres = []
        return profile

    profile.reviews = [ReviewResponse.model_validate(review) for review in user_reviews]
    if owner.show_favorites or is_owner:
        movies = [item.movie for item in favorites.list(owner.id)]
        profile.favorites = with_site_rating(movies, reviews)
    if owner.show_watched or is_owner:
        movies = [item.movie for item in watched.list(owner.id)]
        profile.watched = with_site_rating(movies, reviews)
    return profile
