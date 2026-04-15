# FieldLog Pro — Frontend

Application web progressive (PWA) offline-first pour la gestion du cahier de culture phytosanitaire. Construite avec **Next.js 16 + React 19**.

## Stack

| Brique | Technologie |
|---|---|
| Framework | Next.js 16.2 (App Router) |
| UI | React 19 + Tailwind CSS |
| Stockage offline | Dexie v4 (IndexedDB) |
| Cartographie | MapLibre GL + Mapbox GL Draw |
| Scanner | BarcodeDetector natif + ZBar WASM |
| PDF | jsPDF + jsPDF-AutoTable |
| PWA | next-pwa + Service Worker manuel |
| Sync | Custom bidirectionnel (lib/sync.ts) |

## Prérequis

- Node.js ≥ 18
- npm ≥ 9
- Backend FastAPI démarré (voir `/backend/README.md`)

## Installation

```bash
cd frontend
npm install
```

## Lancement en développement

```bash
npm run dev
```

L'application est accessible sur `http://localhost:3000`.

> **Note caméra** : le scanner de code-barres requiert HTTPS ou `localhost`. Sur un réseau local, utiliser un tunnel ngrok :
> ```bash
> ngrok http 3000
> ```
> L'URL ngrok est acceptée automatiquement (wildcard configurée dans `next.config.ts`).

## Variables d'environnement

Créer un fichier `.env.local` à la racine de `frontend/` :

```env
# URL du backend FastAPI (par défaut : http://127.0.0.1:8000)
BACKEND_URL=http://127.0.0.1:8000
```

En production, adapter `BACKEND_URL` à l'URL du backend déployé.

## Build de production

```bash
npm run build
npm start
```

Le build génère le Service Worker, les assets statiques et le manifest PWA dans `public/`.

## Structure du projet

```
frontend/
├── app/                    # Pages (Next.js App Router)
│   ├── page.tsx            # Accueil / carte
│   ├── map/page.tsx        # Gestion des parcelles
│   ├── intervention/       # Saisie d'intervention (4 étapes)
│   ├── ift/page.tsx        # Tableau de bord IFT
│   ├── export/page.tsx     # Export PDF
│   └── api/wfs/route.ts    # Proxy IGN WFS (parcelles RPG)
├── components/
│   ├── BarcodeScanner.tsx  # Scanner EAN-13 (natif + ZBar WASM)
│   ├── Map.tsx             # Carte MapLibre + dessin polygone
│   ├── Navbar.tsx          # Navigation + statut sync + install PWA
│   └── PDFExport.tsx       # Composant export (wrapper)
├── lib/
│   ├── db.ts               # Schéma Dexie (IndexedDB)
│   ├── sync.ts             # Moteur de synchronisation bidirectionnel
│   ├── ift.ts              # Calcul IFT
│   ├── ephy-products.ts    # Lookup produits E-PHY (local + API)
│   └── pdf-generator.ts    # Génération PDF (jsPDF)
├── hooks/
│   ├── use-sync.ts         # État de synchronisation (hook React)
│   ├── use-dexie-query.ts  # Query Dexie réactif
│   └── use-pwa.ts          # Détection PWA + prompt installation
├── public/
│   ├── sw.js               # Service Worker manuel
│   ├── manifest.json       # Manifest PWA
│   └── icons/              # Icônes 192x192 + 512x512
└── next.config.ts          # Config Next.js + PWA + Webpack WASM
```

## Architecture offline

Toutes les données métier sont stockées localement dans **IndexedDB** via Dexie (parcelles, interventions, produits E-PHY, stock). La synchronisation avec le backend se déclenche :

- Automatiquement toutes les **30 secondes**
- À la **reconnexion réseau** (`online` event)
- Via le **Background Sync** du Service Worker (Android Chrome)

Le Service Worker (`public/sw.js`) met en cache :
- L'App Shell (toutes les pages)
- Les assets statiques Next.js (StaleWhileRevalidate)
- Les tuiles cartographiques MapLibre (CacheFirst, 7 jours)
- Les réponses API backend (NetworkFirst, 24h)

## Déploiement

### Vercel (recommandé pour le POC)

```bash
# Depuis la racine du dépôt
vercel --cwd frontend
```

Configurer la variable `BACKEND_URL` dans les paramètres du projet Vercel.

### Docker / VPS

```bash
cd frontend
npm run build
npm start  # Lance sur le port 3000
```

Servir derrière un reverse proxy (Nginx/Caddy) avec HTTPS obligatoire pour le Service Worker et la caméra.

## Notes importantes

- **`reactStrictMode: false`** : désactivé intentionnellement pour la compatibilité avec `getUserMedia` (la caméra se casse avec le double-montage StrictMode en dev).
- **WASM ZBar** : le fichier `public/zbar.wasm` (~500 KB) est requis pour le fallback scanner sur les navigateurs sans `BarcodeDetector` natif.
- **exploitation_id / user_id** : câblés en dur (`poc-exploit` / `default-user`) pour le POC. À remplacer par un contexte d'authentification en V1.
