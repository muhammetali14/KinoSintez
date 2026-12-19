from sqlalchemy import Column, Integer, String, Text, Numeric, DateTime, ForeignKey
from datetime import datetime
from app.database import Base
from sqlalchemy.orm import relationship

class Movie(Base):
    __tablename__ = "movies"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text)
    release_year = Column(Integer)
    rating = Column(Numeric(3, 1))
    poster_url = Column(String(500))
    duration_minutes = Column(Integer)       
    genre = Column(String(100))
    actors = Column(String(255))
    imdb_rating = Column(Numeric(3, 1))
    type = Column(String(50), default="Фильм")

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    email = Column(String(120), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

class Favorite(Base):
    __tablename__ = "favorites"

    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    movie_id = Column(Integer, ForeignKey("movies.id"), primary_key=True)
    added_at = Column(DateTime, default=datetime.utcnow)
    
    movie = relationship("Movie")