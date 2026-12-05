from __future__ import annotations

import os
import re
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal, Optional
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Path as ApiPath, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - optional when env vars are injected directly
    load_dotenv = None  # type: ignore[assignment]

try:
    from pymongo import MongoClient
    from pymongo.errors import PyMongoError
except ImportError:  # pragma: no cover - optional when running in-memory without pymongo
    MongoClient = None  # type: ignore[assignment]
    PyMongoError = Exception  # type: ignore[assignment,misc]


if load_dotenv is not None:
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")


MONTH_KEY_REGEX = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------


class ClientBase(BaseModel):
    """Shared client configuration fields for dairy rate & fat calculations."""

    name: str = Field(..., min_length=1, max_length=120, description="Client display name / ID")
    rate: float = Field(..., gt=0, description="Base milk rate in INR per unit weight")
    fixed_fat: float = Field(..., gt=0, description="Benchmark fixed fat value (must be > 0)")
    ratio: Optional[float] = Field(
        default=None,
        ge=0,
        description="Optional legacy field; calculation uses weight * fat / fixed_fat",
    )


class ClientCreate(ClientBase):
    """Payload to create (or sync) a client record."""

    id: Optional[str] = Field(default=None, description="Optional client ID for idempotent sync")


class ClientUpdate(BaseModel):
    """Partial update payload for modifying a client's settings."""

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    rate: Optional[float] = Field(default=None, gt=0)
    fixed_fat: Optional[float] = Field(default=None, gt=0)
    ratio: Optional[float] = Field(default=None, ge=0)


class ClientOut(ClientBase):
    """Serialized client configuration returned by the API."""

    id: str
    created_at: str


class StoredShiftValue(BaseModel):
    """Raw input values stored for an AM/PM shift cell."""

    weight: str = ""
    fat: str = ""
    rate: str = ""
    fixed_fat: str = ""


class MonthEntriesPayload(BaseModel):
    """Payload for saving a client's monthly AM/PM shift entries."""

    shifts: dict[str, StoredShiftValue] = Field(default_factory=dict)


class MonthEntriesResponse(BaseModel):
    """Response returned when fetching or saving monthly shift entries."""

    client_id: str
    month_key: str
    shifts: dict[str, StoredShiftValue] = Field(default_factory=dict)


class YearEntriesResponse(BaseModel):
    """Response returned when fetching all monthly shift entries for a year."""

    client_id: str
    year: int
    months: dict[str, dict[str, StoredShiftValue]] = Field(default_factory=dict)


class ShiftEntryInput(BaseModel):
    """Single AM/PM dairy shift entry for a given day of the month."""

    day: int = Field(..., ge=1, le=31)
    shift: Literal["AM", "PM"]
    weight: Optional[float] = Field(default=None, ge=0)
    fat: Optional[float] = Field(default=None, ge=0)
    rate: Optional[float] = Field(default=None, gt=0)
    fixed_fat: Optional[float] = Field(default=None, gt=0)


class CalculateCycleRequest(BaseModel):
    """Input payload for calculating a 10-day (or cycle) milk report."""

    rate: float = Field(..., gt=0)
    fixed_fat: float = Field(..., gt=0)
    ratio: Optional[float] = Field(default=None, ge=0)
    entries: list[ShiftEntryInput] = Field(default_factory=list)


class ShiftEntryResult(BaseModel):
    """Calculated row output for a single shift."""

    day: int
    shift: Literal["AM", "PM"]
    weight: Optional[float]
    fat: Optional[float]
    rate: float
    fixed_fat: float
    in_out_wt: Optional[float]
    final_wt: Optional[float]
    amount: Optional[float]


class CycleTotals(BaseModel):
    """Aggregated totals across all completed shifts in the cycle."""

    total_weight: float
    in_out_wt: float
    final_weight: float
    total_amount: float
    completed_shifts: int


class CalculateCycleResponse(BaseModel):
    """Full cycle calculation response containing per-row values and totals."""

    rows: list[ShiftEntryResult]
    totals: CycleTotals


# ---------------------------------------------------------------------------
# Repository Abstraction (MongoDB Atlas + In-Memory Fallback)
# ---------------------------------------------------------------------------


