from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, Any
from uuid import uuid4, UUID
from datetime import datetime, timezone
from app.db.database import get_supabase_client

router = APIRouter()


def valid_uuid(val: Optional[Any]) -> str:
    if not val:
        return str(uuid4())
    try:
        UUID(str(val))
        return str(val)
    except (ValueError, AttributeError):
        return str(uuid4())


class InterventionCreate(BaseModel):
    id: Optional[str] = None
    exploitation_id: Optional[str] = None
    user_id: Optional[str] = None
    parcelle_id: Optional[str] = None
    date_intervention: Optional[str] = None
    produit_nom: Optional[str] = None
    produit_amm: Optional[str] = None
    dose_appliquee: Optional[float] = None
    dose_homologuee: Optional[float] = None
    surface_traitee: Optional[float] = None

    class Config:
        extra = "allow"


@router.get("/interventions")
def get_interventions():
    try:
        supabase = get_supabase_client()
        response = supabase.table("interventions").select("*").execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/interventions")
def create_intervention(body: InterventionCreate):
    try:
        supabase = get_supabase_client()

        data = {
            "id": valid_uuid(body.id),
            "exploitation_id": body.exploitation_id,
            "user_id": body.user_id,
            "parcelle_id": body.parcelle_id or None,
            "date_intervention": body.date_intervention,
            "produit_nom": body.produit_nom,
            "produit_amm": body.produit_amm,
            "dose_appliquee": body.dose_appliquee,
            "dose_homologuee": body.dose_homologuee,
            "surface_traitee": body.surface_traitee,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            # synced is NOT sent to Supabase — client-side only
        }

        # Remove None values to avoid Supabase type errors
        data = {k: v for k, v in data.items() if v is not None}

        response = supabase.table("interventions").upsert(data).execute()
        return response.data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))