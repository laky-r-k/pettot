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

    # Media storage: local for development, S3-compatible object storage in deployment.
    STORAGE_BACKEND: str = os.getenv("STORAGE_BACKEND", "local").lower()
    OBJECT_STORAGE_BUCKET: str = os.getenv("OBJECT_STORAGE_BUCKET", "")
    OBJECT_STORAGE_REGION: str = os.getenv("OBJECT_STORAGE_REGION", "")
    OBJECT_STORAGE_ENDPOINT_URL: str = os.getenv("OBJECT_STORAGE_ENDPOINT_URL", "")
    OBJECT_STORAGE_ACCESS_KEY_ID: str = os.getenv("OBJECT_STORAGE_ACCESS_KEY_ID", "")
    OBJECT_STORAGE_SECRET_ACCESS_KEY: str = os.getenv("OBJECT_STORAGE_SECRET_ACCESS_KEY", "")

    # Comma-separated origins for browser clients. Native apps do not use CORS.
    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "*").split(",")
        if origin.strip()
    ]

    # Render's free web plan has no standalone free worker service. The demo
    # deployment runs the queue poller in a daemon thread inside the API process.
    RUN_WORKER_IN_API: bool = os.getenv("RUN_WORKER_IN_API", "false").lower() == "true"


settings = Settings()
if settings.STORAGE_BACKEND not in {"local", "object"}:
    raise RuntimeError("STORAGE_BACKEND must be either 'local' or 'object'")
