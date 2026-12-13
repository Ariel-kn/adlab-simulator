import { SCENARIO_TEMPLATES } from '../data/scenarios';
import {
  Audience,
  CoachRecommendation,
  MetaAd,
  MetaAdSet,
  MetaCampaign,
  PedagogicalScore,
  PixelEventLog,
  SimulatorState,
} from '../types/simulator';

export function hasValidUtmParams(ad: MetaAd): boolean {
  return Boolean(ad.utmSource.trim() && ad.utmMedium.trim() && ad.utmCampaign.trim());
}

/**
 * Deterministic Andromeda creative multiplier & diversity evaluation.
 * Combines Gemini Andromeda analysis score (when run) with structural angle diversity across active ads.
 */
export function computeAdCreativeFactors(ad: MetaAd, siblingAds: MetaAd[]) {
  const activeSiblings = siblingAds.filter((s) => s.id !== ad.id && s.status === 'active');
  const duplicateAngleCount = activeSiblings.filter((s) => s.creativeAngle === ad.creativeAngle).length;

  let qualityMultiplier = 1.0;
  let diversityBonus = 1.0;
  let fatigueResistanceMultiplier = 1.0;

  if (ad.andromedaAnalysis) {
    // Score 50 -> 0.90x, Score 75 -> 1.08x, Score 92 -> 1.24x
    qualityMultiplier = 0.72 + (ad.andromedaAnalysis.overallScore / 100) * 0.56;
    if (ad.andromedaAnalysis.diversityScore >= 78 && !ad.andromedaAnalysis.similarityAlert) {
      diversityBonus = 1.16;
    } else if (ad.andromedaAnalysis.similarityAlert || ad.andromedaAnalysis.diversityScore < 55) {
      diversityBonus = 0.84;
    }
    if (ad.andromedaAnalysis.fatigueResistance === 'Élevée') {
      fatigueResistanceMultiplier = 0.74;
    } else if (ad.andromedaAnalysis.fatigueResistance === 'Faible') {
      fatigueResistanceMultiplier = 1.28;
    }
  } else {
    const hasVisual = Boolean(ad.imageDataUrl || ad.imageUrl);
    const hasCopy = ad.primaryText.trim().length > 20 && ad.headline.trim().length > 5;
    qualityMultiplier = (hasVisual ? 1.02 : 0.86) * (hasCopy ? 1.0 : 0.88);
    if (duplicateAngleCount > 0) {
      diversityBonus = Math.max(0.78, 1 - duplicateAngleCount * 0.12);
      fatigueResistanceMultiplier = 1 + duplicateAngleCount * 0.18;
    } else if (activeSiblings.length >= 1) {
      diversityBonus = 1.1;
    }
  }

  if (duplicateAngleCount >= 2) {
    diversityBonus = Math.min(diversityBonus, 0.82);
    fatigueResistanceMultiplier = Math.max(fatigueResistanceMultiplier, 1.25);
  }

  return {
    qualityMultiplier,
    diversityBonus,
    fatigueResistanceMultiplier,
    duplicateAngleCount,
  };
}

export interface AdSetAuctionDiagnostics {
  effectiveCpmEur: number;
  estimatedCtrPercent: number;
  saturationRatio: number;
  placementSynergyLabel: string;
  learningImpactLabel: string;
  fatigueAlert: boolean;
}

export interface ActiveBenchmarks {
  sourceLabel: string;
  isBrandSpecific: boolean;
  baseCpmEur: number;
  baseCtr: number;
  targetCpcEur: number;
  targetCvrPercent: number;
  baseMidFunnelRate: number;
  baseCheckoutCvr: number;
  maxCpaEur: number;
  breakEvenRoas: number;
  targetRoas: number;
  targetOrganicCtrPercent: number;
  targetPaidSocialSharePercent: number;
  optimalDailyBudgetPer100k: number;
}

