from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_
from app import models


def get_favorites(db: Session, user_id: int):
    """Получить список избранного пользователя"""
    return (
        db.query(models.Favorite)
        .options(joinedload(models.Favorite.movie))
        .filter(models.Favorite.user_id == user_id)
        .all()
    )


def get_movies(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    search: str | None = None,
    genre: str | None = None,
    year: int | None = None,
    type: str | None = None,
):
    """Получить список фильмов с пагинацией и фильтрами"""
    query = db.query(models.Movie)

    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                models.Movie.title.ilike(pattern),
                models.Movie.actors.ilike(pattern),
                models.Movie.genre.ilike(pattern),
            )
        )

    if genre:
        query = query.filter(models.Movie.genre.ilike(f"%{genre}%"))

    if year:
        query = query.filter(models.Movie.release_year == year)
    
    if type:
        query = query.filter(models.Movie.type.ilike(type))

    return query.offset(skip).limit(limit).all()


def get_movie(db: Session, movie_id: int):
    """Получить один фильм по ID"""
    return db.query(models.Movie).filter(models.Movie.id == movie_id).first()


def add_favorite(db: Session, user_id: int, movie_id: int):
    """Добавить фильм в избранное"""
    existing = (
        db.query(models.Favorite)
        .filter(
            models.Favorite.user_id == user_id,
            models.Favorite.movie_id == movie_id,
        )
        .first()
    )
    if existing:
        return existing

    favorite = models.Favorite(user_id=user_id, movie_id=movie_id)
    db.add(favorite)
    db.commit()
    db.refresh(favorite)
    return favorite


def remove_favorite(db: Session, user_id: int, movie_id: int):
    """Удалить фильм из избранного"""
    favorite = (
        db.query(models.Favorite)
        .filter(
            models.Favorite.user_id == user_id,
            models.Favorite.movie_id == movie_id,
        )
        .first()
    )
    if favorite:
        db.delete(favorite)
        db.commit()
    return favorite


def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()


def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()


def create_user(db: Session, username: str, email: str, password_hash: str):
    user = models.User(username=username, email=email, password_hash=password_hash)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user