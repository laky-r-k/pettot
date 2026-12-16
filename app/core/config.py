"""
app/core/config.py
------------------
Central settings loaded from environment variables / .env file.
Import `settings` everywhere instead of reading os.getenv() directly.
"""
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings:
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./test.db")

    # Firebase
    FIREBASE_CREDENTIALS_PATH: str = os.getenv(
        "FIREBASE_CREDENTIALS_PATH", "./firebase-credentials.json"
    )

    # File storage
    _upload_dir = Path(os.getenv("UPLOAD_DIR", "./uploads")).expanduser()
    if not _upload_dir.is_absolute():
        _upload_dir = PROJECT_ROOT / _upload_dir
    UPLOAD_DIR: str = str(_upload_dir.resolve())


settings = Settings()