export function getActiveBenchmarks(state: SimulatorState): ActiveBenchmarks {
  const tpl = SCENARIO_TEMPLATES[state.scenarioId];
  const baseCvr = Number(
    (tpl.marketBenchmarks.baseMidFunnelRate * tpl.marketBenchmarks.baseCheckoutCvr * 100).toFixed(2)
  );
  const analysis = state.brandProfile.analysis;
  const brandB = analysis?.benchmarks;

  if (state.brandProfile.applyToMiniSite && analysis && brandB) {
    const safeCpm = Math.max(1.5, Math.min(40, brandB.targetCpmEur || tpl.marketBenchmarks.baseCpmEur));
    const safeCtrPct = Math.max(0.4, Math.min(5.5, brandB.targetCtrPercent || tpl.marketBenchmarks.baseCtr * 100));
    const safeCvrPct = Math.max(0.5, Math.min(12, brandB.targetCvrPercent || baseCvr));
    const midRate = Math.min(0.32, Math.max(0.05, Math.sqrt(safeCvrPct / 100) * 0.65));
    const checkoutCvr = Math.min(0.65, Math.max(0.08, (safeCvrPct / 100) / midRate));

    return {
      sourceLabel: analysis.companyName,
      isBrandSpecific: true,
      baseCpmEur: safeCpm,
      baseCtr: safeCtrPct / 100,
      targetCpcEur:
        brandB.targetCpcEur > 0
          ? brandB.targetCpcEur
          : Number((safeCpm / (10 * safeCtrPct)).toFixed(2)),
      targetCvrPercent: safeCvrPct,
      baseMidFunnelRate: midRate,
      baseCheckoutCvr: checkoutCvr,
      maxCpaEur:
        brandB.maxCpaEur > 0
          ? brandB.maxCpaEur
          : Number((state.aovEur / Math.max(1.2, brandB.targetRoas || 2.2)).toFixed(2)),
      breakEvenRoas: brandB.breakEvenRoas > 0 ? brandB.breakEvenRoas : 1.35,
      targetRoas: brandB.targetRoas > 0 ? brandB.targetRoas : 2.5,
      targetOrganicCtrPercent:
        brandB.targetOrganicCtrPercent > 0 ? brandB.targetOrganicCtrPercent : 3.8,
      targetPaidSocialSharePercent:
        brandB.targetPaidSocialSharePercent > 0 ? brandB.targetPaidSocialSharePercent : 35,
      optimalDailyBudgetPer100k:
        brandB.optimalDailyBudgetPer100kEur > 0
          ? brandB.optimalDailyBudgetPer100kEur
          : tpl.marketBenchmarks.optimalDailyBudgetPer100k,
    };
  }

  return {
    sourceLabel: tpl.name,
    isBrandSpecific: false,
    baseCpmEur: tpl.marketBenchmarks.baseCpmEur,
    baseCtr: tpl.marketBenchmarks.baseCtr,
    targetCpcEur: Number(
      (tpl.marketBenchmarks.baseCpmEur / (1000 * tpl.marketBenchmarks.baseCtr)).toFixed(2)
    ),
    targetCvrPercent: baseCvr,
    baseMidFunnelRate: tpl.marketBenchmarks.baseMidFunnelRate,
    baseCheckoutCvr: tpl.marketBenchmarks.baseCheckoutCvr,
    maxCpaEur: Number((state.aovEur / 2.2).toFixed(2)),
    breakEvenRoas: 1.4,
    targetRoas: 2.4,
    targetOrganicCtrPercent: 3.5,
    targetPaidSocialSharePercent: 30,
    optimalDailyBudgetPer100k: tpl.marketBenchmarks.optimalDailyBudgetPer100k,
  };
}

/**
 * Pure diagnostic helper so the Meta Ads UI can explain exact auction mechanics per AdSet.
 */
export function inspectAdSetAuctionMechanics(
  state: SimulatorState,
  adSet: MetaAdSet,
  campaign?: MetaCampaign
): AdSetAuctionDiagnostics {
  const benchmarks = getActiveBenchmarks(state);
  const audience = state.audiences.find((a) => a.id === adSet.audienceId);
  const poolSize = audience?.numericSize || 350000;
  const activeAds = state.ads.filter((a) => a.adSetId === adSet.id && a.status === 'active');

  const optimalBudget = Math.max(12, (poolSize / 100000) * benchmarks.optimalDailyBudgetPer100k);
  const saturationRatio = Number((adSet.dailyBudgetEur / optimalBudget).toFixed(2));
  const saturationCpmPenalty = saturationRatio > 1 ? 1 + Math.min(0.85, (saturationRatio - 1) * 0.24) : 1.0;

  const placementCpmFactor =
    adSet.placement === 'Automatique Advantage+'
      ? 0.94
      : adSet.placement === 'Stories & Reels'
        ? 0.84
        : 1.12;

  const objectiveCpmFactor =
    campaign?.objective === 'Ventes' || campaign?.objective === 'Prospects'
      ? 1.14
      : campaign?.objective === 'Trafic'
        ? 0.78
        : campaign?.objective === 'Notoriété'
          ? 0.56
          : 0.74;

  const avgDiversity =
    activeAds.length > 0
      ? activeAds.reduce((acc, ad) => acc + computeAdCreativeFactors(ad, activeAds).diversityBonus, 0) /
        activeAds.length
      : 1.0;

  const fatigueMultiplier = adSet.frequency > 2.8 ? 1 + (adSet.frequency - 2.8) * 0.12 : 1.0;
  const effectiveCpmEur = Number(
    (
      benchmarks.baseCpmEur *
      placementCpmFactor *
      objectiveCpmFactor *
      saturationCpmPenalty *
      fatigueMultiplier /
      (avgDiversity * 0.45 + 0.55)
    ).toFixed(2)
  );

  const placementCtrFactor =
    adSet.placement === 'Stories & Reels'
      ? 1.08
      : adSet.placement === 'Automatique Advantage+'
        ? 1.03
        : 0.98;
  const objectiveCtrFactor =
    campaign?.objective === 'Trafic'
      ? 1.32
      : campaign?.objective === 'Notoriété'
        ? 0.62
        : campaign?.objective === 'Engagement'
          ? 0.96
          : 1.0;

  const avgQuality =
    activeAds.length > 0
      ? activeAds.reduce((acc, ad) => acc + computeAdCreativeFactors(ad, activeAds).qualityMultiplier, 0) /
        activeAds.length
      : 1.0;

  const estimatedCtrPercent = Number(
    (
      benchmarks.baseCtr *
      placementCtrFactor *
      objectiveCtrFactor *
      avgQuality *
      avgDiversity *
      (audience?.qualityMultiplier || 1.0) *
      100
    ).toFixed(2)
  );

  let placementSynergyLabel: string = adSet.placement;
  if (
    adSet.placement === 'Stories & Reels' &&
    activeAds.some((a) => a.format === 'Vidéo Courte')
  ) {
    placementSynergyLabel = 'Stories & Reels + Vidéo Courte (+14% CTR)';
  } else if (
    state.scenarioId === 'ecommerce' &&
    activeAds.some((a) => a.format === 'Carrousel')
  ) {
    placementSynergyLabel = `${adSet.placement} + Carrousel (+12% CVR)`;
  }

  const learningImpactLabel =
    adSet.learningResetPenaltyDays > 0
      ? `Reset apprentissage (${adSet.learningResetPenaltyDays}j, +25% CPA)`
      : adSet.learningStatus === 'Actif'
        ? 'Stable (Optimisation active)'
        : adSet.learningStatus === 'Apprentissage limité'
          ? 'Volume faible (< 15 conv/7j)'
          : `Collecte signaux (${adSet.rolling7dConversions}/50 conv)`;

  return {
    effectiveCpmEur,
    estimatedCtrPercent,
    saturationRatio,
    placementSynergyLabel,
    learningImpactLabel,
    fatigueAlert: adSet.frequency > 2.8,
  };
}

