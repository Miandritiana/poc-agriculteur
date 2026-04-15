# Jeu de Tests — FieldLog Pro POC
**Version** 1.0 — Avril 2026  
**Projet** : Cahier de culture numérique offline-first  
**Client** : FV INVEST (Frédéric Vignolet) — Confidentiel BPC Kambio / Léa Nature

---

## Prérequis

| Élément | Valeur |
|---|---|
| URL frontend | `http://localhost:3000` (dev) |
| URL backend | `http://localhost:8000` |
| Exploitation de test | `poc-exploit` |
| Navigateur recommandé | Chrome 120+ (Android ou desktop) |
| Réseau | Disponible pour les tests en ligne ; couper le wifi pour les tests offline |

**Initialisation** : avant de lancer les scénarios, vider les données de test :
```
DevTools → Application → Storage → Clear site data
```
Puis relancer `npm run dev` (frontend) et `uvicorn app.main:app --reload` (backend).

---

## Scénario 1 — Création d'une parcelle via la carte

**Objectif** : Vérifier que l'agriculteur peut localiser sa parcelle RPG, la sauvegarder, et la retrouver hors ligne.

### Données d'entrée

| Champ | Valeur |
|---|---|
| Position GPS simulée | 48.8534° N, 2.3488° E (Paris, zone test) |
| Couche IGN RPG | Parcelles graphiques RPG LATEST |
| Nom de la parcelle | `Parcelle Blé Nord` |
| Culture | `Blé tendre` |
| Surface | calculée automatiquement par le dessin polygone |

### Étapes

1. Ouvrir `/map`
2. Cliquer "Ma position" — la carte se centre sur la position GPS
3. Observer les parcelles RPG vertes s'afficher autour de la position (délai < 3 s sur réseau correct)
4. Cliquer sur une parcelle RPG verte → le panneau latéral affiche ses informations
5. Saisir le nom `Parcelle Blé Nord` et la culture `Blé tendre`
6. Cliquer "Enregistrer"

### Résultats attendus

| Vérification | Résultat attendu |
|---|---|
| Parcelle apparaît en bleu sur la carte | ✓ Couche "saved" mise à jour via `useLiveQuery` |
| Badge sync passe à "En attente" (jaune) | ✓ `synced: false` en IndexedDB |
| Notification sync après 30 s (ou bouton sync) | ✓ Badge passe à "Synchronisé" (vert) |
| Parcelle visible dans `/intervention` (dropdown) | ✓ Listée dans le sélecteur de parcelle |
| **Offline** : couper le réseau, recharger `/map` | ✓ Parcelle bleue visible via Dexie (pas de réseau requis) |
| **Offline** : tuiles OSM présentes | ✓ Fond de carte depuis cache SW |

### Données de vérification backend

```
GET http://localhost:8000/parcelles
→ [ { "nom": "Parcelle Blé Nord", "culture": "Blé tendre", "synced": false, ... } ]
```

---

## Scénario 2 — Scan de produit phytosanitaire + saisie d'intervention

**Objectif** : Vérifier la chaîne complète scan → identification E-PHY → saisie d'intervention → calcul IFT.

### Données d'entrée

| Champ | Valeur |
|---|---|
| Produit scanné (code EAN-13) | `3400935083012` (ROUNDUP ULTRA — présent en base seed) |
| Parcelle cible | `Parcelle Blé Nord` (créée au scénario 1) |
| Date d'intervention | `2026-04-15` |
| Dose appliquée | `3.0` L/ha |
| Surface traitée | `2.5` ha |
| DAR saisi | `21` jours |
| DRE saisi | `6` heures |

> **Note** : si la caméra n'est pas disponible (desktop sans webcam), utiliser la saisie manuelle du numéro AMM : `2090076` (ROUNDUP ULTRA).

### Étapes

1. Ouvrir `/intervention`
2. **Étape 1 — Parcelle** : sélectionner `Parcelle Blé Nord` dans la liste → cliquer "Suivant"
3. **Étape 2 — Produit** :
   - Cliquer "Scanner un code-barres"
   - Présenter le code EAN-13 `3400935083012` à la caméra
   - *Alternative* : saisir `3400935083012` dans le champ texte et valider
