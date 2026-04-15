# Note Technique — FieldLog Pro POC
**Version** 1.0 — Avril 2026  
**Projet** : Cahier de culture numérique offline-first  
**Client** : FV INVEST (Frédéric Vignolet) — Confidentiel BPC Kambio / Léa Nature  
**Équipe** : The Next Mind

---

## 1. Choix techniques

### Frontend — Next.js PWA

L'application est construite en **Next.js 16 (App Router) + React 19**, déployable comme Progressive Web App. Ce choix permet de couvrir iOS et Android sans développement natif, et de réutiliser la base de code en V1 lors de la migration vers React Native (le backend FastAPI reste identique).

**Stockage offline — Dexie (IndexedDB) :** Toutes les données métier (parcelles, interventions, produits E-PHY, stock) sont persistées localement via Dexie v4, une surcouche typée sur IndexedDB. Le schéma a évolué en 7 versions au fil du POC. Les données survivent aux redémarrages navigateur et aux coupures réseau.

**Moteur de synchronisation — lib/sync.ts :** La synchronisation est bidirectionnelle (push → pull). Elle se déclenche automatiquement toutes les 30 secondes, à la reconnexion réseau (`online` event), et via le Background Sync du Service Worker. La phase pull s'exécute systématiquement même si le push échoue, garantissant que les données serveur restent accessibles.

**Cartographie — MapLibre GL + IGN WFS :** MapLibre GL (alternative open-source à Mapbox) affiche trois couches : tuiles OpenStreetMap/IGN satellite, les parcelles RPG officielles (IGN WFS), et les parcelles utilisateur depuis Dexie. Le dessin de polygones repose sur Mapbox GL Draw avec calcul de surface via formule de Haversine.

**Scanner — BarcodeDetector natif + ZBar WASM :** Une stratégie à deux moteurs est implémentée : l'API native `BarcodeDetector` (Chrome/Android, iOS 17.2+) en priorité, et le décodeur ZBar compilé en WASM (`@undecaf/zbar-wasm`) en fallback. Un circuit breaker à 5 erreurs bascule automatiquement vers la saisie manuelle du numéro AMM.

**Export PDF — jsPDF + autoTable :** Les deux exports (Registre Phytosanitaire et Rapport IFT) sont générés entièrement côté client, sans dépendance serveur. Cela garantit le fonctionnement hors ligne.

**Service Worker — manuel (public/sw.js) :** Le Service Worker auto-généré de `next-pwa` a été désactivé (`disable: true`) suite à des erreurs 404 en développement. Un SW manuel implémente les stratégies de cache adaptées à chaque ressource : StaleWhileRevalidate pour les assets statiques (évite les `ChunkLoadError` offline), CacheFirst pour les tuiles cartographiques (TTL 7 jours), NetworkFirst avec fallback pour les pages et l'API.

### Backend — FastAPI + Supabase

L'API est en **FastAPI (Python 3.11)**, connectée à une base **PostgreSQL hébergée sur Supabase**. Les schémas sont gérés via **Alembic** (6 migrations au total). La documentation OpenAPI (Swagger) est auto-générée par FastAPI à `/docs`.

Les quatre ressources exposées sont : `parcelles`, `interventions`, `produits` (base E-PHY), `stock`. Le pattern d'upsert (insert-or-replace par UUID ou AMM) garantit l'idempotence des synchronisations multiples.

La base E-PHY est alimentée via un script d'import (`import_products.py`) qui charge les produits phytosanitaires avec leur numéro AMM, GTIN (code-barres EAN-13), substance active, dose homologuée, et IFT de référence.

---

## 2. Problèmes rencontrés

