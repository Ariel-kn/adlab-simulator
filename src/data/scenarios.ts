import {
  Audience,
  Ga4DailyPoint,
  GscDailyPoint,
  GscPageStatus,
  GscQueryRow,
  MiniSitePage,
  ScenarioId,
  ScenarioProduct,
  SimulatorState,
  StudentIdentity,
} from '../types/simulator';

export interface ScenarioTemplate {
  id: ScenarioId;
  shortTitle: string;
  name: string;
  subtitle: string;
  brief: string;
  targetObjective: string;
  aovEur: number;
  initialBudgetEur: number;
  conversionLabel: string;
  midFunnelLabel: string;
  pixelId: string;
  ga4Id: string;
  marketBenchmarks: {
    baseCpmEur: number;
    baseCtr: number;
    baseMidFunnelRate: number;
    baseCheckoutCvr: number;
    optimalDailyBudgetPer100k: number;
  };
  products: ScenarioProduct[];
  pages: MiniSitePage[];
  audiences: Audience[];
  gscPages: GscPageStatus[];
  gscQueries: GscQueryRow[];
}

function buildInitialGa4Series(baseOrganic: number, baseDirect: number, aov: number): Ga4DailyPoint[] {
  const points: Ga4DailyPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const dayNum = -i;
    const wave = Math.sin((14 - i) * 0.7) * 0.14;
    const organic = Math.round(baseOrganic * (1 + wave));
    const direct = Math.round(baseDirect * (1 - wave * 0.5));
    const conversions = Math.max(0, Math.round((organic + direct) * 0.014));
    points.push({
      dateLabel: i === 0 ? 'J0 (Auj.)' : `J-${i}`,
      dayIndex: dayNum,
      organic,
      direct,
      paidSocial: 0,
      unassigned: 0,
      conversions,
      revenue: conversions * aov,
    });
  }
  return points;
}

function buildInitialGscSeries(avgClicks: number, avgImpr: number): GscDailyPoint[] {
  const points: GscDailyPoint[] = [];
  for (let i = 89; i >= 0; i--) {
    const wave = Math.sin((90 - i) * 0.22) * 0.18 + Math.cos((90 - i) * 0.09) * 0.08;
    const clicks = Math.max(4, Math.round(avgClicks * (1 + wave)));
    const impressions = Math.max(120, Math.round(avgImpr * (1 + wave * 0.85)));
    points.push({
      dateLabel: i === 0 ? 'J0' : `J-${i}`,
      clicks,
      impressions,
    });
  }
  return points;
}

export const SCENARIO_TEMPLATES: Record<ScenarioId, ScenarioTemplate> = {
  ecommerce: {
    id: 'ecommerce',
    shortTitle: '1) E-commerce Mode',
    name: 'Kora Urban Wear',
    subtitle: 'E-commerce Mode & Streetwear · Panier moyen 45 €',
    brief:
      "Marque D2C française de mode streetwear éco-conçue (coton biologique 420gsm). Lancement de la collection capsule urbaine avec un budget média test de 350 €. Objectif : structurer le tracking Pixel + GA4, générer des ventes rentables (ROAS ≥ 2,2x) via des créatives diversifiées et débloquer l'indexation SEO de /collection-capsule.",
    targetObjective: 'Ventes e-commerce (ROAS cible ≥ 2,2x) & indexation SEO capsule',
    aovEur: 45,
    initialBudgetEur: 350,
    conversionLabel: 'Achat',
    midFunnelLabel: 'Ajouts au panier',
    pixelId: 'PX-84920194',
    ga4Id: 'G-KORA4821',
    marketBenchmarks: {
      baseCpmEur: 9.2,
      baseCtr: 0.0155,
      baseMidFunnelRate: 0.145,
      baseCheckoutCvr: 0.27,
      optimalDailyBudgetPer100k: 6.5,
    },
    products: [
      {
        id: 'prod-hoodie',
        name: 'Hoodie Heavyweight Kora',
        category: 'Haut · Coton Bio 420g',
        priceEur: 68,
        shortDesc: 'Coupe boxy structurée, broderie ton sur ton.',
        accentColor: '#1E293B',
        visualKind: 'hoodie',
      },
      {
        id: 'prod-cargo',
        name: 'Pantalon Cargo Studio',
        category: 'Bas · Ripstop Recyclé',
        priceEur: 54,
        shortDesc: '6 poches utilitaires, serrage cheville ajustable.',
        accentColor: '#334155',
        visualKind: 'cargo',
      },
      {
        id: 'prod-cap',
        name: 'Casquette Capsule 04',
        category: 'Accessoire · Édition Limitée',
        priceEur: 32,
        shortDesc: '6 panneaux déstructurés, boucle métal brossé.',
        accentColor: '#4F46E5',
        visualKind: 'cap',
      },
      {
        id: 'prod-tote',
        name: 'Tote Bag Atelier',
        category: 'Accessoire · Toile 16oz',
        priceEur: 26,
        shortDesc: 'Sérigraphie artisanale, poche zippée intérieure.',
        accentColor: '#0F766E',
        visualKind: 'tote',
      },
    ],
    pages: [
      {
        path: '/',
        title: 'Kora Urban Wear — Streetwear Éthique & Capsules Limitées',
        description: 'Découvrez nos essentiels streetwear en coton biologique certifié.',
        h1: 'Streetwear architectural, pensé pour durer.',
      },
      {
        path: '/collection-capsule',
        title: 'Collection Capsule 04 — Kora Urban Wear',
        description: 'Pièces en édition limitée conçues à Paris et fabriquées au Portugal.',
        h1: 'Capsule 04 : Matières brutes & coupes urbaines.',
      },
      {
        path: '/panier',
        title: 'Votre Panier — Kora Urban Wear',
        description: 'Finalisez votre commande avec livraison offerte dès 75 €.',
        h1: 'Récapitulatif de votre sélection.',
      },
      {
        path: '/merci',
        title: 'Commande Confirmée — Kora Urban Wear',
        description: 'Merci pour votre commande Kora Urban Wear.',
        h1: 'Votre commande est en préparation.',
      },
    ],
    audiences: [
      {
        id: 'aud-eco-broad',
        name: 'FR · 18-34 ans · Streetwear & Mode Responsable (Broad)',
        type: 'Principale (Core)',
        details: 'France métropolitaine · 18-34 ans · Intérêts : Streetwear, Sneakers, Mode éthique',
        estimatedSize: '1,8M - 2,2M personnes',
        numericSize: 1900000,
        qualityMultiplier: 1.0,
      },
      {
        id: 'aud-eco-retarget',
        name: 'Visiteurs Site 30j + Ajouts au panier (Hors acheteurs)',
        type: 'Personnalisée (Custom)',
        details: 'Retargeting chaud basé sur Pixel Meta (ViewContent + AddToCart - Purchase)',
        estimatedSize: '18 400 personnes',
        numericSize: 18400,
        qualityMultiplier: 1.42,
      },
      {
        id: 'aud-eco-lal',
        name: 'Lookalike 1% Acheteurs Kora (France)',
        type: 'Similaire (Lookalike)',
        details: 'Audience similaire 1% construite sur les meilleurs acheteurs historiques',
        estimatedSize: '420 000 personnes',
        numericSize: 420000,
        qualityMultiplier: 1.24,
      },
    ],
    gscPages: [
      {
        path: '/',
        title: 'Kora Urban Wear — Streetwear Éthique & Capsules Limitées',
        metaDescription: 'Streetwear français en coton biologique 420gsm. Livraison 48h et éditions limitées.',
        h1: 'Streetwear architectural, pensé pour durer.',
        indexStatus: 'Indexed',
        issues: [],
        clicks90d: 1240,
        impressions90d: 28400,
        avgPosition: 6.4,
        ctrPercent: 4.37,
      },
      {
        path: '/collection-capsule',
        title: 'Page Capsule',
        metaDescription: '',
        h1: 'Collection',
        indexStatus: 'Explorée, actuellement non indexée',
        issues: [
          'Meta description manquante (snippet tronqué dans Google)',
          'Balise Title trop générique (« Page Capsule »)',
          'Contenu texte faible / non soumis à l’indexation prioritaire',
        ],
        clicks90d: 0,
        impressions90d: 310,
        avgPosition: 34.2,
        ctrPercent: 0,
      },
      {
        path: '/hoodie-heavyweight',
        title: 'Hoodie Heavyweight Coton Bio 420g | Kora',
        metaDescription: 'Sweat à capuche épais 420gsm coupe boxy. Teinture écologique et fabrication Portugal.',
        h1: 'Hoodie Heavyweight Kora',
        indexStatus: 'Indexed',
        issues: ['CTR améliorable via données structurées Prix/Stock'],
        clicks90d: 485,
        impressions90d: 14200,
        avgPosition: 9.1,
        ctrPercent: 3.42,
      },
    ],
    gscQueries: [
      { query: 'kora urban wear', clicks: 690, impressions: 2100, ctrPercent: 32.86, position: 1.2, targetPath: '/' },
      { query: 'hoodie coton bio épais 420g', clicks: 310, impressions: 8400, ctrPercent: 3.69, position: 7.4, targetPath: '/hoodie-heavyweight' },
      { query: 'streetwear éthique france', clicks: 240, impressions: 9800, ctrPercent: 2.45, position: 8.9, targetPath: '/' },
      { query: 'collection capsule streetwear', clicks: 0, impressions: 310, ctrPercent: 0, position: 34.2, targetPath: '/collection-capsule' },
    ],
  },

  restaurant: {
    id: 'restaurant',
    shortTitle: '2) Restaurant Local',
    name: "Bistrot L'Atelier",
    subtitle: 'Restaurant Local (Lyon) · Panier moyen 38 €',
    brief:
      "Bistrot contemporain au cœur de Lyon 2e proposant une carte de saison et des formules dégustation. Budget média local de 250 € pour remplir les services du soir en semaine et les brunchs du week-end via des créatives locales géociblées dans un rayon de 8 km.",
    targetObjective: 'Réservations de tables & trafic qualifié zone 8 km',
    aovEur: 38,
    initialBudgetEur: 250,
    conversionLabel: 'Réservation',
    midFunnelLabel: 'Consultations Menu',
    pixelId: 'PX-51290440',
    ga4Id: 'G-BISTROT77',
    marketBenchmarks: {
      baseCpmEur: 7.4,
      baseCtr: 0.0175,
      baseMidFunnelRate: 0.22,
      baseCheckoutCvr: 0.25,
      optimalDailyBudgetPer100k: 7.5,
    },
    products: [
      {
        id: 'dish-degustation',
        name: 'Menu Dégustation 4 Temps',
        category: 'Dîner · Produits de saison',
        priceEur: 44,
        shortDesc: 'Entrée, plat signature, fromage affiné et dessert maison.',
        accentColor: '#9A3412',
        visualKind: 'dish',
      },
      {
        id: 'dish-brunch',
        name: 'Brunch Fermier du Dimanche',
        category: 'Week-end · 10h30 - 14h30',
        priceEur: 32,
        shortDesc: 'Assiette salée, viennoiseries levain et jus pressé.',
        accentColor: '#B45309',
        visualKind: 'dish',
      },
      {
        id: 'dish-dej',
        name: 'Formule Midi Express',
        category: 'Déjeuner · Mardi - Vendredi',
        priceEur: 26,
        shortDesc: 'Plat du marché + café gourmand servi en 45 min.',
        accentColor: '#0F766E',
        visualKind: 'dish',
      },
      {
        id: 'dish-carte',
        name: 'Table & Accord Mets-Vins',
        category: 'Soirée · Caves de la Vallée du Rhône',
        priceEur: 52,
        shortDesc: 'Sélection de 3 verres bios avec le menu soir.',
        accentColor: '#1E293B',
        visualKind: 'dish',
      },
    ],
    pages: [
      {
        path: '/',
        title: "Bistrot L'Atelier Lyon — Cuisine de Saison & Vins Nature",
        description: 'Réservez votre table au Bistrot L’Atelier à Lyon Presqu’île.',
        h1: 'Cuisine de marché, vivante et locale.',
      },
      {
        path: '/menu-weekend',
        title: "Brunch & Menu Week-end — Bistrot L'Atelier",
        description: 'Découvrez nos formules du samedi et dimanche matin à Lyon.',
        h1: 'Le Brunch du Dimanche à Lyon 2e.',
      },
      {
        path: '/reserver',
        title: "Réserver une table — Bistrot L'Atelier",
        description: 'Confirmation immédiate pour déjeuner ou dîner.',
        h1: 'Choisissez votre créneau de table.',
      },
      {
        path: '/merci',
        title: "Réservation confirmée — Bistrot L'Atelier",
        description: 'Votre table vous attend au 14 rue Mercière, Lyon.',
        h1: 'Votre table est réservée.',
      },
    ],
    audiences: [
      {
        id: 'aud-res-local',
        name: 'Lyon + 8 km · 25-54 ans · Gastronomie & Sorties',
        type: 'Principale (Core)',
        details: 'Ciblage géo local autour de Lyon Presqu’île · Intérêts : Restaurants, Vins, Sorties',
        estimatedSize: '340 000 personnes',
        numericSize: 340000,
        qualityMultiplier: 1.08,
      },
      {
        id: 'aud-res-retarget',
        name: 'Engageurs Instagram + Visiteurs Menu 30j',
        type: 'Personnalisée (Custom)',
        details: 'Personnes ayant consulté la carte ou interagi avec le compte local',
        estimatedSize: '11 200 personnes',
        numericSize: 11200,
        qualityMultiplier: 1.38,
      },
      {
        id: 'aud-res-lal',
        name: 'Lookalike 2% Clients Réservations Lyon',
        type: 'Similaire (Lookalike)',
        details: 'Profils similaires aux clients ayant réservé en ligne',
        estimatedSize: '210 000 personnes',
        numericSize: 210000,
        qualityMultiplier: 1.2,
      },
    ],
    gscPages: [
      {
        path: '/',
        title: "Bistrot L'Atelier Lyon — Cuisine de Saison & Vins Nature",
        metaDescription: 'Restaurant bistronomique Lyon 2e. Produits locaux, menus midi et soir. Réservation en ligne.',
        h1: 'Cuisine de marché, vivante et locale.',
        indexStatus: 'Indexed',
        issues: [],
        clicks90d: 980,
        impressions90d: 19200,
        avgPosition: 4.8,
        ctrPercent: 5.1,
      },
      {
        path: '/menu-weekend',
        title: 'Menu',
        metaDescription: '',
        h1: 'Week-end',
        indexStatus: 'Explorée, actuellement non indexée',
        issues: [
          'Meta description absente',
          'Balise Title non localisée (« Menu » sans mention Brunch Lyon)',
          'Page non indexée dans Google Search',
        ],
        clicks90d: 0,
        impressions90d: 260,
        avgPosition: 29.5,
        ctrPercent: 0,
      },
    ],
    gscQueries: [
      { query: "bistrot l'atelier lyon", clicks: 540, impressions: 1400, ctrPercent: 38.57, position: 1.1, targetPath: '/' },
      { query: 'restaurant bistronomique lyon 2', clicks: 440, impressions: 11200, ctrPercent: 3.93, position: 5.8, targetPath: '/' },
      { query: 'brunch maison lyon presquile', clicks: 0, impressions: 260, ctrPercent: 0, position: 29.5, targetPath: '/menu-weekend' },
    ],
  },

  b2b: {
    id: 'b2b',
    shortTitle: '3) Formation en ligne B2B',
    name: 'Académie Horizon',
    subtitle: 'Formation en ligne B2B & Data Marketing · Valeur Lead 180 €',
    brief:
      "Organisme certifié Qualiopi formant les équipes marketing et managers aux compétences Data, IA et Performance Ads en ligne. Budget média de 500 € pour capter des demandes de programme et appels découverte qualifiés (CPL < 45 €).",
    targetObjective: 'Génération de leads B2B qualifiés (CPL < 45 €)',
    aovEur: 180,
    initialBudgetEur: 500,
    conversionLabel: 'Lead Qualifié',
    midFunnelLabel: 'Vues Syllabus',
    pixelId: 'PX-90341822',
    ga4Id: 'G-HORIZON99',
    marketBenchmarks: {
      baseCpmEur: 14.8,
      baseCtr: 0.0115,
      baseMidFunnelRate: 0.18,
      baseCheckoutCvr: 0.24,
      optimalDailyBudgetPer100k: 9.0,
    },
    products: [
      {
        id: 'course-growth',
        name: 'Bootcamp Growth & Media Buying',
        category: 'Formation · 35h Certifiante',
        priceEur: 180,
        shortDesc: 'Maîtrise Meta Ads, tracking serveur et attribution.',
        accentColor: '#3730A3',
        visualKind: 'course',
      },
      {
        id: 'course-ga4',
        name: 'Atelier GA4 & Looker Studio',
        category: 'Formation · 14h Pratique',
        priceEur: 140,
        shortDesc: 'Tableaux de bord décisionnels et plan de taggage.',
        accentColor: '#0F766E',
        visualKind: 'course',
      },
      {
        id: 'course-seo',
        name: 'SEO Technique & Contenu IA',
        category: 'Formation · 21h',
        priceEur: 160,
        shortDesc: 'Search Console, maillage et intention de recherche.',
        accentColor: '#1E293B',
        visualKind: 'course',
      },
      {
        id: 'course-intra',
        name: 'Parcours Intra-Entreprise Sur Mesure',
        category: 'Entreprise · Équipe 5-15 pers.',
        priceEur: 240,
        shortDesc: 'Audit de vos comptes réels et coaching équipe.',
        accentColor: '#1877F2',
        visualKind: 'course',
      },
    ],
    pages: [
      {
        path: '/',
        title: 'Académie Horizon — Formations Certifiantes Marketing & Data B2B',
        description: 'Formations opérationnelles éligibles OPCO pour équipes marketing.',
        h1: 'Montez vos équipes en compétence sur la Data & l’Acquisition.',
      },
      {
        path: '/programme-financement-opco',
        title: 'Financement OPCO & Prise en Charge — Académie Horizon',
        description: 'Découvrez comment financer jusqu’à 100 % de votre formation.',
        h1: 'Comment activer votre budget OPCO en 48h.',
      },
      {
        path: '/demande-programme',
        title: 'Télécharger le Programme — Académie Horizon',
        description: 'Recevez le syllabus complet et réservez un appel conseil.',
        h1: 'Recevez le programme détaillé.',
      },
      {
        path: '/merci',
        title: 'Demande reçue — Académie Horizon',
        description: 'Un conseiller pédagogique vous recontacte sous 24h ouvrées.',
        h1: 'Votre syllabus vient d’être envoyé.',
      },
    ],
    audiences: [
      {
        id: 'aud-b2b-core',
        name: 'FR · 26-52 ans · Responsables Marketing, Fondateurs & PME',
        type: 'Principale (Core)',
        details: 'Intérêts & fonctions : Marketing digital, Entrepreneuriat, E-commerce, B2B',
        estimatedSize: '890 000 personnes',
        numericSize: 890000,
        qualityMultiplier: 1.0,
      },
      {
        id: 'aud-b2b-retarget',
        name: 'Lecteurs Syllabus & Visiteurs Tarifs 30j',
        type: 'Personnalisée (Custom)',
        details: 'Retargeting B2B haute intention sur pages programmes',
        estimatedSize: '9 600 personnes',
        numericSize: 9600,
        qualityMultiplier: 1.45,
      },
      {
        id: 'aud-b2b-lal',
        name: 'Lookalike 1% Leads Qualifiés OPCO',
        type: 'Similaire (Lookalike)',
        details: 'Extension algorithmique basée sur les dossiers financés signés',
        estimatedSize: '360 000 personnes',
        numericSize: 360000,
        qualityMultiplier: 1.26,
      },
    ],
    gscPages: [
      {
        path: '/',
        title: 'Académie Horizon — Formations Certifiantes Marketing & Data B2B',
        metaDescription: 'Formations B2B certifiées Qualiopi : Media Buying, GA4, SEO. Financement OPCO.',
        h1: 'Montez vos équipes en compétence sur la Data & l’Acquisition.',
        indexStatus: 'Indexed',
        issues: [],
        clicks90d: 820,
        impressions90d: 22100,
        avgPosition: 7.2,
        ctrPercent: 3.71,
      },
      {
        path: '/programme-financement-opco',
        title: 'Page OPCO',
        metaDescription: '',
        h1: 'Financement',
        indexStatus: 'Explorée, actuellement non indexée',
        issues: [
          'Meta description manquante',
          'Balise Title insuffisamment descriptive',
          'Page non indexée dans Google',
        ],
        clicks90d: 0,
        impressions90d: 420,
        avgPosition: 31.8,
        ctrPercent: 0,
      },
    ],
    gscQueries: [
      { query: 'académie horizon formation', clicks: 410, impressions: 1350, ctrPercent: 30.37, position: 1.4, targetPath: '/' },
      { query: 'formation media buying qualiopi', clicks: 410, impressions: 12400, ctrPercent: 3.31, position: 7.9, targetPath: '/' },
      { query: 'financement opco formation marketing', clicks: 0, impressions: 420, ctrPercent: 0, position: 31.8, targetPath: '/programme-financement-opco' },
    ],
  },
};

