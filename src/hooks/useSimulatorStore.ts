import { useCallback, useEffect, useState } from 'react';
import { createInitialSimulatorState } from '../data/scenarios';
import { advanceSimulation, hasValidUtmParams } from '../engine/simulationEngine';
import {
  AndromedaAnalysis,
  Audience,
  BrandProfile,
  CoachAnalysisReport,
  CoachMode,
  CoachRecommendation,
  CurrencyCode,
  GscPageStatus,
  GscQueryRow,
  MetaAd,
  MetaAdSet,
  MetaCampaign,
  MiniSitePage,
  PixelEventLog,
  ScenarioId,
  ScenarioProduct,
  SimulatorState,
  StudentIdentity,
} from '../types/simulator';

const LEGACY_STORAGE_KEY = 'adlab_analytics_simulator_v2';
const ACTIVE_SESSION_KEY = 'adlab_active_session_v2';

function slugifySegment(val: string): string {
  return (
    val
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'default'
  );
}

export function isStudentIdentified(student?: StudentIdentity | null): boolean {
  if (!student) return false;
  return (
    student.fullName.trim().length >= 2 &&
    student.studentIdOrEmail.trim().length >= 2 &&
    student.program.trim().length >= 2 &&
    student.classCode.trim().length >= 2
  );
}

export function buildLearnerStorageKey(classCode: string, studentIdOrEmail: string): string {
  return `adlab_session_v2::${slugifySegment(classCode)}::${slugifySegment(studentIdOrEmail)}`;
}

function computeSimpleChecksum(raw: string): string {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function buildBrandAdaptedAssets(
  analysis: NonNullable<BrandProfile['analysis']>,
  aovEur: number,
  geoZone: string,
  prevGscPages: GscPageStatus[]
): {
  products: ScenarioProduct[];
  miniSitePages: MiniSitePage[];
  gscPages: GscPageStatus[];
  gscQueries: GscQueryRow[];
} {
  const company = analysis.companyName.trim();
  const brandSlug = slugifySegment(company);
  const sector = analysis.sector.trim() || 'Activité';
  const sectorWords = sector.toLowerCase().split(/[\s/,&-]+/).filter((w) => w.length > 3);
  const mainKeyword = sectorWords[0] || brandSlug;
  const offerText = analysis.offerSummary.trim();
  const angle1 = analysis.marketingAngles[0] || 'Offre signature';
  const angle2 = analysis.marketingAngles[1] || 'Qualité & accompagnement';

  const sectorLower = `${sector} ${analysis.suggestedScenarioType}`.toLowerCase();
  const isFood = /(restaur|bistrot|food|traiteur|café|boulanger|cuisine|hotel)/.test(sectorLower);
  const isB2bOrEd = /(b2b|formation|saas|logiciel|conseil|agence|coaching|service|studio)/.test(
    sectorLower
  );

  const visualKinds: ScenarioProduct['visualKind'][] = isFood
    ? ['dish', 'dish', 'tote', 'course']
    : isB2bOrEd
      ? ['course', 'course', 'tote', 'course']
      : ['hoodie', 'tote', 'cap', 'cargo'];

  const shortOffer = offerText.length > 82 ? `${offerText.slice(0, 79).trim()}...` : offerText;

  const products: ScenarioProduct[] = [
    {
      id: `brand-prod-1-${brandSlug}`,
      name: `${company} — Offre Signature`,
      category: `${sector} · Offre Phare`,
      priceEur: aovEur,
      shortDesc: shortOffer || analysis.positioning,
      accentColor: '#1877F2',
      visualKind: visualKinds[0],
    },
    {
      id: `brand-prod-2-${brandSlug}`,
      name: `Pack Découverte ${company}`,
      category: `${sector} · Entrée de gamme`,
      priceEur: Math.max(9, Math.round(aovEur * 0.65)),
      shortDesc: `Formule d'essai ciblée : ${angle1}.`,
      accentColor: '#059669',
      visualKind: visualKinds[1],
    },
    {
      id: `brand-prod-3-${brandSlug}`,
      name: `Formule Premium ${company}`,
      category: `${sector} · Avancée`,
      priceEur: Math.max(aovEur + 10, Math.round(aovEur * 1.45)),
      shortDesc: `Accompagnement complet & avantages : ${angle2}.`,
      accentColor: '#4F46E5',
      visualKind: visualKinds[2],
    },
    {
      id: `brand-prod-4-${brandSlug}`,
      name: `Essentiel ${company}`,
      category: `${sector} · Complément`,
      priceEur: Math.max(8, Math.round(aovEur * 0.4)),
      shortDesc: `Option complémentaire adaptée aux clients ${company}.`,
      accentColor: '#0F766E',
      visualKind: visualKinds[3],
    },
  ];

  const offerPath = `/${brandSlug}-offre`;
  const miniSitePages: MiniSitePage[] = [
    {
      path: '/',
      title: `${company} — ${sector} | Site Officiel`,
      description: analysis.positioning,
      h1: `${company} : ${analysis.positioning}`,
    },
    {
      path: offerPath,
      title: `Offre ${company} — ${sector}`,
      description: offerText || analysis.positioning,
      h1: `Découvrez l'offre ${company}`,
    },
    {
      path: '/a-propos',
      title: `À propos de ${company} — ${geoZone || 'France'}`,
      description: `${company} (${sector}) : ${angle1}.`,
      h1: `Notre engagement ${company}`,
    },
    {
      path: '/merci',
      title: `Confirmation — ${company}`,
      description: `Merci pour votre demande chez ${company}.`,
      h1: `Votre demande chez ${company} est confirmée.`,
    },
  ];

  const existingUnindexed = prevGscPages.find((p) => p.indexStatus !== 'Indexed');
  const shouldKeepUnindexed = Boolean(existingUnindexed) || prevGscPages.length === 0;

  const gscPages: GscPageStatus[] = [
    {
      path: '/',
      title: `${company} — ${sector} (${geoZone || 'France'})`,
      metaDescription:
        analysis.positioning.length >= 55
          ? analysis.positioning
          : `${company} : ${analysis.positioning}. Découvrez nos offres ${sector.toLowerCase()} en ligne.`,
      h1: `${company} : ${sector}`,
      indexStatus: 'Indexed',
      issues: [],
      clicks90d: prevGscPages[0]?.clicks90d || 940,
      impressions90d: prevGscPages[0]?.impressions90d || 21500,
      avgPosition: prevGscPages[0]?.avgPosition || 5.8,
      ctrPercent: prevGscPages[0]?.ctrPercent || 4.37,
    },
    {
      path: offerPath,
      title: shouldKeepUnindexed ? `Offre ${company}` : `${company} — Offre Phare ${sector} | Détails & Tarifs`,
      metaDescription: shouldKeepUnindexed
        ? ''
        : `Découvrez l'offre ${company} (${aovEur} €) : ${offerText || analysis.positioning}`,
      h1: `Offre ${company}`,
      indexStatus: shouldKeepUnindexed ? 'Explorée, actuellement non indexée' : 'Indexed',
      issues: shouldKeepUnindexed
        ? [
            'Meta description manquante (extrait Google non optimisé)',
            `Balise Title trop courte (« Offre ${company} »)`,
            'Page stratégique à inspecter et soumettre à l’indexation Google',
          ]
        : [],
      clicks90d: shouldKeepUnindexed ? 0 : 210,
      impressions90d: shouldKeepUnindexed ? 280 : 4200,
      avgPosition: shouldKeepUnindexed ? 31.4 : 8.2,
      ctrPercent: shouldKeepUnindexed ? 0 : 5.0,
    },
    {
      path: '/a-propos',
      title: `À propos de ${company} · ${geoZone || 'France'}`,
      metaDescription: `Histoire, expertise ${sector.toLowerCase()} et avis clients sur ${company}.`,
      h1: `À propos de ${company}`,
      indexStatus: 'Indexed',
      issues: ['Données structurées Organisation / Avis recommandées'],
      clicks90d: prevGscPages[2]?.clicks90d || 360,
      impressions90d: prevGscPages[2]?.impressions90d || 9800,
      avgPosition: prevGscPages[2]?.avgPosition || 9.4,
      ctrPercent: prevGscPages[2]?.ctrPercent || 3.67,
    },
  ];

  const zoneLabel = geoZone.trim().toLowerCase() || 'france';
  const gscQueries: GscQueryRow[] = [
    {
      query: company.toLowerCase(),
      clicks: 540,
      impressions: 1650,
      ctrPercent: 32.73,
      position: 1.3,
      targetPath: '/',
    },
    {
      query: `${mainKeyword} ${zoneLabel}`,
      clicks: 245,
      impressions: 7400,
      ctrPercent: 3.31,
      position: 7.2,
      targetPath: '/',
    },
    {
      query: `${company.toLowerCase()} avis`,
      clicks: 155,
      impressions: 2450,
      ctrPercent: 6.33,
      position: 4.1,
      targetPath: '/a-propos',
    },
    {
      query: `${mainKeyword} tarif offre`,
      clicks: shouldKeepUnindexed ? 0 : 120,
      impressions: shouldKeepUnindexed ? 280 : 3200,
      ctrPercent: shouldKeepUnindexed ? 0 : 3.75,
      position: shouldKeepUnindexed ? 31.4 : 8.5,
      targetPath: offerPath,
    },
  ];

  return { products, miniSitePages, gscPages, gscQueries };
}

function loadInitialBoot(): { state: SimulatorState; hasActiveSession: boolean } {
  try {
    const activePointer = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (activePointer) {
      const raw = localStorage.getItem(activePointer);
      if (raw) {
        const parsed = JSON.parse(raw) as SimulatorState;
        if (parsed && parsed.scenarioId && Array.isArray(parsed.ga4DailySeries)) {
          return {
            state: parsed,
            hasActiveSession: isStudentIdentified(parsed.student),
          };
        }
      }
    }

    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as SimulatorState;
      if (
        parsed &&
        parsed.scenarioId &&
        Array.isArray(parsed.ga4DailySeries) &&
        isStudentIdentified(parsed.student)
      ) {
        const key = buildLearnerStorageKey(parsed.student.classCode, parsed.student.studentIdOrEmail);
        localStorage.setItem(key, JSON.stringify(parsed));
        localStorage.setItem(ACTIVE_SESSION_KEY, key);
        return { state: parsed, hasActiveSession: true };
      }
    }
  } catch {
    // ignore corrupted localStorage and prompt onboarding
  }
  return {
    state: createInitialSimulatorState('ecommerce'),
    hasActiveSession: false,
  };
}

