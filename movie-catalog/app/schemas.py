from datetime import datetime
from pydantic import BaseModel
from decimal import Decimal


class MovieBase(BaseModel):
    title: str
    description: str | None = None
    release_year: int | None = None
    rating: Decimal | None = None
    poster_url: str | None = None
    duration_minutes: int | None = None
    genre: str | None = None
    actors: str | None = None
    imdb_rating: float | None = None
    type: str | None = None

class MovieResponse(MovieBase):
    id: int
    
    class Config:
        from_attributes = True
        
class FavoriteCreate(BaseModel):
    movie_id: int

class FavoriteResponse(BaseModel):
    user_id: int
    movie_id: int
    added_at: datetime
    movie: MovieResponse
    
    class Config:
        from_attributes = True
        
class UserCreate(BaseModel):
    username: str
    email: str
    password: str

class UserResponse(BaseModel):
    id: int
    username: str
    email: str

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"