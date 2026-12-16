"""
app/models/db.py
----------------
SQLAlchemy ORM models. Single source of truth for the DB schema.
"""
from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, JSON,
    ForeignKey, Date, DateTime, UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    firebase_uid = Column(String, unique=True, nullable=False, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    role = Column(String, nullable=False)
    license_number = Column(String, nullable=True)

    pets = relationship("Pet", back_populates="owner")
    subscriptions_as_owner = relationship(
        "Subscription", foreign_keys="Subscription.owner_id", back_populates="owner"
    )
    subscriptions_as_doctor = relationship(
        "Subscription", foreign_keys="Subscription.doctor_id", back_populates="doctor"
    )


class Pet(Base):
    __tablename__ = "pets"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    species = Column(String)
    age = Column(Integer)
    is_adopted = Column(Boolean, default=False)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    owner = relationship("User", back_populates="pets")
    status_updates = relationship(
        "StatusUpdate",
        back_populates="pet",
        cascade="all, delete-orphan",
        order_by="StatusUpdate.created_at.desc()",
    )


class Subscription(Base):
    __tablename__ = "subscriptions"
    __table_args__ = (
        UniqueConstraint("owner_id", "doctor_id", name="uq_owner_doctor"),
    )

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    doctor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    owner = relationship("User", foreign_keys=[owner_id], back_populates="subscriptions_as_owner")
    doctor = relationship("User", foreign_keys=[doctor_id], back_populates="subscriptions_as_doctor")


class StatusUpdate(Base):
    __tablename__ = "status_updates"

    id = Column(Integer, primary_key=True, index=True)
    pet_id = Column(Integer, ForeignKey("pets.id"), nullable=False, index=True)
    day_number = Column(Integer, nullable=False, default=1)
    update_date = Column(Date, nullable=False, default=date.today)
    notes = Column(String, nullable=True)

    # State flag for background processing jobs
    processing_status = Column(
        String, default="pending", index=True
    )  # pending | processing | completed | failed
    analysis_results = Column(String, nullable=True)  # Nullable JSON string for future AI findings

    created_at = Column(DateTime, default=datetime.utcnow)

    pet = relationship("Pet", back_populates="status_updates")
    media_files = relationship(
        "MediaFile",
        back_populates="status_update",
        cascade="all, delete-orphan",
        order_by="MediaFile.id.asc()",
    )
    analysis_job = relationship(
        "AnalysisJob", back_populates="status_update", uselist=False,
        cascade="all, delete-orphan",
    )

    @property
    def analysis_job_id(self):
        return self.analysis_job.id if self.analysis_job else None

    @property
    def analysis_job_status(self):
        return self.analysis_job.status if self.analysis_job else None


class AnalysisJob(Base):
    """Durable worker job for analyzing one daily check-in."""
    __tablename__ = "analysis_jobs"

    id = Column(Integer, primary_key=True, index=True)
    status_update_id = Column(
        Integer, ForeignKey("status_updates.id", ondelete="CASCADE"),
        nullable=False, unique=True, index=True,
    )
    status = Column(String, nullable=False, default="pending", index=True)
    attempt_count = Column(Integer, nullable=False, default=0)
    available_at = Column(DateTime, nullable=False, default=datetime.utcnow, index=True)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)
    last_error = Column(String, nullable=True)
    result_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    status_update = relationship("StatusUpdate", back_populates="analysis_job")


class MediaFile(Base):
    __tablename__ = "media_files"

    id = Column(Integer, primary_key=True, index=True)
    status_update_id = Column(
        Integer, ForeignKey("status_updates.id"), nullable=False, index=True
    )

    media_type = Column(String, nullable=False)         # "face_image" | "incision_image" | "walking_video"
    file_path = Column(String, nullable=False)          # Relative path: "pets/{pet_id}/{uuid}.ext"
    original_filename = Column(String, nullable=False)  # e.g. "front_face.jpg"
    content_type = Column(String, nullable=False)       # e.g. "image/jpeg", "video/mp4"
    file_size_bytes = Column(Integer, nullable=True)
    duration_seconds = Column(Float, nullable=True)     # Video duration (validated <= 10.0s)

    created_at = Column(DateTime, default=datetime.utcnow)

    status_update = relationship("StatusUpdate", back_populates="media_files")
