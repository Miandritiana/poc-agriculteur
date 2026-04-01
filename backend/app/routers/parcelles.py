from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict
from typing import Optional, Any
from uuid import uuid4, UUID
from datetime import datetime, timezone
from app.db.database import get_supabase_client
import json


router = APIRouter()


def valid_uuid(val: Optional[Any]) -> str:
    if not val:
        return str(uuid4())
    try:
        UUID(str(val))
        return str(val)
    except (ValueError, AttributeError):
        return str(uuid4())

def to_str(val: Any) -> Optional[str]:
    return str(val) if val is not None else None


class ParcelleCreate(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: Optional[Any] = None
    exploitation_id: Optional[Any] = None
    user_id: Optional[Any] = None
    nom: str
    culture: Optional[str] = None
    surface_ha: Optional[float] = None
    geojson: Optional[Any] = None
    synced: Optional[bool] = None


@router.get("/parcelles")
def get_parcelles():
    try:
        supabase = get_supabase_client()
        response = supabase.table("parcelles").select("*").execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/parcelles")
def create_parcelle(body: ParcelleCreate):
    nom = (body.nom or "").strip()
    if not nom:
        raise HTTPException(status_code=400, detail="'nom' is required")

    try:
        supabase = get_supabase_client()

        # Normalize geojson: if it's a string, parse it
        geojson = body.geojson
        if isinstance(geojson, str):
            try:
                geojson = json.loads(geojson)
            except Exception:
                geojson = None

        data = {
            "id": valid_uuid(body.id),
            "exploitation_id": to_str(body.exploitation_id),
            "user_id": to_str(body.user_id),
            "nom": nom,
            "culture": body.culture,
            "surface_ha": body.surface_ha,
            "geojson": geojson,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            # synced is handled by Pydantic but NOT sent to Supabase
        }

        # Remove None values
        data = {k: v for k, v in data.items() if v is not None}

        response = supabase.table("parcelles").upsert(data).execute()
        return response.data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))