from sqlalchemy import (
    Column, String, Float, Boolean, DateTime, ForeignKey, JSON, Text
)
from sqlalchemy.orm import declarative_base
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime

Base = declarative_base()


class Parcelle(Base):
    __tablename__ = "parcelles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    exploitation_id = Column(String, nullable=True)
    user_id = Column(String, nullable=True)
    nom = Column(String, nullable=False)
    culture = Column(String, nullable=True)
    surface_ha = Column(Float, nullable=True)
    geojson = Column(JSON, nullable=True)
    synced = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class Intervention(Base):
    __tablename__ = "interventions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    exploitation_id = Column(String, nullable=True)
    user_id = Column(String, nullable=True)
    parcelle_id = Column(
        UUID(as_uuid=True), ForeignKey("parcelles.id"), nullable=True
    )
    date_intervention = Column(String, nullable=True)
    produit_nom = Column(String, nullable=True)
    produit_amm = Column(String, nullable=True)
    dose_appliquee = Column(Float, nullable=True)
    dose_homologuee = Column(Float, nullable=True)
    surface_traitee = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class Produit(Base):
    __tablename__ = "produits"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    amm = Column(String, unique=True, nullable=False, index=True)
    nom_commercial = Column(String, nullable=False)
    substance_active = Column(String, nullable=True)
    type_produit = Column(String, nullable=True)
    # herbicide | fongicide | insecticide | autre
    culture_cible = Column(Text, nullable=True)
    dose_homologuee = Column(Float, nullable=True)
    unite = Column(String, nullable=True)          # L/ha | kg/ha | g/ha
    ift_reference = Column(Float, default=1.0)
    updated_at = Column(DateTime, default=datetime.utcnow)


class Stock(Base):
    __tablename__ = "stock"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    exploitation_id = Column(String, nullable=True)
    user_id = Column(String, nullable=True)
    produit_amm = Column(String, ForeignKey("produits.amm"), nullable=True)
    produit_nom = Column(String, nullable=True)
    quantite = Column(Float, nullable=True)
    unite = Column(String, nullable=True)          # L | kg | g
    date_achat = Column(String, nullable=True)
    date_expiration = Column(String, nullable=True)
    lot = Column(String, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow)