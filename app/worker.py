"""Database-backed analysis worker. Run with `python -m app.worker`."""
import json
import os
import time
import traceback
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core.database import Base, SessionLocal, engine
from app.models.db import AnalysisJob, MediaFile, StatusUpdate
from app.services.media_service import read_media_file
from app.services.report_service import generate_checkup_report

MAX_ATTEMPTS = 3
POLL_SECONDS = float(os.getenv("WORKER_POLL_SECONDS", "2"))


def claim_job(db: Session) -> int | None:
    """Claim the oldest due job. PostgreSQL uses row locks for worker concurrency."""
    now = datetime.utcnow()
    job = (
        db.query(AnalysisJob)
        .filter(AnalysisJob.status == "pending", AnalysisJob.available_at <= now)
        .order_by(AnalysisJob.created_at.asc())
        .with_for_update(skip_locked=True)
        .first()
    )
    if not job:
        return None

    job.status = "processing"
    job.attempt_count += 1
    job.started_at = now
    job.last_error = None
    job.status_update.processing_status = "processing"
    db.commit()
    return job.id


def _read_media(media: MediaFile) -> bytes:
    return read_media_file(media.file_path)


def _read_media_if_present(media: MediaFile | None) -> bytes | None:
    if media is None:
        return None
    try:
        return _read_media(media)
    except FileNotFoundError:
        return None


def _without_image_blobs(result: dict) -> dict:
    """Do not put large base64 overlays into job JSON or API responses."""
    return {key: value for key, value in result.items()
            if key not in {"overlay_mask_b64", "visualization_b64"}}


def analyze_checkup(db: Session, update: StatusUpdate, job: AnalysisJob) -> dict:
    # Keep completed model work if report generation needs a retry.
    if job.result_json and job.result_json.get("model_results"):
        model_results = job.result_json["model_results"]
        report = generate_checkup_report(update.notes, model_results)
        return {"model_results": model_results, "report": report}

    media_by_type = {media.media_type: media for media in update.media_files}
    face = media_by_type.get("face_image")
    incision = media_by_type.get("incision_image")

    face_bytes = _read_media_if_present(face)
    if face_bytes is None:
        model_results = {
            "face": {
                "status": "media_not_found",
                "media_id": face.id if face else None,
                "message": "Face image is missing; face analysis was skipped.",
            }
        }
    else:
        from models.Visual_Grimace_Calculator.grimace_detector import GrimacePainDetector

        model_results = {
            "face": {
                "status": "completed",
                "model": "GrimacePainDetector",
                "model_version": "repository-current",
                "media_id": face.id,
                "result": _without_image_blobs(
                    GrimacePainDetector().analyze_image(face_bytes)
                ),
            }
        }

    current_incision_bytes = _read_media_if_present(incision)
    model_results["incision"] = {
        "model": "IncisionScanner",
        "model_version": "repository-current",
    }
    if current_incision_bytes is None:
        model_results["incision"].update({
            "status": "media_not_found",
            "media_id": incision.id if incision else None,
            "message": "Current incision image is missing; incision analysis was skipped.",
        })

    else:
        baseline_update = (
            db.query(StatusUpdate)
            .filter(
                StatusUpdate.pet_id == update.pet_id,
                StatusUpdate.id != update.id,
                StatusUpdate.day_number < update.day_number,
            )
            .order_by(StatusUpdate.day_number.asc(), StatusUpdate.id.asc())
            .first()
        )
        baseline_media = None
        if baseline_update:
            baseline_media = next(
                (item for item in baseline_update.media_files
                 if item.media_type == "incision_image"),
                None,
            )
        baseline_bytes = _read_media_if_present(baseline_media)

        if baseline_update and (baseline_media is None or baseline_bytes is None):
            model_results["incision"].update({
                "status": "baseline_media_not_found",
                "baseline_status_update_id": baseline_update.id,
                "baseline_media_id": baseline_media.id if baseline_media else None,
                "message": "Baseline incision image is missing; comparison was skipped.",
            })
        elif baseline_bytes is None:
            model_results["incision"].update({
                "status": "baseline_only",
                "message": "No earlier incision image is available for comparison.",
                "current_media_id": incision.id,
            })
        else:
            from models.Incision_Change_Detection.incision_scanner import IncisionScanner

            incision_result = IncisionScanner().analyze_wound_pair(
                baseline_bytes, current_incision_bytes
            )
            model_results["incision"].update({
                "status": "completed",
                "baseline_status_update_id": baseline_update.id,
                "baseline_media_id": baseline_media.id,
                "current_media_id": incision.id,
                "result": _without_image_blobs(incision_result),
            })

    video = media_by_type.get("walking_video")
    if video is None or _read_media_if_present(video) is None:
        model_results["walking_video"] = {
            "status": "media_not_found",
            "media_id": video.id if video else None,
            "message": "Walking video is missing.",
        }
    else:
        model_results["walking_video"] = {
            "status": "not_analyzed",
            "media_id": video.id,
            "message": "Walking video is present, but no video analysis model is integrated yet.",
        }

    job.result_json = {"model_results": model_results}
    db.commit()

    report = generate_checkup_report(update.notes, model_results)
    return {"model_results": model_results, "report": report}


def process_job(job_id: int) -> None:
    db = SessionLocal()
    try:
        job = db.query(AnalysisJob).filter(AnalysisJob.id == job_id).first()
        if not job or job.status != "processing":
            return
        update = job.status_update
        result = analyze_checkup(db, update, job)
        job.result_json = result
        job.status = "completed"
        job.finished_at = datetime.utcnow()
        job.last_error = None
        update.processing_status = "completed"
        update.analysis_results = json.dumps(result)
        db.commit()
        print(f"Analysis job {job_id} completed")
    except Exception as exc:
        db.rollback()
        job = db.query(AnalysisJob).filter(AnalysisJob.id == job_id).first()
        if job:
            now = datetime.utcnow()
            job.last_error = f"{type(exc).__name__}: {exc}"[:2000]
            if job.attempt_count < MAX_ATTEMPTS:
                job.status = "pending"
                job.available_at = now + timedelta(seconds=15 * (2 ** (job.attempt_count - 1)))
                job.status_update.processing_status = "pending"
            else:
                job.status = "failed"
                job.finished_at = now
                job.status_update.processing_status = "failed"
            db.commit()
        print(f"Analysis job {job_id} failed: {exc}\n{traceback.format_exc()}")
    finally:
        db.close()


def _recover_interrupted_jobs() -> None:
    """Requeue jobs left processing when a free web instance spun down."""
    db = SessionLocal()
    try:
        now = datetime.utcnow()
        jobs = db.query(AnalysisJob).filter(AnalysisJob.status == "processing").all()
        for job in jobs:
            job.status = "pending"
            job.available_at = now
            job.started_at = None
            job.last_error = "Requeued after the web service restarted."
            job.status_update.processing_status = "pending"
        if jobs:
            db.commit()
    finally:
        db.close()


def run_worker(recover_interrupted: bool = False) -> None:
    Base.metadata.create_all(bind=engine)
    if recover_interrupted:
        _recover_interrupted_jobs()
    print("PetTot analysis worker started")
    while True:
        db = SessionLocal()
        try:
            job_id = claim_job(db)
        except Exception:
            db.rollback()
            print(f"Could not claim analysis job:\n{traceback.format_exc()}")
            job_id = None
        finally:
            db.close()

        if job_id is None:
            time.sleep(POLL_SECONDS)
        else:
            process_job(job_id)


if __name__ == "__main__":
    run_worker()
