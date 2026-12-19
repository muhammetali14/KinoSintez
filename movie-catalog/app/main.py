from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from typing import List

from app.database import engine, Base
from app import models, schemas, crud, auth
from app.auth import get_db, get_current_user
from fastapi.middleware.cors import CORSMiddleware

Base.metadata.create_all(bind=engine)
app = FastAPI(title="Каталог фильмов")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Разрешаем запросы с любых сайтов (для учебного проекта)
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Каталог фильмов работает!"}

@app.get("/health")
def health_check():
    return {"status": "ok"}

# --- АУТЕНТИФИКАЦИЯ ---

@app.post("/register", response_model=schemas.UserResponse, tags=["Auth"])
def register(user: schemas.UserCreate, db: Session = Depends(get_db)):
    if crud.get_user_by_username(db, username=user.username):
        raise HTTPException(status_code=400, detail="Пользователь уже существует")
    if crud.get_user_by_email(db, email=user.email):
        raise HTTPException(status_code=400, detail="Email уже зарегистрирован")
    hashed_password = auth.get_password_hash(user.password)
    return crud.create_user(db, username=user.username, email=user.email, password_hash=hashed_password)

@app.post("/login", response_model=schemas.Token, tags=["Auth"])
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = crud.get_user_by_username(db, username=form_data.username)
    if not user or not auth.verify_password(form_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    access_token = auth.create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}

# --- ФИЛЬМЫ ---

@app.get("/movies", response_model=List[schemas.MovieResponse], tags=["Movies"])
def read_movies(
    skip: int = 0,
    limit: int = 100,
    search: str | None = None,
    genre: str | None = None,
    year: int | None = None,
    type: str | None = None,
    db: Session = Depends(get_db),
):
    return crud.get_movies(
        db, skip=skip, limit=limit, search=search, genre=genre, year=year, type=type
    )

@app.get("/movies/{movie_id}", response_model=schemas.MovieResponse, tags=["Movies"])
def read_movie(movie_id: int, db: Session = Depends(get_db)):
    movie = crud.get_movie(db, movie_id=movie_id)
    if movie is None:
        raise HTTPException(status_code=404, detail="Фильм не найден")
    return movie

# --- ИЗБРАННОЕ (ЗАЩИЩЕНО JWT) ---

@app.post("/favorites", response_model=schemas.FavoriteResponse, tags=["Favorites"])
def create_favorite(favorite: schemas.FavoriteCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    # user_id берётся из токена, а не из запроса
    movie = crud.get_movie(db, movie_id=favorite.movie_id)
    if movie is None:
        raise HTTPException(status_code=404, detail="Фильм не найден")
    return crud.add_favorite(db, user_id=current_user.id, movie_id=favorite.movie_id)

@app.get("/favorites", response_model=List[schemas.FavoriteResponse], tags=["Favorites"])
def read_favorites(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    return crud.get_favorites(db, user_id=current_user.id)

@app.delete("/favorites/{movie_id}", tags=["Favorites"])
def delete_favorite(movie_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    crud.remove_favorite(db, user_id=current_user.id, movie_id=movie_id)
    return {"message": "Удалено из избранного"}