function getEffectiveAudiencePool(audience?: Audience): number {
  if (!audience) return 350000;
  if (audience.numericSize && audience.numericSize > 0) return audience.numericSize;
  if (audience.type === 'Personnalisée (Custom)') return 15000;
  if (audience.type === 'Similaire (Lookalike)') return 380000;
  return 1200000;
}

/**
 * Advances simulation deterministically by `daysToAdvance` (1 or 7)
 * Precision Meta Ads Auction + Reach/Frequency Saturation + Funnel Propagation -> GA4 & GSC.
 */
export function advanceSimulation(prev: SimulatorState, daysToAdvance: 1 | 7): SimulatorState {
  const benchmarks = getActiveBenchmarks(prev);
  const nextDay = prev.currentDay + daysToAdvance;
  let remainingBalance = prev.adCreditBalanceEur;
  const newLogs = [...prev.decisionLogs];
  const newPixelEvents: PixelEventLog[] = [...prev.pixelEventLogs];

  const updatedAdSets: MetaAdSet[] = prev.adSets.map((s) => ({ ...s }));
  const updatedAds: MetaAd[] = prev.ads.map((a) => ({ ...a }));

  const dailyBuckets: Array<{
    dayNum: number;
    organic: number;
    direct: number;
    paidSocial: number;
    unassigned: number;
    conversions: number;
    revenue: number;
  }> = [];

  for (let d = 1; d <= daysToAdvance; d++) {
    const simDay = prev.currentDay + d;
    let dayPaidSocial = 0;
    let dayUnassigned = 0;
    let dayPaidConversions = 0;
    let dayPaidRevenue = 0;

    // Precompute dynamic CBO weights based on AdSet efficiency score
    const cboWeights: Record<string, number> = {};
    for (const cmp of prev.campaigns) {
      if (cmp.budgetOptimization !== 'CBO' || cmp.status !== 'active') continue;
      const cmpSets = updatedAdSets.filter((s) => s.campaignId === cmp.id && s.status === 'active');
      const scores = cmpSets.map((s) => {
        const sAds = updatedAds.filter((a) => a.adSetId === s.id && a.status === 'active');
        const aud = prev.audiences.find((a) => a.id === s.audienceId);
        const avgQ =
          sAds.length > 0
            ? sAds.reduce((sum, a) => sum + computeAdCreativeFactors(a, sAds).qualityMultiplier, 0) / sAds.length
            : 0.8;
        const roasBoost = s.spend > 20 ? Math.min(1.6, 0.8 + (s.revenue / s.spend) * 0.25) : 1.0;
        const fatigueDrag = s.frequency > 2.8 ? 0.72 : 1.0;
        return {
          id: s.id,
          score: Math.max(0.2, (aud?.qualityMultiplier || 1) * avgQ * roasBoost * fatigueDrag),
        };
      });
      const totalScore = scores.reduce((a, b) => a + b.score, 0);
      for (const item of scores) {
        cboWeights[item.id] = totalScore > 0 ? item.score / totalScore : 1 / Math.max(1, cmpSets.length);
      }
    }

    // 1. Meta Ads daily delivery per active AdSet
    for (const adSet of updatedAdSets) {
      const parentCampaign = prev.campaigns.find((c) => c.id === adSet.campaignId);
      if (!parentCampaign || parentCampaign.status !== 'active' || adSet.status !== 'active') continue;
      if (remainingBalance <= 0.5) continue;

      const adSetAds = updatedAds.filter((a) => a.adSetId === adSet.id && a.status === 'active');
      if (adSetAds.length === 0) continue;

      // Effective daily budget (ABO vs dynamic CBO)
      let dailyBudget = adSet.dailyBudgetEur;
      if (parentCampaign.budgetOptimization === 'CBO') {
        dailyBudget = parentCampaign.cboBudgetEur * (cboWeights[adSet.id] ?? 1);
      }

      const actualSpend = Math.min(remainingBalance, dailyBudget);
      if (actualSpend <= 0) continue;
      remainingBalance = Math.max(0, Number((remainingBalance - actualSpend).toFixed(2)));

      const audience = prev.audiences.find((a) => a.id === adSet.audienceId);
      const audienceMult = audience ? audience.qualityMultiplier : 1.0;
      const audiencePoolSize = getEffectiveAudiencePool(audience);

      // Optimal budget saturation curve
      const optimalBudget = Math.max(
        12,
        (audiencePoolSize / 100000) * benchmarks.optimalDailyBudgetPer100k
      );
      const saturationRatio = actualSpend / optimalBudget;
      const saturationCpmPenalty =
        saturationRatio > 1 ? 1 + Math.min(0.85, (saturationRatio - 1) * 0.24) : 1.0;

      // Placement & Objective economic modifiers
      const placementCpmFactor =
        adSet.placement === 'Automatique Advantage+'
          ? 0.94
          : adSet.placement === 'Stories & Reels'
            ? 0.84
            : 1.12;
      const placementCtrFactor =
        adSet.placement === 'Stories & Reels'
          ? 1.08
          : adSet.placement === 'Automatique Advantage+'
            ? 1.03
            : 0.98;
      const placementCvrFactor =
        adSet.placement === 'Feeds Facebook & Instagram'
          ? 1.08
          : adSet.placement === 'Stories & Reels'
            ? 0.92
            : 1.02;

      const objectiveCpmFactor =
        parentCampaign.objective === 'Ventes' || parentCampaign.objective === 'Prospects'
          ? 1.14
          : parentCampaign.objective === 'Trafic'
            ? 0.78
            : parentCampaign.objective === 'Notoriété'
              ? 0.56
              : 0.74;
      const objectiveCtrFactor =
        parentCampaign.objective === 'Trafic'
          ? 1.32
          : parentCampaign.objective === 'Notoriété'
            ? 0.62
            : parentCampaign.objective === 'Engagement'
              ? 0.96
              : 1.0;
      const objectiveCvrFactor =
        parentCampaign.objective === 'Ventes' || parentCampaign.objective === 'Prospects'
          ? 1.28
          : parentCampaign.objective === 'Trafic'
            ? 0.48
            : parentCampaign.objective === 'Engagement'
              ? 0.36
              : 0.22;

      // Learning Phase stabilization bonus vs Reset Penalty
      const learningCvrModifier =
        adSet.learningResetPenaltyDays > 0
          ? 0.78 // +25% CPA penalty during reset
          : adSet.learningStatus === 'Actif'
            ? 1.12 // graduated algorithm efficiency
            : adSet.learningStatus === 'Apprentissage limité'
              ? 0.88
              : 1.0;

      const spendPerAd = actualSpend / adSetAds.length;

      let adSetImpressions = 0;
      let adSetClicks = 0;
      let adSetMidFunnel = 0;
      let adSetTrueConversions = 0;
      let adSetReportedConversions = 0;
      let adSetRevenue = 0;

      for (const ad of adSetAds) {
        const { qualityMultiplier, diversityBonus, fatigueResistanceMultiplier } =
          computeAdCreativeFactors(ad, adSetAds);

        // Placement x Format synergy
        let formatCtrBonus = 1.0;
        let formatCvrBonus = 1.0;
        let formatFatigueBonus = 1.0;
        if (ad.format === 'Vidéo Courte' && (adSet.placement === 'Stories & Reels' || adSet.placement === 'Automatique Advantage+')) {
          formatCtrBonus = 1.14;
          formatFatigueBonus = 0.88;
        } else if (ad.format === 'Carrousel' && prev.scenarioId === 'ecommerce') {
          formatCvrBonus = 1.12;
        }

        // Creative fatigue erosion when frequency > 2.8
        const fatigueCtrPenalty =
          ad.frequency > 2.8 ? Math.max(0.52, 1 - (ad.frequency - 2.8) * 0.22) : 1.0;
        const fatigueCpmPenalty =
          ad.frequency > 2.8 ? 1 + Math.min(0.45, (ad.frequency - 2.8) * 0.14) : 1.0;

        // Deterministic micro-variance (+/- 4%) per day & ad
        const dayWave = 1 + Math.sin(simDay * 0.85 + ad.name.length * 0.4) * 0.04;

        const effectiveCpm =
          benchmarks.baseCpmEur *
          placementCpmFactor *
          objectiveCpmFactor *
          saturationCpmPenalty *
          fatigueCpmPenalty *
          dayWave /
          (diversityBonus * 0.45 + 0.55);

        const imps = Math.max(45, Math.round((spendPerAd / effectiveCpm) * 1000));

        // Real Reach vs Frequency against audiencePoolSize (asymptotic cap)
        const activeAdPoolShare = Math.max(5000, audiencePoolSize / Math.max(1, adSetAds.length * 0.75));
        const previousReach = ad.reach || 0;
        const remainingPool = Math.max(0, activeAdPoolShare - previousReach);
        const reachEfficiency =
          (remainingPool / activeAdPoolShare) /
          Math.max(0.75, fatigueResistanceMultiplier * formatFatigueBonus);
        const newUniqueReach = Math.round(
          Math.min(remainingPool, imps * Math.max(0.18, Math.min(0.95, reachEfficiency)))
        );
        ad.reach = previousReach + newUniqueReach;
        ad.impressions += imps;
        ad.frequency = Number(
          Math.min(7.5, Math.max(1.0, ad.impressions / Math.max(1, ad.reach))).toFixed(2)
        );

        // Clicks & CTR
        const rawCtr =
          benchmarks.baseCtr *
          placementCtrFactor *
          objectiveCtrFactor *
          qualityMultiplier *
          diversityBonus *
          audienceMult *
          formatCtrBonus *
          fatigueCtrPenalty;
        const clampedCtr = Math.min(0.065, Math.max(0.0035, rawCtr));
        const clicks = Math.max(1, Math.round(imps * clampedCtr));

        // Mid-funnel (AddToCart / Menu view / Syllabus view) -> Checkout/Lead
        const midRate =
          benchmarks.baseMidFunnelRate *
          audienceMult *
          placementCvrFactor *
          formatCvrBonus *
          (0.9 + qualityMultiplier * 0.15);
        const exactMid = clicks * midRate;
        const midEvents = Math.floor(exactMid) + (exactMid - Math.floor(exactMid) > 0.45 ? 1 : 0);

        const checkoutRate =
          benchmarks.baseCheckoutCvr *
          objectiveCvrFactor *
          learningCvrModifier *
          (audience?.type === 'Personnalisée (Custom)' ? 1.18 : 1.0);

        const exactConversions = clicks * midRate * checkoutRate;
        const floorConv = Math.floor(exactConversions);
        const fractional = exactConversions - floorConv;
        const deterministicThreshold = ((simDay * 37 + ad.name.length * 13) % 100) / 100;
        const trueConversions = floorConv + (fractional > deterministicThreshold ? 1 : 0);

        const reportedConversions = prev.pixelConnected ? trueConversions : 0;
        const rev = reportedConversions * prev.aovEur;

        ad.clicks += clicks;
        ad.midFunnelEvents = (ad.midFunnelEvents || 0) + (prev.pixelConnected ? midEvents : 0);
        ad.spend = Number((ad.spend + spendPerAd).toFixed(2));
        ad.conversions += reportedConversions;
        ad.revenue = Number((ad.revenue + rev).toFixed(2));

        adSetImpressions += imps;
        adSetClicks += clicks;
        adSetMidFunnel += prev.pixelConnected ? midEvents : 0;
        adSetTrueConversions += trueConversions;
        adSetReportedConversions += reportedConversions;
        adSetRevenue += trueConversions * prev.aovEur;

        // GA4 Attribution check
        if (prev.ga4Connected) {
          if (hasValidUtmParams(ad)) {
            dayPaidSocial += clicks;
          } else {
            dayUnassigned += clicks;
          }
        }
      }

      if (adSet.learningResetPenaltyDays > 0) {
        adSet.learningResetPenaltyDays = Math.max(0, adSet.learningResetPenaltyDays - 1);
      }

      adSet.impressions += adSetImpressions;
      adSet.clicks += adSetClicks;
      adSet.midFunnelEvents = (adSet.midFunnelEvents || 0) + adSetMidFunnel;
      adSet.spend = Number((adSet.spend + actualSpend).toFixed(2));
      adSet.conversions += adSetReportedConversions;
      adSet.revenue = Number((adSet.revenue + (prev.pixelConnected ? adSetRevenue : 0)).toFixed(2));

      // Aggregate unique-adjusted reach & frequency at AdSet level
      const sumAdReach = adSetAds.reduce((sum, a) => sum + (a.reach || 0), 0);
      adSet.reach = Math.min(audiencePoolSize, Math.round(sumAdReach * 0.92));
      adSet.frequency = Number(
        Math.min(7.5, Math.max(1.0, adSet.impressions / Math.max(1, adSet.reach))).toFixed(2)
      );

      // Rolling 7d conversions for learning phase graduation
      adSet.rolling7dConversions = Math.round(
        adSet.rolling7dConversions * 0.85 + adSetReportedConversions
      );

      if (adSet.rolling7dConversions >= 50) {
        adSet.learningStatus = 'Actif';
      } else if (simDay - adSet.createdDay >= 7 && adSet.rolling7dConversions < 15) {
        adSet.learningStatus = 'Apprentissage limité';
      } else {
        adSet.learningStatus = 'Apprentissage';
      }

      dayPaidConversions += adSetTrueConversions;
      dayPaidRevenue += adSetTrueConversions * prev.aovEur;

      if (adSetTrueConversions > 0 && d === daysToAdvance) {
        newPixelEvents.unshift({
          id: `px-${simDay}-${adSet.id}`,
          timestamp: new Date().toISOString(),
          day: simDay,
          eventName: prev.scenarioId === 'b2b' || prev.scenarioId === 'restaurant' ? 'Lead' : 'Purchase',
          pagePath: '/merci',
          valueEur: adSetTrueConversions * prev.aovEur,
          pixelCaptured: prev.pixelConnected,
          ga4Captured: prev.ga4Connected,
          sourceChannel: adSetAds.some(hasValidUtmParams) ? 'Paid Social (Meta)' : 'Unassigned',
        });
      }
    }

    // 2. Organic & Direct Traffic (boosted by GSC fixes!)
    const indexedCount = prev.gscPages.filter((p) => p.indexStatus === 'Indexed').length;
    const seoBoost =
      1 +
      prev.gscPages.reduce((acc, p) => {
        if (p.indexStatus === 'Indexed' && p.indexingRequestedDay) {
          return acc + 0.14;
        }
        return acc;
      }, 0) +
      (indexedCount >= prev.gscPages.length ? 0.08 : 0);

    const baseOrg = prev.scenarioId === 'ecommerce' ? 86 : prev.scenarioId === 'restaurant' ? 64 : 50;
    const baseDir = prev.scenarioId === 'ecommerce' ? 39 : prev.scenarioId === 'restaurant' ? 30 : 24;
    const wave = Math.sin(simDay * 0.65) * 0.12;
    const dayOrganic = prev.ga4Connected ? Math.round(baseOrg * seoBoost * (1 + wave)) : 0;
    const dayDirect = prev.ga4Connected ? Math.round(baseDir * (1 - wave * 0.4)) : 0;
    const orgConversions = Math.max(0, Math.round((dayOrganic + dayDirect) * 0.015));

    dailyBuckets.push({
      dayNum: simDay,
      organic: dayOrganic,
      direct: dayDirect,
      paidSocial: dayPaidSocial,
      unassigned: dayUnassigned,
      conversions: prev.ga4Connected ? dayPaidConversions + orgConversions : 0,
      revenue: prev.ga4Connected ? dayPaidRevenue + orgConversions * prev.aovEur : 0,
    });
  }

  // 3. Update GSC pages & daily series
  const updatedGscPages = prev.gscPages.map((p) => {
    if (p.indexStatus === 'Indexed' && p.indexingRequestedDay && nextDay > p.indexingRequestedDay) {
      const gainedClicks = daysToAdvance * 9;
      const gainedImpr = daysToAdvance * 185;
      return {
        ...p,
        clicks90d: p.clicks90d + gainedClicks,
        impressions90d: p.impressions90d + gainedImpr,
        avgPosition: Math.max(4.5, Number((p.avgPosition - daysToAdvance * 1.1).toFixed(1))),
        ctrPercent: Number(
          (((p.clicks90d + gainedClicks) / Math.max(1, p.impressions90d + gainedImpr)) * 100).toFixed(2)
        ),
      };
    }
    if (p.indexStatus === 'Indexed') {
      const gainedClicks = daysToAdvance * 4;
      const gainedImpr = daysToAdvance * 95;
      return {
        ...p,
        clicks90d: p.clicks90d + gainedClicks,
        impressions90d: p.impressions90d + gainedImpr,
      };
    }
    return p;
  });

  const newGscPoints = dailyBuckets.map((b) => {
    const indexedBonus =
      updatedGscPages.filter((p) => p.indexStatus === 'Indexed' && p.indexingRequestedDay).length * 7;
    return {
      dateLabel: `J+${b.dayNum}`,
      clicks: Math.max(6, Math.round(b.organic * 0.24) + indexedBonus),
      impressions: Math.max(180, Math.round(b.organic * 5.8) + indexedBonus * 18),
    };
  });

  const newGa4Points = dailyBuckets.map((b) => ({
    dateLabel: `J+${b.dayNum}`,
    dayIndex: b.dayNum,
    organic: b.organic,
    direct: b.direct,
    paidSocial: b.paidSocial,
    unassigned: b.unassigned,
    conversions: b.conversions,
    revenue: b.revenue,
  }));

  if (remainingBalance <= 0 && prev.adCreditBalanceEur > 0) {
    newLogs.unshift({
      id: `log-budget-out-${nextDay}`,
      day: nextDay,
      timestamp: new Date().toISOString(),
      category: 'meta',
      summary: 'Solde publicitaire épuisé : les campagnes Meta Ads ont interrompu leur diffusion.',
    });
  }

  newLogs.unshift({
    id: `log-time-${nextDay}`,
    day: nextDay,
    timestamp: new Date().toISOString(),
    category: 'time',
    summary: `Avance temporelle de +${daysToAdvance === 1 ? '24 heures' : '7 jours'} (Jour ${nextDay}).`,
  });

  return {
    ...prev,
    currentDay: nextDay,
    adCreditBalanceEur: remainingBalance,
    adSets: updatedAdSets,
    ads: updatedAds,
    pixelEventLogs: newPixelEvents.slice(0, 40),
    ga4DailySeries: [...prev.ga4DailySeries, ...newGa4Points].slice(-35),
    gscPages: updatedGscPages,
    gscDailySeries: [...prev.gscDailySeries, ...newGscPoints].slice(-95),
    decisionLogs: newLogs.slice(0, 80),
    lastSavedAt: new Date().toISOString(),
  };
}

