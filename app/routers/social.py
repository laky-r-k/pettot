"""Social profiles and pet photo posts. Kept separate from clinical check-ins."""
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db import Pet, SocialPost, SocialPostMedia, User
from app.schemas.api import OwnerProfileResponse, OwnerProfileUpdate, PetProfileUpdate
from app.services.media_service import delete_media_file, iter_media_chunks, media_exists, save_upload_file

router = APIRouter(prefix="/social", tags=["Social"])
MAX_POST_IMAGES = 10


def _post_payload(post: SocialPost) -> dict:
    return {
        "id": post.id,
        "pet_id": post.pet_id,
        "pet_name": post.pet.name,
        "author_username": post.author.username,
        "caption": post.caption,
        "created_at": post.created_at,
        "media_files": [{
            "id": media.id,
            "original_filename": media.original_filename,
            "content_type": media.content_type,
            "file_size_bytes": media.file_size_bytes,
            "position": media.position,
            "media_url": f"/social/media/{media.id}",
        } for media in post.media_files],
    }


@router.get("/me", response_model=OwnerProfileResponse)
def read_my_social_profile(current_user: User = Depends(get_current_user)):
    if current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Social profiles are available to pet owners")
    return {
        "id": current_user.id, "username": current_user.username, "name": current_user.name,
        "bio": current_user.bio,
        "avatar_url": f"/social/profile-media/users/{current_user.id}" if current_user.avatar_path else None,
    }


