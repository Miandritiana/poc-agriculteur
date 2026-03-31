from fastapi import APIRouter, HTTPException, Request
from uuid import uuid4, UUID
from datetime import datetime
from typing import Optional, Any
from app.db.database import get_supabase_client
import traceback
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/produits", tags=["produits"])


def valid_uuid(val: Optional[Any]) -> str:
    if not val:
        return str(uuid4())
    try:
        UUID(str(val))
        return str(val)
    except (ValueError, AttributeError):
        return str(uuid4())


# -- GET all --------------------------------------------------------------
@router.get("/")
def get_produits():
    try:
        supabase = get_supabase_client()
        response = (
            supabase.table("produits")
            .select("*")
            .order("nom_commercial")
            .execute()
        )
        return response.data
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# -- GET by AMM -----------------------------------------------------------
@router.get("/amm/{amm}")
def get_produit_by_amm(amm: str):
    try:
        supabase = get_supabase_client()
        response = (
            supabase.table("produits").select("*").eq("amm", amm).execute()
        )
        if not response.data:
            raise HTTPException(
                status_code=404, detail=f"Produit AMM {amm} non trouvé"
            )
        return response.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# -- GET by ID ------------------------------------------------------------
@router.get("/{produit_id}")
def get_produit(produit_id: str):
    try:
        supabase = get_supabase_client()
        response = (
            supabase.table("produits")
            .select("*")
            .eq("id", produit_id)
            .execute()
        )
        if not response.data:
            raise HTTPException(status_code=404, detail="Produit non trouvé")
        return response.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# POST create
@router.post("/")
async def create_produit(request: Request):
    try:
        raw = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")

    try:
        supabase = get_supabase_client()
        data = {
            "id": valid_uuid(raw.get("id")),
            "amm": raw.get("amm", "").strip(),
            "nom_commercial": raw.get("nom_commercial", "").strip(),
            "substance_active": raw.get("substance_active"),
            "type_produit": raw.get("type_produit"),
            "culture_cible": raw.get("culture_cible"),
            "dose_homologuee": (
                float(raw["dose_homologuee"])
                if raw.get("dose_homologuee") is not None
                else None
            ),
            "unite": raw.get("unite"),
            "ift_reference": float(raw.get("ift_reference", 1.0)),
            "updated_at": datetime.utcnow().isoformat(),
        }
        data = {k: v for k, v in data.items() if v is not None}
        response = supabase.table("produits").upsert(data).execute()
        return response.data
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# -- PUT update -----------------------------------------------------------
@router.put("/{produit_id}")
async def update_produit(produit_id: str, request: Request):
    try:
        raw = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")

    try:
        supabase = get_supabase_client()
        raw["updated_at"] = datetime.utcnow().isoformat()
        raw.pop("id", None)
        raw.pop("synced", None)
        response = (
            supabase.table("produits")
            .update(raw)
            .eq("id", produit_id)
            .execute()
        )
        if not response.data:
            raise HTTPException(status_code=404, detail="Produit non trouvé")
        return response.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# -- DELETE ---------------------------------------------------------------
@router.delete("/{produit_id}")
def delete_produit(produit_id: str):
    try:
        supabase = get_supabase_client()
        supabase.table("produits").delete().eq("id", produit_id).execute()
        return {"message": "Produit supprimé"}
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))