/**
 * Deterministic Pedagogical Scoring Rubric (/100)
 */
export function computePedagogicalScore(state: SimulatorState): PedagogicalScore {
  const pixelPts = state.pixelConnected ? 8 : 0;
  const ga4Pts = state.ga4Connected ? 7 : 0;
  const testPts = state.trackingTested ? 5 : 0;
  const trackingScore = pixelPts + ga4Pts + testPts;

  const hasCampaign = state.campaigns.length > 0;
  const campaignPts = hasCampaign ? 8 : 0;
  const activeAds = state.ads.filter((a) => a.status === 'active');
  const allValidUtm = activeAds.length > 0 && activeAds.every(hasValidUtmParams);
  const utmPts = allValidUtm ? 8 : activeAds.some(hasValidUtmParams) ? 4 : 0;

  const uniqueAngles = new Set(activeAds.map((a) => a.creativeAngle));
  const hasAndromedaRun = state.ads.some((a) => Boolean(a.andromedaAnalysis));
  const hasBrandPlan = Boolean(state.brandProfile.analysis);
  const creativePlanPts =
    (uniqueAngles.size >= 2 ? 5 : activeAds.length > 0 ? 2 : 0) +
    (hasAndromedaRun || hasBrandPlan ? 4 : 0);
  const strategyUtmScore = Math.min(25, campaignPts + utmPts + creativePlanPts);

  const hasPenalty = state.adSets.some((s) => s.learningResetPenaltyDays > 0);
  const hasFatigue = state.ads.some((a) => a.status === 'active' && a.frequency > 2.8);
  const usesCustomOrLal = state.adSets.some((s) => {
    const aud = state.audiences.find((a) => a.id === s.audienceId);
    return aud && aud.type !== 'Principale (Core)';
  });

  const scalingPts = state.adSets.length > 0 ? (hasPenalty ? 4 : 10) : 3;
  const fatiguePts = state.ads.length > 0 ? (hasFatigue ? 2 : 8) : 3;
  const audiencePts = usesCustomOrLal ? 7 : state.adSets.length > 0 ? 4 : 0;
  const learningScalingScore = Math.min(25, scalingPts + fatiguePts + audiencePts);

  const allIndexed = state.gscPages.every((p) => p.indexStatus === 'Indexed');
  const anyFixed = state.gscPages.some((p) => Boolean(p.indexingRequestedDay));
  const anyMetaImproved = state.gscPages.some(
    (p) => p.issues.length === 0 && p.metaDescription.trim().length >= 50
  );
  const seoGscScore = (allIndexed ? 8 : anyFixed ? 5 : 0) + (anyMetaImproved ? 7 : 2);

  const totalSpend = state.ads.reduce((acc, a) => acc + a.spend, 0);
  const totalRevenue = state.ads.reduce((acc, a) => acc + a.revenue, 0);
  const roas = totalSpend > 0 ? totalRevenue / totalSpend : 0;
  let performanceRoiScore = 0;
  if (totalSpend > 0 && state.pixelConnected) {
    if (roas >= 2.2) performanceRoiScore = 15;
    else if (roas >= 1.4) performanceRoiScore = 11;
    else if (roas > 0) performanceRoiScore = 6;
    else performanceRoiScore = 2;
  } else if (state.ga4DailySeries.some((p) => p.paidSocial > 0)) {
    performanceRoiScore = 4;
  }

  const total = trackingScore + strategyUtmScore + learningScalingScore + seoGscScore + performanceRoiScore;

  return {
    total,
    trackingScore,
    strategyUtmScore,
    learningScalingScore,
    seoGscScore,
    performanceRoiScore,
    details: [
      {
        label: 'Tracking Pixel & GA4',
        earned: trackingScore,
        max: 20,
        feedback:
          trackingScore === 20
            ? 'Pixel Meta, balise GA4 et test d’événements validés.'
            : 'Connectez le Pixel Meta, la balise GA4 et lancez un événement test sur le Mini-Site.',
      },
      {
        label: 'Structure Campagne, UTM & Diversité',
        earned: strategyUtmScore,
        max: 25,
        feedback: allValidUtm
          ? 'UTMs propres et diversité créative engagée.'
          : 'Vérifiez vos paramètres UTM sur toutes les publicités et variez les angles créatifs.',
      },
      {
        label: 'Phase d’apprentissage & Scaling',
        earned: learningScalingScore,
        max: 25,
        feedback: hasPenalty
          ? 'Hausse budgétaire > 20% détectée : évitez de réinitialiser la phase d’apprentissage.'
          : hasFatigue
            ? 'Une créative dépasse 2,8 de répétition : renouvelez le visuel ou l’angle.'
            : 'Pilotage sain du budget, de la répétition et du ciblage.',
      },
      {
        label: 'SEO & Search Console',
        earned: seoGscScore,
        max: 15,
        feedback: allIndexed
          ? 'Toutes les pages stratégiques sont optimisées et indexées.'
          : 'Corrigez les balises et demandez l’indexation de la page non indexée dans GSC.',
      },
      {
        label: 'Performance Média & ROI',
        earned: performanceRoiScore,
        max: 15,
        feedback:
          totalSpend === 0
            ? 'Lancez une campagne et avancez le temps (+24h / +7j) pour générer des résultats.'
            : `ROAS mesuré : ${roas.toFixed(2)}x sur ${totalSpend.toFixed(0)} € dépensés.`,
      },
    ],
  };
}

