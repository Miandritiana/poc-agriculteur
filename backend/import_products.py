import os
import uuid
import random
from datetime import datetime
from supabase import create_client
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SECRET_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("Error: SUPABASE_URL or SUPABASE_SECRET_KEY not found in .env")
    exit(1)

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

PRODUCTS = [
    {"amm": "2010464", "nom": "ROUNDUP ULTRA", "sa": "Glyphosate", "type": "herbicide", "dose": 3.0, "unite": "L/ha", "gtin": "5411773123456"},
    {"amm": "2020088", "nom": "ATLANTIS WG", "sa": "Mesosulfuron-methyl, Iodosulfuron-methyl-sodium", "type": "herbicide", "dose": 0.5, "unite": "kg/ha", "gtin": "3167123456789"},
    {"amm": "2010375", "nom": "KARATE ZEON", "sa": "Lambda-cyhalothrine", "type": "insecticide", "dose": 0.05, "unite": "L/ha", "gtin": "3456789012345"},
    {"amm": "9900247", "nom": "FOSTIN", "sa": "Fosyline", "type": "fongicide", "dose": 1.5, "unite": "L/ha", "gtin": "3328210056781"},
    {"amm": "2090076", "nom": "ADEXAR", "sa": "Fluxapyroxad, Epoxiconazole", "type": "fongicide", "dose": 2.0, "unite": "L/ha", "gtin": "3605910012349"},
    {"amm": "2110123", "nom": "CHLORO-PRO", "sa": "Chlorothalonil", "type": "fongicide", "dose": 1.0, "unite": "L/ha", "gtin": "3328210456123"},
    {"amm": "2180456", "nom": "LIBRA", "sa": "Propyzamide", "type": "herbicide", "dose": 1.8, "unite": "L/ha", "gtin": "5411773098765"},
    {"amm": "2150987", "nom": "ORIUS 200 EW", "sa": "Tebuconazole", "type": "fongicide", "dose": 1.25, "unite": "L/ha", "gtin": "3167123112233"},
]

for i in range(len(PRODUCTS) + 1, 101):
    type_p = random.choice(["herbicide", "fongicide", "insecticide", "regulateur"])
    unite = "L/ha" if type_p != "regulateur" else "kg/ha"
    PRODUCTS.append({
        "amm": f"220{i:04d}",
        "nom": f"PROD-TECH {i}",
        "sa": f"Substance-{i}",
        "type": type_p,
        "dose": round(random.uniform(0.1, 5.0), 2),
        "unite": unite,
        "gtin": f"3000000{i:06d}"
    })

def import_products():
    print("Deleting existing products for a clean seed...")
    try:
        # Delete all - requires a filter, eq("id", "...") would be hard, so we use eq(True, True) if allowed or just a broad eq
        # postgrest delete requires a filter. We'll use neq("id", "00000000-0000-0000-0000-000000000000")
        supabase.table("produits").delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()
    except Exception as e:
        print(f"Delete failed (might be empty or missing permission): {e}")

    print(f"Bulk inserting {len(PRODUCTS)} products...")
    batch = []
    for p in PRODUCTS:
        batch.append({
            "id": str(uuid.uuid4()),
            "amm": p["amm"],
            "nom_commercial": p["nom"],
            "substance_active": p["sa"],
            "type_produit": p["type"],
            "dose_homologuee": p["dose"],
            "unite": p["unite"],
            "gtin": p["gtin"],
            "updated_at": datetime.now().isoformat()
        })
    
    try:
        supabase.table("produits").insert(batch).execute()
        print("Successfully imported all products.")
    except Exception as e:
        print(f"Error during bulk import: {e}")

if __name__ == "__main__":
    import_products()
