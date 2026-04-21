import sys
import os

# Add the backend directory to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.routers.interventions import InterventionCreate, to_str
from pydantic import ValidationError

def test_model():
    print("Testing InterventionCreate model with various payloads...")
    
    # 1. Payload with 'synced' field (previously causing 422 if not defined)
    payload_with_synced = {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "exploitation_id": "default-exploitation",
        "user_id": "default-user",
        "parcelle_id": "parcelle-123",
        "date_intervention": "2024-03-31",
        "produit_nom": "Test Product",
        "produit_amm": "1234567",
        "dose_appliquee": 10.5,
        "dose_homologuee": 12.0,
        "surface_traitee": 1.5,
        "synced": False
    }
    
    try:
        m = InterventionCreate(**payload_with_synced)
        print("SUCCESS: Payload with 'synced' field accepted.")
    except ValidationError as e:
        print(f"FAILURE: Payload with 'synced' field rejected: {e}")

    # 2. Payload with integer IDs (Dexie auto-increment)
    payload_with_ints = {
        "id": 1,
        "exploitation_id": "default-exploitation",
        "user_id": "default-user",
        "parcelle_id": 42,  # Integer!
        "date_intervention": "2024-03-31",
        "produit_nom": "Test Product",
        "produit_amm": "1234567",
        "dose_appliquee": 10.5,
        "dose_homologuee": 12.0,
        "surface_traitee": 1.5
    }
    
    try:
        m = InterventionCreate(**payload_with_ints)
        print("SUCCESS: Payload with integer IDs accepted by model (Any type).")
        # Test normalization
        norm_parcelle_id = to_str(m.parcelle_id)
        print(f"   Normalized parcelle_id: {norm_parcelle_id} (type: {type(norm_parcelle_id)})")
        if norm_parcelle_id == "42":
            print("   Normalization correct.")
        else:
            print(f"   Normalization failed: expected '42', got {norm_parcelle_id}")
    except ValidationError as e:
        print(f"FAILURE: Payload with integer IDs rejected: {e}")

    # 3. Payload with extra unknown fields (extra='allow')
    payload_extra = {
        **payload_with_synced,
        "unknown_field": "some-value"
    }
    try:
        m = InterventionCreate(**payload_extra)
        print("SUCCESS: Payload with unknown extra fields accepted.")
    except ValidationError as e:
        print(f"FAILURE: Payload with extra fields rejected: {e}")

if __name__ == "__main__":
    test_model()