4. Vérifier que la fiche produit ROUNDUP ULTRA s'affiche (nom commercial, substance active : glyphosate, dose homologuée : 4.0 L/ha)
5. Cliquer "Utiliser ce produit" → "Suivant"
6. **Étape 3 — Détails** : saisir date `2026-04-15`, dose `3.0`, surface `2.5`, DAR `21`, DRE `6` → "Suivant"
7. **Étape 4 — Confirmation** : vérifier le récapitulatif → cliquer "Enregistrer"

### Résultats attendus

| Vérification | Résultat attendu |
|---|---|
| Produit identifié après scan | `ROUNDUP ULTRA` — AMM `2090076` |
| Dose homologuée pré-remplie | `4.0 L/ha` (depuis la base E-PHY locale) |
| Surface pré-remplie | `2.5 ha` (surface de la parcelle) |
| Intervention enregistrée | Toast "Intervention enregistrée" visible 2 s |
| IndexedDB : intervention présente | `synced: false`, `dose_appliquee: 3.0`, `dose_homologuee: 4.0` |
| Badge sync → synchronisation | Intervention remontée au backend |

#### Calcul IFT attendu

```
IFT = (dose_appliquée / dose_homologuée) × (surface_traitée / surface_totale)
    = (3.0 / 4.0) × (2.5 / 2.5)
    = 0.75 × 1.0
    = 0.75
```

---

## Scénario 3 — Tableau de bord IFT

**Objectif** : Vérifier que l'IFT est calculé correctement et affiché par parcelle.

### Données d'entrée

Utiliser les données créées aux scénarios 1 et 2. Ajouter une seconde intervention pour tester l'agrégation :

| Champ | Valeur |
|---|---|
| Produit | Recherche textuelle : `ATLANTIS` → sélectionner `ATLANTIS WG` |
| AMM | `2050203` |
| Date | `2026-04-10` |
| Dose appliquée | `0.45` kg/ha |
| Dose homologuée | `0.5` kg/ha |
| Surface traitée | `1.5` ha |
| Surface parcelle | `2.5` ha |

### Étapes

1. Enregistrer la seconde intervention (via `/intervention`, même parcelle)
2. Ouvrir `/ift`
3. Observer le tableau de bord

### Résultats attendus

| Vérification | Résultat attendu |
|---|---|
| Parcelle `Parcelle Blé Nord` visible | ✓ Ligne dans le tableau |
| IFT total parcelle | `0.75 + 0.54 = 1.29` (badge rouge ≥ 1.0) |
| Détail intervention 1 | ROUNDUP ULTRA — IFT `0.750` |
| Détail intervention 2 | ATLANTIS WG — IFT `0.540` |
| Barre IFT | Barre rouge (> 1.0) pleine |
| Bouton "Rafraîchir" | Déclenche sync + recalcul |

#### Calcul IFT intervention 2

```
IFT = (0.45 / 0.5) × (1.5 / 2.5)
    = 0.9 × 0.6
    = 0.54
```

---

## Scénario 4 — Export PDF

**Objectif** : Vérifier que les deux exports PDF sont générés correctement avec les données des scénarios précédents.

### Étapes

1. Ouvrir `/export`
2. Cliquer "Télécharger Registre Phytosanitaire"
3. Vérifier le PDF généré
4. Cliquer "Télécharger Rapport IFT"
5. Vérifier le second PDF

### Résultats attendus — Registre Phytosanitaire

| Vérification | Résultat attendu |
|---|---|
| En-tête vert "REGISTRE PHYTOSANITAIRE" | ✓ Présent |
| Exploitation | `poc-exploit` |
| Date de génération | Date du jour (15/04/2026) |
| Ligne intervention 1 | `15/04/2026 \| Parcelle Blé Nord \| Blé tendre \| ROUNDUP ULTRA \| 2090076 \| 4.0 \| 3.0 \| 2.5 ha \| 21 j \| 6 h \| 0.750` |
| Ligne intervention 2 | `10/04/2026 \| Parcelle Blé Nord \| Blé tendre \| ATLANTIS WG \| 2050203 \| 0.5 \| 0.45 \| 1.5 ha \| — \| — \| 0.540` |
| Format | Paysage A4, téléchargé en `.pdf` |