| Problème | Cause | Solution appliquée |
|---|---|---|
| `ChunkLoadError` en mode offline | Next.js génère des chunk JS avec hash changeant, le SW ne les pré-cacheait pas | Stratégie StaleWhileRevalidate sur `/_next/static/**` dans le SW manuel |
| `AbortError` caméra avec React StrictMode | StrictMode double-monte les effets → deux appels `getUserMedia` concurrents | `reactStrictMode: false` dans next.config.ts |
| Mauvais chemin du WASM ZBar | Emscripten résout `zbar.wasm` relativement au chemin du chunk webpack, incorrect en prod | Interception de `fetch()` dans BarcodeScanner pour rediriger vers `/zbar.wasm` |
| IGN WFS layer introuvable | IGN a renommé ses couches WFS en 2024 | Fallback séquentiel sur 3 noms de couche dans le proxy `/api/wfs` |
| Dexie non compatible SSR | Next.js exécute les imports client côté serveur au build | Initialisation conditionnelle `typeof window !== 'undefined'` |
| FK violation à la sync | Intervention envoyée avant que la parcelle parente soit confirmée côté serveur | Détection de l'erreur FK → re-marquage de la parcelle pour re-sync |
| IDs numériques Dexie vs UUIDs backend | Dexie auto-incrémente les IDs en entiers, le backend attend des UUIDs | Conversion et réconciliation des IDs dans sync.ts à la réception de la réponse serveur |

---

## 3. Analyse des points critiques demandés

### 3.1 Fiabilité de la synchronisation offline

**Niveau de fiabilité : moyen-élevé pour le POC, insuffisant pour la production.**

Le mécanisme fonctionne correctement dans les scénarios courants (coupure brève, reprise sur wifi). Les points de fragilité identifiés :

- **Conflit de données** : la stratégie est "last-write-wins" via upsert Supabase. En cas d'édition simultanée sur deux appareils (ex. responsable + saisonnier), la dernière synchronisation écrase silencieusement la précédente. Pour la V1, un champ `updated_at` côté client + logique de merge sera nécessaire.
- **Sync partielle** : si le push d'une intervention réussit mais que le réseau tombe avant la confirmation, la prochaine sync re-enverra le même enregistrement. L'upsert par UUID empêche le doublon, mais l'état `synced` local peut rester faux provisoirement.
- **Ordre des entités** : le push est ordonné (parcelles → interventions → stock) pour respecter les contraintes FK. Un rollback partiel n'est pas géré : si la parcelle est acceptée mais l'intervention rejetée, elle reste en attente lors du cycle suivant.
- **Background Sync navigateur** : supporté sur Chrome/Android, non supporté sur Safari iOS (les PWA sur iOS n'ont pas accès à Background Sync). Sur iOS, la sync ne se produit que lorsque l'app est ouverte.

### 3.2 Qualité de la correspondance GTIN ↔ E-PHY

**Niveau de qualité : limité par la base de données de seed.**

La correspondance fonctionne techniquement : le scan EAN-13 interroge la table `produits` par index `gtin`, avec fallback sur l'API backend si la base locale est vide. Les problèmes identifiés :

- **Base E-PHY incomplète** : le POC utilise 100 produits (8 réels + 92 générés avec des GTINs aléatoires). La vraie base E-PHY ANSES contient ~7 000 produits autorisés. Pour la V1, un import complet de la base ANSES (disponible en open data XML/CSV) est indispensable.
- **GTIN non renseigné** : beaucoup de produits E-PHY n'ont pas de code-barres EAN-13 dans la base officielle. La saisie manuelle du numéro AMM reste le chemin principal fiable.
- **Cohérence GTIN** : les GTINs de la base seed sont des chaînes aléatoires non validées (pas de checksum EAN-13 vérifié). En production, une validation du digit de contrôle est requise.
- **Produit non trouvé** : si le GTIN ne correspond à aucun produit, l'utilisateur bascule sur la recherche textuelle. Ce fallback est implémenté mais son UX peut être amélioré (affichage d'un message explicite).

### 3.3 Performance du scan via navigateur

**Niveau de performance : acceptable sur Android Chrome, dégradé sur iOS Safari.**

