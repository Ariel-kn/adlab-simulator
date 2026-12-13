export type ScenarioId = 'ecommerce' | 'restaurant' | 'b2b';

export type CurrencyCode = 'EUR' | 'XOF' | 'USD';

export type WorkspaceTab = 'brief' | 'minisite' | 'meta' | 'ga4' | 'gsc' | 'melee_eval' | 'campaign_exercise';

export type CoachMode = 'diagnostic' | 'ia_master';

export type CreativeAngle =
  | 'Bénéfice/Offre'
  | 'Preuve sociale'
  | 'Problème/Douleur'
  | 'Usage/Démonstration'
  | 'Identité/Culture';

export type LearningStatus = 'Apprentissage' | 'Actif' | 'Apprentissage limité' | 'En pause';

export interface StudentIdentity {
  fullName: string;
  studentIdOrEmail: string;
  program: string;
  classCode: string;
  identifiedAt?: string;
}

export interface BrandSocialLinks {
  facebook: string;
  instagram: string;
  tiktok: string;
  linkedin: string;
  youtube: string;
}

export interface BrandMediaPhase {
  phase: 'Testing' | 'Retargeting' | 'Scaling';
  campaignName: string;
  objective: 'Ventes' | 'Prospects' | 'Trafic' | 'Notoriété' | 'Engagement';
  budgetOptimization: 'ABO' | 'CBO';
  budgetSharePercent: number;
  recommendedDailyBudgetEur: number;
  placement: 'Automatique Advantage+' | 'Feeds Facebook & Instagram' | 'Stories & Reels';
  audienceFocus: string;
  killSwitchRule: string;
  scalingRule: string;
}

export interface BrandAudienceBlueprint {
  name: string;
  type: 'Principale (Core)' | 'Personnalisée (Custom)' | 'Similaire (Lookalike)';
  funnelStage: 'TOFU' | 'MOFU' | 'BOFU';
  details: string;
  exclusions: string;
  estimatedSize: string;
  numericSize: number;
}

export interface BrandCreativeBlueprint {
  name: string;
  phase: 'Testing' | 'Retargeting';
  format: 'Image Unique' | 'Carrousel' | 'Vidéo Courte';
  creativeAngle: CreativeAngle;
  hook: string;
  primaryText: string;
  headline: string;
  cta: 'Acheter' | 'En savoir plus' | 'Réserver' | "S'inscrire" | 'Obtenir un devis';
  visualIdea: string;
  utmContent: string;
}

export interface BrandBenchmarks {
  targetCpmEur: number;
  targetCtrPercent: number;
  targetCpcEur: number;
  targetCvrPercent: number;
  maxCpaEur: number;
  breakEvenRoas: number;
  targetRoas: number;
  targetOrganicCtrPercent: number;
  targetPaidSocialSharePercent: number;
  optimalDailyBudgetPer100kEur: number;
}

export interface BrandCampaignPlan {
  smartObjectives: string[];
  personas: Array<{
    name: string;
    profile: string;
    painPoint: string;
    trigger: string;
  }>;
  funnel: {
    tofu: string;
    mofu: string;
    bofu: string;
  };
  creativeHooks: Array<{
    angle: string;
    hook: string;
    visualIdea: string;
  }>;
  mediaPhases?: BrandMediaPhase[];
  audienceStrategy?: BrandAudienceBlueprint[];
  creativeMatrix?: BrandCreativeBlueprint[];
  retargetingPlaybook?: {
    windows: string[];
    exclusions: string[];
    sequenceSummary: string;
  };
  testingProtocol?: string[];
  scalingProtocol?: string[];
  utmConvention: {
    source: string;
    medium: string;
    campaignExample: string;
    contentExample: string;
  };
  dailyMilestones: string[];
}

export interface RealWorldProjection {
  cpmRangeEur: string;
  ctrRangePercent: string;
  cpcRangeEur: string;
  roasRange: string;
  estimatedClicks: string;
  estimatedConversions: string;
  variationFactors: string[];
  disclaimer: string;
}

export interface BrandProfile {
  websiteUrl: string;
  socialLinks: BrandSocialLinks;
  brandNotes: string;
  geoZone: string;
  applyToMiniSite: boolean;
  analysis: {
    companyName: string;
    sector: string;
    suggestedScenarioType: string;
    suggestedAovEur: number;
    positioning: string;
    offerSummary: string;
    targetAudiences: string[];
    marketingAngles: string[];
    strengths: string[];
    weaknesses: string[];
    scrapeStatus: 'success' | 'partial_fallback';
    assumptions: string[];
    scrapedTitle?: string;
    analyzedAt: string;
    benchmarks?: BrandBenchmarks;
    campaignPlan: BrandCampaignPlan;
    realWorldProjection: RealWorldProjection;
  } | null;
}

export interface ScenarioProduct {
  id: string;
  name: string;
  category: string;
  priceEur: number;
  shortDesc: string;
  accentColor: string;
  visualKind: 'hoodie' | 'cargo' | 'cap' | 'tote' | 'dish' | 'course';
}

export interface MiniSitePage {
  path: string;
  title: string;
  description: string;
  h1: string;
}

export interface PixelEventLog {
  id: string;
  timestamp: string;
  day: number;
  eventName: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase' | 'Lead';
  pagePath: string;
  valueEur?: number;
  pixelCaptured: boolean;
  ga4Captured: boolean;
  sourceChannel: string;
}

export interface Audience {
  id: string;
  name: string;
  type: 'Principale (Core)' | 'Personnalisée (Custom)' | 'Similaire (Lookalike)';
  details: string;
  estimatedSize: string;
  numericSize: number;
  qualityMultiplier: number;
}

