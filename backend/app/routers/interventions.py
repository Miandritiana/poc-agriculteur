from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from uuid import uuid4
from datetime import datetime
from app.db.database import get_supabase_client

router = APIRouter()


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
    updated_at: Optional[str] = None


@router.get("/interventions")
def get_interventions():
    supabase = get_supabase_client()
    response = supabase.table("interventions").select("*").execute()
    return response.data


@router.post("/interventions")
def create_intervention(intervention: InterventionSchema):
    supabase = get_supabase_client()
    data = intervention.dict()
    data["id"] = data.get("id") or str(uuid4())
    data["updated_at"] = datetime.utcnow().isoformat()
    response = supabase.table("interventions").upsert(data).execute()
    return response.data
