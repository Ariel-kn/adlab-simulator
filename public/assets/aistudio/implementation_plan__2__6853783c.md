# AdLab & Analytics Simulator

Un bac à sable pédagogique complet et interconnecté permettant aux étudiants en marketing digital et business digital de pratiquer le Media Buying (Meta Ads), le tracking (Pixel & GA4), l'analyse de trafic et le SEO (Google Search Console) sans budget réel, enrichi par l'analyse d'entreprises réelles et un pilotage actif par **IA Master**.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> Les choix initiaux et les nouvelles fonctionnalités demandées sont intégrés dans cette architecture unifiée :

- **Persistance Hybride à 3 Niveaux** : Auto-save permanent dans le `localStorage` avec horodatage et réinitialisation, portabilité par export/import `.json` avec empreinte d'intégrité, et modale d'identification étudiante couplée à un module `"Soumettre mon bilan"` (export PDF imprimable + envoi JSON vers un webhook configurable).
- **Coach Pédagogique Double Mode (`Manuel + Coach` / `IA Master (Guidage actif)`)** : Combinaison d'un moteur de règles expertes déterministes et d'une intelligence Gemini côté serveur (`gemini-4-hydrogen`) capable désormais d'auditer une vraie marque et d'injecter des recommandations actionnables directement dans le simulateur.
- **Connexion de Liens Réels & Projection Campagne Réelle** : Analyse publique sécurisée d'un vrai site web et de liens sociaux pour alimenter un Plan de Campagne sur mesure accompagné d'un encart `"Ce que pourrait donner une vraie campagne (Estimation)"` clairement distinct des données simulées.
- **État Initial au Démarrage ("Kora Urban Wear")** : Pré-chargement automatique du Scénario 1 E-commerce (4 produits à 45 € de panier moyen, Pixel Meta et balise GA4 générés mais non connectés, 350 € de solde publicitaire, 0 campagne active, 14 jours d'historique GA4 organique/direct et 3 mois d'historique GSC avec `/collection-capsule` en statut `"Explorée, actuellement non indexée"`).

---

### 1. Overview & Core Concept

- **Ce que fait l'application** : Simule de bout en bout l'écosystème d'acquisition et d'analyse digitale d'une entreprise. Chaque action dans un module se répercute mathématiquement dans les autres : la pose du Pixel débloque la remontée des conversions, les campagnes Meta Ads génèrent des clics qui alimentent GA4 (en `Paid Social` si les UTM sont présents, sinon en `Unassigned / Direct`), et les optimisations SEO dans Google Search Console améliorent le trafic organique lors des sauts temporels (`+24h`, `+7 jours`).
- **Ancrage Entreprise Réelle** : L'étudiant peut également connecter l'URL d'une entreprise réelle et ses réseaux sociaux pour générer automatiquement une fiche d'identité marketing, un plan de campagne réaliste (TOFU/MOFU/BOFU, accroches, UTM, jalons) et une estimation indicative de résultats réels, tout en pilotant la simulation soit manuellement, soit avec l'assistance active de l'**IA Master**.
- **Public cible** : Étudiants en Marketing Digital et Business Digital (Bachelor / Master), ainsi que leurs enseignants évaluant la démarche stratégique via les bilans exportés.

---

### 2. User Experience & Visual Design