- **Chrome/Android** : l'API `BarcodeDetector` native est très performante (scan en < 300 ms, sans WASM). Testé sur des codes EAN-13 standards.
- **iOS 17.2+** : `BarcodeDetector` est disponible mais son implémentation WebKit est plus lente (~800 ms) et moins robuste sur les codes partiellement lisibles.
- **Fallback ZBar WASM** : le décodeur WASM est efficace mais le chargement initial du binaire (~500 KB) introduit un délai de 1-2 secondes à la première ouverture du scanner. Les scans suivants sont rapides.
- **Conditions terrain** : la qualité du scan se dégrade nettement avec un éclairage insuffisant, un emballage plastifié (reflets), ou un code abîmé. Le circuit breaker (5 échecs → saisie manuelle) est une sécurité nécessaire mais le seuil peut être trop bas pour des conditions difficiles.
- **Limitations iOS** : sur iOS < 17.2, `BarcodeDetector` est absent, seul ZBar WASM fonctionne. Les versions iOS < 16.4 ne supportent pas les PWA hors Safari (pas d'installation Add to Home Screen depuis Chrome iOS).

### 3.4 Performance de la cartographie sur mobile

**Niveau de performance : bon sur mobile récent, lent sur entrée de gamme.**

- **Chargement initial** : MapLibre + les tuiles de base se chargent en ~2-3 secondes sur 4G. Sur réseau dégradé (Edge), le premier rendu peut prendre 8-10 secondes.
- **Tuiles offline** : les tuiles MapLibre demo (demotiles.maplibre.org) sont mises en cache CacheFirst (7 jours). Une fois visitée, la zone reste consultable offline. En revanche, les tuiles IGN satellite ne sont pas pré-cachées — elles disparaissent hors ligne.
- **Couche RPG IGN** : la requête WFS IGN (rayon 2 km autour du GPS) prend 1-3 secondes selon le réseau. Les résultats sont mis en cache localement (clé lat/lng arrondie, TTL 24h dans le Service Worker).
- **Dessin de polygones** : le dessin via Mapbox GL Draw est fluide sur mobile récent (iPhone 12+, Android mid-range 2022+). Sur entrée de gamme (2+ Go RAM), des ralentissements sont observés lors de l'édition de polygones complexes (> 20 sommets).
- **Limitation** : pas de pré-cache des tuiles pour une zone géographique définie. L'agriculteur doit avoir navigué sur sa zone en ligne pour bénéficier du cache.

### 3.5 Points bloquants identifiés

| Point bloquant | Impact | Recommandation V1 |
|---|---|---|
| **Pas d'authentification** | Toutes les données sont partagées sous `exploitation_id = 'poc-exploit'` et `user_id = 'default-user'`. Aucune isolation des données entre utilisateurs. | Implémenter Supabase Auth (JWT) en priorité absolue avant tout déploiement multi-utilisateur |
| **Base E-PHY incomplète** (100 produits vs ~7 000) | La correspondance GTIN → produit échoue pour la quasi-totalité des produits réels | Automatiser l'import E-PHY depuis la source ANSES (XML open data) |
| **PDF serveur absent** | Seul le PDF client (jsPDF) est implémenté. Le livrable demandait un endpoint WeasyPrint côté backend. | Ajouter un router `/pdf` FastAPI avec WeasyPrint ou ReportLab en V1 |
| **Background Sync iOS** | Sur Safari iOS, la sync ne se produit qu'en avant-plan. Les données saisies offline ne remontent qu'à la prochaine ouverture de l'app. | Documenter la limitation ; envisager React Native (accès Background Tasks) en V1 |
| **Pas de gestion multi-exploitation** | Le code est câblé sur un `exploitation_id` fixe. Un même téléphone ne peut pas gérer plusieurs exploitations. | Paramétrer l'exploitation à la connexion (avec auth) |

---

## 4. Recommandations pour la V1

1. **Authentification Supabase Auth** : JWT par exploitation, Row-Level Security PostgreSQL pour isoler les données.
2. **Import E-PHY complet** : Script de synchronisation hebdomadaire depuis les données ANSES open data (XML), avec versioning de la base et notification de mise à jour.
3. **Migration React Native** : Le backend FastAPI est réutilisable tel quel. Le frontend Next.js a servi de prototype rapide ; la V1 mobile bénéficiera de Background Tasks natifs, de la caméra native (meilleure performance scan), et de l'accès aux fichiers locaux pour les exports PDF.
4. **Résolution de conflits** : Implémenter un champ `client_updated_at` + politique de merge côté serveur (ou exposer les conflits à l'utilisateur).
5. **Pré-cache cartographique** : Permettre à l'agriculteur de "télécharger" sa zone géographique (rayon configurable autour de son exploitation) pour un usage 100 % offline.
6. **Tests E2E** : Cypress ou Playwright pour valider le parcours complet (scan → intervention → IFT → PDF) avant chaque déploiement.
