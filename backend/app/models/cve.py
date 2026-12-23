"""``cve_records`` table: the last NVD answer per product."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.types import UtcDateTime


class CveRecord(Base):
    """Keyed by product, not asset: two devices of one model and version share a result."""

    __tablename__ = "cve_records"

    key: Mapped[str] = mapped_column(String(255), primary_key=True)
    checked_at: Mapped[datetime] = mapped_column(UtcDateTime(), nullable=False)
    #: Every matching id. ``items`` holds details for the highest-scoring ones only.
    known_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