export interface AndromedaAnalysis {
  overallScore: number;
  visualClarityScore: number;
  copyImpactScore: number;
  offerFitScore: number;
  diversityScore: number;
  similarityAlert: boolean;
  fatigueResistance: 'Faible' | 'Moyenne' | 'Élevée' | string;
  comparedAnglesSummary: string;
  verdictHeadline: string;
  strengths: string[];
  improvements: string[];
  suggestedVariation: string;
  hasImageAnalyzed: boolean;
  imageSourceNote: string;
  analyzedAt: string;
}

export interface MetaAd {
  id: string;
  adSetId: string;
  name: string;
  format: 'Image Unique' | 'Carrousel' | 'Vidéo Courte';
  creativeAngle: CreativeAngle;
  imageDataUrl?: string;
  imageUrl?: string;
  primaryText: string;
  headline: string;
  cta: 'Acheter' | 'En savoir plus' | 'Réserver' | "S'inscrire" | 'Obtenir un devis';
  destinationPath: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  status: 'active' | 'paused';
  andromedaAnalysis: AndromedaAnalysis | null;
  impressions: number;
  reach: number;
  clicks: number;
  midFunnelEvents: number;
  spend: number;
  conversions: number;
  revenue: number;
  frequency: number;
}

export interface MetaAdSet {
  id: string;
  campaignId: string;
  name: string;
  dailyBudgetEur: number;
  lastStableBudgetEur: number;
  audienceId: string;
  placement: 'Automatique Advantage+' | 'Feeds Facebook & Instagram' | 'Stories & Reels';
  status: 'active' | 'paused';
  learningStatus: LearningStatus;
  rolling7dConversions: number;
  learningResetPenaltyDays: number;
  createdDay: number;
  impressions: number;
  reach: number;
  clicks: number;
  midFunnelEvents: number;
  spend: number;
  conversions: number;
  revenue: number;
  frequency: number;
}

export interface MetaCampaign {
  id: string;
  name: string;
  objective: 'Ventes' | 'Prospects' | 'Trafic' | 'Notoriété' | 'Engagement';
  budgetOptimization: 'ABO' | 'CBO';
  cboBudgetEur: number;
  status: 'active' | 'paused';
  createdDay: number;
}

export interface Ga4DailyPoint {
  dateLabel: string;
  dayIndex: number;
  organic: number;
  direct: number;
  paidSocial: number;
  unassigned: number;
  conversions: number;
  revenue: number;
}

export interface GscPageStatus {
  path: string;
  title: string;
  metaDescription: string;
  h1: string;
  indexStatus: 'Indexed' | 'Explorée, actuellement non indexée' | 'Erreur canonique / balise';
  issues: string[];
  clicks90d: number;
  impressions90d: number;
  avgPosition: number;
  ctrPercent: number;
  indexingRequestedDay?: number;
}

export interface GscQueryRow {
  query: string;
  clicks: number;
  impressions: number;
  ctrPercent: number;
  position: number;
  targetPath: string;
}

export interface GscDailyPoint {
  dateLabel: string;
  clicks: number;
  impressions: number;
}

export interface DecisionLogEntry {
  id: string;
  day: number;
  timestamp: string;
  category: 'tracking' | 'meta' | 'creative' | 'gsc' | 'time' | 'ia_master' | 'brand';
  summary: string;
}

export interface CoachRecommendation {
  id: string;
  title: string;
  priority: 'critique' | 'haute' | 'optimisation' | string;
  rationale: string;
  expectedImpact: string;
  actionType:
    | 'connect_tracking'
    | 'create_campaign'
    | 'fix_utm'
    | 'refresh_creative'
    | 'scale_budget_safe'
    | 'fix_gsc_seo';
  targetTab: WorkspaceTab;
  actionLabel: string;
  payload?: {
    campaignName?: string;
    objective?: string;
    dailyBudgetEur?: number;
    audienceType?: string;
    adHeadline?: string;
    adPrimaryText?: string;
    creativeAngle?: CreativeAngle;
    utmCampaign?: string;
    targetPagePath?: string;
  };
}

export interface CoachAnalysisReport {
  headline: string;
  summary: string;
  diagnosticPoints: string[];
  recommendations: CoachRecommendation[];
  generatedAt: string;
}

export interface PedagogicalScore {
  total: number;
  trackingScore: number;
  strategyUtmScore: number;
  learningScalingScore: number;
  seoGscScore: number;
  performanceRoiScore: number;
  details: Array<{
    label: string;
    earned: number;
    max: number;
    feedback: string;
  }>;
}

export interface SimulatorState {
  version: number;
  scenarioId: ScenarioId;
  scenarioName: string;
  scenarioSubtitle: string;
  currency: CurrencyCode;
  currentDay: number;
  adCreditBalanceEur: number;
  initialAdCreditEur: number;
  aovEur: number;
  conversionLabel: string;
  student: StudentIdentity;
  brandProfile: BrandProfile;

  // Mini-site & Tracking
  pixelId: string;
  ga4MeasurementId: string;
  pixelConnected: boolean;
  ga4Connected: boolean;
  trackingTested: boolean;
  miniSiteCartCount: number;
  pixelEventLogs: PixelEventLog[];
  products: ScenarioProduct[];
  miniSitePages: MiniSitePage[];

  // Meta Business Suite
  audiences: Audience[];
  campaigns: MetaCampaign[];
  adSets: MetaAdSet[];
  ads: MetaAd[];

  // GA4
  ga4DailySeries: Ga4DailyPoint[];

  // Search Console
  gscPages: GscPageStatus[];
  gscQueries: GscQueryRow[];
  gscDailySeries: GscDailyPoint[];

  // Journal & Persistence
  decisionLogs: DecisionLogEntry[];
  lastSavedAt: string;
  coachMode: CoachMode;
  lastCoachReport: CoachAnalysisReport | null;
}
