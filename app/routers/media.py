"""
app/routers/media.py
---------------------
Permission-checked media download/streaming endpoint.
"""
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db import MediaFile, User
from app.core.config import settings
from app.services.media_service import (
    iter_media_chunks,
    media_exists,
    resolve_abs_path,
)
from app.services.pet_service import get_pet_for_user

router = APIRouter(tags=["Media"])


@router.get("/media/{media_id}")
def get_media_file(
    media_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Permission-checked media download/streaming route.
    Validates that the authenticated user is either the pet's owner or a subscribed doctor.
    Never exposes raw storage paths to the internet.
    """
    media = db.query(MediaFile).filter(MediaFile.id == media_id).first()
    if not media:
        raise HTTPException(status_code=404, detail="Media file not found")

    # Enforce permission check on the associated pet
    get_pet_for_user(media.status_update.pet_id, current_user, db)

    if not media_exists(media.file_path):
        raise HTTPException(status_code=404, detail="File not found on storage")

    if settings.STORAGE_BACKEND == "object":
        return StreamingResponse(
            iter_media_chunks(media.file_path),
            media_type=media.content_type,
            headers={
                "Content-Disposition": (
                    f"attachment; filename*=UTF-8''{quote(media.original_filename)}"
                )
            },
        )

    return FileResponse(
        path=resolve_abs_path(media.file_path),
        media_type=media.content_type,
        filename=media.original_filename,
    )
