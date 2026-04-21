from fastapi import APIRouter, HTTPException, Request
from uuid import uuid4, UUID
from datetime import datetime
from typing import Optional, Any
from app.db.database import get_supabase_client
import traceback
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/stock", tags=["stock"])


def valid_uuid(val: Optional[Any]) -> str:
    if not val:
        return str(uuid4())
    try:
        UUID(str(val))
        return str(val)
    except (ValueError, AttributeError):
        return str(uuid4())


# ── GET all (filtered by exploitation) ───────────────────────────────────────
@router.get("/")
def get_stock(exploitation_id: Optional[str] = None):
    try:
        supabase = get_supabase_client()
        query = supabase.table("stock").select(
            "*, produits(nom_commercial, substance_active, type_produit)"
        )
        if exploitation_id:
            query = query.eq("exploitation_id", exploitation_id)
        response = query.order("updated_at", desc=True).execute()
        return response.data
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# ── GET by ID ────────────────────────────────────────────────────────────────
@router.get("/{stock_id}")
def get_stock_item(stock_id: str):
    try:
        supabase = get_supabase_client()
        response = (
            supabase.table("stock").select("*").eq("id", stock_id).execute()
        )
        if not response.data:
            raise HTTPException(status_code=404, detail="Stock non trouvé")
        return response.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# ── POST create ──────────────────────────────────────────────────────────────
@router.post("/")
async def create_stock(request: Request):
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
            "produit_amm": raw.get("produit_amm"),
            "produit_nom": raw.get("produit_nom"),
            "quantite": (
                float(raw["quantite"])
                if raw.get("quantite") is not None
                else None
            ),
            "unite": raw.get("unite"),
            "date_achat": raw.get("date_achat"),
            "date_expiration": raw.get("date_expiration"),
            "lot": raw.get("lot"),
            "updated_at": datetime.utcnow().isoformat(),
        }
        data = {k: v for k, v in data.items() if v is not None}
        response = supabase.table("stock").upsert(data).execute()
        return response.data
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# ── PUT update (e.g. after using product — reduce quantity) ──────────────────
@router.put("/{stock_id}")
async def update_stock(stock_id: str, request: Request):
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
            supabase.table("stock").update(raw).eq("id", stock_id).execute()
        )
        if not response.data:
            raise HTTPException(status_code=404, detail="Stock non trouvé")
        return response.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# ── DELETE ───────────────────────────────────────────────────────────────────
@router.delete("/{stock_id}")
def delete_stock(stock_id: str):
    try:
        supabase = get_supabase_client()
        supabase.table("stock").delete().eq("id", stock_id).execute()
        return {"message": "Stock supprimé"}
    except Exception as e:
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))