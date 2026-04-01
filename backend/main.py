from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import parcelles, interventions, produits, stock

app = FastAPI(title="FieldLog Pro API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    # allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(parcelles.router)
app.include_router(interventions.router)
app.include_router(produits.router)
app.include_router(stock.router)


@app.get("/")
def read_root():
    return {"message": "FieldLog Pro API is running", "version": "0.1.0"}