export const DEFAULT_STUDENT: StudentIdentity = {
  fullName: '',
  studentIdOrEmail: '',
  program: 'Master / Bachelor Marketing Digital',
  classCode: 'MKT-2026',
};

export function createInitialSimulatorState(
  scenarioId: ScenarioId = 'ecommerce',
  existingStudent?: StudentIdentity
): SimulatorState {
  const tpl = SCENARIO_TEMPLATES[scenarioId];
  const baseOrganic = scenarioId === 'ecommerce' ? 84 : scenarioId === 'restaurant' ? 62 : 48;
  const baseDirect = scenarioId === 'ecommerce' ? 38 : scenarioId === 'restaurant' ? 29 : 22;

  return {
    version: 2,
    scenarioId: tpl.id,
    scenarioName: tpl.name,
    scenarioSubtitle: tpl.subtitle,
    currency: 'EUR',
    currentDay: 1,
    adCreditBalanceEur: tpl.initialBudgetEur,
    initialAdCreditEur: tpl.initialBudgetEur,
    aovEur: tpl.aovEur,
    conversionLabel: tpl.conversionLabel,
    student: existingStudent && existingStudent.fullName ? existingStudent : { ...DEFAULT_STUDENT },
    brandProfile: {
      websiteUrl: '',
      socialLinks: {
        facebook: '',
        instagram: '',
        tiktok: '',
        linkedin: '',
        youtube: '',
      },
      brandNotes: '',
      geoZone: 'France',
      applyToMiniSite: true,
      analysis: null,
    },

    pixelId: tpl.pixelId,
    ga4MeasurementId: tpl.ga4Id,
    pixelConnected: false,
    ga4Connected: false,
    trackingTested: false,
    miniSiteCartCount: 0,
    pixelEventLogs: [],
    products: tpl.products,
    miniSitePages: tpl.pages,

    audiences: tpl.audiences,
    campaigns: [],
    adSets: [],
    ads: [],

    ga4DailySeries: buildInitialGa4Series(baseOrganic, baseDirect, tpl.aovEur),

    gscPages: tpl.gscPages,
    gscQueries: tpl.gscQueries,
    gscDailySeries: buildInitialGscSeries(
      scenarioId === 'ecommerce' ? 19 : scenarioId === 'restaurant' ? 14 : 11,
      scenarioId === 'ecommerce' ? 480 : scenarioId === 'restaurant' ? 340 : 290
    ),

    decisionLogs: [
      {
        id: 'log-init',
        day: 1,
        timestamp: new Date().toISOString(),
        category: 'brand',
        summary: `Initialisation du bac à sable sur le scénario « ${tpl.name} » (Solde média : ${tpl.initialBudgetEur} €).`,
      },
    ],
    lastSavedAt: new Date().toISOString(),
    coachMode: 'diagnostic',
    lastCoachReport: null,
  };
}
