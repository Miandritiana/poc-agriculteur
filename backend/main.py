from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import parcelles, interventions

app = FastAPI(title="FieldLog Pro API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(parcelles.router)
app.include_router(interventions.router)


@app.get("/")
def read_root():
    return {"message": "FieldLog Pro API is running"}