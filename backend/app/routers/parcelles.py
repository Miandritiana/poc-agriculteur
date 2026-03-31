from fastapi import APIRouter, HTTPException, Request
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


@router.get("/parcelles")
def get_parcelles():
    try:
        supabase = get_supabase_client()
        response = supabase.table("parcelles").select("*").execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/parcelles")
async def create_parcelle(request: Request):
    try:
        raw = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")

    nom = (raw.get("nom") or "").strip()
    if not nom:
        raise HTTPException(status_code=400, detail="'nom' is required")

    try:
        supabase = get_supabase_client()

        data = {
            "id": valid_uuid(raw.get("id")),
            "exploitation_id": raw.get("exploitation_id"),
            "user_id": raw.get("user_id"),
            "nom": nom,
            "culture": raw.get("culture"),
            "surface_ha": float(raw["surface_ha"]) if raw.get("surface_ha") is not None else None,
            "geojson": raw.get("geojson"),
            "updated_at": datetime.now(timezone.utc).isoformat(),
            # synced is NOT sent to Supabase — client-side only
        }

        # Remove None values
        data = {k: v for k, v in data.items() if v is not None}

        response = supabase.table("parcelles").upsert(data).execute()
        return response.data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))