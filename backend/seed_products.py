import os
from supabase import create_client
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")

supabase = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY)

# Map existing IDs to their new GTINs
updates = [
    {"id": "95ce2e33-7e48-4a41-b657-3f8db1f3914a", "gtin": "5411773123456"},
    {"id": "34e104e7-400d-4592-8822-1dcd1d7318ff", "gtin": "3167123456789"},
    {"id": "64197e42-990a-4a65-8b43-441d8e136894", "gtin": "3456789012345"},
]

for up in updates:
    print(f"Updating product {up['id']} with GTIN {up['gtin']}...")
    try:
        supabase.table("produits").update({"gtin": up["gtin"]}).eq("id", up["id"]).execute()
    except Exception as e:
        print(f"Error updating {up['id']}: {e}")

print("Done.")
