from sqlalchemy import (
    Column,
    String,
    Integer,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
    JSON,
    Text,
    func
)
from sqlalchemy.orm import declarative_base
from sqlalchemy.dialects.postgresql import UUID
import uuid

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
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now())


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
    dar = Column(Integer, nullable=True)  # Délai Avant Récolte (jours)
    dre = Column(Integer, nullable=True)  # Délai de Rentrée (heures)
    synced = Column(Boolean, default=False)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now())


class Produit(Base):
    __tablename__ = "produits"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    amm = Column(String, unique=True, nullable=False, index=True)
    gtin = Column(String, nullable=True, index=True)  # EAN-13 code
    nom_commercial = Column(String, nullable=False)
    substance_active = Column(String, nullable=True)
    type_produit = Column(String, nullable=True)
    # herbicide | fongicide | insecticide | autre
    culture_cible = Column(Text, nullable=True)
    dose_homologuee = Column(Float, nullable=True)
    unite = Column(String, nullable=True)          # L/ha | kg/ha | g/ha
    ift_reference = Column(Float, default=1.0)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now())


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
    updated_at = Column(DateTime, server_default=func.now())
