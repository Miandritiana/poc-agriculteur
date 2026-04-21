# FieldLog Pro — Backend

API REST Python pour la gestion du cahier de culture phytosanitaire. Construite avec **FastAPI** et connectée à une base **PostgreSQL hébergée sur Supabase**.

## Stack

| Brique | Technologie |
|---|---|
| Framework | FastAPI 0.135 |
| Serveur | Uvicorn |
| ORM | SQLAlchemy (via supabase-py) |
| Migrations | Alembic |
| Base de données | PostgreSQL (Supabase) |
| Runtime | Python 3.11+ |

## Prérequis

- Python 3.11+
- Un projet Supabase actif (URL + clés API)

## Installation

```bash
cd backend
python -m venv .venv
source .venv/bin/activate      # Linux/macOS
# ou
.venv\Scripts\activate         # Windows

pip install -r requirements.txt
```

## Variables d'environnement

Créer un fichier `.env` à la racine de `backend/` :

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_API_KEY=<anon-public-key>
SUPABASE_SECRET_KEY=<service-role-secret-key>
```

Les clés sont disponibles dans le dashboard Supabase → Settings → API.

## Migrations

Appliquer les migrations Alembic pour créer les tables :

```bash
alembic upgrade head
```

Historique des migrations :
1. Création des tables `parcelles` et `interventions`
2. Ajout des tables `produits` (E-PHY) et `stock`
3. Timestamps sur `produits`
4. Champ `gtin` (code-barres EAN-13) sur `produits`
5. Champs `dar` et `dre` sur `interventions`
6. Champ `synced` sur `interventions`

## Import de la base E-PHY

Peupler la base avec les produits phytosanitaires de test :

```bash
python import_products.py
```

Ce script insère 100 produits (8 produits réels ANSES + 92 de synthèse pour le POC). Pour la production, remplacer par un import complet de la base E-PHY ANSES (open data XML).

## Lancement en développement

```bash
uvicorn main:app --reload --port 8000
```

L'API est accessible sur `http://localhost:8000`.  
La documentation interactive Swagger est disponible sur `http://localhost:8000/docs`.

## Endpoints

### Parcelles

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/parcelles` | Liste toutes les parcelles |
| `POST` | `/parcelles` | Créer / upsert une parcelle |

### Interventions

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/interventions` | Liste toutes les interventions |
| `POST` | `/interventions` | Créer / upsert une intervention |

### Produits E-PHY

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/produits` | Liste tous les produits |
| `GET` | `/produits/amm/{amm}` | Chercher par numéro AMM |
| `GET` | `/produits/gtin/{gtin}` | Chercher par code-barres EAN-13 |
| `POST` | `/produits` | Créer / upsert un produit |
| `PUT` | `/produits/{id}` | Mettre à jour un produit |
| `DELETE` | `/produits/{id}` | Supprimer un produit |

### Stock

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/stock` | Stock d'une exploitation (`?exploitation_id=`) |
| `GET` | `/stock/{id}` | Un article de stock |
| `POST` | `/stock` | Créer une entrée de stock |
| `PUT` | `/stock/{id}` | Mettre à jour une quantité |
| `DELETE` | `/stock/{id}` | Supprimer une entrée |

## Structure du projet

```
backend/
├── main.py                 # Point d'entrée FastAPI + CORS
├── app/
│   ├── db/
│   │   ├── database.py     # Connexion Supabase
│   │   └── models.py       # Modèles SQLAlchemy (Parcelle, Intervention, Produit, Stock)
│   └── routers/
│       ├── parcelles.py    # CRUD parcelles
│       ├── interventions.py # CRUD interventions
│       ├── produits.py     # CRUD produits E-PHY
│       └── stock.py        # CRUD stock
├── alembic/
│   └── versions/           # 6 fichiers de migration
├── import_products.py      # Seed base E-PHY
├── requirements.txt        # Dépendances Python
├── Dockerfile              # Image Docker
└── .env                    # Variables d'environnement (non versionné)
```

## Déploiement

### Docker

```bash
cd backend
docker build -t fieldlog-backend .
docker run -p 8000:8000 --env-file .env fieldlog-backend
```

### VPS / OVH Cloud / Scaleway

```bash
# Sur le serveur (Ubuntu 22.04+)
git clone <repo>
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # Renseigner les variables

# Lancer avec uvicorn en prod (derrière Nginx)
uvicorn main:app --host 0.0.0.0 --port 8000 --workers 2
```

Configurer Nginx comme reverse proxy avec HTTPS (Let's Encrypt) :

```nginx
server {
    listen 443 ssl;
    server_name api.fieldlog.example.com;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## Notes

- **CORS** : configuré en `allow_origins=["*"]` pour le POC. Restreindre à l'URL du frontend en production.
- **Upsert idempotent** : les endpoints POST utilisent un upsert par UUID (parcelles/interventions) ou par AMM (produits), rendant la synchronisation idempotente en cas de retry.
- **PDF serveur** : non implémenté dans ce POC (le PDF est généré côté client via jsPDF). À ajouter en V1 avec WeasyPrint ou ReportLab.
