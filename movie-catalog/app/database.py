from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os

# Берём URL из переменной окружения (Docker её передаёт)
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://movie_user:movie_pass@db:5432/movie_db")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()