def _default_seed_clients() -> list[ClientOut]:
    now = datetime.now(timezone.utc).isoformat()
    return [
        ClientOut(
            id="client-1-mukesh",
            name="1.MUKESH KUMAR AURANGABAD",
            rate=56.0,
            fixed_fat=60.0,
            ratio=0.015,
            created_at=now,
        ),
        ClientOut(
            id="client-3-jeetu",
            name="3.JEETU AURANGABAD",
            rate=55.0,
            fixed_fat=65.0,
            ratio=0.015,
            created_at=now,
        ),
        ClientOut(
            id="client-11-rohit",
            name="11.ROHIT AGWANA",
            rate=60.0,
            fixed_fat=65.0,
            ratio=0.015,
            created_at=now,
        ),
    ]


def _clean_shifts(shifts: dict[str, StoredShiftValue]) -> dict[str, StoredShiftValue]:
    """Keep shift entries that have at least one non-empty input value."""
    return {
        k: StoredShiftValue(
            weight=(v.weight or "").strip(),
            fat=(v.fat or "").strip(),
            rate=(v.rate or "").strip(),
            fixed_fat=(v.fixed_fat or "").strip(),
        )
        for k, v in shifts.items()
        if any((val or "").strip() != "" for val in (v.weight, v.fat, v.rate, v.fixed_fat))
    }


def _parse_raw_shifts(raw_shifts: dict[str, Any]) -> dict[str, StoredShiftValue]:
    """Normalize stored MongoDB shift dictionaries into StoredShiftValue models."""
    return {
        k: StoredShiftValue(
            weight=str(v.get("weight", "")),
            fat=str(v.get("fat", "")),
            rate=str(v.get("rate", "")),
            fixed_fat=str(v.get("fixed_fat", "")),
        )
        for k, v in raw_shifts.items()
    }


class DairyRepository(ABC):
    """Storage interface for dairy clients and monthly AM/PM shift entries."""

    storage_name: str = "abstract"

    @abstractmethod
    def list_clients(self) -> list[ClientOut]:
        raise NotImplementedError

    @abstractmethod
    def upsert_client(self, payload: ClientCreate) -> ClientOut:
        raise NotImplementedError

    @abstractmethod
    def update_client(self, client_id: str, payload: ClientUpdate) -> ClientOut:
        raise NotImplementedError

    @abstractmethod
    def delete_client(self, client_id: str) -> None:
        raise NotImplementedError

    @abstractmethod
    def get_entries(self, client_id: str, month_key: str) -> dict[str, StoredShiftValue]:
        raise NotImplementedError

    @abstractmethod
    def save_entries(
        self, client_id: str, month_key: str, shifts: dict[str, StoredShiftValue]
    ) -> dict[str, StoredShiftValue]:
        raise NotImplementedError

    @abstractmethod
    def get_year_entries(
        self, client_id: str, year: int
    ) -> dict[str, dict[str, StoredShiftValue]]:
        raise NotImplementedError


