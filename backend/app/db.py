"""SQLAlchemy models. Portable across SQLite and PostgreSQL on purpose:
no dialect-specific column types, no SQLite-only defaults, tz-aware timestamps
stored as DateTime(timezone=True), JSON kept as TEXT so a dump/restore is plain
SQL everywhere.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone

from sqlalchemy import (Boolean, DateTime, Float, ForeignKey, Index, Integer,
                        String, Text, UniqueConstraint, create_engine, select)
from sqlalchemy.orm import (DeclarativeBase, Mapped, Session, mapped_column,
                            sessionmaker)

from .config import DATABASE_URL

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Device(Base):
    __tablename__ = "devices"
    device_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    last_source: Mapped[str] = mapped_column(String(16))
    hardware_profile: Mapped[str] = mapped_column(String(64))


class Sample(Base):
    __tablename__ = "samples"
    __table_args__ = (
        UniqueConstraint("device_id", "boot_id", "seq", name="uq_sample"),
        Index("ix_samples_device_received", "device_id", "received_at"),
        Index("ix_samples_session", "session_id"),
        Index("ix_samples_kind_received", "kind", "received_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(String(64), ForeignKey("devices.device_id",
                                                                ondelete="CASCADE"))
    boot_id: Mapped[str] = mapped_column(String(64))
    seq: Mapped[int] = mapped_column(Integer)
    uptime_ms: Mapped[int] = mapped_column(Integer)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    source: Mapped[str] = mapped_column(String(16), index=True)
    protocol_version: Mapped[int] = mapped_column(Integer)
    hardware_profile: Mapped[str] = mapped_column(String(64))
    payload: Mapped[str] = mapped_column(Text)

    # storage tier: monitoring (volatile), collection, response_test, incident
    kind: Mapped[str] = mapped_column(String(16), default="monitoring")
    buffered: Mapped[bool] = mapped_column(Boolean, default=False)

    session_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    label: Mapped[str | None] = mapped_column(String(64), nullable=True)
    phase: Mapped[str | None] = mapped_column(String(16), nullable=True)

    pred_status: Mapped[str | None] = mapped_column(String(16), nullable=True)
    pred_label: Mapped[str | None] = mapped_column(String(64), nullable=True)
    pred_model_id: Mapped[int | None] = mapped_column(Integer, nullable=True)

    def as_dict(self) -> dict:
        return json.loads(self.payload)


class CollectionSession(Base):
    __tablename__ = "collection_sessions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    label: Mapped[str] = mapped_column(String(64))
    phase: Mapped[str] = mapped_column(String(16))
    scenario: Mapped[str] = mapped_column(String(64), default="")
    operator: Mapped[str] = mapped_column(String(64), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(16), default="open")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    stopped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    hardware_profile: Mapped[str] = mapped_column(String(64))
    profile_snapshot: Mapped[str] = mapped_column(Text)
    excluded_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)


class ResponseTest(Base):
    __tablename__ = "response_tests"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    sensor: Mapped[str] = mapped_column(String(16))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    baseline_ms: Mapped[int] = mapped_column(Integer, default=5000)
    duration_ms: Mapped[int] = mapped_column(Integer, default=30000)
    status: Mapped[str] = mapped_column(String(16), default="recording")
    baseline_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    stats_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    profile_snapshot: Mapped[str] = mapped_column(Text)


class Model(Base):
    __tablename__ = "models"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    labels_json: Mapped[str] = mapped_column(Text)
    feature_order_json: Mapped[str] = mapped_column(Text)
    profile_json: Mapped[str] = mapped_column(Text)
    profile_id: Mapped[str] = mapped_column(String(64))
    sensor_map_json: Mapped[str] = mapped_column(Text)
    metrics_json: Mapped[str] = mapped_column(Text)
    dataset_hash: Mapped[str] = mapped_column(String(64))
    dataset_source: Mapped[str] = mapped_column(String(16))
    session_ids_json: Mapped[str] = mapped_column(Text)
    pipeline_path: Mapped[str] = mapped_column(Text)   # storage key
    artifact_sha256: Mapped[str] = mapped_column(String(64), default="")
    storage_backend: Mapped[str] = mapped_column(String(16), default="local")
    eval_group_ids_json: Mapped[str] = mapped_column(Text, default="{}")
    active: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    notes: Mapped[str] = mapped_column(Text, default="")


class Event(Base):
    __tablename__ = "events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    kind: Mapped[str] = mapped_column(String(32))
    detail: Mapped[str] = mapped_column(Text)

    def as_dict(self) -> dict:
        return json.loads(self.detail)


class AlarmState(Base):
    __tablename__ = "alarm_states"
    device_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    state: Mapped[str] = mapped_column(String(16), default="UNKNOWN")
    since: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    policy_version: Mapped[int] = mapped_column(Integer, default=0)
    alarm_streak: Mapped[int] = mapped_column(Integer, default=0)
    quiet_streak: Mapped[int] = mapped_column(Integer, default=0)
    last_label: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_status: Mapped[str | None] = mapped_column(String(16), nullable=True)
    acked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    acked_by: Mapped[str | None] = mapped_column(String(64), nullable=True)


class AlarmEvent(Base):
    __tablename__ = "alarm_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    kind: Mapped[str] = mapped_column(String(16))  # trigger | recovery | ack | state
    from_state: Mapped[str] = mapped_column(String(16))
    to_state: Mapped[str] = mapped_column(String(16))
    label: Mapped[str | None] = mapped_column(String(64), nullable=True)
    model_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    policy_version: Mapped[int] = mapped_column(Integer, default=0)
    detail: Mapped[str] = mapped_column(Text, default="{}")

    def as_dict(self) -> dict:
        return json.loads(self.detail)


class HourlyAggregate(Base):
    __tablename__ = "hourly_aggregates"
    __table_args__ = (UniqueConstraint("device_id", "sensor", "bucket_start",
                                       name="uq_aggregate"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(String(64), index=True)
    sensor: Mapped[str] = mapped_column(String(16))
    bucket_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    n: Mapped[int] = mapped_column(Integer)
    mv_min: Mapped[float] = mapped_column(Float)
    mv_max: Mapped[float] = mapped_column(Float)
    mv_mean: Mapped[float] = mapped_column(Float)


def init_db() -> None:
    Base.metadata.create_all(engine)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def latest_sample(session: Session, device_id: str) -> Sample | None:
    return session.execute(
        select(Sample).where(Sample.device_id == device_id)
        .order_by(Sample.received_at.desc(), Sample.id.desc()).limit(1)
    ).scalar_one_or_none()


def physical_samples(session: Session, device_id: str | None = None):
    """Only physically measured samples may feed training or inference."""
    stmt = select(Sample).where(Sample.source == "physical")
    if device_id is not None:
        stmt = stmt.where(Sample.device_id == device_id)
    return session.execute(stmt).scalars().all()