- **Parcours utilisateur clé (De l'identification au pilotage IA Master)** :
  1. **Identification & Configuration Marque** : Ouverture de la modale `"Identification Étudiant"` (Nom complet, Matricule/Email, Filière, Code Classe). Accès au tableau de bord au **Jour 1** avec possibilité immédiate de travailler sur le scénario pré-chargé (`Kora Urban Wear`, `Restaurant Local`, `Formation B2B`) ou de renseigner un bloc **"Entreprise & Liens Réels"** (URL du site, Facebook, Instagram, TikTok, LinkedIn, YouTube, notes d'offre et zone géographique).
  2. **Analyse Marque & Plan de Campagne** : L'analyse serveur extrait les métadonnées publiques accessibles (ou applique un repli transparent basé sur le contexte saisi si le site bloque l'accès) et génère la fiche d'identité de l'entreprise, le **Plan de Campagne** complet (objectifs SMART, personas, TOFU/MOFU/BOFU, accroches/visuels, convention UTM, jalons jour par jour) et l'encart **"Ce que pourrait donner une vraie campagne (Estimation)"**.
  3. **Installation Tracking & Lancement Meta Ads** : Connexion du Pixel Meta et de la balise GA4 (`G-XXXXXXX`) sur le Mini-Site, vérification via `"Test d'événements"`, création d'audiences (Principales, Personnalisées, Lookalike) et montage des campagnes à 3 niveaux (ABO/CBO → Ensemble → Publicité + UTM).
  4. **Pilotage Temporel & Mode `IA Master (Guidage actif)`** : À tout moment ou après chaque clic sur `+24h` / `+7 jours`, le panneau Coach permet de basculer entre **Manuel + Coach** et **IA Master (Guidage actif)**. L'IA Master propose des actions ciblées (création/ajustement de campagne, correction UTM, changement de créative si répétition > 2,8, action SEO GSC, scaling ≤ 20%) dotées de deux boutons : **"Appliquer la recommandation"** (injection directe dans la simulation) et **"Personnaliser"** (pré-remplissage dans l'éditeur correspondant).
  5. **Évaluation & Export** : Clic sur `"Soumettre mon bilan"` pour consulter le score pédagogique sur 100, imprimer le rapport PDF structuré, exporter la sauvegarde `.json` ou transmettre le bilan vers le webhook enseignant.

- **Identité Visuelle & Architecture Spatiale** :
  - *Direction esthétique* : Interface SaaS analytique haute précision, fidèle aux codes ergonomiques des outils professionnels (Meta Business Suite, GA4, Search Console), épurée et exempte de surcharge décorative.
  - *Palette 60-30-10* :
    - **60% Toile neutre** : Fond principal clair (`#F8FAFC`) et surfaces de lecture (`#FFFFFF`).
    - **30% Surfaces structurelles** : Bordures fines (`1px solid #E2E8F0`), barres latérales et en-têtes d'outils distincts sans empilement de cartes imbriquées.
    - **10% Accents contextuels** : Bleu Meta (`#1877F2`), Ambre/Sarcelle GA4 (`#E37400` / `#0F766E`), Indigo GSC (`#4F46E5`), et séparation visuelle claire pour l'encart `"Estimation Réelle"` (tonalité neutre encadrée avec mention explicite `"Projection indicative — hors données simulées"`).
  - *Typographie & Discipline tabulaire* : `Plus Jakarta Sans` pour les titres et la navigation, `DM Sans` pour les textes et conseils pédagogiques, et `JetBrains Mono` (`tabular-nums`) pour les KPIs, montants, IDs et UTM. Aucun badge pilule statique sur les métadonnées (séparateurs `·`), aucune bordure épaisse `border-l-4`, aucune pastille lumineuse décorative.
  - *Disposition multi-zones (1440px)* :
    - **Barre supérieure utilitaire** : Contrôle temporel (`Jour J`, `+24h`, `+7 jours`), sélecteur de scénario, indicateur auto-save horodaté, profil étudiant, import/export `.json`, réinitialisation et bouton `"Soumettre mon bilan"`.
    - **Barre latérale gauche (240px)** : Navigation entre les 4 espaces interconnectés + accès rapide à l'espace **"Entreprise & Liens Réels"** (ou onglet dédié intégré au Mini-Site / Plan de Campagne pour garder une navigation claire).
    - **Scène centrale fluide** : Espace actif avec sous-navigation fidèle à l'outil sélectionné.
    - **Panneau droit rétractable (380px)** : Coach Pédagogique avec sélecteur de mode (**Manuel + Coach** | **IA Master**) et 4 onglets fonctionnels (`Pas-à-Pas`, `Diagnostic & Actions`, `Entreprise & Liens`, `Plan & Estimation`).

---

### 3. Key Product Decisions & Trade-Offs

