from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, validator
from typing import Optional, Any
from uuid import uuid4, UUID
from datetime import datetime, timezone
from app.db.database import get_supabase_client
import json

router = APIRouter()


def valid_uuid(val: Optional[str]) -> str:
    if not val:
        return str(uuid4())
    try:
        UUID(str(val))
        return str(val)
    except (ValueError, AttributeError):
        return str(uuid4())


class InterventionSchema(BaseModel):
    id: Optional[Any] = None
    exploitation_id: Optional[str] = None
    user_id: Optional[str] = None
    parcelle_id: Optional[Any] = None
    date_intervention: Optional[str] = None
    produit_nom: Optional[str] = None
    produit_amm: Optional[str] = None
    dose_appliquee: Optional[Any] = None
    dose_homologuee: Optional[Any] = None
    surface_traitee: Optional[Any] = None
    synced: Optional[Any] = False
    updated_at: Optional[str] = None

    class Config:
        extra = "allow"  # ignore unknown fields instead of rejecting


@router.get("/interventions")
def get_interventions():
    try:
        supabase = get_supabase_client()
        response = supabase.table("interventions").select("*").execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/interventions")
async def create_intervention(request: Request):
    """Accept raw body to debug and handle any payload shape."""
    try:
        raw = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")

    try:
        supabase = get_supabase_client()

        data = {
            "id": valid_uuid(raw.get("id")),
            "exploitation_id": raw.get("exploitation_id"),
            "user_id": raw.get("user_id"),
            "parcelle_id": valid_uuid(raw.get("parcelle_id")),
            "date_intervention": raw.get("date_intervention"),
            "produit_nom": raw.get("produit_nom"),
            "produit_amm": raw.get("produit_amm"),
            "dose_appliquee": float(raw["dose_appliquee"]) if raw.get("dose_appliquee") is not None else None,
            "dose_homologuee": float(raw["dose_homologuee"]) if raw.get("dose_homologuee") is not None else None,
            "surface_traitee": float(raw["surface_traitee"]) if raw.get("surface_traitee") is not None else None,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            # synced is NOT sent to Supabase — client-side only
        }

        # Remove None values to avoid Supabase type errors
        data = {k: v for k, v in data.items() if v is not None}

        response = supabase.table("interventions").upsert(data).execute()
        return response.data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))