### Résultats attendus — Rapport IFT

| Vérification | Résultat attendu |
|---|---|
| En-tête avec exploitation et date | ✓ Présent |
| Ligne synthèse parcelle | `Parcelle Blé Nord \| Blé tendre \| 2.5 ha \| 2 interventions \| IFT 1.29` |
| Cellule IFT colorée en rouge | ✓ IFT ≥ 1.0 |
| Formule IFT affichée en bas | ✓ `IFT = (dose appliquée ÷ dose homologuée) × (surface traitée ÷ surface totale)` |

---

## Scénario 5 — Fonctionnement hors connexion (parcours complet)

**Objectif** : Valider que le parcours complet fonctionne sans réseau.

### Étapes

1. Exécuter les scénarios 1 à 4 une première fois **en ligne** (pour peupler les caches)
2. Couper le réseau (wifi + données mobiles)
3. Fermer et rouvrir le navigateur
4. Refaire les actions suivantes **hors ligne** :

| Action | Résultat attendu |
|---|---|
| Ouvrir `/` | Page chargée depuis App Shell (SW) |
| Ouvrir `/map` | Carte visible avec tuiles cachées + parcelles bleues depuis Dexie |
| Ouvrir `/intervention` | Formulaire fonctionnel, sélecteur de parcelles peuplé |
| Saisir une nouvelle intervention (sans scan) | Enregistrée localement, `synced: false` |
| Ouvrir `/ift` | IFT calculé depuis Dexie (incluant la nouvelle intervention) |
| Télécharger un PDF | PDF généré côté client (jsPDF), téléchargement déclenché |
| Reconnecter le réseau | Badge sync passe en "Synchronisation..." puis "Synchronisé" |
| Vérifier backend | Nouvelle intervention visible dans `GET /interventions` |

---

## Scénario 6 — Recherche produit sans scan (fallback textuel)

**Objectif** : Valider le fallback quand le scan est impossible (éclairage insuffisant, caméra absente).

### Données d'entrée

| Champ | Valeur |
|---|---|
| Recherche | `karate` |
| Produit sélectionné | `KARATE ZEON` |
| AMM attendu | `2050020` |

### Étapes

1. Ouvrir `/intervention` → Étape 2 (produit)
2. Sans cliquer "Scanner", saisir `karate` dans le champ de recherche
3. Vérifier les résultats suggérés
4. Sélectionner `KARATE ZEON`
5. Continuer l'intervention normalement

### Résultats attendus

| Vérification | Résultat attendu |
|---|---|
| Résultats affichés après 2 caractères | ✓ Liste filtrée depuis Dexie |
| `KARATE ZEON` présent | ✓ AMM `2050020`, substance active : lambda-cyhalothrine |
| Dose homologuée pré-remplie | ✓ Valeur depuis la base E-PHY locale |

---

## Matrice de couverture

| Fonctionnalité | Scénario | Statut |
|---|---|---|
| Géolocalisation GPS + carte | S1 | ✅ |
| Couche RPG IGN WFS | S1 | ✅ |
| Sauvegarde parcelle IndexedDB | S1 | ✅ |
| Synchronisation backend (push) | S1, S2 | ✅ |
| Scan EAN-13 → E-PHY | S2 | ✅ |
| Saisie manuelle AMM | S6 | ✅ |
| Formulaire intervention (4 étapes) | S2 | ✅ |
| Calcul IFT formule | S3 | ✅ |
| Tableau de bord IFT par parcelle | S3 | ✅ |
| Export PDF Registre Phytosanitaire | S4 | ✅ |
| Export PDF Rapport IFT | S4 | ✅ |
| Mode offline complet (App Shell) | S5 | ✅ |
| Sync au retour en ligne | S5 | ✅ |
| Recherche textuelle produit | S6 | ✅ |
