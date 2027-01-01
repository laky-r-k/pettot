"""Private media storage using local files or an S3-compatible object-storage API."""
from contextlib import contextmanager
from functools import lru_cache
import os
import tempfile
import uuid

from fastapi import UploadFile

from app.core.config import settings


def _object_storage_enabled() -> bool:
    return settings.STORAGE_BACKEND == "object"


@lru_cache(maxsize=1)
def _object_storage_client():
    if not settings.OBJECT_STORAGE_BUCKET:
        raise RuntimeError("OBJECT_STORAGE_BUCKET is required for object storage")
    if bool(settings.OBJECT_STORAGE_ACCESS_KEY_ID) != bool(settings.OBJECT_STORAGE_SECRET_ACCESS_KEY):
        raise RuntimeError(
            "Set both OBJECT_STORAGE_ACCESS_KEY_ID and OBJECT_STORAGE_SECRET_ACCESS_KEY"
        )
    import boto3

    client_options = {}
    if settings.OBJECT_STORAGE_ACCESS_KEY_ID and settings.OBJECT_STORAGE_SECRET_ACCESS_KEY:
        client_options = {
            "aws_access_key_id": settings.OBJECT_STORAGE_ACCESS_KEY_ID,
            "aws_secret_access_key": settings.OBJECT_STORAGE_SECRET_ACCESS_KEY,
        }
    return boto3.client(
        "s3",
        region_name=settings.OBJECT_STORAGE_REGION or None,
        endpoint_url=settings.OBJECT_STORAGE_ENDPOINT_URL or None,
        **client_options,
    )


def _key_for(pet_id: int, filename: str | None, namespace: str = "pets") -> str:
    ext = os.path.splitext(filename or "")[1].lower() or ".bin"
    return f"{namespace}/{pet_id}/{uuid.uuid4().hex}{ext}"


def save_upload_file(file: UploadFile, pet_id: int, namespace: str = "pets") -> tuple[str, str, int]:
    """Save an upload privately and return its storage key, MIME type, and size."""
    key = _key_for(pet_id, file.filename, namespace)
    content_type = file.content_type or "application/octet-stream"
    file.file.seek(0, os.SEEK_END)
    size = file.file.tell()
    file.file.seek(0)

    if _object_storage_enabled():
        _object_storage_client().upload_fileobj(
            file.file,
            settings.OBJECT_STORAGE_BUCKET,
            key,
            ExtraArgs={"ContentType": content_type},
        )
    else:
        abs_path = os.path.join(settings.UPLOAD_DIR, key)
        os.makedirs(os.path.dirname(abs_path), exist_ok=True)
        with open(abs_path, "wb") as destination:
            while chunk := file.file.read(1024 * 1024):
                destination.write(chunk)
        file.file.seek(0)

    return key, content_type, size


def read_media_file(key: str) -> bytes:
    """Read a stored object; raise FileNotFoundError for missing media."""
    if not _object_storage_enabled():
        try:
            with open(os.path.join(settings.UPLOAD_DIR, key), "rb") as source:
                return source.read()
        except FileNotFoundError:
            raise

    from botocore.exceptions import ClientError

    try:
        response = _object_storage_client().get_object(
            Bucket=settings.OBJECT_STORAGE_BUCKET, Key=key
        )
        try:
            return response["Body"].read()
        finally:
            response["Body"].close()
    except ClientError as exc:
        code = str(exc.response.get("Error", {}).get("Code", ""))
        if code in {"NoSuchKey", "404", "NotFound"}:
            raise FileNotFoundError(key) from exc
        raise


def media_exists(key: str) -> bool:
    if not _object_storage_enabled():
        return os.path.isfile(os.path.join(settings.UPLOAD_DIR, key))

    from botocore.exceptions import ClientError

    try:
        _object_storage_client().head_object(Bucket=settings.OBJECT_STORAGE_BUCKET, Key=key)
        return True
    except ClientError as exc:
        code = str(exc.response.get("Error", {}).get("Code", ""))
        if code in {"NoSuchKey", "404", "NotFound"}:
            return False
        raise


def delete_media_file(key: str) -> None:
    if _object_storage_enabled():
        _object_storage_client().delete_object(
            Bucket=settings.OBJECT_STORAGE_BUCKET, Key=key
        )
        return
    try:
        os.remove(os.path.join(settings.UPLOAD_DIR, key))
    except FileNotFoundError:
        pass


@contextmanager
def local_media_path(key: str):
    """Yield a local path for libraries such as OpenCV; stage S3 objects temporarily."""
    if not _object_storage_enabled():
        yield os.path.join(settings.UPLOAD_DIR, key)
        return

    suffix = os.path.splitext(key)[1] or ".bin"
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temp_file:
            temp_path = temp_file.name
            temp_file.write(read_media_file(key))
        yield temp_path
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)


def iter_media_chunks(key: str, chunk_size: int = 1024 * 1024):
    """Yield private media in chunks for the authenticated download endpoint."""
    if _object_storage_enabled():
        response = _object_storage_client().get_object(
            Bucket=settings.OBJECT_STORAGE_BUCKET, Key=key
        )
        body = response["Body"]
        try:
            for chunk in body.iter_chunks(chunk_size=chunk_size):
                if chunk:
                    yield chunk
        finally:
            body.close()
        return

    with open(os.path.join(settings.UPLOAD_DIR, key), "rb") as source:
        while chunk := source.read(chunk_size):
            yield chunk


def resolve_abs_path(key: str) -> str:
    """Compatibility helper for local storage paths."""
    if _object_storage_enabled():
        raise RuntimeError("Object storage entries do not have a local absolute path")
    return os.path.join(settings.UPLOAD_DIR, key)
