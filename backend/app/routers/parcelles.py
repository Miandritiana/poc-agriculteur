from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from uuid import UUID, uuid4
from datetime import datetime
from app.db.database import get_supabase_client

router = APIRouter()


class ParcelleSchema(BaseModel):
    id: Optional[str] = None
    exploitation_id: Optional[str] = None
    user_id: Optional[str] = None
    nom: str
    culture: Optional[str] = None
    surface_ha: Optional[float] = None
    geojson: Optional[dict] = None
    synced: Optional[bool] = False
    updated_at: Optional[str] = None


@router.get("/parcelles")
def get_parcelles():
    supabase = get_supabase_client()
    response = supabase.table("parcelles").select("*").execute()
    return response.data


@router.post("/parcelles")
def create_parcelle(parcelle: ParcelleSchema):
    supabase = get_supabase_client()
    data = parcelle.dict()
    data["id"] = data.get("id") or str(uuid4())
    data["updated_at"] = datetime.utcnow().isoformat()
    response = supabase.table("parcelles").upsert(data).execute()
    return response.data
