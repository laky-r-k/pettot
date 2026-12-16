"""Database-backed analysis worker. Run with `python -m app.worker`."""
import json
import os
import time
import traceback
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core.database import Base, SessionLocal, engine
from app.models.db import AnalysisJob, MediaFile, StatusUpdate
from app.services.media_service import resolve_abs_path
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
    path = resolve_abs_path(media.file_path)
    with open(path, "rb") as file:
        return file.read()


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
    if not face or not incision:
        raise ValueError("Checkup is missing its face or incision image")

    from models.Visual_Grimace_Calculator.grimace_detector import GrimacePainDetector
    from models.Incision_Change_Detection.incision_scanner import IncisionScanner

    model_results = {
        "face": {
            "model": "GrimacePainDetector",
            "model_version": "repository-current",
            "result": _without_image_blobs(
                GrimacePainDetector().analyze_image(_read_media(face))
            ),
        },
        "incision": {
            "model": "IncisionScanner",
            "model_version": "repository-current",
        },
        "walking_video": {
            "status": "not_analyzed",
            "reason": "No walking-video analysis model is integrated yet.",
        },
    }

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

    if baseline_media:
        incision_result = IncisionScanner().analyze_wound_pair(
            _read_media(baseline_media), _read_media(incision)
        )
        model_results["incision"].update({
            "baseline_status_update_id": baseline_update.id,
            "result": _without_image_blobs(incision_result),
        })
    else:
        model_results["incision"].update({
            "status": "baseline_only",
            "reason": "No earlier incision image is available for comparison.",
            "current_media_id": incision.id,
        })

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


def run_worker() -> None:
    Base.metadata.create_all(bind=engine)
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