export function buildDeterministicRecommendations(state: SimulatorState): CoachRecommendation[] {
  const recs: CoachRecommendation[] = [];

  if (!state.pixelConnected || !state.ga4Connected) {
    recs.push({
      id: 'det-tracking',
      title: 'Connecter le Pixel Meta et la balise GA4 sur le Mini-Site',
      priority: 'critique',
      rationale:
        'Sans Pixel actif, Meta Ads remonte 0 conversion et reste bloqué en apprentissage. Sans GA4, aucune session n’est mesurée.',
      expectedImpact: 'Débloque le suivi des achats/leads et l’attribution par canal.',
      actionType: 'connect_tracking',
      targetTab: 'minisite',
      actionLabel: 'Connecter Pixel + GA4',
    });
  }

  if (state.campaigns.length === 0) {
    const brandName = state.brandProfile.analysis?.companyName || state.scenarioName;
    const obj = state.scenarioId === 'b2b' || state.scenarioId === 'restaurant' ? 'Prospects' : 'Ventes';
    recs.push({
      id: 'det-first-campaign',
      title: `Lancer une campagne structurée pour ${brandName}`,
      priority: 'haute',
      rationale:
        'Aucune campagne active. Commencez avec un budget quotidien maîtrisé (25 €/j), une audience qualifiée et des paramètres UTM complets.',
      expectedImpact: 'Génère les premières impressions, clics qualifiés Paid Social et conversions.',
      actionType: 'create_campaign',
      targetTab: 'meta',
      actionLabel: 'Créer la campagne',
      payload: {
        campaignName: `${brandName} — Acquisition ${obj}`,
        objective: obj,
        dailyBudgetEur: 25,
        creativeAngle: 'Bénéfice/Offre',
        adHeadline: `${brandName} — Offre découverte`,
        adPrimaryText: `Découvrez la sélection ${brandName} conçue pour allier qualité durable et usage quotidien.`,
        utmCampaign: `${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_acq`,
      },
    });
  }

  const missingUtmAds = state.ads.filter((a) => a.status === 'active' && !hasValidUtmParams(a));
  if (missingUtmAds.length > 0) {
    recs.push({
      id: 'det-fix-utm',
      title: `Corriger les paramètres UTM manquants (${missingUtmAds.length} annonce${missingUtmAds.length > 1 ? 's' : ''})`,
      priority: 'critique',
      rationale:
        'Vos clics Meta Ads arrivent actuellement en « Unassigned / Direct » dans Google Analytics 4 faute de balises utm_source / utm_medium.',
      expectedImpact: 'Réattribue correctement le trafic payant dans le canal Paid Social de GA4.',
      actionType: 'fix_utm',
      targetTab: 'meta',
      actionLabel: 'Ajouter les UTM',
    });
  }

  const fatiguedAd = state.ads.find((a) => a.status === 'active' && a.frequency > 2.8);
  if (fatiguedAd) {
    recs.push({
      id: 'det-fatigue',
      title: `Renouveler la créative fatiguée (« ${fatiguedAd.name} », rép. ${fatiguedAd.frequency.toFixed(1)})`,
      priority: 'haute',
      rationale:
        'Au-delà de 2,8 de répétition, le CTR s’érode et le CPM augmente. Le système Andromeda privilégie un nouvel angle créatif complémentaire.',
      expectedImpact: 'Restaure le CTR et réduit l’érosion de performance sur les prochains sauts.',
      actionType: 'refresh_creative',
      targetTab: 'meta',
      actionLabel: 'Ajouter un nouvel angle',
      payload: {
        creativeAngle: fatiguedAd.creativeAngle === 'Preuve sociale' ? 'Usage/Démonstration' : 'Preuve sociale',
        adHeadline: 'Ce que nos clients préfèrent au quotidien',
        adPrimaryText: 'Plus de 1 200 clients ont déjà adopté notre approche. Découvrez pourquoi en 30 secondes.',
      },
    });
  }

  const unindexedPage = state.gscPages.find((p) => p.indexStatus !== 'Indexed');
  if (unindexedPage) {
    recs.push({
      id: 'det-gsc',
      title: `Optimiser et indexer ${unindexedPage.path} dans Search Console`,
      priority: 'haute',
      rationale:
        'Cette page stratégique est en statut « Explorée, actuellement non indexée » avec balises incomplètes. Elle génère 0 clic SEO.',
      expectedImpact: '+12 à +18 % de trafic organique qualifié lors des prochains jours simulés.',
      actionType: 'fix_gsc_seo',
      targetTab: 'gsc',
      actionLabel: 'Corriger & Indexer',
      payload: {
        targetPagePath: unindexedPage.path,
      },
    });
  }

  const readyToScale = state.adSets.find(
    (s) => s.status === 'active' && s.learningStatus === 'Actif' && s.spend > 0 && s.revenue / s.spend >= 2.0
  );
  if (readyToScale) {
    recs.push({
      id: 'det-scale',
      title: `Scaler prudemment l'ensemble « ${readyToScale.name} » (+15%)`,
      priority: 'optimisation',
      rationale:
        'Cet ensemble est sorti de phase d’apprentissage avec un ROAS rentable. Une hausse ≤ 20% préserve la stabilité algorithmique.',
      expectedImpact: 'Augmente le volume de conversions sans déclencher la pénalité de reset (+25% CPA).',
      actionType: 'scale_budget_safe',
      targetTab: 'meta',
      actionLabel: 'Augmenter de +15%',
    });
  }

  return recs;
}
