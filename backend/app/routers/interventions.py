from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from uuid import uuid4, UUID
from datetime import datetime
from app.db.database import get_supabase_client

router = APIRouter()


def valid_uuid(val: Optional[str]) -> str:
    if not val:
        return str(uuid4())
    try:
        UUID(val)
        return val
    except ValueError:
        return str(uuid4())


class InterventionSchema(BaseModel):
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
    synced: Optional[bool] = False
    updated_at: Optional[str] = None


@router.get("/interventions")
def get_interventions():
    try:
        supabase = get_supabase_client()
        response = supabase.table("interventions").select("*").execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/interventions")
def create_intervention(intervention: InterventionSchema):
    try:
        supabase = get_supabase_client()
        data = intervention.dict()
        data["id"] = valid_uuid(data.get("id"))
        # Keep parcelle_id as-is if valid UUID, otherwise None (never generate random)
        raw_pid = data.get("parcelle_id")
        if raw_pid:
            try:
                UUID(raw_pid)
                data["parcelle_id"] = raw_pid
            except (ValueError, AttributeError):
                data["parcelle_id"] = None
        else:
            data["parcelle_id"] = None
        data["updated_at"] = datetime.utcnow().isoformat()
        data.pop("synced", None)
        response = supabase.table("interventions").upsert(data).execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))