export function useSimulatorStore() {
  const [boot] = useState(loadInitialBoot);
  const [state, setState] = useState<SimulatorState>(boot.state);
  const [hasActiveSession, setHasActiveSession] = useState<boolean>(boot.hasActiveSession);

  useEffect(() => {
    if (!hasActiveSession || !isStudentIdentified(state.student)) return;
    try {
      const sessionKey = buildLearnerStorageKey(
        state.student.classCode,
        state.student.studentIdOrEmail
      );
      localStorage.setItem(sessionKey, JSON.stringify(state));
      localStorage.setItem(ACTIVE_SESSION_KEY, sessionKey);
    } catch {
      // ignore quota error
    }
  }, [state, hasActiveSession]);

  const addLog = (
    prev: SimulatorState,
    category: SimulatorState['decisionLogs'][number]['category'],
    summary: string
  ) => [
    {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      day: prev.currentDay,
      timestamp: new Date().toISOString(),
      category,
      summary,
    },
    ...prev.decisionLogs,
  ].slice(0, 80);

  const switchScenario = useCallback((scenarioId: ScenarioId) => {
    setState((prev) => ({
      ...createInitialSimulatorState(scenarioId, prev.student),
      currency: prev.currency || 'EUR',
    }));
  }, []);

  const resetCurrentScenario = useCallback(() => {
    setState((prev) => ({
      ...createInitialSimulatorState(prev.scenarioId, prev.student),
      currency: prev.currency || 'EUR',
    }));
  }, []);

  const setCurrency = useCallback((currency: CurrencyCode) => {
    setState((prev) => ({
      ...prev,
      currency,
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const updateStudent = useCallback((student: StudentIdentity) => {
    setState((prev) => ({
      ...prev,
      student: { ...student, identifiedAt: student.identifiedAt || new Date().toISOString() },
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const updateBrandProfile = useCallback((patch: Partial<BrandProfile>) => {
    setState((prev) => ({
      ...prev,
      brandProfile: { ...prev.brandProfile, ...patch },
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const setBrandAnalysis = useCallback((analysis: BrandProfile['analysis']) => {
    setState((prev) => ({
      ...prev,
      brandProfile: { ...prev.brandProfile, analysis },
      decisionLogs: analysis
        ? addLog(prev, 'brand', `Analyse marque réelle terminée pour « ${analysis.companyName} ».`)
        : prev.decisionLogs,
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const identifyLearner = useCallback((studentInput: StudentIdentity) => {
    const cleanStudent: StudentIdentity = {
      fullName: studentInput.fullName.trim(),
      studentIdOrEmail: studentInput.studentIdOrEmail.trim(),
      program: studentInput.program.trim(),
      classCode: studentInput.classCode.trim().toUpperCase(),
      identifiedAt: new Date().toISOString(),
    };
    const sessionKey = buildLearnerStorageKey(cleanStudent.classCode, cleanStudent.studentIdOrEmail);
    try {
      const existingRaw = localStorage.getItem(sessionKey);
      if (existingRaw) {
        const existingState = JSON.parse(existingRaw) as SimulatorState;
        if (existingState && existingState.scenarioId && Array.isArray(existingState.ga4DailySeries)) {
          const restored: SimulatorState = {
            ...existingState,
            student: cleanStudent,
            lastSavedAt: new Date().toISOString(),
          };
          localStorage.setItem(ACTIVE_SESSION_KEY, sessionKey);
          setState(restored);
          setHasActiveSession(true);
          return;
        }
      }
    } catch {
      // fallback to creating a clean session for this learner
    }

    setState((prev) => {
      const nextBase = isStudentIdentified(prev.student)
        ? createInitialSimulatorState(prev.scenarioId, cleanStudent)
        : { ...prev, student: cleanStudent };
      const hydrated: SimulatorState = {
        ...nextBase,
        decisionLogs: addLog(
          nextBase,
          'brand',
          `Apprenant identifié : ${cleanStudent.fullName} (${cleanStudent.program} · Session ${cleanStudent.classCode}).`
        ),
        lastSavedAt: new Date().toISOString(),
      };
      try {
        localStorage.setItem(sessionKey, JSON.stringify(hydrated));
        localStorage.setItem(ACTIVE_SESSION_KEY, sessionKey);
      } catch {
        // ignore quota error
      }
      return hydrated;
    });
    setHasActiveSession(true);
  }, []);

  const switchLearnerSession = useCallback(() => {
    try {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
    } catch {
      // ignore
    }
    setHasActiveSession(false);
    setState(createInitialSimulatorState('ecommerce'));
  }, []);

  const applyConnectedBrandConfig = useCallback(
    (config: { budgetEur: number; aovEur: number; applyToMiniSite?: boolean }) => {
      setState((prev) => {
        const cleanBudget = Math.max(50, Math.min(50000, Math.round(config.budgetEur)));
        const cleanAov = Math.max(5, Math.min(20000, Math.round(config.aovEur)));
        const brandTitle =
          prev.brandProfile.analysis?.companyName || prev.scenarioName;
        const alreadySpent = Math.max(0, prev.initialAdCreditEur - prev.adCreditBalanceEur);
        const newRemaining = Math.max(0, cleanBudget - alreadySpent);
        const shouldAdaptSite =
          config.applyToMiniSite !== undefined ? config.applyToMiniSite : true;

        const adaptedAssets =
          shouldAdaptSite && prev.brandProfile.analysis
            ? buildBrandAdaptedAssets(
                prev.brandProfile.analysis,
                cleanAov,
                prev.brandProfile.geoZone,
                prev.gscPages
              )
            : null;

        return {
          ...prev,
          initialAdCreditEur: cleanBudget,
          adCreditBalanceEur: newRemaining,
          aovEur: cleanAov,
          products: adaptedAssets ? adaptedAssets.products : prev.products,
          miniSitePages: adaptedAssets ? adaptedAssets.miniSitePages : prev.miniSitePages,
          gscPages: adaptedAssets ? adaptedAssets.gscPages : prev.gscPages,
          gscQueries: adaptedAssets ? adaptedAssets.gscQueries : prev.gscQueries,
          brandProfile: {
            ...prev.brandProfile,
            applyToMiniSite: shouldAdaptSite,
          },
          decisionLogs: addLog(
            prev,
            'brand',
            `Entreprise « ${brandTitle} » appliquée (budget ${cleanBudget} €, conversion ${cleanAov} €${adaptedAssets ? ', Mini-Site & GSC adaptés' : ''}).`
          ),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const deployBrandFullMediaPlan = useCallback(
    (config: { budgetEur: number; aovEur: number; applyToMiniSite?: boolean }) => {
      setState((prev) => {
        const analysis = prev.brandProfile.analysis;
        if (!analysis) return prev;
        const cleanBudget = Math.max(50, Math.min(50000, Math.round(config.budgetEur)));
        const cleanAov = Math.max(5, Math.min(20000, Math.round(config.aovEur)));
        const alreadySpent = Math.max(0, prev.initialAdCreditEur - prev.adCreditBalanceEur);
        const newRemaining = Math.max(0, cleanBudget - alreadySpent);
        const shouldAdaptSite =
          config.applyToMiniSite !== undefined ? config.applyToMiniSite : true;

        const adaptedAssets = shouldAdaptSite
          ? buildBrandAdaptedAssets(
              analysis,
              cleanAov,
              prev.brandProfile.geoZone,
              prev.gscPages
            )
          : null;

        const nowId = Date.now();
        const brandSlug = slugifySegment(analysis.companyName);
        const plan = analysis.campaignPlan;

        // 1. Create Brand Audiences (Core, Custom Retargeting, Lookalike)
        const blueprintAudiences =
          plan.audienceStrategy && plan.audienceStrategy.length > 0
            ? plan.audienceStrategy
            : [
                {
                  name: `${analysis.companyName} · Core Intérêts`,
                  type: 'Principale (Core)' as const,
                  funnelStage: 'TOFU' as const,
                  details: analysis.targetAudiences[0] || analysis.sector,
                  exclusions: 'Acheteurs 30j',
                  estimatedSize: '420 000',
                  numericSize: 420000,
                },
                {
                  name: `${analysis.companyName} · Retargeting Visiteurs & IG/FB 30j`,
                  type: 'Personnalisée (Custom)' as const,
                  funnelStage: 'MOFU' as const,
                  details: 'Visiteurs site 30j + Engagement Instagram/Facebook 60j',
                  exclusions: 'Clients convertis 30j',
                  estimatedSize: '18 000',
                  numericSize: 18000,
                },
                {
                  name: `${analysis.companyName} · Lookalike 1% Clients`,
                  type: 'Similaire (Lookalike)' as const,
                  funnelStage: 'TOFU' as const,
                  details: 'Sosie 1% des meilleurs clients / prospects',
                  exclusions: 'Visiteurs récents & Clients',
                  estimatedSize: '360 000',
                  numericSize: 360000,
                },
              ];

        const createdAudiences: Audience[] = blueprintAudiences.map((aud, idx) => ({
          id: `aud-brand-${nowId}-${idx}`,
          name: aud.name,
          type: aud.type,
          details: `${aud.details}${aud.exclusions ? ` · Exclusions : ${aud.exclusions}` : ''}`,
          estimatedSize: aud.estimatedSize,
          numericSize: Math.max(4000, aud.numericSize || 250000),
          qualityMultiplier:
            aud.type === 'Personnalisée (Custom)'
              ? 1.24
              : aud.type === 'Similaire (Lookalike)'
                ? 1.14
                : 1.0,
        }));

        const coreAudience =
          createdAudiences.find((a) => a.type === 'Principale (Core)') || createdAudiences[0];
        const retargetAudience =
          createdAudiences.find((a) => a.type === 'Personnalisée (Custom)') || createdAudiences[0];
        const lookalikeAudience =
          createdAudiences.find((a) => a.type === 'Similaire (Lookalike)') || coreAudience;

        // 2. Build Testing (ABO) & Retargeting (ABO) Campaigns
        const testingPhase = plan.mediaPhases?.find((p) => p.phase === 'Testing');
        const retargetPhase = plan.mediaPhases?.find((p) => p.phase === 'Retargeting');
        const defaultObjective: MetaCampaign['objective'] =
          analysis.suggestedScenarioType === 'ecommerce'
            ? 'Ventes'
            : analysis.suggestedScenarioType === 'b2b'
              ? 'Prospects'
              : 'Ventes';

        const testingCampaignId = `cmp-brand-test-${nowId}`;
        const retargetCampaignId = `cmp-brand-retarg-${nowId}`;

        const testingCampaign: MetaCampaign = {
          id: testingCampaignId,
          name: testingPhase?.campaignName || `${analysis.companyName} — Testing ABO`,
          objective: (testingPhase?.objective as MetaCampaign['objective']) || defaultObjective,
          budgetOptimization: 'ABO',
          cboBudgetEur: 0,
          status: 'active',
          createdDay: prev.currentDay,
        };

        const retargetCampaign: MetaCampaign = {
          id: retargetCampaignId,
          name: retargetPhase?.campaignName || `${analysis.companyName} — Retargeting Chaud`,
          objective: (retargetPhase?.objective as MetaCampaign['objective']) || defaultObjective,
          budgetOptimization: 'ABO',
          cboBudgetEur: 0,
          status: 'active',
          createdDay: prev.currentDay,
        };

        const dailyTotal = Math.max(20, Math.round(cleanBudget / 14));
        const testingBudget = Math.max(
          10,
          Math.round(testingPhase?.recommendedDailyBudgetEur || dailyTotal * 0.65)
        );
        const retargetBudget = Math.max(
          8,
          Math.round(retargetPhase?.recommendedDailyBudgetEur || dailyTotal * 0.35)
        );

        const adSetCoreId = `set-brand-core-${nowId}`;
        const adSetLalId = `set-brand-lal-${nowId}`;
        const adSetRetargId = `set-brand-retarg-${nowId}`;

        const validPlacement = (p?: string): MetaAdSet['placement'] =>
          p === 'Feeds Facebook & Instagram' || p === 'Stories & Reels'
            ? p
            : 'Automatique Advantage+';

        const newAdSets: MetaAdSet[] = [
          {
            id: adSetCoreId,
            campaignId: testingCampaignId,
            name: `Testing Core · ${coreAudience.name}`,
            dailyBudgetEur: Math.max(8, Math.round(testingBudget * 0.55)),
            lastStableBudgetEur: Math.max(8, Math.round(testingBudget * 0.55)),
            audienceId: coreAudience.id,
            placement: validPlacement(testingPhase?.placement),
            status: 'active',
            learningStatus: 'Apprentissage',
            rolling7dConversions: 0,
            learningResetPenaltyDays: 0,
            createdDay: prev.currentDay,
            impressions: 0,
            reach: 0,
            clicks: 0,
            midFunnelEvents: 0,
            spend: 0,
            conversions: 0,
            revenue: 0,
            frequency: 1.0,
          },
          {
            id: adSetLalId,
            campaignId: testingCampaignId,
            name: `Testing Lookalike · ${lookalikeAudience.name}`,
            dailyBudgetEur: Math.max(8, Math.round(testingBudget * 0.45)),
            lastStableBudgetEur: Math.max(8, Math.round(testingBudget * 0.45)),
            audienceId: lookalikeAudience.id,
            placement: 'Stories & Reels',
            status: 'active',
            learningStatus: 'Apprentissage',
            rolling7dConversions: 0,
            learningResetPenaltyDays: 0,
            createdDay: prev.currentDay,
            impressions: 0,
            reach: 0,
            clicks: 0,
            midFunnelEvents: 0,
            spend: 0,
            conversions: 0,
            revenue: 0,
            frequency: 1.0,
          },
          {
            id: adSetRetargId,
            campaignId: retargetCampaignId,
            name: `Retargeting Chaud · ${retargetAudience.name}`,
            dailyBudgetEur: retargetBudget,
            lastStableBudgetEur: retargetBudget,
            audienceId: retargetAudience.id,
            placement: validPlacement(retargetPhase?.placement),
            status: 'active',
            learningStatus: 'Apprentissage',
            rolling7dConversions: 0,
            learningResetPenaltyDays: 0,
            createdDay: prev.currentDay,
            impressions: 0,
            reach: 0,
            clicks: 0,
            midFunnelEvents: 0,
            spend: 0,
            conversions: 0,
            revenue: 0,
            frequency: 1.0,
          },
        ];

        // 3. Build Ads from Creative Matrix
        const defaultDestPath = adaptedAssets?.miniSitePages[1]?.path || '/';
        const creativeSource =
          plan.creativeMatrix && plan.creativeMatrix.length > 0
            ? plan.creativeMatrix
            : plan.creativeHooks.map((h, i) => ({
                name: `Créa ${i + 1} · ${h.angle}`,
                phase: i === plan.creativeHooks.length - 1 ? ('Retargeting' as const) : ('Testing' as const),
                format: i % 2 === 0 ? ('Vidéo Courte' as const) : ('Image Unique' as const),
                creativeAngle: (
                  [
                    'Bénéfice/Offre',
                    'Preuve sociale',
                    'Problème/Douleur',
                    'Usage/Démonstration',
                  ][i % 4]
                ) as MetaAd['creativeAngle'],
                hook: h.hook,
                primaryText: `${h.hook} ${analysis.positioning}`,
                headline: `${analysis.companyName} — ${h.angle}`,
                cta: 'En savoir plus' as const,
                visualIdea: h.visualIdea,
                utmContent: `${brandSlug}_crea_${i + 1}`,
              }));

        const validFormat = (f?: string): MetaAd['format'] =>
          f === 'Carrousel' || f === 'Vidéo Courte' ? f : 'Image Unique';
        const validCta = (c?: string): MetaAd['cta'] =>
          c === 'Acheter' || c === 'Réserver' || c === "S'inscrire" || c === 'Obtenir un devis'
            ? c
            : 'En savoir plus';

        const newAds: MetaAd[] = creativeSource.slice(0, 6).map((c, idx) => {
          const targetSetId =
            c.phase === 'Retargeting'
              ? adSetRetargId
              : idx % 2 === 0
                ? adSetCoreId
                : adSetLalId;
          return {
            id: `ad-brand-${nowId}-${idx}`,
            adSetId: targetSetId,
            name: c.name || `Créative ${idx + 1} (${c.creativeAngle})`,
            format: validFormat(c.format),
            creativeAngle: c.creativeAngle || 'Bénéfice/Offre',
            primaryText: c.primaryText || c.hook,
            headline: c.headline || `${analysis.companyName} — Offre`,
            cta: validCta(c.cta),
            destinationPath: defaultDestPath,
            utmSource: plan.utmConvention.source || 'meta',
            utmMedium: plan.utmConvention.medium || 'cpc',
            utmCampaign:
              c.phase === 'Retargeting'
                ? `${brandSlug}_retargeting`
                : plan.utmConvention.campaignExample || `${brandSlug}_testing`,
            utmContent: c.utmContent || `${brandSlug}_angle_${idx + 1}`,
            status: 'active',
            andromedaAnalysis: null,
            impressions: 0,
            reach: 0,
            clicks: 0,
            midFunnelEvents: 0,
            spend: 0,
            conversions: 0,
            revenue: 0,
            frequency: 1.0,
          };
        });

        return {
          ...prev,
          initialAdCreditEur: cleanBudget,
          adCreditBalanceEur: newRemaining,
          aovEur: cleanAov,
          products: adaptedAssets ? adaptedAssets.products : prev.products,
          miniSitePages: adaptedAssets ? adaptedAssets.miniSitePages : prev.miniSitePages,
          gscPages: adaptedAssets ? adaptedAssets.gscPages : prev.gscPages,
          gscQueries: adaptedAssets ? adaptedAssets.gscQueries : prev.gscQueries,
          audiences: [...createdAudiences, ...prev.audiences],
          campaigns: [testingCampaign, retargetCampaign, ...prev.campaigns],
          adSets: [...newAdSets, ...prev.adSets],
          ads: [...newAds, ...prev.ads],
          brandProfile: {
            ...prev.brandProfile,
            applyToMiniSite: shouldAdaptSite,
          },
          decisionLogs: addLog(
            prev,
            'brand',
            `Plan complet déployé pour « ${analysis.companyName} » : ${createdAudiences.length} audiences, 2 campagnes (Testing ABO + Retargeting), ${newAdSets.length} ensembles et ${newAds.length} créatives.`
          ),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const setPixelConnected = useCallback((connected: boolean) => {
    setState((prev) => ({
      ...prev,
      pixelConnected: connected,
      decisionLogs: addLog(
        prev,
        'tracking',
        connected
          ? `Pixel Meta (${prev.pixelId}) connecté sur le Mini-Site.`
          : `Pixel Meta (${prev.pixelId}) déconnecté.`
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const setGa4Connected = useCallback((connected: boolean) => {
    setState((prev) => ({
      ...prev,
      ga4Connected: connected,
      decisionLogs: addLog(
        prev,
        'tracking',
        connected
          ? `Balise GA4 (${prev.ga4MeasurementId}) connectée sur le Mini-Site.`
          : `Balise GA4 (${prev.ga4MeasurementId}) déconnectée.`
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const fireMiniSiteEvent = useCallback(
    (
      eventName: PixelEventLog['eventName'],
      pagePath: string,
      valueEur?: number,
      markTested = true
    ) => {
      setState((prev) => {
        const log: PixelEventLog = {
          id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          day: prev.currentDay,
          eventName,
          pagePath,
          valueEur,
          pixelCaptured: prev.pixelConnected,
          ga4Captured: prev.ga4Connected,
          sourceChannel: 'Test Direct Mini-Site',
        };
        const nextCartCount =
          eventName === 'AddToCart'
            ? prev.miniSiteCartCount + 1
            : eventName === 'Purchase'
              ? 0
              : prev.miniSiteCartCount;

        return {
          ...prev,
          trackingTested: markTested ? prev.trackingTested || prev.pixelConnected || prev.ga4Connected : prev.trackingTested,
          miniSiteCartCount: nextCartCount,
          pixelEventLogs: [log, ...prev.pixelEventLogs].slice(0, 40),
          decisionLogs:
            markTested && !prev.trackingTested && (prev.pixelConnected || prev.ga4Connected)
              ? addLog(prev, 'tracking', `Événement test « ${eventName} » validé sur ${pagePath}.`)
              : prev.decisionLogs,
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const createAudience = useCallback((audience: Omit<Audience, 'id'>) => {
    setState((prev) => ({
      ...prev,
      audiences: [
        ...prev.audiences,
        { ...audience, id: `aud-${Date.now()}` },
      ],
      decisionLogs: addLog(prev, 'meta', `Nouvelle audience créée : « ${audience.name} » (${audience.type}).`),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const createCampaignBundle = useCallback(
    (
      campaignInput: Omit<MetaCampaign, 'id' | 'createdDay'>,
      adSetInput: Omit<MetaAdSet, 'id' | 'campaignId' | 'createdDay' | 'lastStableBudgetEur' | 'learningStatus' | 'rolling7dConversions' | 'learningResetPenaltyDays' | 'impressions' | 'reach' | 'clicks' | 'midFunnelEvents' | 'spend' | 'conversions' | 'revenue' | 'frequency'>,
      adInput: Omit<MetaAd, 'id' | 'adSetId' | 'impressions' | 'reach' | 'clicks' | 'midFunnelEvents' | 'spend' | 'conversions' | 'revenue' | 'frequency'>
    ) => {
      setState((prev) => {
        const campaignId = `cmp-${Date.now()}`;
        const adSetId = `set-${Date.now() + 1}`;
        const adId = `ad-${Date.now() + 2}`;

        const campaign: MetaCampaign = {
          ...campaignInput,
          id: campaignId,
          createdDay: prev.currentDay,
        };
        const adSet: MetaAdSet = {
          ...adSetInput,
          id: adSetId,
          campaignId,
          createdDay: prev.currentDay,
          lastStableBudgetEur: adSetInput.dailyBudgetEur,
          learningStatus: 'Apprentissage',
          rolling7dConversions: 0,
          learningResetPenaltyDays: 0,
          impressions: 0,
          reach: 0,
          clicks: 0,
          midFunnelEvents: 0,
          spend: 0,
          conversions: 0,
          revenue: 0,
          frequency: 1.0,
        };
        const ad: MetaAd = {
          ...adInput,
          id: adId,
          adSetId,
          impressions: 0,
          reach: 0,
          clicks: 0,
          midFunnelEvents: 0,
          spend: 0,
          conversions: 0,
          revenue: 0,
          frequency: 1.0,
        };

        return {
          ...prev,
          campaigns: [...prev.campaigns, campaign],
          adSets: [...prev.adSets, adSet],
          ads: [...prev.ads, ad],
          decisionLogs: addLog(
            prev,
            'meta',
            `Campagne « ${campaign.name} » (${campaign.budgetOptimization}, ${adSet.dailyBudgetEur} €/j) et créative « ${ad.name} » créées.`
          ),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const createAdSetOnly = useCallback(
    (
      adSetInput: Omit<MetaAdSet, 'id' | 'createdDay' | 'lastStableBudgetEur' | 'learningStatus' | 'rolling7dConversions' | 'learningResetPenaltyDays' | 'impressions' | 'reach' | 'clicks' | 'midFunnelEvents' | 'spend' | 'conversions' | 'revenue' | 'frequency'>
    ) => {
      setState((prev) => {
        const adSet: MetaAdSet = {
          ...adSetInput,
          id: `set-${Date.now()}`,
          createdDay: prev.currentDay,
          lastStableBudgetEur: adSetInput.dailyBudgetEur,
          learningStatus: 'Apprentissage',
          rolling7dConversions: 0,
          learningResetPenaltyDays: 0,
          impressions: 0,
          reach: 0,
          clicks: 0,
          midFunnelEvents: 0,
          spend: 0,
          conversions: 0,
          revenue: 0,
          frequency: 1.0,
        };
        return {
          ...prev,
          adSets: [...prev.adSets, adSet],
          decisionLogs: addLog(prev, 'meta', `Nouvel ensemble de publicités « ${adSet.name} » (${adSet.dailyBudgetEur} €/j).`),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const createAdOnly = useCallback(
    (adInput: Omit<MetaAd, 'id' | 'impressions' | 'reach' | 'clicks' | 'midFunnelEvents' | 'spend' | 'conversions' | 'revenue' | 'frequency'>) => {
      setState((prev) => {
        const ad: MetaAd = {
          ...adInput,
          id: `ad-${Date.now()}`,
          impressions: 0,
          reach: 0,
          clicks: 0,
          midFunnelEvents: 0,
          spend: 0,
          conversions: 0,
          revenue: 0,
          frequency: 1.0,
        };
        return {
          ...prev,
          ads: [...prev.ads, ad],
          decisionLogs: addLog(
            prev,
            'creative',
            `Créative « ${ad.name} » (${ad.creativeAngle}) ajoutée${ad.andromedaAnalysis ? ` — Score Andromeda ${ad.andromedaAnalysis.overallScore}/100` : ''}.`
          ),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const updateAd = useCallback((adId: string, patch: Partial<MetaAd>) => {
    setState((prev) => ({
      ...prev,
      ads: prev.ads.map((a) => (a.id === adId ? { ...a, ...patch } : a)),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const saveAdAndromedaAnalysis = useCallback((adId: string, analysis: AndromedaAnalysis) => {
    setState((prev) => ({
      ...prev,
      ads: prev.ads.map((a) => (a.id === adId ? { ...a, andromedaAnalysis: analysis } : a)),
      decisionLogs: addLog(
        prev,
        'creative',
        `Analyse Andromeda exécutée : Score ${analysis.overallScore}/100 · Diversité ${analysis.diversityScore}/100.`
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const toggleCampaignStatus = useCallback((campaignId: string) => {
    setState((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) =>
        c.id === campaignId ? { ...c, status: c.status === 'active' ? 'paused' : 'active' } : c
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const toggleAdSetStatus = useCallback((adSetId: string) => {
    setState((prev) => ({
      ...prev,
      adSets: prev.adSets.map((s) =>
        s.id === adSetId ? { ...s, status: s.status === 'active' ? 'paused' : 'active' } : s
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const toggleAdStatus = useCallback((adId: string) => {
    setState((prev) => ({
      ...prev,
      ads: prev.ads.map((a) =>
        a.id === adId ? { ...a, status: a.status === 'active' ? 'paused' : 'active' } : a
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const updateAdSetBudget = useCallback((adSetId: string, newBudgetEur: number) => {
    setState((prev) => {
      const target = prev.adSets.find((s) => s.id === adSetId);
      if (!target || newBudgetEur < 5) return prev;
      const increaseRatio = (newBudgetEur - target.dailyBudgetEur) / Math.max(1, target.dailyBudgetEur);
      const triggeredReset = increaseRatio > 0.201;

      const updatedAdSets = prev.adSets.map((s) => {
        if (s.id !== adSetId) return s;
        return {
          ...s,
          dailyBudgetEur: newBudgetEur,
          lastStableBudgetEur: triggeredReset ? newBudgetEur : s.lastStableBudgetEur,
          learningStatus: triggeredReset ? ('Apprentissage' as const) : s.learningStatus,
          rolling7dConversions: triggeredReset ? Math.min(s.rolling7dConversions, 10) : s.rolling7dConversions,
          learningResetPenaltyDays: triggeredReset ? 4 : s.learningResetPenaltyDays,
        };
      });

      return {
        ...prev,
        adSets: updatedAdSets,
        decisionLogs: addLog(
          prev,
          'meta',
          triggeredReset
            ? `Alerte scaling sur « ${target.name} » : hausse de +${Math.round(increaseRatio * 100)}% (>20%) -> Réinitialisation de l'apprentissage (+25% CPA temporaire).`
            : `Budget ajusté sur « ${target.name} » à ${newBudgetEur} €/j (scaling progressif ≤ 20%).`
        ),
        lastSavedAt: new Date().toISOString(),
      };
    });
  }, []);

  const updateAdSet = useCallback(
    (
      adSetId: string,
      patch: {
        name: string;
        campaignId: string;
        dailyBudgetEur: number;
        audienceId: string;
        placement: MetaAdSet['placement'];
        status: MetaAdSet['status'];
      }
    ) => {
      setState((prev) => {
        const target = prev.adSets.find((s) => s.id === adSetId);
        if (!target) return prev;
        const cleanBudget = Math.max(5, Math.min(500, Math.round(patch.dailyBudgetEur)));
        const increaseRatio = (cleanBudget - target.dailyBudgetEur) / Math.max(1, target.dailyBudgetEur);
        const triggeredReset = increaseRatio > 0.201;

        return {
          ...prev,
          adSets: prev.adSets.map((s) =>
            s.id === adSetId
              ? {
                  ...s,
                  name: patch.name.trim() || s.name,
                  campaignId: patch.campaignId,
                  dailyBudgetEur: cleanBudget,
                  audienceId: patch.audienceId,
                  placement: patch.placement,
                  status: patch.status,
                  lastStableBudgetEur: triggeredReset ? cleanBudget : s.lastStableBudgetEur,
                  learningStatus: triggeredReset ? ('Apprentissage' as const) : s.learningStatus,
                  rolling7dConversions: triggeredReset
                    ? Math.min(s.rolling7dConversions, 10)
                    : s.rolling7dConversions,
                  learningResetPenaltyDays: triggeredReset ? 4 : s.learningResetPenaltyDays,
                }
              : s
          ),
          decisionLogs: addLog(
            prev,
            'meta',
            triggeredReset
              ? `Ensemble « ${patch.name} » modifié (hausse budget >20% -> reset apprentissage).`
              : `Ensemble « ${patch.name} » mis à jour (${cleanBudget} €/j, ${patch.placement}).`
          ),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const updateCampaign = useCallback(
    (
      campaignId: string,
      patch: {
        name?: string;
        objective?: MetaCampaign['objective'];
        budgetOptimization: 'ABO' | 'CBO';
        cboBudgetEur: number;
        status?: MetaCampaign['status'];
      }
    ) => {
      setState((prev) => {
        const target = prev.campaigns.find((c) => c.id === campaignId);
        if (!target) return prev;

        const relatedSets = prev.adSets.filter((s) => s.campaignId === campaignId);
        const adSetSum = relatedSets.reduce((acc, s) => acc + s.dailyBudgetEur, 0);
        const rawCbo =
          patch.cboBudgetEur > 0
            ? patch.cboBudgetEur
            : target.cboBudgetEur > 0
              ? target.cboBudgetEur
              : Math.max(10, adSetSum || 25);
        const cleanCboBudget = Math.max(5, Math.min(2000, Math.round(rawCbo)));
        const nextName = patch.name !== undefined ? patch.name.trim() || target.name : target.name;
        const nextObjective = patch.objective ?? target.objective;
        const nextStatus = patch.status ?? target.status;

        const modeChanged = target.budgetOptimization !== patch.budgetOptimization;
        const logSummary = modeChanged
          ? `Campagne « ${nextName} » basculée en ${patch.budgetOptimization}${
              patch.budgetOptimization === 'CBO' ? ` (${cleanCboBudget} €/j répartis entre ensembles)` : ' (budget géré par ensemble)'
            }.`
          : `Campagne « ${nextName} » mise à jour (${patch.budgetOptimization}${
              patch.budgetOptimization === 'CBO' ? ` · ${cleanCboBudget} €/j` : ''
            }).`;

        return {
          ...prev,
          campaigns: prev.campaigns.map((c) =>
            c.id === campaignId
              ? {
                  ...c,
                  name: nextName,
                  objective: nextObjective,
                  budgetOptimization: patch.budgetOptimization,
                  cboBudgetEur: patch.budgetOptimization === 'CBO' ? cleanCboBudget : c.cboBudgetEur,
                  status: nextStatus,
                }
              : c
          ),
          decisionLogs: addLog(prev, 'meta', logSummary),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const updateGscPage = useCallback(
    (path: string, patch: { title: string; metaDescription: string; h1: string }) => {
      setState((prev) => {
        const cleanedIssues: string[] = [];
        if (patch.metaDescription.trim().length < 50) {
          cleanedIssues.push('Meta description trop courte (< 50 caractères)');
        }
        if (patch.title.trim().length < 20) {
          cleanedIssues.push('Balise Title trop courte ou générique');
        }
        return {
          ...prev,
          gscPages: prev.gscPages.map((p) =>
            p.path === path
              ? { ...p, ...patch, issues: cleanedIssues }
              : p
          ),
          decisionLogs: addLog(prev, 'gsc', `Balises SEO mises à jour sur ${path} (Title & Meta Description).`),
          lastSavedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const requestGscIndexing = useCallback((path: string) => {
    setState((prev) => ({
      ...prev,
      gscPages: prev.gscPages.map((p) =>
        p.path === path
          ? {
              ...p,
              indexStatus: 'Indexed',
              indexingRequestedDay: prev.currentDay,
              issues: p.metaDescription.trim().length >= 50 && p.title.trim().length >= 20 ? [] : p.issues,
            }
          : p
      ),
      decisionLogs: addLog(prev, 'gsc', `Demande d'indexation soumise et validée pour ${path}.`),
      lastSavedAt: new Date().toISOString(),
    }));
  }, []);

  const advanceTime = useCallback((days: 1 | 7) => {
    setState((prev) => advanceSimulation(prev, days));
  }, []);

  const setCoachMode = useCallback((coachMode: CoachMode) => {
    setState((prev) => ({ ...prev, coachMode }));
  }, []);

  const setLastCoachReport = useCallback((lastCoachReport: CoachAnalysisReport | null) => {
    setState((prev) => ({ ...prev, lastCoachReport }));
  }, []);

  const applyCoachRecommendation = useCallback((rec: CoachRecommendation): string => {
    let feedback = '';
    setState((prev) => {
      const next = { ...prev };
      const logs = [...prev.decisionLogs];

      if (rec.actionType === 'connect_tracking') {
        next.pixelConnected = true;
        next.ga4Connected = true;
        next.trackingTested = true;
        next.pixelEventLogs = [
          {
            id: `evt-iamaster-${Date.now()}`,
            timestamp: new Date().toISOString(),
            day: prev.currentDay,
            eventName: 'PageView',
            pagePath: '/',
            pixelCaptured: true,
            ga4Captured: true,
            sourceChannel: 'IA Master Verification',
          },
          ...prev.pixelEventLogs,
        ];
        feedback = 'Pixel Meta et balise GA4 connectés et vérifiés.';
      } else if (rec.actionType === 'create_campaign') {
        const brandName = prev.brandProfile.analysis?.companyName || prev.scenarioName;
        const campaignId = `cmp-ia-${Date.now()}`;
        const adSetId = `set-ia-${Date.now() + 1}`;
        const adId = `ad-ia-${Date.now() + 2}`;
        const obj =
          (rec.payload?.objective as MetaCampaign['objective']) ||
          (prev.scenarioId === 'ecommerce' ? 'Ventes' : 'Prospects');
        const budget = rec.payload?.dailyBudgetEur && rec.payload.dailyBudgetEur >= 10 ? rec.payload.dailyBudgetEur : 25;
        const audienceId = prev.audiences[0]?.id || 'aud-default';
        const angle = rec.payload?.creativeAngle || 'Bénéfice/Offre';
        const slug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '_');

        next.campaigns = [
          ...prev.campaigns,
          {
            id: campaignId,
            name: rec.payload?.campaignName || `${brandName} — Acquisition ${obj}`,
            objective: obj,
            budgetOptimization: 'ABO',
            cboBudgetEur: budget,
            status: 'active',
            createdDay: prev.currentDay,
          },
        ];
        next.adSets = [
          ...prev.adSets,
          {
            id: adSetId,
            campaignId,
            name: `Ensemble 1 — ${prev.audiences[0]?.name.slice(0, 28) || 'Audience Principale'}`,
            dailyBudgetEur: budget,
            lastStableBudgetEur: budget,
            audienceId,
            placement: 'Automatique Advantage+',
            status: 'active',
            learningStatus: 'Apprentissage',
            rolling7dConversions: 0,
            learningResetPenaltyDays: 0,
            createdDay: prev.currentDay,
            impressions: 0,
            reach: 0,
            clicks: 0,
            midFunnelEvents: 0,
            spend: 0,
            conversions: 0,
            revenue: 0,
            frequency: 1.0,
          },
        ];
        next.ads = [
          ...prev.ads,
          {
            id: adId,
            adSetId,
            name: `Créative 1 — ${angle}`,
            format: 'Image Unique',
            creativeAngle: angle,
            primaryText:
              rec.payload?.adPrimaryText ||
              `Découvrez ${brandName} : qualité premium, offre claire et livraison ou prise en charge rapide.`,
            headline: rec.payload?.adHeadline || `${brandName} — Offre Découverte`,
            cta: prev.scenarioId === 'ecommerce' ? 'Acheter' : prev.scenarioId === 'restaurant' ? 'Réserver' : 'En savoir plus',
            destinationPath: '/',
            utmSource: 'meta',
            utmMedium: 'paid_social',
            utmCampaign: rec.payload?.utmCampaign || `${slug}_acq`,
            utmContent: 'angle_benefice_v1',
            status: 'active',
            andromedaAnalysis: null,
            impressions: 0,
            reach: 0,
            clicks: 0,
            midFunnelEvents: 0,
            spend: 0,
            conversions: 0,
            revenue: 0,
            frequency: 1.0,
          },
        ];
        feedback = `Campagne « ${rec.payload?.campaignName || brandName} » créée avec UTM valides.`;
      } else if (rec.actionType === 'fix_utm') {
        const slug = (prev.brandProfile.analysis?.companyName || prev.scenarioName)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_');
        next.ads = prev.ads.map((ad, idx) =>
          hasValidUtmParams(ad)
            ? ad
            : {
                ...ad,
                utmSource: ad.utmSource || 'meta',
                utmMedium: ad.utmMedium || 'paid_social',
                utmCampaign: ad.utmCampaign || `${slug}_campagne`,
                utmContent: ad.utmContent || `creative_${idx + 1}`,
              }
        );
        feedback = 'Paramètres UTM standardisés sur toutes les annonces actives.';
      } else if (rec.actionType === 'refresh_creative') {
        const fatiguedAd = prev.ads.find((a) => a.status === 'active' && a.frequency > 2.8) || prev.ads[0];
        if (fatiguedAd) {
          const newAngle =
            rec.payload?.creativeAngle ||
            (fatiguedAd.creativeAngle === 'Preuve sociale' ? 'Usage/Démonstration' : 'Preuve sociale');
          const pausedAds = prev.ads.map((a) =>
            a.id === fatiguedAd.id && a.frequency > 2.8 ? { ...a, status: 'paused' as const } : a
          );
          const freshAd: MetaAd = {
            id: `ad-fresh-${Date.now()}`,
            adSetId: fatiguedAd.adSetId,
            name: `Créative Refresh — ${newAngle}`,
            format: 'Image Unique',
            creativeAngle: newAngle,
            primaryText:
              rec.payload?.adPrimaryText ||
              `Nouvel angle ${newAngle} : voyez comment nos clients utilisent nos produits chaque jour.`,
            headline: rec.payload?.adHeadline || `${prev.scenarioName} — Avis Clients & Usage`,
            cta: fatiguedAd.cta,
            destinationPath: fatiguedAd.destinationPath,
            utmSource: fatiguedAd.utmSource || 'meta',
            utmMedium: fatiguedAd.utmMedium || 'paid_social',
            utmCampaign: fatiguedAd.utmCampaign || 'refresh_andromeda',
            utmContent: `angle_${newAngle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            status: 'active',
            andromedaAnalysis: null,
            impressions: 0,
            reach: 0,
            clicks: 0,
            midFunnelEvents: 0,
            spend: 0,
            conversions: 0,
            revenue: 0,
            frequency: 1.0,
          };
          next.ads = [...pausedAds, freshAd];
          feedback = `Nouvelle créative (${newAngle}) injectée pour casser la fatigue publicitaire.`;
        }
      } else if (rec.actionType === 'scale_budget_safe') {
        const target =
          prev.adSets.find((s) => s.status === 'active' && s.learningStatus === 'Actif') ||
          prev.adSets.find((s) => s.status === 'active');
        if (target) {
          const newBudget = Math.round(target.dailyBudgetEur * 1.15);
          next.adSets = prev.adSets.map((s) =>
            s.id === target.id ? { ...s, dailyBudgetEur: newBudget } : s
          );
          feedback = `Budget de « ${target.name} » augmenté prudemment de +15% (${newBudget} €/j).`;
        }
      } else if (rec.actionType === 'fix_gsc_seo') {
        const targetPath =
          rec.payload?.targetPagePath ||
          prev.gscPages.find((p) => p.indexStatus !== 'Indexed')?.path ||
          prev.gscPages[0]?.path;
        if (targetPath) {
          next.gscPages = prev.gscPages.map((p) =>
            p.path === targetPath
              ? {
                  ...p,
                  title: `${prev.scenarioName} — ${targetPath.replace('/', '').replace(/-/g, ' ')} | Offre & Détails`,
                  metaDescription: `Découvrez ${targetPath} sur ${prev.scenarioName} : informations complètes, qualité certifiée et accès immédiat en ligne.`,
                  indexStatus: 'Indexed',
                  indexingRequestedDay: prev.currentDay,
                  issues: [],
                }
              : p
          );
          feedback = `Balises SEO optimisées et indexation validée pour ${targetPath}.`;
        }
      }

      if (feedback) {
        logs.unshift({
          id: `log-ia-${Date.now()}`,
          day: prev.currentDay,
          timestamp: new Date().toISOString(),
          category: 'ia_master',
          summary: `[IA Master] ${feedback}`,
        });
      }

      return {
        ...next,
        decisionLogs: logs.slice(0, 80),
        lastSavedAt: new Date().toISOString(),
      };
    });
    return feedback;
  }, []);

  const exportJsonBundle = useCallback(() => {
    const payload = JSON.stringify(state);
    const checksum = computeSimpleChecksum(payload);
    const bundle = {
      app: 'AdLab & Analytics Simulator',
      exportedAt: new Date().toISOString(),
      sessionGroup: state.student.classCode || null,
      learner: state.student,
      checksum,
      state,
    };
    return JSON.stringify(bundle, null, 2);
  }, [state]);

  const importJsonBundle = useCallback(
    (rawText: string): { ok: boolean; error?: string; needsIdentity?: boolean } => {
      try {
        const parsed = JSON.parse(rawText);
        const candidate: SimulatorState = parsed.state ? parsed.state : parsed;
        if (!candidate || !candidate.scenarioId || !Array.isArray(candidate.ga4DailySeries)) {
          return { ok: false, error: 'Fichier .json incompatible avec AdLab Simulator.' };
        }
        if (parsed.checksum && parsed.state) {
          const check = computeSimpleChecksum(JSON.stringify(parsed.state));
          if (check !== parsed.checksum) {
            return { ok: false, error: 'Empreinte d’intégrité invalide : le fichier a été altéré.' };
          }
        }
        const hydrated: SimulatorState = {
          ...candidate,
          lastSavedAt: new Date().toISOString(),
        };
        setState(hydrated);
        if (isStudentIdentified(hydrated.student)) {
          const key = buildLearnerStorageKey(
            hydrated.student.classCode,
            hydrated.student.studentIdOrEmail
          );
          try {
            localStorage.setItem(key, JSON.stringify(hydrated));
            localStorage.setItem(ACTIVE_SESSION_KEY, key);
          } catch {
            // ignore quota
          }
          setHasActiveSession(true);
          return { ok: true, needsIdentity: false };
        }
        setHasActiveSession(false);
        return { ok: true, needsIdentity: true };
      } catch {
        return { ok: false, error: 'Impossible de lire ce fichier JSON.' };
      }
    },
    []
  );

  return {
    state,
    hasActiveSession,
    identifyLearner,
    switchLearnerSession,
    switchScenario,
    resetCurrentScenario,
    setCurrency,
    updateStudent,
    updateBrandProfile,
    setBrandAnalysis,
    applyConnectedBrandConfig,
    deployBrandFullMediaPlan,
    setPixelConnected,
    setGa4Connected,
    fireMiniSiteEvent,
    createAudience,
    createCampaignBundle,
    createAdSetOnly,
    createAdOnly,
    updateAd,
    saveAdAndromedaAnalysis,
    toggleCampaignStatus,
    toggleAdSetStatus,
    toggleAdStatus,
    updateAdSetBudget,
    updateAdSet,
    updateCampaign,
    updateGscPage,
    requestGscIndexing,
    advanceTime,
    setCoachMode,
    setLastCoachReport,
    applyCoachRecommendation,
    exportJsonBundle,
    importJsonBundle,
  };
}