@router.patch("/me", response_model=OwnerProfileResponse)
def update_my_social_profile(
    update: OwnerProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Social profiles are available to pet owners")
    if update.name is not None:
        name = update.name.strip()
        if not name:
            raise HTTPException(status_code=422, detail="Name cannot be blank")
        current_user.name = name[:120]
    if update.bio is not None:
        current_user.bio = update.bio.strip()[:500] or None
    db.commit()
    db.refresh(current_user)
    return {
        "id": current_user.id, "username": current_user.username, "name": current_user.name,
        "bio": current_user.bio,
        "avatar_url": f"/social/profile-media/users/{current_user.id}" if current_user.avatar_path else None,
    }


@router.post("/me/avatar")
def upload_my_avatar(
    photo: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Social profiles are available to pet owners")
    if not (photo.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Profile photo must be an image")
    path, content_type, size = save_upload_file(photo, current_user.id, namespace="users")
    if size > 10 * 1024 * 1024:
        delete_media_file(path)
        raise HTTPException(status_code=400, detail="Profile photo must be 10 MB or smaller")
    old_path = current_user.avatar_path
    current_user.avatar_path = path
    current_user.avatar_content_type = content_type
    db.commit()
    if old_path:
        delete_media_file(old_path)
    return {"avatar_url": f"/social/profile-media/users/{current_user.id}"}


@router.patch("/pets/{pet_id}")
def update_pet_social_profile(
    pet_id: int,
    update: PetProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id, Pet.owner_id == current_user.id).first()
    if not pet:
        raise HTTPException(status_code=404, detail="Pet not found")
    pet.bio = (update.bio or "").strip()[:500] or None
    db.commit()
    return {"id": pet.id, "bio": pet.bio}


@router.post("/pets/{pet_id}/profile-photo")
def upload_pet_profile_photo(
    pet_id: int,
    photo: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id, Pet.owner_id == current_user.id).first()
    if not pet:
        raise HTTPException(status_code=404, detail="Pet not found")
    if not (photo.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Pet profile photo must be an image")
    path, content_type, size = save_upload_file(photo, pet.id)
    if size > 10 * 1024 * 1024:
        delete_media_file(path)
        raise HTTPException(status_code=400, detail="Profile photo must be 10 MB or smaller")
    old_path = pet.profile_photo_path
    pet.profile_photo_path = path
    pet.profile_photo_content_type = content_type
    db.commit()
    if old_path:
        delete_media_file(old_path)
    return {"profile_photo_url": f"/social/profile-media/pets/{pet.id}"}


@router.post("/pets/{pet_id}/posts", status_code=201)
def create_pet_post(
    pet_id: int,
    caption: str = Form(""),
    photos: list[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id, Pet.owner_id == current_user.id).first()
    if not pet:
        raise HTTPException(status_code=404, detail="Pet not found")
    if not photos or len(photos) > MAX_POST_IMAGES:
        raise HTTPException(status_code=400, detail=f"Choose between 1 and {MAX_POST_IMAGES} photos")
    if len(caption) > 2200:
        raise HTTPException(status_code=400, detail="Caption must be 2200 characters or fewer")
    if any(not (photo.content_type or "").startswith("image/") for photo in photos):
        raise HTTPException(status_code=400, detail="Social posts can contain image files only")

    uploaded: list[str] = []
    try:
        post = SocialPost(pet_id=pet.id, author_user_id=current_user.id, caption=caption.strip() or None)
        db.add(post)
        db.flush()
        records = []
        for position, photo in enumerate(photos):
            path, content_type, size = save_upload_file(photo, pet.id)
            uploaded.append(path)
            if size > 20 * 1024 * 1024:
                raise HTTPException(status_code=400, detail="Each post photo must be 20 MB or smaller")
            records.append(SocialPostMedia(
                post_id=post.id,
                file_path=path,
                original_filename=photo.filename or f"photo-{position + 1}.jpg",
                content_type=content_type,
                file_size_bytes=size,
                position=position,
            ))
        db.add_all(records)
        db.commit()
        db.refresh(post)
        return _post_payload(post)
    except Exception:
        db.rollback()
        for path in uploaded:
            delete_media_file(path)
        raise


@router.get("/pets/{pet_id}")
def get_pet_social_profile(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(status_code=404, detail="Pet not found")
    posts = (
        db.query(SocialPost).filter(SocialPost.pet_id == pet.id)
        .order_by(SocialPost.created_at.desc(), SocialPost.id.desc()).all()
    )
    return {
        "id": pet.id, "name": pet.name, "species": pet.species, "age": pet.age,
        "bio": pet.bio,
        "profile_photo_url": f"/social/profile-media/pets/{pet.id}" if pet.profile_photo_path else None,
        "owner_username": pet.owner.username,
        "posts": [_post_payload(post) for post in posts],
    }


@router.get("/pets/{pet_id}/posts")
def list_pet_posts(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(status_code=404, detail="Pet not found")
    posts = (
        db.query(SocialPost).filter(SocialPost.pet_id == pet_id)
        .order_by(SocialPost.created_at.desc(), SocialPost.id.desc()).all()
    )
    return [_post_payload(post) for post in posts]


@router.get("/users/{username}")
def get_owner_social_profile(
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    owner = db.query(User).filter(User.username == username, User.role == "owner").first()
    if not owner:
        raise HTTPException(status_code=404, detail="Profile not found")
    pets = db.query(Pet).filter(Pet.owner_id == owner.id).order_by(Pet.id.asc()).all()
    return {
        "id": owner.id, "username": owner.username, "name": owner.name,
        "bio": owner.bio,
        "avatar_url": f"/social/profile-media/users/{owner.id}" if owner.avatar_path else None,
        "pets": [{"id": pet.id, "name": pet.name, "species": pet.species, "age": pet.age, "bio": pet.bio,
                  "profile_photo_url": f"/social/profile-media/pets/{pet.id}" if pet.profile_photo_path else None} for pet in pets],
        "posts": [_post_payload(post) for post in (
            db.query(SocialPost).filter(SocialPost.author_user_id == owner.id)
            .order_by(SocialPost.created_at.desc(), SocialPost.id.desc()).all()
        )],
    }


@router.delete("/posts/{post_id}", status_code=204)
def delete_pet_post(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = db.query(SocialPost).filter(
        SocialPost.id == post_id, SocialPost.author_user_id == current_user.id
    ).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    paths = [media.file_path for media in post.media_files]
    db.delete(post)
    db.commit()
    for path in paths:
        delete_media_file(path)


@router.get("/media/{media_id}")
def get_social_post_media(
    media_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    media = db.query(SocialPostMedia).filter(SocialPostMedia.id == media_id).first()
    if not media:
        raise HTTPException(status_code=404, detail="Post photo not found")
    if not media_exists(media.file_path):
        raise HTTPException(status_code=404, detail="Photo file not found on storage")
    return StreamingResponse(iter_media_chunks(media.file_path), media_type=media.content_type)


@router.get("/profile-media/{kind}/{entity_id}")
def get_profile_media(
    kind: str,
    entity_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if kind == "users":
        entity = db.query(User).filter(User.id == entity_id, User.role == "owner").first()
        path = entity.avatar_path if entity else None
        content_type = entity.avatar_content_type if entity else None
    elif kind == "pets":
        entity = db.query(Pet).filter(Pet.id == entity_id).first()
        path = entity.profile_photo_path if entity else None
        content_type = entity.profile_photo_content_type if entity else None
    else:
        raise HTTPException(status_code=404, detail="Profile photo not found")
    if not path or not media_exists(path):
        raise HTTPException(status_code=404, detail="Profile photo not found")
    return StreamingResponse(iter_media_chunks(path), media_type=content_type or "image/jpeg")