- **Séparation stricte entre Moteur Déterministe et Intelligence Gemini** :
  - *Approche choisie* : Tous les calculs de simulation (CPM, CTR, CPC, CPA, ROAS, phase d'apprentissage 50 événements/7j, pénalité +25% CPA si scaling >20%, fatigue à répétition >2,8, attribution GA4 et progression GSC) restent 100% déterministes côté client. Gemini (`gemini-4-hydrogen`) intervient côté serveur pour analyser les URLs réelles, rédiger le plan de campagne, produire l'estimation réelle indicative et formuler les recommandations structurées de l'IA Master.
  - *Pourquoi* : Garantit la cohérence mathématique absolue entre Meta Ads, GA4 et GSC et permet l'exécution instantanée du bouton `"Appliquer la recommandation"` sur l'état réel du simulateur.
  - *Alternative écartée* : Laisser un LLM modifier librement les chiffres de performance, ce qui fausserait l'apprentissage des mécaniques algorithmiques.

- **Repli Gracieux sur Analyse d'URL Réelle** :
  - *Approche choisie* : `POST /api/brand/analyze-url` effectue une requête HTTP sécurisée avec timeout court pour extraire `<title>`, `<meta description>`, balises OpenGraph et titres `<h1>/<h2>`. En cas de blocage anti-bot (fréquent sur Instagram/TikTok/LinkedIn ou Cloudflare), le serveur bascule sans erreur bloquante sur l'analyse des liens saisis et des notes contextuelles de l'étudiant, tout en affichant explicitement un bandeau `"Hypothèses retenues (accès public restreint)"`.
  - *Pourquoi* : Évite toute frustration en classe lorsque les réseaux sociaux bloquent la lecture automatisée.

- **Actions Concrètes de l'IA Master en un Clic + Personnalisation** :
  - *Approche choisie* : Chaque recommandation de l'IA Master est retournée sous forme structurée JSON (type d'action, paramètres exacts, justification pédagogique, impact attendu) afin que **"Appliquer la recommandation"** exécute réellement la mutation dans le store et que **"Personnaliser"** ouvre l'éditeur pré-rempli.
  - *Pourquoi* : Transforme l'IA en véritable copilote opérationnel plutôt qu'en simple chat passif.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture Système & Flux de Données** :

```
┌────────────────────────────────────────────────────────────────────────────┐
│                     BARRE SUPÉRIEURE (Contrôle & Persistance)              │
│  Jour J | +24h | +7j | Scénario (1/2/3) | Auto-Save | JSON | Bilan/PDF     │
└───────────────┬────────────────────────────────────────┬───────────────────┘
                │                                        │
                ▼                                        ▼
┌───────────────────────────────┐        ┌───────────────────────────────────┐
│   NAVIGATION GAUCHE (4 Vues)  │        │     STORE CENTRAL & MOTEUR        │
│ 1. Mini-Site Test + Pixel     │◄──────►│ • État Scénario & Liens Réels     │
│ 2. Meta Ads & Audiences       │        │ • Moteur Algorithmique Meta Ads   │
│ 3. Google Analytics 4 (GA4)   │        │ • Propagateur Trafic & UTM → GA4  │
│ 4. Google Search Console      │        │ • Moteur SEO & Indexation → GSC   │
└───────────────┬───────────────┘        │ • Calculateur Score (/100)        │
                │                        └───────────┬───────────────────────┘
                │                                    │
                ▼                                    ▼
┌───────────────────────────────┐        ┌───────────────────────────────────┐
│  COACH & IA MASTER (Droit)    │        │    SERVEUR EXPRESS (server.ts)    │
│ • Mode: Manuel | IA Master    │───────►│ • POST /api/brand/analyze-url     │
│ • Pas-à-Pas & Diagnostic      │        │   (Fetch sécurisé + Gemini)       │
│ • Entreprise & Liens Réels    │◄───────│ • POST /api/coach/analyze         │
│ • Plan & Estimation Réelle    │        │   (Diagnostic + Actions JSON)     │
│ • [Appliquer] [Personnaliser] │        │ • POST /api/bilan/webhook         │
└───────────────────────────────┘        └───────────────────────────────────┘
```

