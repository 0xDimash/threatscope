"""Request and response envelopes for the REST and WebSocket API."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.cpe import valid_cpe
from app.schemas.contract import (
    Asset,
    Interface,
    Link,
    LinkLayer,
    SecurityEvent,
    Space,
    SpaceComponent,
    SpaceTemplate,
)


class EventsPage(BaseModel):
    events: list[SecurityEvent]
    next_cursor: Optional[str] = None


class AssetsResponse(BaseModel):
    assets: list[Asset]
    links: list[Link]


class AssetUpdateRequest(BaseModel):
    """``PATCH /api/assets/{id}``: device details. Only the keys that are sent change."""

    model_config = ConfigDict(extra="forbid")

    vendor: Optional[str] = Field(default=None, max_length=80)
    model: Optional[str] = Field(default=None, max_length=120)
    firmware: Optional[str] = Field(default=None, max_length=80)
    cpe: Optional[str] = Field(default=None, max_length=255)
    interfaces: list[Interface] = Field(default_factory=list, max_length=64)
    redundancy_group: Optional[str] = Field(default=None, max_length=64)

    @field_validator("vendor", "model", "firmware", "cpe", "redundancy_group", mode="before")
    @classmethod
    def _blank_is_null(cls, value: Any) -> Any:
        return (value.strip() or None) if isinstance(value, str) else value

    @field_validator("cpe")
    @classmethod
    def _cpe(cls, value: Optional[str]) -> Optional[str]:
        if value is not None and not valid_cpe(value):
            raise ValueError("cpe must be a full CPE 2.3 name (cpe:2.3:o:vendor:product:version:…)")
        return value


class CveItem(BaseModel):
    id: str
    severity: Optional[str] = None
    score: Optional[float] = None
    summary: Optional[str] = None
    published: Optional[str] = None
    patched: bool = False


class AssetCves(BaseModel):
    asset_id: str
    status: Literal["checked", "not_checked", "no_product"]
    match: Optional[Literal["exact", "name"]] = None
    checked_at: Optional[str] = None
    total: int = 0
    open: int = 0
    #: Highest score first, capped; ``total`` counts every match.
    items: list[CveItem] = Field(default_factory=list)


class CvePatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    patched: bool


class AssetExposure(BaseModel):
    asset_id: str
    match: Optional[Literal["exact", "name"]] = None
    known: list[str]
    patched: list[str]


class VulnerabilitiesResponse(BaseModel):
    assets: list[AssetExposure]


class ExposedAsset(BaseModel):
    asset_id: str
    via: str


class AttackPath(BaseModel):
    """Calculated, not observed; see ``app.services.topology``."""

    layer: LinkLayer
    status: Literal["routed", "no_route", "source_unknown", "target_unknown"]
    from_outside: bool
    hops: list[str]
    alternates: list[str]
    exposed: list[ExposedAsset]


class EventCve(BaseModel):
    id: str
    status: Literal["vulnerable", "patched", "possible", "not_listed", "unknown"]
    score: Optional[float] = None
    summary: Optional[str] = None


class Investigation(BaseModel):
    event_id: str
    physical: AttackPath
    logical: AttackPath
    cves: list[EventCve]


class Analysis(BaseModel):
    event_id: str
    source: Literal["ai", "rules"]
    model: Optional[str] = None
    danger: Literal["low", "medium", "high", "critical"]
    summary: str
    actions: list[str]
    #: Why the built-in rules answered although AI is switched on.
    note: Optional[str] = None


class IngestRequest(BaseModel):
    """``POST /api/ingest`` — raw text handed to the adapter named by ``source``."""

    source: str = Field(min_length=1, max_length=48)
    raw: str


class IngestBatchRequest(BaseModel):
    """``POST /api/ingest/batch`` — already-normalised events (simulator path)."""

    events: list[SecurityEvent] = Field(default_factory=list)


class IngestResponse(BaseModel):
    accepted: int
    stored: int


class WsFrame(BaseModel):
    """Server -> client frame: ``{kind, data}`` per the contract."""

    kind: Literal["event", "state", "risk"]
    data: Any


def _validate_components(components: list[SpaceComponent]) -> list[SpaceComponent]:
    if len(components) > 64:
        raise ValueError("components must contain at most 64 items")
    seen: set[str] = set()
    for component in components:
        if component.id in seen:
            raise ValueError(f"duplicate component id: {component.id}")
        seen.add(component.id)
    return components


class SpaceCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: Optional so clients can keep a stable id; one is generated when omitted.
    id: Optional[str] = Field(default=None, max_length=64, pattern=r"^[A-Za-z0-9._-]+$")
    name: str = Field(min_length=2, max_length=40)
    template: SpaceTemplate
    components: list[SpaceComponent] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def _trim_name(cls, value: str) -> str:
        name = value.strip()
        if len(name) < 2 or len(name) > 40:
            raise ValueError("name must be 2..40 characters after trimming")
        return name

    @field_validator("components")
    @classmethod
    def _components(cls, value: list[SpaceComponent]) -> list[SpaceComponent]:
        return _validate_components(value)


class SpaceUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=40)
    components: list[SpaceComponent] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def _trim_name(cls, value: str) -> str:
        name = value.strip()
        if len(name) < 2 or len(name) > 40:
            raise ValueError("name must be 2..40 characters after trimming")
        return name

    @field_validator("components")
    @classmethod
    def _components(cls, value: list[SpaceComponent]) -> list[SpaceComponent]:
        return _validate_components(value)


class SpacesResponse(BaseModel):
    spaces: list[Space]


__all__ = [
    "Analysis",
    "AssetCves",
    "AssetUpdateRequest",
    "AssetsResponse",
    "EventsPage",
    "IngestBatchRequest",
    "IngestRequest",
    "IngestResponse",
    "Investigation",
    "SpaceCreateRequest",
    "SpaceUpdateRequest",
    "SpacesResponse",
    "VulnerabilitiesResponse",
    "WsFrame",
]
