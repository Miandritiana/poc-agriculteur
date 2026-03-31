from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from uuid import uuid4, UUID
from datetime import datetime
from app.db.database import get_supabase_client

router = APIRouter()


def valid_uuid(val: Optional[str]) -> str:
    """Return val if it is a valid UUID, otherwise generate a new one."""
    if not val:
        return str(uuid4())
    try:
        UUID(val)
        return val
    except ValueError:
        return str(uuid4())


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
    try:
        supabase = get_supabase_client()
        response = supabase.table("parcelles").select("*").execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/parcelles")
def create_parcelle(parcelle: ParcelleSchema):
    try:
        supabase = get_supabase_client()
        data = parcelle.dict()
        data["id"] = valid_uuid(data.get("id"))
        data["updated_at"] = datetime.utcnow().isoformat()
        data.pop("synced", None)
        response = supabase.table("parcelles").upsert(data).execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))