from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict
from typing import Optional
from uuid import uuid4, UUID
from app.db.database import get_supabase_client

router = APIRouter()


def valid_uuid(val: object) -> str:
    if not val:
        return str(uuid4())
    try:
        UUID(str(val))
        return str(val)
    except (ValueError, AttributeError):
        return str(uuid4())


def to_str(val: object) -> str | None:
    return str(val) if val is not None else None


class InterventionCreate(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: object | None = None
    exploitation_id: object | None = None
    user_id: object | None = None
    parcelle_id: object | None = None
    date_intervention: Optional[str] = None
    produit_nom: Optional[str] = None
    produit_amm: Optional[str] = None
    dose_appliquee: Optional[float] = None
    dose_homologuee: Optional[float] = None
    surface_traitee: Optional[float] = None
    dar: Optional[int] = None
    dre: Optional[int] = None
    created_at: Optional[str] = None
    synced: Optional[bool] = None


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
            "exploitation_id": to_str(body.exploitation_id),
            "user_id": to_str(body.user_id),
            "parcelle_id": to_str(body.parcelle_id),
            "date_intervention": body.date_intervention,
            "produit_nom": body.produit_nom,
            "produit_amm": body.produit_amm,
            "dose_appliquee": body.dose_appliquee,
            "dose_homologuee": body.dose_homologuee,
            "surface_traitee": body.surface_traitee,
            "dar": body.dar,
            "dre": body.dre,
            "created_at": body.created_at,
            # synced is handled by Pydantic but NOT sent to Supabase
        }

        # Remove None values to avoid Supabase type errors
        data = {k: v for k, v in data.items() if v is not None}

        response = supabase.table("interventions").upsert(data).execute()
        return response.data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