class InMemoryDairyRepository(DairyRepository):
    """In-memory store used when MONGODB_URI is not configured."""

    storage_name = "in-memory"

    def __init__(self) -> None:
        self._clients: dict[str, ClientOut] = {c.id: c for c in _default_seed_clients()}
        self._entries: dict[tuple[str, str], dict[str, StoredShiftValue]] = {}

    def list_clients(self) -> list[ClientOut]:
        return list(self._clients.values())

    def upsert_client(self, payload: ClientCreate) -> ClientOut:
        client_id = payload.id.strip() if payload.id and payload.id.strip() else f"client-{uuid4().hex[:8]}"
        existing = self._clients.get(client_id)
        created_at = existing.created_at if existing else datetime.now(timezone.utc).isoformat()
        client = ClientOut(
            id=client_id,
            name=payload.name.strip(),
            rate=payload.rate,
            fixed_fat=payload.fixed_fat,
            ratio=payload.ratio,
            created_at=created_at,
        )
        self._clients[client_id] = client
        return client

    def update_client(self, client_id: str, payload: ClientUpdate) -> ClientOut:
        existing = self._clients.get(client_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")

        updated = ClientOut(
            id=existing.id,
            name=payload.name.strip() if payload.name is not None else existing.name,
            rate=payload.rate if payload.rate is not None else existing.rate,
            fixed_fat=payload.fixed_fat if payload.fixed_fat is not None else existing.fixed_fat,
            ratio=payload.ratio if payload.ratio is not None else existing.ratio,
            created_at=existing.created_at,
        )
        self._clients[client_id] = updated
        return updated

    def delete_client(self, client_id: str) -> None:
        if client_id not in self._clients:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
        del self._clients[client_id]
        keys_to_delete = [k for k in self._entries if k[0] == client_id]
        for key in keys_to_delete:
            del self._entries[key]

    def get_entries(self, client_id: str, month_key: str) -> dict[str, StoredShiftValue]:
        return self._entries.get((client_id, month_key), {})

    def save_entries(
        self, client_id: str, month_key: str, shifts: dict[str, StoredShiftValue]
    ) -> dict[str, StoredShiftValue]:
        cleaned = _clean_shifts(shifts)
        self._entries[(client_id, month_key)] = cleaned
        return cleaned

    def get_year_entries(
        self, client_id: str, year: int
    ) -> dict[str, dict[str, StoredShiftValue]]:
        prefix = f"{year}-"
        return {
            month_key: shifts
            for (cid, month_key), shifts in self._entries.items()
            if cid == client_id and month_key.startswith(prefix)
        }


class MongoDairyRepository(DairyRepository):
    """MongoDB persistence for Vercel serverless & production deployments."""

    storage_name = "mongodb"

    def __init__(self, uri: str, db_name: str = "milkman") -> None:
        if MongoClient is None:
            raise RuntimeError("pymongo is required when MONGODB_URI is set")

        self._client = MongoClient(uri, serverSelectionTimeoutMS=5000)
        self._db = self._client[db_name]
        self._clients = self._db["clients"]
        self._entries = self._db["entries"]
        self._meta = self._db["meta"]
        self._initialized = False

    def _ensure_initialized(self) -> None:
        if self._initialized:
            return
        try:
            self._clients.create_index("id", unique=True)
            self._entries.create_index([("client_id", 1), ("month_key", 1)], unique=True)

            # Seed sample clients exactly once on a fresh database
            seed_flag = self._meta.find_one({"_id": "seed_v1"})
            if not seed_flag:
                if self._clients.count_documents({}) == 0:
                    docs = [c.model_dump() for c in _default_seed_clients()]
                    if docs:
                        self._clients.insert_many(docs)
                self._meta.update_one(
                    {"_id": "seed_v1"},
                    {"$set": {"seeded": True, "seeded_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True,
                )
            self._initialized = True
        except PyMongoError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"MongoDB connection failed: {exc}",
            ) from exc

    @staticmethod
    def _doc_to_client(doc: dict[str, Any]) -> ClientOut:
        return ClientOut(
            id=doc["id"],
            name=doc["name"],
            rate=float(doc["rate"]),
            fixed_fat=float(doc["fixed_fat"]),
            ratio=doc.get("ratio"),
            created_at=doc.get("created_at", datetime.now(timezone.utc).isoformat()),
        )

    def list_clients(self) -> list[ClientOut]:
        self._ensure_initialized()
        try:
            docs = self._clients.find({}, {"_id": 0}).sort("created_at", 1)
            return [self._doc_to_client(doc) for doc in docs]
        except PyMongoError as exc:
            raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc

    def upsert_client(self, payload: ClientCreate) -> ClientOut:
        self._ensure_initialized()
        client_id = payload.id.strip() if payload.id and payload.id.strip() else f"client-{uuid4().hex[:8]}"
        try:
            existing = self._clients.find_one({"id": client_id}, {"_id": 0})
            created_at = (
                existing.get("created_at", datetime.now(timezone.utc).isoformat())
                if existing
                else datetime.now(timezone.utc).isoformat()
            )
            client = ClientOut(
                id=client_id,
                name=payload.name.strip(),
                rate=payload.rate,
                fixed_fat=payload.fixed_fat,
                ratio=payload.ratio,
                created_at=created_at,
            )
            self._clients.update_one(
                {"id": client_id},
                {"$set": client.model_dump()},
                upsert=True,
            )
            return client
        except PyMongoError as exc:
            raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc

    def update_client(self, client_id: str, payload: ClientUpdate) -> ClientOut:
        self._ensure_initialized()
        try:
            existing = self._clients.find_one({"id": client_id}, {"_id": 0})
            if not existing:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")

            updated = ClientOut(
                id=existing["id"],
                name=payload.name.strip() if payload.name is not None else existing["name"],
                rate=payload.rate if payload.rate is not None else float(existing["rate"]),
                fixed_fat=payload.fixed_fat if payload.fixed_fat is not None else float(existing["fixed_fat"]),
                ratio=payload.ratio if payload.ratio is not None else existing.get("ratio"),
                created_at=existing.get("created_at", datetime.now(timezone.utc).isoformat()),
            )
            self._clients.update_one({"id": client_id}, {"$set": updated.model_dump()})
            return updated
        except PyMongoError as exc:
            raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc

    def delete_client(self, client_id: str) -> None:
        self._ensure_initialized()
        try:
            res = self._clients.delete_one({"id": client_id})
            if res.deleted_count == 0:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
            self._entries.delete_many({"client_id": client_id})
        except PyMongoError as exc:
            raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc

    def get_entries(self, client_id: str, month_key: str) -> dict[str, StoredShiftValue]:
        self._ensure_initialized()
        try:
            doc = self._entries.find_one(
                {"client_id": client_id, "month_key": month_key},
                {"_id": 0, "shifts": 1},
            )
            raw_shifts = doc.get("shifts", {}) if doc else {}
            return _parse_raw_shifts(raw_shifts)
        except PyMongoError as exc:
            raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc

    def save_entries(
        self, client_id: str, month_key: str, shifts: dict[str, StoredShiftValue]
    ) -> dict[str, StoredShiftValue]:
        self._ensure_initialized()
        cleaned = _clean_shifts(shifts)
        try:
            if not cleaned:
                self._entries.delete_one({"client_id": client_id, "month_key": month_key})
                return {}

            self._entries.update_one(
                {"client_id": client_id, "month_key": month_key},
                {
                    "$set": {
                        "client_id": client_id,
                        "month_key": month_key,
                        "shifts": {k: v.model_dump() for k, v in cleaned.items()},
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    }
                },
                upsert=True,
            )
            return cleaned
        except PyMongoError as exc:
            raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc

    def get_year_entries(
        self, client_id: str, year: int
    ) -> dict[str, dict[str, StoredShiftValue]]:
        self._ensure_initialized()
        try:
            docs = self._entries.find(
                {"client_id": client_id, "month_key": {"$regex": f"^{year}-"}},
                {"_id": 0, "month_key": 1, "shifts": 1},
            )
            result: dict[str, dict[str, StoredShiftValue]] = {}
            for doc in docs:
                month_key = doc.get("month_key")
                if not month_key:
                    continue
                raw_shifts = doc.get("shifts", {})
                result[month_key] = _parse_raw_shifts(raw_shifts)
            return result
        except PyMongoError as exc:
            raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc


def build_repository() -> DairyRepository:
    mongodb_uri = os.environ.get("MONGODB_URI", "").strip()
    if mongodb_uri:
        db_name = os.environ.get("MONGODB_DB", "milkman").strip() or "milkman"
        return MongoDairyRepository(uri=mongodb_uri, db_name=db_name)
    return InMemoryDairyRepository()


dairy_repo: DairyRepository = build_repository()


# ---------------------------------------------------------------------------
# Pure Calculation Engine
# ---------------------------------------------------------------------------


def calculate_cycle_metrics(payload: CalculateCycleRequest) -> CalculateCycleResponse:
    """Compute per-shift fat adjustments and cycle totals with zero rounding.

    Formula:
        final_wt  = (weight * fat) / fixed_fat
        in_out_wt = final_wt - weight
        amount    = final_wt * rate
    """

    default_rate_d = Decimal(str(payload.rate))
    default_fixed_fat_d = Decimal(str(payload.fixed_fat))

    total_weight_exact = Decimal("0")
    total_in_out_exact = Decimal("0")
    total_final_exact = Decimal("0")
    total_amount_exact = Decimal("0")
    completed_shifts = 0
    rows: list[ShiftEntryResult] = []

    for entry in payload.entries:
        effective_rate = entry.rate if entry.rate is not None else payload.rate
        effective_fixed_fat = entry.fixed_fat if entry.fixed_fat is not None else payload.fixed_fat

        if entry.weight is not None and entry.fat is not None:
            weight_d = Decimal(str(entry.weight))
            fat_d = Decimal(str(entry.fat))
            rate_d = Decimal(str(effective_rate)) if entry.rate is not None else default_rate_d
            fixed_fat_d = (
                Decimal(str(effective_fixed_fat))
                if entry.fixed_fat is not None
                else default_fixed_fat_d
            )

            final_exact = (weight_d * fat_d) / fixed_fat_d
            in_out_exact = final_exact - weight_d
            amount_exact = final_exact * rate_d

            total_weight_exact += weight_d
            total_in_out_exact += in_out_exact
            total_final_exact += final_exact
            total_amount_exact += amount_exact
            completed_shifts += 1

            rows.append(
                ShiftEntryResult(
                    day=entry.day,
                    shift=entry.shift,
                    weight=entry.weight,
                    fat=entry.fat,
                    rate=effective_rate,
                    fixed_fat=effective_fixed_fat,
                    in_out_wt=float(in_out_exact),
                    final_wt=float(final_exact),
                    amount=float(amount_exact),
                )
            )
        else:
            rows.append(
                ShiftEntryResult(
                    day=entry.day,
                    shift=entry.shift,
                    weight=entry.weight,
                    fat=entry.fat,
                    rate=effective_rate,
                    fixed_fat=effective_fixed_fat,
                    in_out_wt=None,
                    final_wt=None,
                    amount=None,
                )
            )

    return CalculateCycleResponse(
        rows=rows,
        totals=CycleTotals(
            total_weight=float(total_weight_exact),
            in_out_wt=float(total_in_out_exact),
            final_weight=float(total_final_exact),
            total_amount=float(total_amount_exact),
            completed_shifts=completed_shifts,
        ),
    )


def _validate_month_key(month_key: str) -> str:
    if not MONTH_KEY_REGEX.match(month_key):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="month_key must be formatted as YYYY-MM",
        )
    return month_key


# ---------------------------------------------------------------------------
# FastAPI App & Routes
# ---------------------------------------------------------------------------


app = FastAPI(
    title="MilkMan Dairy Billing API",
    description="FastAPI backend for dairy milk weight, fat adjustment, and cycle billing.",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Health check endpoint for monitoring and deployment verification."""
    return {
        "status": "ok",
        "service": "milkman-api",
        "version": "1.1.0",
        "storage": dairy_repo.storage_name,
    }


@app.get("/api/clients", response_model=list[ClientOut])
def get_clients() -> list[ClientOut]:
    """Return all configured dairy clients."""
    return dairy_repo.list_clients()


@app.post("/api/clients", response_model=ClientOut, status_code=status.HTTP_201_CREATED)
def create_or_sync_client(payload: ClientCreate) -> ClientOut:
    """Create a new client or upsert an existing client ID."""
    return dairy_repo.upsert_client(payload)


@app.put("/api/clients/{client_id}", response_model=ClientOut)
def update_client(client_id: str, payload: ClientUpdate) -> ClientOut:
    """Update an existing client's rate, fixed fat, or name."""
    return dairy_repo.update_client(client_id, payload)


@app.delete("/api/clients/{client_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_client(client_id: str) -> None:
    """Delete a client and its stored shift entries."""
    dairy_repo.delete_client(client_id)


@app.get("/api/entries/{client_id}/year/{year}", response_model=YearEntriesResponse)
def get_year_entries(
    client_id: str,
    year: int = ApiPath(..., ge=1900, le=2100, description="4-digit year"),
) -> YearEntriesResponse:
    """Fetch all monthly AM/PM shift entries for a client in a given year."""
    months = dairy_repo.get_year_entries(client_id, year)
    return YearEntriesResponse(client_id=client_id, year=year, months=months)


@app.get("/api/entries/{client_id}/{month_key}", response_model=MonthEntriesResponse)
def get_month_entries(
    client_id: str,
    month_key: str = ApiPath(..., description="Month formatted as YYYY-MM"),
) -> MonthEntriesResponse:
    """Fetch stored AM/PM shift entries for a client and month."""
    _validate_month_key(month_key)
    shifts = dairy_repo.get_entries(client_id, month_key)
    return MonthEntriesResponse(client_id=client_id, month_key=month_key, shifts=shifts)


@app.put("/api/entries/{client_id}/{month_key}", response_model=MonthEntriesResponse)
def save_month_entries(
    client_id: str,
    payload: MonthEntriesPayload,
    month_key: str = ApiPath(..., description="Month formatted as YYYY-MM"),
) -> MonthEntriesResponse:
    """Save or update AM/PM shift entries for a client and month."""
    _validate_month_key(month_key)
    shifts = dairy_repo.save_entries(client_id, month_key, payload.shifts)
    return MonthEntriesResponse(client_id=client_id, month_key=month_key, shifts=shifts)


@app.post("/api/calculate-cycle", response_model=CalculateCycleResponse)
def calculate_cycle(payload: CalculateCycleRequest) -> CalculateCycleResponse:
    """Calculate per-shift fat adjustment, final weight, amount, and cycle totals."""
    return calculate_cycle_metrics(payload)


# Serve static frontend files when running locally with `uvicorn api.index:app --reload`
PUBLIC_DIR = Path(__file__).resolve().parent.parent / "public"
if PUBLIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(PUBLIC_DIR), html=True), name="public")