- **Modèle de Données & Relations** :
  - **Identité Étudiant & Session** : Nom complet, matricule/email, filière, code classe, horodatage de sauvegarde, journal chronologique des décisions (y compris les actions appliquées via IA Master).
  - **Profil Entreprise & Liens Réels (`brandProfile`)** : URL du site réel, liens sociaux (`facebook`, `instagram`, `tiktok`, `linkedin`, `youtube`), notes libres (activité, offre, zone géographique), résultat d'analyse structuré (`companyName`, `positioning`, `offerSummary`, `targetAudiences`, `marketingAngles`, `strengths`, `weaknesses`, `scrapeStatus`: `success` | `partial_fallback`, `assumptions`), et `campaignPlan` complet (objectifs, personas, répartition TOFU/MOFU/BOFU, accroches/visuels, convention UTM, jalons jour par jour) + `realWorldProjection` (fourchettes CPM/CTR/CPC/ROAS et facteurs de variation réels).
  - **Configuration Scénario & Mini-Site** : 3 scénarios préconfigurés (`ecommerce` Kora Urban Wear par défaut à 45 € AOV, `restaurant` Bistrot L'Atelier, `b2b` Académie Horizon), avec 4 pages (Accueil, Produit/Service, Panier/Formulaire, Merci), état du Pixel Meta et de la balise GA4, et option d'adaptation du contexte au profil d'entreprise lié.
  - **Écosystème Meta Ads** : Campagnes (`ABO`/`CBO`, 5 objectifs), Ensembles de publicités (`budget`, audiences Principales/Personnalisées/Lookalike, compteurs `rolling7dConversions`, `learningStatus`, `frequency`, historique budget), Publicités (format, copywriting, CTA, URL, UTM, score créatif).
  - **Séries Temporelles GA4 & GSC** : Historiques pré-remplis (14 jours GA4, 90 jours GSC avec `/collection-capsule` en `"Explorée, actuellement non indexée"`), enrichis par la simulation et les correctifs SEO.

- **Mapping des Interactions & Handlers Clés** :
  - **Analyse URL Réelle (`POST /api/brand/analyze-url`)** : Valide l'URL fournie, extrait les balises HTML publiques accessibles (`<title>`, `<meta>`, `og:*`, `<h1>`, `<h2>`), puis interroge `gemini-4-hydrogen` avec schéma JSON strict (`Type.OBJECT`) pour produire simultanément la fiche d'identité de l'entreprise, le Plan de Campagne TOFU/MOFU/BOFU, la convention UTM, le plan d'action jour par jour et la projection indicative `"Campagne Réelle"`.
  - **Guidage Actif IA Master (`POST /api/coach/analyze`)** : Reçoit un résumé structuré de l'état courant (jour simulé, état Pixel/GA4, campagnes, métriques GA4/GSC, fiche entreprise si présente) et retourne des recommandations typées (`connect_tracking`, `create_campaign`, `fix_utm`, `refresh_creative`, `scale_budget_safe`, `fix_gsc_seo`). Le handler **"Appliquer la recommandation"** applique le payload directement dans le store React (et recalcule les statuts/journal), tandis que **"Personnaliser"** navigue vers l'onglet cible avec le formulaire pré-rempli.
  - **Simulation Temporelle (`+24h` / `+7 jours`) & Règles Meta/GA4/GSC** : Exécute le moteur déterministe, propage les sessions vers GA4 (`Paid Social` vs `Unassigned`), applique la fatigue publicitaire (>2,8 répétition), gère la sortie d'apprentissage (50 événements/7j) ou le reset (+25% CPA si hausse budget >20%), et déclenche automatiquement une nouvelle passe d'analyse si le mode **IA Master** est actif.
  - **Score Pédagogique (/100) & Soumission Bilan** : Agrège Tracking (20 pts), Stratégie/UTM/Plan (25 pts), Maîtrise Apprentissage/Scaling (25 pts), SEO GSC (15 pts) et Performance/ROI (15 pts), avec export `.json` signé, impression PDF et relais webhook.

- **Sécurité & Protections Serveur** :
  - La clé `GEMINI_API_KEY` est utilisée exclusivement côté serveur dans `server.ts` via `@google/genai` (`>= 2.29.1`, modèle `gemini-4-hydrogen`, header `User-Agent: aistudio-build`) ; aucune interface n'expose ou ne demande de clé API.
  - Protection anti-SSRF stricte sur `/api/brand/analyze-url` et `/api/bilan/webhook` : n'accepte que `http:` / `https:` (et `https:` prioritaire pour webhooks), résout et bloque toute adresse loopback (`127.0.0.1`, `localhost`, `::1`), lien-local (`169.254.169.254`) et réseau privé (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), limite les redirections et borne la taille du HTML téléchargé.
  - Tout texte externe extrait des pages web analysées ou saisi par l'étudiant est nettoyé des balises HTML et rendu exclusivement via les liaisons sécurisées React sans injection DOM brute.
