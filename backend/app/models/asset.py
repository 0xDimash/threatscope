"""City inventory: ``assets`` (nodes) and ``links`` (edges)."""

from __future__ import annotations

from typing import Any, Optional

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Asset(Base):
    """A node in the 3D city, seeded from ``data/assets.json``."""

    __tablename__ = "assets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    criticality: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    district: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    #: ``{x, y, z}`` scene coordinates. Owned by the frontend; stored so layouts reproduce.
    position: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    ip: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    tags: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)

    vendor: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    model: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    firmware: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    #: NVD product id including the version; makes CVE matches exact.
    cpe: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    #: ``[{name, ip, subnet, vlan}]``. One port with two VLANs is two entries.
    interfaces: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, nullable=False, default=list, server_default="[]"
    )
    #: Assets sharing a value act as one device (a high-availability pair).
    redundancy_group: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    #: CVE ids the team has confirmed as fixed on this device. Served by the CVE endpoints.
    patched_cves: Mapped[list[str]] = mapped_column(
        JSON, nullable=False, default=list, server_default="[]"
    )

    __table_args__ = (
        CheckConstraint("criticality BETWEEN 1 AND 5", name="ck_assets_criticality"),
    )

    def as_contract(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "kind": self.kind,
            "criticality": self.criticality,
            "district": self.district,
            "position": dict(self.position or {}),
            "ip": self.ip,
            "tags": list(self.tags or []),
            "vendor": self.vendor,
            "model": self.model,
            "firmware": self.firmware,
            "cpe": self.cpe,
            "interfaces": [dict(item) for item in self.interfaces or []],
            "redundancy_group": self.redundancy_group,
        }

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Asset {self.id} kind={self.kind}>"


class Link(Base):
    """A directed edge between two assets."""

    __tablename__ = "links"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source: Mapped[str] = mapped_column(
        String(64), ForeignKey("assets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target: Mapped[str] = mapped_column(
        String(64), ForeignKey("assets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(String(32), nullable=False, default="network")
    #: ``physical`` (a cable) or ``logical`` (who talks to whom).
    layer: Mapped[str] = mapped_column(
        String(16), nullable=False, default="logical", server_default="logical"
    )
    source_interface: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    target_interface: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)

    def as_contract(self) -> dict[str, Any]:
        return {
            "source": self.source,
            "target": self.target,
            "kind": self.kind,
            "layer": self.layer,
            "source_interface": self.source_interface,
            "target_interface": self.target_interface,
        }

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Link {self.source}->{self.target}>"
