"""Публичные отзывы: оценка 1–10 и необязательный комментарий.

Читать отзывы может любой пользователь, изменять и удалять — только автор.
"""

from fastapi import APIRouter, HTTPException, status

from app.dependencies import CurrentUser, Movies, Reviews
from app.models import Review, User
from app.moderation import has_profanity
from app.schemas import ReviewCreate, ReviewResponse, ReviewUpdate

router = APIRouter(tags=["Reviews"])

PROFANITY_ERROR = "В отзыве есть недопустимые слова. Критиковать фильм можно, но без мата."


def clean_text(text: str | None) -> str | None:
    """Пустой комментарий хранится как NULL; текст с матом не принимается."""
    text = (text or "").strip() or None
    if has_profanity(text):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, PROFANITY_ERROR)
    return text


def own_review(review_id: int, reviews: Reviews, user: User) -> Review:
    review = reviews.get(review_id)
    if review is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Отзыв не найден")
    if review.user_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Можно изменять только свои отзывы")
    return review


@router.get("/movies/{movie_id}/reviews", response_model=list[ReviewResponse])
def list_reviews(movie_id: int, movies: Movies, reviews: Reviews) -> list[Review]:
    if movies.get(movie_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильм не найден")
    return reviews.list_for_movie(movie_id)


@router.post(
    "/movies/{movie_id}/reviews",
    response_model=ReviewResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_review(
    movie_id: int, data: ReviewCreate, user: CurrentUser, movies: Movies, reviews: Reviews
) -> Review:
    if movies.get(movie_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Фильм не найден")
    if reviews.get_by_user_movie(user.id, movie_id):
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Вы уже оставили отзыв на этот фильм — его можно изменить"
        )
    return reviews.create(user.id, movie_id, data.rating, clean_text(data.text))


@router.patch("/reviews/{review_id}", response_model=ReviewResponse)
def update_review(
    review_id: int, data: ReviewUpdate, user: CurrentUser, reviews: Reviews
) -> Review:
    review = own_review(review_id, reviews, user)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("rating", 0) is None:  # оценку нельзя стереть, только изменить
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Оценка обязательна")
    if "text" in changes:
        changes["text"] = clean_text(changes["text"])
    return reviews.update(review, changes)


@router.delete("/reviews/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(review_id: int, user: CurrentUser, reviews: Reviews) -> None:
    reviews.delete(own_review(review_id, reviews, user))
