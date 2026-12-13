import {
  CurrencyCode,
  DecisionLogEntry,
  PedagogicalScore,
  ScenarioId,
  StudentIdentity,
} from './simulator';

export type TrainerReviewStatus = 'pending' | 'needs_revision' | 'validated';

export interface TrainerCohort {
  classCode: string;
  title: string;
  program: 'Marketing Digital' | 'Business Digital' | 'Mixte';
  trainerUid: string;
  trainerName: string;
  expectedScenario: ScenarioId | 'libre';
  currency: CurrencyCode;
  aiHelpBlocked?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrainerReview {
  status: TrainerReviewStatus;
  trainerGrade?: number | null;
  comment: string;
  reviewerName?: string | null;
  reviewedAt?: string | null;
}

export interface SubmissionCampaignSummary {
  id: string;
  name: string;
  objective: string;
  budgetOptimization: string;
  status: string;
}

export interface SubmissionAdSetSummary {
  id: string;
  campaignId: string;
  name: string;
  dailyBudgetEur: number;
  placement: string;
  learningStatus: string;
  learningResetPenaltyDays: number;
  spend: number;
  conversions: number;
  revenue: number;
  frequency: number;
}

export interface SubmissionAdSummary {
  id: string;
  adSetId: string;
  name: string;
  format: string;
  creativeAngle: string;
  headline: string;
  primaryText: string;
  cta: string;
  hasValidUtm: boolean;
  andromedaScore: number | null;
  diversityScore: number | null;
  spend: number;
  clicks: number;
  impressions: number;
  conversions: number;
  revenue: number;
  frequency: number;
}

export interface TrainerSubmission {
  id: string;
  ownerUid: string;
  classCode: string;
  source: 'cloud' | 'json_import';
  currency: CurrencyCode;
  student: StudentIdentity;
  score: PedagogicalScore;
  scenarioSummary: {
    scenarioId: ScenarioId;
    scenarioName: string;
    currentDay: number;
    aovEur: number;
    adCreditBalanceEur: number;
    initialAdCreditEur: number;
    brandCompanyName?: string | null;
    brandSector?: string | null;
    brandWebsiteUrl?: string | null;
  };
  trackingSnapshot: {
    pixelConnected: boolean;
    ga4Connected: boolean;
    trackingTested: boolean;
    eventsCount: number;
  };
  metaSnapshot: {
    campaignsCount: number;
    adSetsCount: number;
    adsCount: number;
    totalSpendEur: number;
    totalRevenueEur: number;
    totalConversions: number;
    totalClicks: number;
    totalImpressions: number;
    roas: number;
    campaigns: SubmissionCampaignSummary[];
    adSets: SubmissionAdSetSummary[];
    ads: SubmissionAdSummary[];
  };
  ga4GscSnapshot: {
    paidSocialSessions: number;
    organicSessions: number;
    directSessions: number;
    unassignedSessions: number;
    indexedPages: number;
    totalGscPages: number;
    gscClicks90d: number;
    decisionLogs: Array<Pick<DecisionLogEntry, 'id' | 'day' | 'category' | 'summary'>>;
  };
  trainerReview: TrainerReview;
  submittedAt?: string;
  updatedAt?: string;
}
