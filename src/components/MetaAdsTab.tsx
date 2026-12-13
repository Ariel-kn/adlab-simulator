import { Fragment, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FolderKanban,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { SCENARIO_TEMPLATES } from '../data/scenarios';
import {
  getActiveBenchmarks,
  hasValidUtmParams,
  inspectAdSetAuctionMechanics,
} from '../engine/simulationEngine';
import { formatMoney, fromEur, getCurrencySuffix, toEur } from '../lib/currency';
import {
  AndromedaAnalysis,
  Audience,
  CreativeAngle,
  MetaAd,
  MetaAdSet,
  MetaCampaign,
  SimulatorState,
} from '../types/simulator';
import { BrandLiveBenchmarksBar } from './BrandLiveBenchmarksBar';
import { MobileAdPreview } from './MobileAdPreview';
import { StatusBadge } from './StatusBadge';

type MetaSubTab = 'campaigns' | 'adsets' | 'ads' | 'audiences';
type MetaBreakdownMode = 'none' | 'age_gender' | 'placement' | 'platform';

const CREATIVE_ANGLES: CreativeAngle[] = [
  'Bénéfice/Offre',
  'Preuve sociale',
  'Problème/Douleur',
  'Usage/Démonstration',
  'Identité/Culture',
];

export interface PreFillCampaignDraft {
  campaignName?: string;
  objective?: MetaCampaign['objective'];
  budgetOptimization?: 'ABO' | 'CBO';
  cboBudgetEur?: number;
  dailyBudgetEur?: number;
  adHeadline?: string;
  adPrimaryText?: string;
  creativeAngle?: CreativeAngle;
  utmCampaign?: string;
  forceNewCampaign?: boolean;
}

interface MetaAdsTabProps {
  state: SimulatorState;
  aiHelpBlocked?: boolean;
  prefillDraft?: PreFillCampaignDraft | null;
  onConsumePrefill?: () => void;
  onCreateAudience: (audience: Omit<Audience, 'id'>) => void;
  onCreateCampaignBundle: (
    campaign: Omit<MetaCampaign, 'id' | 'createdDay'>,
    adSet: Omit<
      MetaAdSet,
      | 'id'
      | 'campaignId'
      | 'createdDay'
      | 'lastStableBudgetEur'
      | 'learningStatus'
      | 'rolling7dConversions'
      | 'learningResetPenaltyDays'
      | 'impressions'
      | 'reach'
      | 'clicks'
      | 'midFunnelEvents'
      | 'spend'
      | 'conversions'
      | 'revenue'
      | 'frequency'
    >,
    ad: Omit<MetaAd, 'id' | 'adSetId' | 'impressions' | 'reach' | 'clicks' | 'midFunnelEvents' | 'spend' | 'conversions' | 'revenue' | 'frequency'>
  ) => void;
  onCreateAdSetOnly: (
    adSet: Omit<
      MetaAdSet,
      | 'id'
      | 'createdDay'
      | 'lastStableBudgetEur'
      | 'learningStatus'
      | 'rolling7dConversions'
      | 'learningResetPenaltyDays'
      | 'impressions'
      | 'reach'
      | 'clicks'
      | 'midFunnelEvents'
      | 'spend'
      | 'conversions'
      | 'revenue'
      | 'frequency'
    >
  ) => void;
  onCreateAdOnly: (
    ad: Omit<MetaAd, 'id' | 'impressions' | 'reach' | 'clicks' | 'midFunnelEvents' | 'spend' | 'conversions' | 'revenue' | 'frequency'>
  ) => void;
  onUpdateAd: (adId: string, patch: Partial<MetaAd>) => void;
  onUpdateAdSet: (
    adSetId: string,
    patch: {
      name: string;
      campaignId: string;
      dailyBudgetEur: number;
      audienceId: string;
      placement: MetaAdSet['placement'];
      status: MetaAdSet['status'];
    }
  ) => void;
  onUpdateCampaign: (
    campaignId: string,
    patch: {
      name?: string;
      objective?: MetaCampaign['objective'];
      budgetOptimization: 'ABO' | 'CBO';
      cboBudgetEur: number;
      status?: MetaCampaign['status'];
    }
  ) => void;
  onSaveAndromedaAnalysis: (adId: string, analysis: AndromedaAnalysis) => void;
  onToggleCampaign: (id: string) => void;
  onToggleAdSet: (id: string) => void;
  onToggleAd: (id: string) => void;
  onUpdateAdSetBudget: (id: string, budget: number) => void;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.onload = () => {
      const result = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

function MetaToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none ${
        checked ? 'bg-[#1877F2]' : 'bg-slate-300 dark:bg-slate-600'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

interface BreakdownRow {
  label: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  conversions: number;
  revenue: number;
}

function buildBreakdownRows(
  mode: MetaBreakdownMode,
  totals: {
    spend: number;
    impressions: number;
    reach: number;
    clicks: number;
    conversions: number;
    revenue: number;
  },
  scenarioId: SimulatorState['scenarioId']
): BreakdownRow[] {
  if (mode === 'none' || totals.impressions === 0) return [];

  const splits =
    mode === 'age_gender'
      ? scenarioId === 'b2b'
        ? [
            { label: '25–34 ans · Tous', w: 0.34, cvrBoost: 1.04 },
            { label: '35–44 ans · Tous', w: 0.41, cvrBoost: 1.18 },
            { label: '45–54 ans · Tous', w: 0.25, cvrBoost: 0.82 },
          ]
        : [
            { label: '18–24 ans · Femmes & Hommes', w: 0.24, cvrBoost: 0.86 },
            { label: '25–34 ans · Femmes & Hommes', w: 0.42, cvrBoost: 1.15 },
            { label: '35–44 ans · Femmes & Hommes', w: 0.34, cvrBoost: 0.96 },
          ]
      : mode === 'placement'
        ? [
            { label: 'Fil Instagram', w: 0.38, cvrBoost: 1.08 },
            { label: 'Instagram Reels & Stories', w: 0.33, cvrBoost: 0.94 },
            { label: 'Fil Facebook', w: 0.29, cvrBoost: 0.98 },
          ]
        : [
            { label: 'Instagram (Fil, Stories, Reels)', w: 0.62, cvrBoost: 1.06 },
            { label: 'Facebook (Fil, Marketplace)', w: 0.38, cvrBoost: 0.91 },
          ];

  return splits.map((s, idx) => {
    const isLast = idx === splits.length - 1;
    const spend = Number((totals.spend * s.w).toFixed(2));
    const impressions = Math.round(totals.impressions * s.w);
    const reach = Math.round(totals.reach * s.w);
    const clicks = Math.round(totals.clicks * s.w * (0.95 + s.cvrBoost * 0.05));
    const conversions = isLast
      ? Math.max(
          0,
          totals.conversions -
            splits
              .slice(0, -1)
              .reduce((acc, prev) => acc + Math.round(totals.conversions * prev.w * prev.cvrBoost), 0)
        )
      : Math.round(totals.conversions * s.w * s.cvrBoost);
    const revenue =
      totals.conversions > 0
        ? Number(((conversions / Math.max(1, totals.conversions)) * totals.revenue).toFixed(2))
        : 0;
    return {
      label: s.label,
      spend,
      impressions,
      reach,
      clicks,
      conversions,
      revenue,
    };
  });
}

export function MetaAdsTab({
  state,
  aiHelpBlocked = false,
  prefillDraft,
  onConsumePrefill,
  onCreateAudience,
  onCreateCampaignBundle,
  onCreateAdSetOnly,
  onCreateAdOnly,
  onUpdateAd,
  onUpdateAdSet,
  onUpdateCampaign,
  onSaveAndromedaAnalysis,
  onToggleCampaign,
  onToggleAdSet,
  onToggleAd,
  onUpdateAdSetBudget,
}: MetaAdsTabProps) {
  const [subTab, setSubTab] = useState<MetaSubTab>('campaigns');
  const [showCreator, setShowCreator] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [breakdownMode, setBreakdownMode] = useState<MetaBreakdownMode>('none');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedBreakdownIds, setExpandedBreakdownIds] = useState<Record<string, boolean>>({});

  const brandName =
    state.brandProfile.applyToMiniSite && state.brandProfile.analysis?.companyName
      ? state.brandProfile.analysis.companyName
      : state.scenarioName;

  const defaultSlug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '_');

  // Campaign + AdSet + Ad Creator Form State
  const [cmpName, setCmpName] = useState(`${brandName} — Acquisition`);
  const [cmpObjective, setCmpObjective] = useState<MetaCampaign['objective']>(
    state.scenarioId === 'ecommerce' ? 'Ventes' : 'Prospects'
  );
  const [cmpOpt, setCmpOpt] = useState<'ABO' | 'CBO'>('ABO');
  const [cmpCboBudget, setCmpCboBudget] = useState(35);
  const [adSetName, setAdSetName] = useState('Ensemble 1 — Audience Principale');
  const [dailyBudget, setDailyBudget] = useState(25);
  const [audienceId, setAudienceId] = useState(state.audiences[0]?.id || '');
  const [placement, setPlacement] = useState<MetaAdSet['placement']>('Automatique Advantage+');

  // Campaign Editor State (Edit existing campaign ABO/CBO & budget)
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [cmpEditName, setCmpEditName] = useState('');
  const [cmpEditObjective, setCmpEditObjective] = useState<MetaCampaign['objective']>('Ventes');
  const [cmpEditOpt, setCmpEditOpt] = useState<'ABO' | 'CBO'>('ABO');
  const [cmpEditCboBudget, setCmpEditCboBudget] = useState(35);
  const [cmpEditStatus, setCmpEditStatus] = useState<MetaCampaign['status']>('active');

  // Full AdSet Editor State (Create / Edit)
  const [showAdSetEditor, setShowAdSetEditor] = useState(false);
  const [editingAdSetId, setEditingAdSetId] = useState<string | null>(null);
  const [adSetEditName, setAdSetEditName] = useState('');
  const [adSetEditCampaignId, setAdSetEditCampaignId] = useState('');
  const [adSetEditBudget, setAdSetEditBudget] = useState(20);
  const [adSetEditAudienceId, setAdSetEditAudienceId] = useState('');
  const [adSetEditPlacement, setAdSetEditPlacement] = useState<MetaAdSet['placement']>('Automatique Advantage+');
  const [adSetEditStatus, setAdSetEditStatus] = useState<MetaAdSet['status']>('active');

  // Creative & Andromeda Form State
  const [targetAdSetId, setTargetAdSetId] = useState(state.adSets[0]?.id || '');
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [adName, setAdName] = useState('Créative 01 — Offre Phare');
  const [adFormat, setAdFormat] = useState<MetaAd['format']>('Image Unique');
  const [creativeAngle, setCreativeAngle] = useState<CreativeAngle>('Bénéfice/Offre');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [primaryText, setPrimaryText] = useState(
    `Découvrez ${brandName} : qualité durable et conception soignée pour votre quotidien.`
  );
  const [headline, setHeadline] = useState(`${brandName} — Offre du moment`);
  const [cta, setCta] = useState<MetaAd['cta']>(
    state.scenarioId === 'ecommerce' ? 'Acheter' : state.scenarioId === 'restaurant' ? 'Réserver' : 'En savoir plus'
  );
  const [destinationPath, setDestinationPath] = useState(state.miniSitePages[0]?.path || '/');
  const [utmSource, setUtmSource] = useState('meta');
  const [utmMedium, setUtmMedium] = useState('paid_social');
  const [utmCampaign, setUtmCampaign] = useState(`${defaultSlug}_acq`);
  const [utmContent, setUtmContent] = useState('benefice_v1');

  // Andromeda AI State
  const [andromedaPreview, setAndromedaPreview] = useState<AndromedaAnalysis | null>(null);
  const [isAnalyzingCreative, setIsAnalyzingCreative] = useState(false);
  const [creativeError, setCreativeError] = useState<string | null>(null);

  // Audience Creator State
  const [newAudName, setNewAudName] = useState('');
  const [newAudType, setNewAudType] = useState<Audience['type']>('Personnalisée (Custom)');
  const [newAudDetails, setNewAudDetails] = useState('');

  // Inline budget edit state per AdSet
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (prefillDraft) {
      if (prefillDraft.campaignName) setCmpName(prefillDraft.campaignName);
      if (prefillDraft.objective) setCmpObjective(prefillDraft.objective);
      if (prefillDraft.budgetOptimization) setCmpOpt(prefillDraft.budgetOptimization);
      if (prefillDraft.cboBudgetEur) setCmpCboBudget(prefillDraft.cboBudgetEur);
      if (prefillDraft.dailyBudgetEur) {
        setDailyBudget(prefillDraft.dailyBudgetEur);
        if (!prefillDraft.cboBudgetEur) setCmpCboBudget(prefillDraft.dailyBudgetEur);
      }
      if (prefillDraft.adHeadline) setHeadline(prefillDraft.adHeadline);
      if (prefillDraft.adPrimaryText) setPrimaryText(prefillDraft.adPrimaryText);
      if (prefillDraft.creativeAngle) setCreativeAngle(prefillDraft.creativeAngle);
      if (prefillDraft.utmCampaign) setUtmCampaign(prefillDraft.utmCampaign);

      if (state.campaigns.length === 0 || prefillDraft.forceNewCampaign) {
        setShowCreator(true);
        setWizardStep(1);
        setSubTab('campaigns');
      } else {
        setSubTab('ads');
        setEditingAdId(null);
      }
      onConsumePrefill?.();
    }
  }, [prefillDraft, state.campaigns.length, onConsumePrefill]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCreativeError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setImageDataUrl(compressed);
      setImageUrl('');
      setAndromedaPreview(null);
    } catch {
      setCreativeError('Impossible de charger ce fichier image.');
    }
  }

  async function handleAnalyzeCreativeAndromeda() {
    if (aiHelpBlocked) {
      setCreativeError('Analyse IA Andromeda désactivée par votre formateur.');
      return;
    }
    setCreativeError(null);
    setIsAnalyzingCreative(true);
    try {
      const existingAdsForCompare = state.ads
        .filter((a) => a.id !== editingAdId)
        .map((a) => ({
          name: a.name,
          creativeAngle: a.creativeAngle,
          headline: a.headline,
          primaryText: a.primaryText,
        }));

      const res = await fetch('/api/creative/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: imageDataUrl || undefined,
          imageUrl: imageUrl || undefined,
          primaryText,
          headline,
          cta,
          creativeAngle,
          scenarioContext: `${brandName} — ${state.scenarioSubtitle}. Panier moyen: ${state.aovEur} €.`,
          existingAds: existingAdsForCompare,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreativeError(data.error || "Erreur lors de l'analyse Andromeda.");
        return;
      }
      setAndromedaPreview(data);
      if (editingAdId) {
        onSaveAndromedaAnalysis(editingAdId, data);
      }
    } catch {
      setCreativeError('Erreur réseau lors de la connexion au moteur Andromeda.');
    } finally {
      setIsAnalyzingCreative(false);
    }
  }

  function handleSubmitCampaignBundle(e: React.FormEvent) {
    e.preventDefault();
    const chosenAudId = audienceId || state.audiences[0]?.id || '';
    const cleanCboBudget = Math.max(5, Math.round(cmpCboBudget || dailyBudget || 25));
    const cleanAdSetBudget = Math.max(5, Math.round(dailyBudget || 25));
    onCreateCampaignBundle(
      {
        name: cmpName.trim() || `${brandName} — Campagne`,
        objective: cmpObjective,
        budgetOptimization: cmpOpt,
        cboBudgetEur: cmpOpt === 'CBO' ? cleanCboBudget : cleanAdSetBudget,
        status: 'active',
      },
      {
        name: adSetName.trim() || 'Ensemble 1',
        dailyBudgetEur: cleanAdSetBudget,
        audienceId: chosenAudId,
        placement,
        status: 'active',
      },
      {
        name: adName.trim() || 'Créative 01',
        format: adFormat,
        creativeAngle,
        imageDataUrl: imageDataUrl || undefined,
        imageUrl: imageUrl || undefined,
        primaryText,
        headline,
        cta,
        destinationPath,
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        status: 'active',
        andromedaAnalysis: andromedaPreview,
      }
    );
    setShowCreator(false);
    setWizardStep(1);
    setSubTab('campaigns');
  }

  function openEditCampaignEditor(cmp: MetaCampaign) {
    const setsSum = state.adSets
      .filter((s) => s.campaignId === cmp.id)
      .reduce((acc, s) => acc + s.dailyBudgetEur, 0);
    setEditingCampaignId(cmp.id);
    setCmpEditName(cmp.name);
    setCmpEditObjective(cmp.objective);
    setCmpEditOpt(cmp.budgetOptimization);
    setCmpEditCboBudget(cmp.cboBudgetEur > 0 ? cmp.cboBudgetEur : Math.max(10, setsSum || 25));
    setCmpEditStatus(cmp.status);
    setSubTab('campaigns');
  }

  function handleSaveCampaignEditor(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCampaignId) return;
    onUpdateCampaign(editingCampaignId, {
      name: cmpEditName.trim(),
      objective: cmpEditObjective,
      budgetOptimization: cmpEditOpt,
      cboBudgetEur: Math.max(5, Math.round(cmpEditCboBudget || 25)),
      status: cmpEditStatus,
    });
    setEditingCampaignId(null);
  }

  function handleSaveStandaloneAd(e: React.FormEvent) {
    e.preventDefault();
    const adSetTarget = targetAdSetId || state.adSets[0]?.id;
    if (!adSetTarget) return;

    if (editingAdId) {
      onUpdateAd(editingAdId, {
        name: adName,
        format: adFormat,
        creativeAngle,
        imageDataUrl: imageDataUrl || undefined,
        imageUrl: imageUrl || undefined,
        primaryText,
        headline,
        cta,
        destinationPath,
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        andromedaAnalysis: andromedaPreview,
      });
      setEditingAdId(null);
    } else {
      onCreateAdOnly({
        adSetId: adSetTarget,
        name: adName.trim() || `Créative ${state.ads.length + 1}`,
        format: adFormat,
        creativeAngle,
        imageDataUrl: imageDataUrl || undefined,
        imageUrl: imageUrl || undefined,
        primaryText,
        headline,
        cta,
        destinationPath,
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        status: 'active',
        andromedaAnalysis: andromedaPreview,
      });
    }
  }

  function openCreateAdSetEditor() {
    setEditingAdSetId(null);
    setAdSetEditName(`Ensemble ${state.adSets.length + 1} — Retargeting`);
    setAdSetEditCampaignId(state.campaigns[0]?.id || '');
    setAdSetEditBudget(20);
    setAdSetEditAudienceId(state.audiences[1]?.id || state.audiences[0]?.id || '');
    setAdSetEditPlacement('Automatique Advantage+');
    setAdSetEditStatus('active');
    setShowAdSetEditor(true);
  }

  function openEditAdSetEditor(set: MetaAdSet) {
    setEditingAdSetId(set.id);
    setAdSetEditName(set.name);
    setAdSetEditCampaignId(set.campaignId);
    setAdSetEditBudget(set.dailyBudgetEur);
    setAdSetEditAudienceId(set.audienceId);
    setAdSetEditPlacement(set.placement);
    setAdSetEditStatus(set.status);
    setShowAdSetEditor(true);
    setSubTab('adsets');
  }

  function handleSaveAdSetEditor(e: React.FormEvent) {
    e.preventDefault();
    const cmpId = adSetEditCampaignId || state.campaigns[0]?.id || '';
    const audId = adSetEditAudienceId || state.audiences[0]?.id || '';
    if (!cmpId) return;

    const cleanBudget = Math.max(5, Math.min(500, Math.round(adSetEditBudget || 20)));
    const payload = {
      name: adSetEditName.trim() || `Ensemble ${state.adSets.length + 1}`,
      campaignId: cmpId,
      dailyBudgetEur: cleanBudget,
      audienceId: audId,
      placement: adSetEditPlacement,
      status: adSetEditStatus,
    };

    if (editingAdSetId) {
      onUpdateAdSet(editingAdSetId, payload);
    } else {
      onCreateAdSetOnly(payload);
    }
    setShowAdSetEditor(false);
    setEditingAdSetId(null);
  }

  function loadAdIntoEditor(ad: MetaAd) {
    setEditingAdId(ad.id);
    setTargetAdSetId(ad.adSetId);
    setAdName(ad.name);
    setAdFormat(ad.format);
    setCreativeAngle(ad.creativeAngle);
    setImageDataUrl(ad.imageDataUrl || '');
    setImageUrl(ad.imageUrl || '');
    setPrimaryText(ad.primaryText);
    setHeadline(ad.headline);
    setCta(ad.cta);
    setDestinationPath(ad.destinationPath);
    setUtmSource(ad.utmSource);
    setUtmMedium(ad.utmMedium);
    setUtmCampaign(ad.utmCampaign);
    setUtmContent(ad.utmContent);
    setAndromedaPreview(ad.andromedaAnalysis);
    setSubTab('ads');
  }

  const currency = state.currency || 'EUR';
  const curSuffix = getCurrencySuffix(currency);

  function handleExportMetaCsv() {
    const header = [
      'Niveau',
      'Nom',
      'Statut',
      `Depense (${currency})`,
      'Couverture',
      'Impressions',
      'Repetition',
      `CPM (${currency})`,
      'Clics',
      'CTR (%)',
      `CPC (${currency})`,
      'Conversions',
      `CPA (${currency})`,
      `Revenu (${currency})`,
      'ROAS',
    ];
    const rows = state.campaigns.map((cmp) => {
      const sets = state.adSets.filter((s) => s.campaignId === cmp.id);
      const spend = sets.reduce((a, s) => a + s.spend, 0);
      const reach = sets.reduce((a, s) => a + (s.reach || 0), 0);
      const impr = sets.reduce((a, s) => a + s.impressions, 0);
      const clicks = sets.reduce((a, s) => a + s.clicks, 0);
      const conv = sets.reduce((a, s) => a + s.conversions, 0);
      const rev = sets.reduce((a, s) => a + s.revenue, 0);
      const freq = reach > 0 ? impr / reach : 1;
      const cpm = impr > 0 ? (spend / impr) * 1000 : 0;
      const ctr = impr > 0 ? (clicks / impr) * 100 : 0;
      const cpc = clicks > 0 ? spend / clicks : 0;
      const cpa = conv > 0 ? spend / conv : 0;
      const roasVal = spend > 0 ? rev / spend : 0;
      return [
        'Campagne',
        cmp.name,
        cmp.status,
        String(fromEur(spend, currency)),
        String(reach),
        String(impr),
        freq.toFixed(2),
        String(fromEur(cpm, currency)),
        String(clicks),
        ctr.toFixed(2),
        String(fromEur(cpc, currency)),
        String(conv),
        String(fromEur(cpa, currency)),
        String(fromEur(rev, currency)),
        roasVal.toFixed(2),
      ];
    });
    const csv =
      '\uFEFF' +
      [header, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meta_ads_manager_${defaultSlug}_J${state.currentDay}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tpl = SCENARIO_TEMPLATES[state.scenarioId];
  const activeBenchmarks = getActiveBenchmarks(state);
  const totalSpend = state.ads.reduce((acc, a) => acc + a.spend, 0);
  const totalImpr = state.ads.reduce((acc, a) => acc + a.impressions, 0);
  const totalReach = state.adSets.reduce((acc, s) => acc + (s.reach || 0), 0);
  const totalClicks = state.ads.reduce((acc, a) => acc + a.clicks, 0);
  const totalMidFunnel = state.ads.reduce((acc, a) => acc + (a.midFunnelEvents || 0), 0);
  const totalConv = state.ads.reduce((acc, a) => acc + a.conversions, 0);
  const totalRev = state.ads.reduce((acc, a) => acc + a.revenue, 0);
  const avgCtr = totalImpr > 0 ? (totalClicks / totalImpr) * 100 : 0;
  const avgCpm = totalImpr > 0 ? (totalSpend / totalImpr) * 1000 : 0;
  const avgCpc = totalClicks > 0 ? totalSpend / totalClicks : 0;
  const roas = totalSpend > 0 ? totalRev / totalSpend : 0;

  // Dynamic Wizard Estimation (just like real Meta Ads Manager right-hand sidebar!)
  const wizardAudience = state.audiences.find((a) => a.id === audienceId) || state.audiences[0];
  const effectiveWizardBudget = cmpOpt === 'CBO' ? cmpCboBudget : dailyBudget;
  const estCpm = activeBenchmarks.baseCpmEur * (placement === 'Stories & Reels' ? 0.88 : 1.0);
  const estDailyImpr = Math.round((effectiveWizardBudget / Math.max(4, estCpm)) * 1000);
  const estReachMin = Math.round(estDailyImpr * 0.72);
  const estReachMax = Math.round(estDailyImpr * 0.92);
  const estConvMin = Math.max(1, Math.floor((estDailyImpr * activeBenchmarks.baseCtr * activeBenchmarks.baseMidFunnelRate * activeBenchmarks.baseCheckoutCvr) * 0.75));
  const estConvMax = Math.max(estConvMin + 1, Math.ceil((estDailyImpr * activeBenchmarks.baseCtr * activeBenchmarks.baseMidFunnelRate * activeBenchmarks.baseCheckoutCvr) * 1.25));

  const q = searchQuery.trim().toLowerCase();
  const filteredCampaigns = q
    ? state.campaigns.filter((c) => c.name.toLowerCase().includes(q))
    : state.campaigns;
  const filteredAdSets = q
    ? state.adSets.filter((s) => s.name.toLowerCase().includes(q))
    : state.adSets;
  const filteredAds = q
    ? state.ads.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.headline.toLowerCase().includes(q) ||
          a.creativeAngle.toLowerCase().includes(q)
      )
    : state.ads;

  return (
    <div className="space-y-4">
      <BrandLiveBenchmarksBar state={state} context="meta" />

      {/* Authentic Meta Business Suite / Ads Manager Top Shell */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        {/* Top Meta Bar */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3 bg-[#F0F2F5]/60 dark:bg-[#162032]">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#1877F2] text-white flex items-center justify-center shrink-0">
              <BarChart2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-[#1877F2] dark:text-[#60A5FA]">Meta Business Suite</span>
                <span aria-hidden="true">·</span>
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">{brandName} (act_84920144)</span>
              </div>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">Gestionnaire de publicités</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-xs font-mono-num text-slate-700 dark:text-slate-300">
              Solde : <span className="font-semibold text-slate-900 dark:text-slate-100">{formatMoney(state.adCreditBalanceEur, currency)}</span>
            </div>
            <button
              type="button"
              onClick={handleExportMetaCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#1E293B] rounded-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exporter (.csv)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreator(true);
                setWizardStep(1);
                setSubTab('campaigns');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#00A400] hover:bg-[#008C00] rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Créer</span>
            </button>
          </div>
        </div>

        {/* Warning if Pixel disconnected */}
        {!state.pixelConnected && (
          <div className="mx-5 mt-4 p-3 bg-[#FFFBEB] dark:bg-[#D97706]/15 border border-[#FDE68A] dark:border-[#D97706]/30 rounded-md text-xs text-[#92400E] dark:text-[#FCD34D] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Pixel Meta ({state.pixelId}) non connecté sur le Mini-Site : vos campagnes diffuseront sans mesurer aucune conversion ni sortir de phase d’apprentissage.
            </span>
          </div>
        )}

        {/* Search & Meta Breakdown Bar */}
        <div className="px-5 py-3 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Rechercher par nom de campagne, ensemble ou angle..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1877F2]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-500 dark:text-slate-400 font-medium">Répartition :</label>
            <select
              aria-label="Répartition des performances Meta"
              value={breakdownMode}
              onChange={(e) => setBreakdownMode(e.target.value as MetaBreakdownMode)}
              className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1877F2]"
            >
              <option value="none">Aucune répartition</option>
              <option value="age_gender">Âge et genre</option>
              <option value="placement">Placement (Fil, Reels, Stories)</option>
              <option value="platform">Plateforme (Instagram vs Facebook)</option>
            </select>
          </div>
        </div>

        {/* Meta Ads Manager Authentic Folder Tabs */}
        <div className="px-5 pt-2 bg-[#F8FAFC] dark:bg-[#162032] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-1 overflow-x-auto">
          {(
            [
              ['campaigns', `Campagnes (${state.campaigns.length})`, FolderKanban],
              ['adsets', `Ensembles de publicités (${state.adSets.length})`, Layers],
              ['ads', `Publicités (${state.ads.length})`, Sparkles],
              ['audiences', `Audiences (${state.audiences.length})`, Users],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-t-md border-t border-x transition-colors whitespace-nowrap -mb-px ${
                  active
                    ? 'bg-white dark:bg-[#0F172A] text-[#1877F2] dark:text-[#60A5FA] border-[#E2E8F0] dark:border-[#1E293B] border-b-white dark:border-b-[#0F172A] font-semibold'
                    : 'bg-transparent text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-[#1E293B]/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Aggregated Meta Account Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 px-5 py-3.5 bg-white dark:bg-[#0F172A] text-xs">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Montant dépensé</div>
            <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
              {formatMoney(totalSpend, currency)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Couverture</div>
            <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
              {totalReach.toLocaleString('fr-FR')}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Impressions</div>
            <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
              {totalImpr.toLocaleString('fr-FR')}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">CPM / CPC</div>
            <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
              {totalImpr > 0 ? formatMoney(avgCpm, currency) : '—'} · {totalClicks > 0 ? formatMoney(avgCpc, currency) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Clics (CTR)</div>
            <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
              {totalClicks} ({avgCtr.toFixed(2)}%)
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tpl.midFunnelLabel}</div>
            <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
              {totalMidFunnel}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Résultats (CPA)</div>
            <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
              {totalConv} ({totalConv > 0 ? formatMoney(totalSpend / totalConv, currency) : '—'})
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">ROAS achat</div>
            <div className="text-sm font-semibold font-mono-num text-[#059669] dark:text-[#34D399] mt-0.5">
              {totalSpend > 0 ? `${roas.toFixed(2)}x` : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* Guided Empty State */}
      {state.campaigns.length === 0 && !showCreator && subTab !== 'audiences' && (
        <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-10 text-center max-w-2xl mx-auto space-y-4">
          <div className="mx-auto w-12 h-12 rounded-lg bg-[#EFF6FF] dark:bg-[#1877F2]/20 border border-[#BFDBFE] dark:border-[#1877F2]/40 flex items-center justify-center text-[#1877F2] dark:text-[#60A5FA]">
            <Layers className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Aucune campagne active pour {brandName}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Créez votre première campagne en 3 niveaux comme dans le Gestionnaire de publicités Meta (Campagne → Ensemble de publicités → Publicité), avec ciblage d’audience, créative analysée par Andromeda et paramètres UTM pour GA4.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setShowCreator(true);
                setWizardStep(1);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#00A400] hover:bg-[#008C00] rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Créer une campagne</span>
            </button>
          </div>
        </section>
      )}

      {/* AUTHENTIC 3-LEVEL META CAMPAIGN WIZARD */}
      {showCreator && (
        <section className="bg-white dark:bg-[#0F172A] border border-[#1877F2]/40 rounded-lg overflow-hidden shadow-sm">
          <div className="px-6 py-4 bg-[#F0F2F5]/70 dark:bg-[#162032] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold text-[#1877F2] dark:text-[#60A5FA]">
                Assistant de création Meta Ads · {brandName}
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Nouvelle campagne ({cmpObjective})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md"
            >
              Fermer sans publier
            </button>
          </div>

          <form onSubmit={handleSubmitCampaignBundle} className="grid grid-cols-1 xl:grid-cols-12">
            {/* Left Meta Hierarchy Stepper */}
            <div className="xl:col-span-3 bg-[#F8FAFC] dark:bg-[#162032] border-b xl:border-b-0 xl:border-r border-[#E2E8F0] dark:border-[#1E293B] p-4 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 pb-1">
                Structure Meta (3 niveaux)
              </div>
              {(
                [
                  [
                    1,
                    '1. Campagne',
                    cmpOpt === 'CBO'
                      ? `${cmpObjective} · CBO ${formatMoney(cmpCboBudget, currency, { compactZeroDecimals: true })}/j`
                      : `${cmpObjective} · ABO`,
                  ],
                  [
                    2,
                    '2. Ensemble de publicités',
                    cmpOpt === 'CBO'
                      ? `Budget géré en CBO · ${placement.split(' ')[0]}`
                      : `${formatMoney(dailyBudget, currency, { compactZeroDecimals: true })}/j · ${placement.split(' ')[0]}`,
                  ],
                  [3, '3. Publicité & Andromeda', `${creativeAngle}`],
                ] as const
              ).map(([stepNum, title, subtitle]) => {
                const active = wizardStep === stepNum;
                return (
                  <button
                    key={stepNum}
                    type="button"
                    onClick={() => setWizardStep(stepNum)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#0F172A] border-[#1877F2] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-slate-100 dark:hover:bg-[#1E293B] text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <div className={`text-xs font-semibold ${active ? 'text-[#1877F2] dark:text-[#60A5FA]' : 'text-slate-800 dark:text-slate-200'}`}>
                      {title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{subtitle}</div>
                  </button>
                );
              })}

              {/* Meta-style Estimated Daily Results Box */}
              <div className="mt-4 p-3.5 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Résultats quotidiens estimés
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Basés sur {formatMoney(effectiveWizardBudget, currency, { compactZeroDecimals: true })}/j ({cmpOpt}) et {wizardAudience?.name || 'l’audience'}
                </div>
                <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-[#1E293B] font-mono-num">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600 dark:text-slate-400">Couverture / jour</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {estReachMin.toLocaleString('fr-FR')} – {estReachMax.toLocaleString('fr-FR')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600 dark:text-slate-400">{tpl.conversionLabel}s / jour</span>
                    <span className="font-semibold text-[#1877F2] dark:text-[#60A5FA]">
                      {estConvMin} – {estConvMax}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Center & Right Wizard Form */}
            <div className="xl:col-span-9 p-6 space-y-6">
              {wizardStep === 1 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Niveau 1 · Détails de la campagne
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Choisissez l’objectif d’enchères et le mode d’allocation budgétaire (ABO vs CBO Advantage+).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nom de la campagne</label>
                      <input
                        type="text"
                        required
                        value={cmpName}
                        onChange={(e) => setCmpName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Objectif de campagne</label>
                      <select
                        value={cmpObjective}
                        onChange={(e) => setCmpObjective(e.target.value as MetaCampaign['objective'])}
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                      >
                        <option value="Ventes">Ventes (Conversions Pixel)</option>
                        <option value="Prospects">Prospects (Leads)</option>
                        <option value="Trafic">Trafic</option>
                        <option value="Notoriété">Notoriété</option>
                        <option value="Engagement">Engagement</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Mode de budget (ABO vs CBO)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCmpOpt('ABO')}
                          className={`p-2.5 text-left rounded-lg border transition-colors ${
                            cmpOpt === 'ABO'
                              ? 'bg-[#EFF6FF] dark:bg-[#1877F2]/20 border-[#1877F2] text-slate-900 dark:text-slate-100'
                              : 'bg-[#F8FAFC] dark:bg-[#0B1120] border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <div className="text-xs font-bold">ABO</div>
                          <div className="text-[11px] opacity-80">Budget par ensemble</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCmpOpt('CBO')}
                          className={`p-2.5 text-left rounded-lg border transition-colors ${
                            cmpOpt === 'CBO'
                              ? 'bg-[#EFF6FF] dark:bg-[#1877F2]/20 border-[#1877F2] text-slate-900 dark:text-slate-100'
                              : 'bg-[#F8FAFC] dark:bg-[#0B1120] border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <div className="text-xs font-bold">CBO Advantage+</div>
                          <div className="text-[11px] opacity-80">Budget au niveau campagne</div>
                        </button>
                      </div>
                    </div>

                    {cmpOpt === 'CBO' && (
                      <div className="md:col-span-2 p-3.5 bg-[#EFF6FF]/60 dark:bg-[#1877F2]/10 border border-[#BFDBFE] dark:border-[#1877F2]/30 rounded-lg grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            Budget quotidien de la campagne CBO ({curSuffix} / jour)
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            L’algorithme répartira automatiquement ce budget entre les ensembles actifs selon leurs résultats.
                          </p>
                        </div>
                        <input
                          type="number"
                          min={fromEur(5, currency)}
                          max={fromEur(2000, currency)}
                          required
                          value={fromEur(cmpCboBudget, currency)}
                          onChange={(e) => setCmpCboBudget(toEur(Number(e.target.value), currency))}
                          className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-[#0B1120] border border-[#1877F2]/50 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-[#1E293B]">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-md"
                    >
                      <span>Suivant : Ensemble de publicités</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Niveau 2 · Budget, Audience & Placements
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Définissez l’audience ciblée, les emplacements de diffusion et le budget quotidien.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nom de l’ensemble de publicités</label>
                      <input
                        type="text"
                        required
                        value={adSetName}
                        onChange={(e) => setAdSetName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {cmpOpt === 'CBO'
                          ? `Budget de secours ensemble (${curSuffix} / j — piloté par CBO)`
                          : `Budget quotidien (${curSuffix} / jour)`}
                      </label>
                      <input
                        type="number"
                        min={fromEur(5, currency)}
                        max={fromEur(500, currency)}
                        required
                        disabled={cmpOpt === 'CBO'}
                        value={fromEur(cmpOpt === 'CBO' ? cmpCboBudget : dailyBudget, currency)}
                        onChange={(e) => setDailyBudget(toEur(Number(e.target.value), currency))}
                        className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      />
                      {cmpOpt === 'CBO' && (
                        <p className="text-[11px] text-[#1877F2] dark:text-[#60A5FA] mt-1">
                          Budget géré au niveau Campagne ({formatMoney(cmpCboBudget, currency, { compactZeroDecimals: true })}/j en CBO).
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Audience ciblée</label>
                      <select
                        value={audienceId}
                        onChange={(e) => setAudienceId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                      >
                        {state.audiences.map((aud) => (
                          <option key={aud.id} value={aud.id}>
                            {aud.name} ({aud.estimatedSize})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Placements</label>
                      <select
                        value={placement}
                        onChange={(e) => setPlacement(e.target.value as MetaAdSet['placement'])}
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                      >
                        <option value="Automatique Advantage+">Placements Advantage+ (Recommandé)</option>
                        <option value="Feeds Facebook & Instagram">Fils Facebook & Instagram uniquement</option>
                        <option value="Stories & Reels">Stories & Reels uniquement</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-slate-100 dark:border-[#1E293B]">
                    <button
                      type="button"
                      onClick={() => setWizardStep(1)}
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md"
                    >
                      Précédent
                    </button>
                    <button
                      type="button"
                      onClick={() => setWizardStep(3)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-md"
                    >
                      <span>Suivant : Publicité & Créative</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <div className="xl:col-span-7 space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Niveau 3 · Contenu publicitaire, UTM & Analyse Andromeda
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nom de la publicité</label>
                        <input
                          type="text"
                          value={adName}
                          onChange={(e) => setAdName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Angle créatif</label>
                        <select
                          value={creativeAngle}
                          onChange={(e) => setCreativeAngle(e.target.value as CreativeAngle)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          {CREATIVE_ANGLES.map((ang) => (
                            <option key={ang} value={ang}>
                              {ang}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Format</label>
                        <select
                          value={adFormat}
                          onChange={(e) => setAdFormat(e.target.value as MetaAd['format'])}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          <option value="Image Unique">Image Unique</option>
                          <option value="Carrousel">Carrousel</option>
                          <option value="Vidéo Courte">Vidéo Courte / Reel</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Importer une image locale
                        </label>
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-slate-300 dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#1E293B] rounded-md cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5 text-[#1877F2]" />
                          <span>{imageDataUrl ? 'Remplacer' : 'Choisir un fichier'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleFileUpload}
                            className="hidden"
                          />
                        </label>
                        {imageDataUrl && (
                          <button
                            type="button"
                            onClick={() => setImageDataUrl('')}
                            className="ml-2 text-xs text-[#DC2626] dark:text-[#FCA5A5] hover:underline inline-flex items-center gap-0.5"
                          >
                            <Trash2 className="w-3 h-3" /> Retirer
                          </button>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Ou lien image externe (URL)
                        </label>
                        <input
                          type="url"
                          placeholder="https://..."
                          value={imageUrl}
                          onChange={(e) => {
                            setImageUrl(e.target.value);
                            if (e.target.value) setImageDataUrl('');
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Texte principal</label>
                      <textarea
                        rows={3}
                        value={primaryText}
                        onChange={(e) => setPrimaryText(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Titre</label>
                        <input
                          type="text"
                          value={headline}
                          onChange={(e) => setHeadline(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Bouton CTA</label>
                        <select
                          value={cta}
                          onChange={(e) => setCta(e.target.value as MetaAd['cta'])}
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          <option value="Acheter">Acheter</option>
                          <option value="En savoir plus">En savoir plus</option>
                          <option value="Réserver">Réserver</option>
                          <option value="S'inscrire">S'inscrire</option>
                          <option value="Obtenir un devis">Obtenir un devis</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">URL de destination</label>
                        <select
                          value={destinationPath}
                          onChange={(e) => setDestinationPath(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          {state.miniSitePages.map((p) => (
                            <option key={p.path} value={p.path}>
                              {p.path}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* UTM Parameters */}
                    <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Paramètres URL / UTM (GA4)</span>
                        {!utmSource || !utmMedium || !utmCampaign ? (
                          <span className="text-xs text-[#DC2626] dark:text-[#FCA5A5] font-medium">
                            UTM incomplets → Unassigned dans GA4
                          </span>
                        ) : (
                          <span className="text-xs text-[#059669] dark:text-[#34D399] font-medium">Paid Social prêt</span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          placeholder="utm_source"
                          value={utmSource}
                          onChange={(e) => setUtmSource(e.target.value)}
                          className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          placeholder="utm_medium"
                          value={utmMedium}
                          onChange={(e) => setUtmMedium(e.target.value)}
                          className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          placeholder="utm_campaign"
                          value={utmCampaign}
                          onChange={(e) => setUtmCampaign(e.target.value)}
                          className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          placeholder="utm_content"
                          value={utmContent}
                          onChange={(e) => setUtmContent(e.target.value)}
                          className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                      <button
                        type="button"
                        onClick={() => setWizardStep(2)}
                        className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md"
                      >
                        Précédent
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleAnalyzeCreativeAndromeda}
                          disabled={isAnalyzingCreative || aiHelpBlocked}
                          title={aiHelpBlocked ? 'Aides IA bloquées par votre formateur' : undefined}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#059669] hover:bg-[#047857] disabled:opacity-50 disabled:cursor-not-allowed rounded-md"
                        >
                          {aiHelpBlocked ? (
                            <>
                              <Lock className="w-3.5 h-3.5" />
                              <span>IA Andromeda bloquée</span>
                            </>
                          ) : isAnalyzingCreative ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Andromeda...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Analyser (IA Andromeda)</span>
                            </>
                          )}
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#00A400] hover:bg-[#008C00] rounded-md"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Publier</span>
                        </button>
                      </div>
                    </div>

                    {aiHelpBlocked && (
                      <div className="p-2.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 rounded-lg flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>L’analyse IA Andromeda est désactivée par votre formateur.</span>
                      </div>
                    )}

                    {creativeError && (
                      <div className="p-3 text-xs text-[#DC2626] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#FECACA] dark:border-[#DC2626]/30 rounded-lg">
                        {creativeError}
                      </div>
                    )}
                    {andromedaPreview && <AndromedaScoreCard analysis={andromedaPreview} />}
                  </div>

                  <div className="xl:col-span-5">
                    <MobileAdPreview
                      brandName={brandName}
                      primaryText={primaryText}
                      headline={headline}
                      cta={cta}
                      creativeAngle={creativeAngle}
                      imageSrc={imageDataUrl || imageUrl}
                    />
                  </div>
                </div>
              )}
            </div>
          </form>
        </section>
      )}

      {/* SUBTAB 1: AUTHENTIC META CAMPAIGNS TABLE WITH ABO/CBO SWITCHER & EDITOR */}
      {subTab === 'campaigns' && state.campaigns.length > 0 && (
        <section className="space-y-4">
          {editingCampaignId && (
            <div className="bg-white dark:bg-[#0F172A] border border-[#1877F2]/40 rounded-lg p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                <div>
                  <div className="text-[11px] font-semibold text-[#1877F2] dark:text-[#60A5FA]">
                    Modifier la campagne & stratégie budgétaire
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {cmpEditName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCampaignId(null)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md"
                >
                  Annuler
                </button>
              </div>

              <form onSubmit={handleSaveCampaignEditor} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nom de la campagne
                    </label>
                    <input
                      type="text"
                      required
                      value={cmpEditName}
                      onChange={(e) => setCmpEditName(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Objectif
                    </label>
                    <select
                      value={cmpEditObjective}
                      onChange={(e) => setCmpEditObjective(e.target.value as MetaCampaign['objective'])}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="Ventes">Ventes</option>
                      <option value="Prospects">Prospects</option>
                      <option value="Trafic">Trafic</option>
                      <option value="Notoriété">Notoriété</option>
                      <option value="Engagement">Engagement</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Statut
                    </label>
                    <select
                      value={cmpEditStatus}
                      onChange={(e) => setCmpEditStatus(e.target.value as MetaCampaign['status'])}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="active">Actif</option>
                      <option value="paused">En pause</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Optimisation du budget de campagne (ABO vs CBO)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCmpEditOpt('ABO')}
                        className={`p-2 text-left rounded-md border text-xs transition-colors ${
                          cmpEditOpt === 'ABO'
                            ? 'bg-white dark:bg-[#0F172A] border-[#1877F2] text-slate-900 dark:text-slate-100 font-semibold'
                            : 'bg-transparent border-[#E2E8F0] dark:border-[#1E293B] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        ABO · Par ensemble
                      </button>
                      <button
                        type="button"
                        onClick={() => setCmpEditOpt('CBO')}
                        className={`p-2 text-left rounded-md border text-xs transition-colors ${
                          cmpEditOpt === 'CBO'
                            ? 'bg-white dark:bg-[#0F172A] border-[#1877F2] text-slate-900 dark:text-slate-100 font-semibold'
                            : 'bg-transparent border-[#E2E8F0] dark:border-[#1E293B] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        CBO · Advantage+
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {cmpEditOpt === 'CBO'
                        ? `Budget quotidien CBO (${curSuffix} / jour)`
                        : 'Budget géré par chaque ensemble'}
                    </label>
                    {cmpEditOpt === 'CBO' ? (
                      <input
                        type="number"
                        min={fromEur(5, currency)}
                        max={fromEur(2000, currency)}
                        required
                        value={fromEur(cmpEditCboBudget, currency)}
                        onChange={(e) => setCmpEditCboBudget(toEur(Number(e.target.value), currency))}
                        className="w-full px-3 py-2 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#1877F2]/50 rounded-md text-slate-900 dark:text-slate-100"
                      />
                    ) : (
                      <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md">
                        En mode ABO, modifiez le budget directement sur chaque ensemble de publicités.
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-md"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Enregistrer la campagne</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-3 font-semibold w-20">Act./Désact.</th>
                    <th className="py-2.5 px-3 font-semibold">Campagne</th>
                    <th className="py-2.5 px-3 font-semibold">Diffusion</th>
                    <th className="py-2.5 px-3 font-semibold">Budget / Mode (ABO · CBO)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Résultats</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Couverture</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Impressions</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Coût / rés.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CPM / CTR</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Montant dépensé</th>
                    <th className="py-2.5 px-3 font-semibold text-right">ROAS</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {filteredCampaigns.map((cmp) => {
                    const cmpSets = state.adSets.filter((s) => s.campaignId === cmp.id);
                    const spend = cmpSets.reduce((a, s) => a + s.spend, 0);
                    const reach = cmpSets.reduce((a, s) => a + (s.reach || 0), 0);
                    const impr = cmpSets.reduce((a, s) => a + s.impressions, 0);
                    const clicks = cmpSets.reduce((a, s) => a + s.clicks, 0);
                    const conv = cmpSets.reduce((a, s) => a + s.conversions, 0);
                    const rev = cmpSets.reduce((a, s) => a + s.revenue, 0);
                    const setsBudgetSum = cmpSets.reduce((a, s) => a + s.dailyBudgetEur, 0);
                    const dailySum =
                      cmp.budgetOptimization === 'CBO'
                        ? cmp.cboBudgetEur > 0
                          ? cmp.cboBudgetEur
                          : setsBudgetSum
                        : setsBudgetSum;
                    const cpm = impr > 0 ? (spend / impr) * 1000 : 0;
                    const ctr = impr > 0 ? (clicks / impr) * 100 : 0;
                    const cpa = conv > 0 ? spend / conv : 0;
                    const cmpRoas = spend > 0 ? rev / spend : 0;

                    const breakdowns =
                      breakdownMode !== 'none'
                        ? buildBreakdownRows(
                            breakdownMode,
                            { spend, impressions: impr, reach, clicks, conversions: conv, revenue: rev },
                            state.scenarioId
                          )
                        : [];
                    const isExpanded = expandedBreakdownIds[cmp.id] ?? true;

                    return (
                      <Fragment key={cmp.id}>
                        <tr className="hover:bg-[#F0F2F5]/50 dark:hover:bg-[#162032]">
                          <td className="py-3 px-3">
                            <MetaToggleSwitch
                              checked={cmp.status === 'active'}
                              onChange={() => onToggleCampaign(cmp.id)}
                              label={`Activer ou désactiver ${cmp.name}`}
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              {breakdowns.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedBreakdownIds((p) => ({ ...p, [cmp.id]: !isExpanded }))
                                  }
                                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              <div>
                                <button
                                  type="button"
                                  onClick={() => setSubTab('adsets')}
                                  className="font-semibold text-[#1877F2] dark:text-[#60A5FA] hover:underline text-left"
                                >
                                  {cmp.name}
                                </button>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{cmp.objective}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <StatusBadge status={cmp.status === 'active' ? 'Actif' : 'En pause'} />
                          </td>
                          <td className="py-3 px-3 font-mono-num text-slate-700 dark:text-slate-300">
                            <div className="flex items-center gap-2">
                              <span>{formatMoney(dailySum, currency, { compactZeroDecimals: true })}/j</span>
                              <div className="inline-flex rounded border border-[#E2E8F0] dark:border-[#1E293B] overflow-hidden font-sans text-[10px]">
                                {(['ABO', 'CBO'] as const).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() => {
                                      if (cmp.budgetOptimization !== mode) {
                                        onUpdateCampaign(cmp.id, {
                                          budgetOptimization: mode,
                                          cboBudgetEur:
                                            cmp.cboBudgetEur > 0 ? cmp.cboBudgetEur : Math.max(10, setsBudgetSum || 25),
                                        });
                                      }
                                    }}
                                    className={`px-1.5 py-0.5 font-semibold transition-colors ${
                                      cmp.budgetOptimization === mode
                                        ? 'bg-[#1877F2] text-white'
                                        : 'bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                    }`}
                                  >
                                    {mode}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400 mt-0.5">
                              {cmp.budgetOptimization === 'CBO' ? 'Budget Campagne (IA)' : 'Budget par Ensemble'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{conv}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tpl.conversionLabel}s</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                            {reach.toLocaleString('fr-FR')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                            {impr.toLocaleString('fr-FR')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                            {conv > 0 ? formatMoney(cpa, currency) : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                            <div>{impr > 0 ? formatMoney(cpm, currency) : '—'}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{impr > 0 ? `${ctr.toFixed(2)}%` : '—'}</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-medium text-slate-900 dark:text-slate-100">
                            {formatMoney(spend, currency)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#059669] dark:text-[#34D399]">
                            {spend > 0 ? `${cmpRoas.toFixed(2)}x` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditCampaignEditor(cmp)}
                              className="text-[#1877F2] dark:text-[#60A5FA] font-medium hover:underline"
                            >
                              Modifier
                            </button>
                          </td>
                        </tr>

                        {breakdowns.length > 0 &&
                          isExpanded &&
                          breakdowns.map((b) => {
                            const bCpm = b.impressions > 0 ? (b.spend / b.impressions) * 1000 : 0;
                            const bCtr = b.impressions > 0 ? (b.clicks / b.impressions) * 100 : 0;
                            const bCpa = b.conversions > 0 ? b.spend / b.conversions : 0;
                            const bRoas = b.spend > 0 ? b.revenue / b.spend : 0;
                            return (
                              <tr key={`${cmp.id}-${b.label}`} className="bg-[#F8FAFC] dark:bg-[#162032]/70 text-[11px] text-slate-600 dark:text-slate-300">
                                <td className="py-2 px-3" />
                                <td className="py-2 px-3 pl-8 font-medium text-slate-700 dark:text-slate-200" colSpan={3}>
                                  ↳ {b.label}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">{b.conversions}</td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {b.reach.toLocaleString('fr-FR')}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {b.impressions.toLocaleString('fr-FR')}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {b.conversions > 0 ? formatMoney(bCpa, currency) : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {formatMoney(bCpm, currency)} · {bCtr.toFixed(2)}%
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">{formatMoney(b.spend, currency)}</td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {b.spend > 0 ? `${bRoas.toFixed(2)}x` : '—'}
                                </td>
                                <td className="py-2 px-3" />
                              </tr>
                            );
                          })}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* SUBTAB 2: AD SETS (FULL EDITOR + LEARNING PHASE + SCALING RULE > 20% + BREAKDOWN) */}
      {subTab === 'adsets' && state.campaigns.length > 0 && (
        <section className="space-y-4">
          {showAdSetEditor && (
            <div className="bg-white dark:bg-[#0F172A] border border-[#1877F2]/40 rounded-lg p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                <div>
                  <div className="text-[11px] font-semibold text-[#1877F2] dark:text-[#60A5FA]">
                    {editingAdSetId ? 'Modifier un ensemble de publicités' : 'Nouvel ensemble de publicités'}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    Paramètres de ciblage, budget quotidien & placements
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdSetEditor(false);
                    setEditingAdSetId(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md"
                >
                  Annuler
                </button>
              </div>

              {(() => {
                const editingSet = editingAdSetId
                  ? state.adSets.find((s) => s.id === editingAdSetId)
                  : undefined;
                const editDeltaRatio = editingSet
                  ? (adSetEditBudget - editingSet.dailyBudgetEur) / Math.max(1, editingSet.dailyBudgetEur)
                  : 0;
                const editEstCpm =
                  activeBenchmarks.baseCpmEur * (adSetEditPlacement === 'Stories & Reels' ? 0.88 : 1.0);
                const editDailyImpr = Math.round((adSetEditBudget / Math.max(4, editEstCpm)) * 1000);
                const editReachMin = Math.round(editDailyImpr * 0.72);
                const editReachMax = Math.round(editDailyImpr * 0.92);
                const editConvEst = Math.max(
                  1,
                  Math.round(
                    editDailyImpr *
                      activeBenchmarks.baseCtr *
                      activeBenchmarks.baseMidFunnelRate *
                      activeBenchmarks.baseCheckoutCvr
                  )
                );

                return (
                  <form onSubmit={handleSaveAdSetEditor} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Nom de l’ensemble
                        </label>
                        <input
                          type="text"
                          required
                          value={adSetEditName}
                          onChange={(e) => setAdSetEditName(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Campagne parente
                        </label>
                        <select
                          value={adSetEditCampaignId}
                          onChange={(e) => setAdSetEditCampaignId(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          {state.campaigns.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.objective})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Budget quotidien ({curSuffix} / jour)
                        </label>
                        <input
                          type="number"
                          min={fromEur(5, currency)}
                          max={fromEur(500, currency)}
                          required
                          value={fromEur(adSetEditBudget, currency)}
                          onChange={(e) => setAdSetEditBudget(toEur(Number(e.target.value), currency))}
                          className="w-full px-3 py-2 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Audience ciblée
                        </label>
                        <select
                          value={adSetEditAudienceId}
                          onChange={(e) => setAdSetEditAudienceId(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          {state.audiences.map((aud) => (
                            <option key={aud.id} value={aud.id}>
                              {aud.name} ({aud.estimatedSize})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Placements
                        </label>
                        <select
                          value={adSetEditPlacement}
                          onChange={(e) => setAdSetEditPlacement(e.target.value as MetaAdSet['placement'])}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          <option value="Automatique Advantage+">Automatique Advantage+</option>
                          <option value="Feeds Facebook & Instagram">Feeds Facebook & Instagram</option>
                          <option value="Stories & Reels">Stories & Reels</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Statut
                        </label>
                        <select
                          value={adSetEditStatus}
                          onChange={(e) => setAdSetEditStatus(e.target.value as MetaAdSet['status'])}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        >
                          <option value="active">Actif</option>
                          <option value="paused">En pause</option>
                        </select>
                      </div>
                    </div>

                    {editingSet && editDeltaRatio > 0.201 && (
                      <div className="p-3 bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#FECACA] dark:border-[#DC2626]/30 rounded-md text-xs text-[#DC2626] dark:text-[#FCA5A5] flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          Alerte Scaling : +{Math.round(editDeltaRatio * 100)}% sur le budget quotidien ({'>'}20%) va réinitialiser la phase d’apprentissage (+25% CPA pendant 4 jours).
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        Estimation / jour : {editReachMin.toLocaleString('fr-FR')}–{editReachMax.toLocaleString('fr-FR')} couv. · ~{editConvEst} {tpl.conversionLabel.toLowerCase()}(s)
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-md transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{editingAdSetId ? 'Enregistrer l’ensemble' : 'Créer l’ensemble'}</span>
                      </button>
                    </div>
                  </form>
                );
              })()}
            </div>
          )}

          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Ensembles de publicités · Phase d’apprentissage & Scaling
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Règle algorithmique : 50 conversions / 7 jours pour sortir d’apprentissage. Une hausse budgétaire {'>'} 20% d’un coup réinitialise l’apprentissage (+25% CPA).
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateAdSetEditor}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1877F2] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1877F2]/15 hover:bg-[#DBEAFE] dark:hover:bg-[#1877F2]/25 rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Créer un ensemble</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-3 font-semibold w-20">Act./Désact.</th>
                    <th className="py-2.5 px-3 font-semibold">Ensemble & Audience</th>
                    <th className="py-2.5 px-3 font-semibold">Diffusion</th>
                    <th className="py-2.5 px-3 font-semibold">Budget / jour</th>
                    <th className="py-2.5 px-3 font-semibold">Phase (7j)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Couv. / Rép.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CPM / CTR</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Dépense / CPA</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {filteredAdSets.map((set) => {
                    const parentCmp = state.campaigns.find((c) => c.id === set.campaignId);
                    const aud = state.audiences.find((a) => a.id === set.audienceId);
                    const diag = inspectAdSetAuctionMechanics(state, set, parentCmp);
                    const draftVal = budgetDrafts[set.id] ?? set.dailyBudgetEur;
                    const deltaRatio = (draftVal - set.dailyBudgetEur) / Math.max(1, set.dailyBudgetEur);
                    const cpa = set.conversions > 0 ? set.spend / set.conversions : 0;
                    const actualCpm = set.impressions > 0 ? (set.spend / set.impressions) * 1000 : diag.effectiveCpmEur;
                    const actualCtr = set.impressions > 0 ? (set.clicks / set.impressions) * 100 : diag.estimatedCtrPercent;

                    const breakdowns =
                      breakdownMode !== 'none'
                        ? buildBreakdownRows(
                            breakdownMode,
                            {
                              spend: set.spend,
                              impressions: set.impressions,
                              reach: set.reach || Math.round(set.impressions / Math.max(1, set.frequency)),
                              clicks: set.clicks,
                              conversions: set.conversions,
                              revenue: set.revenue,
                            },
                            state.scenarioId
                          )
                        : [];
                    const isExpanded = expandedBreakdownIds[set.id] ?? true;

                    return (
                      <Fragment key={set.id}>
                        <tr className="hover:bg-[#F0F2F5]/50 dark:hover:bg-[#162032] align-top">
                          <td className="py-3 px-3">
                            <MetaToggleSwitch
                              checked={set.status === 'active'}
                              onChange={() => onToggleAdSet(set.id)}
                              label={`Activer ou désactiver ${set.name}`}
                            />
                          </td>
                          <td className="py-3 px-3 space-y-1">
                            <div className="flex items-start gap-1.5">
                              {breakdowns.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedBreakdownIds((p) => ({ ...p, [set.id]: !isExpanded }))
                                  }
                                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 mt-0.5"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              <div className="space-y-0.5">
                                <button
                                  type="button"
                                  onClick={() => setSubTab('ads')}
                                  className="font-semibold text-[#1877F2] dark:text-[#60A5FA] hover:underline text-left"
                                >
                                  {set.name}
                                </button>
                                <div className="text-slate-600 dark:text-slate-300">{aud?.name || 'Audience par défaut'}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {set.placement} · {diag.placementSynergyLabel} · Saturation{' '}
                                  <span
                                    className={`font-mono-num font-semibold ${
                                      diag.saturationRatio > 1.2 ? 'text-[#DC2626] dark:text-[#FCA5A5]' : 'text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    {diag.saturationRatio}x
                                  </span>
                                </div>
                                {set.learningResetPenaltyDays > 0 && (
                                  <div className="text-[#DC2626] dark:text-[#FCA5A5] font-medium">
                                    Pénalité reset apprentissage ({set.learningResetPenaltyDays}j restants, +25% CPA)
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <StatusBadge status={set.status === 'paused' ? 'En pause' : set.learningStatus} />
                          </td>
                          <td className="py-3 px-3">
                            {parentCmp?.budgetOptimization === 'CBO' ? (
                              <div className="space-y-0.5">
                                <span className="text-[11px] font-medium text-[#1877F2] dark:text-[#60A5FA]">
                                  Piloté par CBO ({formatMoney(parentCmp.cboBudgetEur, currency, { compactZeroDecimals: true })}/j)
                                </span>
                                <div className="text-[10px] text-slate-400">
                                  Secours ABO : {formatMoney(set.dailyBudgetEur, currency, { compactZeroDecimals: true })}/j
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={fromEur(5, currency)}
                                    max={fromEur(500, currency)}
                                    value={fromEur(draftVal, currency)}
                                    onChange={(e) =>
                                      setBudgetDrafts((prev) => ({
                                        ...prev,
                                        [set.id]: toEur(Number(e.target.value), currency),
                                      }))
                                    }
                                    className="w-20 px-2 py-1 font-mono-num border border-[#E2E8F0] dark:border-[#1E293B] rounded bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100"
                                  />
                                  <span className="text-slate-500 dark:text-slate-400">{curSuffix}</span>
                                  {budgetDrafts[set.id] !== undefined && draftVal !== set.dailyBudgetEur && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateAdSetBudget(set.id, draftVal);
                                        setBudgetDrafts((prev) => {
                                          const next = { ...prev };
                                          delete next[set.id];
                                          return next;
                                        });
                                      }}
                                      className="px-2 py-1 text-xs font-medium text-white bg-[#1877F2] rounded"
                                    >
                                      OK
                                    </button>
                                  )}
                                </div>
                                {deltaRatio > 0.201 && (
                                  <div className="text-[11px] text-[#DC2626] dark:text-[#FCA5A5] mt-1">
                                    +{Math.round(deltaRatio * 100)}% ({'>'}20% : reset !)
                                  </div>
                                )}
                              </>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono-num text-slate-700 dark:text-slate-300">
                            <div>{set.rolling7dConversions} / 50 conv.</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans mt-0.5">
                              {diag.learningImpactLabel}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="text-slate-800 dark:text-slate-200">{(set.reach || 0).toLocaleString('fr-FR')}</div>
                            <div
                              className={`text-[11px] ${
                                set.frequency > 2.8 ? 'text-[#DC2626] dark:text-[#FCA5A5] font-semibold' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              Rép. {set.frequency.toFixed(2)}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="text-slate-900 dark:text-slate-100">{formatMoney(actualCpm, currency)}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">CTR {actualCtr.toFixed(2)}%</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="text-slate-900 dark:text-slate-100">{formatMoney(set.spend, currency)}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              CPA {set.conversions > 0 ? formatMoney(cpa, currency) : '—'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditAdSetEditor(set)}
                              className="text-[#1877F2] dark:text-[#60A5FA] font-medium hover:underline"
                            >
                              Modifier
                            </button>
                          </td>
                        </tr>

                        {breakdowns.length > 0 &&
                          isExpanded &&
                          breakdowns.map((b) => {
                            const bCpm = b.impressions > 0 ? (b.spend / b.impressions) * 1000 : 0;
                            const bCtr = b.impressions > 0 ? (b.clicks / b.impressions) * 100 : 0;
                            const bCpa = b.conversions > 0 ? b.spend / b.conversions : 0;
                            const bRoas = b.spend > 0 ? b.revenue / b.spend : 0;
                            return (
                              <tr
                                key={`${set.id}-${b.label}`}
                                className="bg-[#F8FAFC] dark:bg-[#162032]/70 text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                <td className="py-2 px-3" />
                                <td className="py-2 px-3 pl-8 font-medium text-slate-700 dark:text-slate-200" colSpan={3}>
                                  ↳ {b.label}
                                </td>
                                <td className="py-2 px-3 font-mono-num">{b.conversions} conv.</td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {b.reach.toLocaleString('fr-FR')}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {formatMoney(bCpm, currency)} · {bCtr.toFixed(2)}%
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {formatMoney(b.spend, currency)} · {b.conversions > 0 ? formatMoney(bCpa, currency) : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num text-[#059669] dark:text-[#34D399]">
                                  {b.spend > 0 ? `${bRoas.toFixed(2)}x` : '—'}
                                </td>
                              </tr>
                            );
                          })}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* SUBTAB 3: PUBLICITÉS & ANDROMEDA CREATIVE LAB + BREAKDOWN */}
      {subTab === 'ads' && state.campaigns.length > 0 && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Publicités & Score de diversité Andromeda
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Les créatives aux angles distincts obtiennent un meilleur CTR et résistent à la fatigue publicitaire (répétition {'>'} 2,8).
                </p>
              </div>
              {editingAdId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAdId(null);
                    setAndromedaPreview(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#1877F2] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1877F2]/15 rounded-md"
                >
                  + Nouvelle créative
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-3 font-semibold w-20">Act./Désact.</th>
                    <th className="py-2.5 px-3 font-semibold">Publicité</th>
                    <th className="py-2.5 px-3 font-semibold">Angle · UTM</th>
                    <th className="py-2.5 px-3 font-semibold">Andromeda</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Impr. / Clics</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CTR / Rép.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Funnel / Conv.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">ROAS</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {filteredAds.map((ad) => {
                    const ctr = ad.impressions > 0 ? (ad.clicks / ad.impressions) * 100 : 0;
                    const adRoas = ad.spend > 0 ? ad.revenue / ad.spend : 0;
                    const isFatigued = ad.frequency > 2.8 && ad.status === 'active';
                    const validUtm = hasValidUtmParams(ad);
                    const midLabel = tpl.midFunnelLabel || 'Mid-funnel';

                    const breakdowns =
                      breakdownMode !== 'none'
                        ? buildBreakdownRows(
                            breakdownMode,
                            {
                              spend: ad.spend,
                              impressions: ad.impressions,
                              reach: ad.reach || Math.round(ad.impressions / Math.max(1, ad.frequency)),
                              clicks: ad.clicks,
                              conversions: ad.conversions,
                              revenue: ad.revenue,
                            },
                            state.scenarioId
                          )
                        : [];
                    const isExpanded = expandedBreakdownIds[ad.id] ?? true;

                    return (
                      <Fragment key={ad.id}>
                        <tr className="hover:bg-[#F0F2F5]/50 dark:hover:bg-[#162032]">
                          <td className="py-3 px-3">
                            <MetaToggleSwitch
                              checked={ad.status === 'active'}
                              onChange={() => onToggleAd(ad.id)}
                              label={`Activer ou désactiver ${ad.name}`}
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              {breakdowns.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedBreakdownIds((p) => ({ ...p, [ad.id]: !isExpanded }))
                                  }
                                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              {(ad.imageDataUrl || ad.imageUrl) ? (
                                <img
                                  src={ad.imageDataUrl || ad.imageUrl}
                                  alt={ad.name}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded object-cover border border-slate-200 dark:border-[#1E293B] shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded bg-slate-100 dark:bg-[#162032] border border-slate-200 dark:border-[#1E293B] flex items-center justify-center text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                  AD
                                </div>
                              )}
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">{ad.name}</span>
                                  <StatusBadge status={ad.status === 'active' ? 'Actif' : 'En pause'} />
                                </div>
                                <div className="text-slate-500 dark:text-slate-400 truncate max-w-[190px]">{ad.headline}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 space-y-0.5">
                            <div className="text-slate-800 dark:text-slate-200 font-medium">{ad.creativeAngle}</div>
                            <div className={validUtm ? 'text-[#059669] dark:text-[#34D399] text-[11px]' : 'text-[#DC2626] dark:text-[#FCA5A5] text-[11px]'}>
                              UTM : {validUtm ? 'Valides' : 'Manquants'}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {ad.andromedaAnalysis ? (
                              <div className="font-mono-num space-y-0.5">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  Global {ad.andromedaAnalysis.overallScore}/100
                                </div>
                                <div
                                  className={
                                    ad.andromedaAnalysis.similarityAlert
                                      ? 'text-[#DC2626] dark:text-[#FCA5A5]'
                                      : 'text-[#059669] dark:text-[#34D399]'
                                  }
                                >
                                  Diversité {ad.andromedaAnalysis.diversityScore}/100
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">Non analysée</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="text-slate-900 dark:text-slate-100">{ad.impressions.toLocaleString('fr-FR')}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{ad.clicks} clics</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="flex flex-col items-end gap-0.5">
                              <span className="text-slate-900 dark:text-slate-100">
                                {ad.impressions > 0 ? `${ctr.toFixed(2)}%` : '—'}
                              </span>
                              <span className={isFatigued ? 'text-[#DC2626] dark:text-[#FCA5A5] font-semibold text-[11px]' : 'text-slate-500 dark:text-slate-400 text-[11px]'}>
                                Rép. {ad.frequency.toFixed(2)}
                              </span>
                              {isFatigued && <StatusBadge status="Fatigue créative" />}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{ad.conversions} conv.</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {ad.midFunnelEvents} {midLabel.toLowerCase()}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {ad.spend > 0 ? `${adRoas.toFixed(2)}x` : '—'}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{formatMoney(ad.spend, currency)}</div>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => loadAdIntoEditor(ad)}
                              className="text-[#1877F2] dark:text-[#60A5FA] font-medium hover:underline"
                            >
                              Modifier
                            </button>
                          </td>
                        </tr>

                        {breakdowns.length > 0 &&
                          isExpanded &&
                          breakdowns.map((b) => {
                            const bCtr = b.impressions > 0 ? (b.clicks / b.impressions) * 100 : 0;
                            const bRoas = b.spend > 0 ? b.revenue / b.spend : 0;
                            return (
                              <tr
                                key={`${ad.id}-${b.label}`}
                                className="bg-[#F8FAFC] dark:bg-[#162032]/70 text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                <td className="py-2 px-3" />
                                <td className="py-2 px-3 pl-8 font-medium text-slate-700 dark:text-slate-200" colSpan={3}>
                                  ↳ {b.label}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {b.impressions.toLocaleString('fr-FR')} · {b.clicks} clics
                                </td>
                                <td className="py-2 px-3 text-right font-mono-num">{bCtr.toFixed(2)}%</td>
                                <td className="py-2 px-3 text-right font-mono-num">{b.conversions} conv.</td>
                                <td className="py-2 px-3 text-right font-mono-num">
                                  {b.spend > 0 ? `${bRoas.toFixed(2)}x` : '—'} · {formatMoney(b.spend, currency)}
                                </td>
                                <td className="py-2 px-3" />
                              </tr>
                            );
                          })}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Standalone Ad Studio + Andromeda Analyzer + Mobile Preview */}
          <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6">
            <div className="pb-4 mb-5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {editingAdId ? `Modifier & Analyser « ${adName} »` : 'Créer une nouvelle Publicité (Test A/B & Diversité Andromeda)'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Importez une image réelle, sélectionnez un angle créatif distinct et lancez l’analyse multimodale Andromeda.
                </p>
              </div>
              {state.adSets.length > 0 && (
                <select
                  value={targetAdSetId || state.adSets[0]?.id}
                  onChange={(e) => setTargetAdSetId(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {state.adSets.map((s) => (
                    <option key={s.id} value={s.id}>
                      Ensemble : {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <form onSubmit={handleSaveStandaloneAd} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <div className="xl:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nom de l’annonce</label>
                    <input
                      type="text"
                      value={adName}
                      onChange={(e) => setAdName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Angle créatif</label>
                    <select
                      value={creativeAngle}
                      onChange={(e) => setCreativeAngle(e.target.value as CreativeAngle)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      {CREATIVE_ANGLES.map((ang) => (
                        <option key={ang} value={ang}>
                          {ang}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Format</label>
                    <select
                      value={adFormat}
                      onChange={(e) => setAdFormat(e.target.value as MetaAd['format'])}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="Image Unique">Image Unique</option>
                      <option value="Carrousel">Carrousel</option>
                      <option value="Vidéo Courte">Vidéo Courte</option>
                    </select>
                  </div>
                </div>

                {/* Upload Local Image or URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Importer une image (Fichier local)
                    </label>
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-slate-300 dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#1E293B] rounded-md cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[#1877F2]" />
                      <span>{imageDataUrl ? 'Changer le fichier' : 'Importer image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    {imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => setImageDataUrl('')}
                        className="ml-2 text-xs text-[#DC2626] dark:text-[#FCA5A5] hover:underline"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Ou coller une URL image
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={imageUrl}
                      onChange={(e) => {
                        setImageUrl(e.target.value);
                        if (e.target.value) setImageDataUrl('');
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Texte principal</label>
                  <textarea
                    rows={3}
                    value={primaryText}
                    onChange={(e) => setPrimaryText(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Titre</label>
                    <input
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">CTA</label>
                    <select
                      value={cta}
                      onChange={(e) => setCta(e.target.value as MetaAd['cta'])}
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="Acheter">Acheter</option>
                      <option value="En savoir plus">En savoir plus</option>
                      <option value="Réserver">Réserver</option>
                      <option value="S'inscrire">S'inscrire</option>
                      <option value="Obtenir un devis">Obtenir un devis</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Page destination</label>
                    <select
                      value={destinationPath}
                      onChange={(e) => setDestinationPath(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      {state.miniSitePages.map((p) => (
                        <option key={p.path} value={p.path}>
                          {p.path}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <input
                    type="text"
                    placeholder="utm_source"
                    value={utmSource}
                    onChange={(e) => setUtmSource(e.target.value)}
                    className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    placeholder="utm_medium"
                    value={utmMedium}
                    onChange={(e) => setUtmMedium(e.target.value)}
                    className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    placeholder="utm_campaign"
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    placeholder="utm_content"
                    value={utmContent}
                    onChange={(e) => setUtmContent(e.target.value)}
                    className="px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleAnalyzeCreativeAndromeda}
                    disabled={isAnalyzingCreative || aiHelpBlocked}
                    title={aiHelpBlocked ? 'Aides IA bloquées par votre formateur' : undefined}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#059669] hover:bg-[#047857] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
                  >
                    {aiHelpBlocked ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Analyse IA bloquée (Formateur)</span>
                      </>
                    ) : isAnalyzingCreative ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Analyse multimodale Andromeda...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Analyser la créative (IA)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#00A400] hover:bg-[#008C00] rounded-lg transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingAdId ? 'Publier les modifications' : 'Publier cette publicité'}</span>
                  </button>
                </div>

                {aiHelpBlocked && (
                  <div className="p-2.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 rounded-lg flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>L’aide IA Andromeda est verrouillée par votre formateur pendant cette session.</span>
                  </div>
                )}

                {creativeError && (
                  <div className="p-3 text-xs text-[#DC2626] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#FECACA] dark:border-[#DC2626]/30 rounded-lg">
                    {creativeError}
                  </div>
                )}

                {andromedaPreview && <AndromedaScoreCard analysis={andromedaPreview} />}
              </div>

              <div className="xl:col-span-5">
                <MobileAdPreview
                  brandName={brandName}
                  primaryText={primaryText}
                  headline={headline}
                  cta={cta}
                  creativeAngle={creativeAngle}
                  imageSrc={imageDataUrl || imageUrl}
                />
              </div>
            </form>
          </section>
        </div>
      )}

      {/* SUBTAB 4: AUDIENCES */}
      {subTab === 'audiences' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1877F2] dark:text-[#60A5FA]" />
              <span>Audiences enregistrées</span>
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {state.audiences.map((aud) => (
                <div key={aud.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-[#1877F2] dark:text-[#60A5FA]">{aud.type}</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{aud.name}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{aud.details}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono-num font-medium text-slate-800 dark:text-slate-200">{aud.estimatedSize}</div>
                    <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                      Qualité {aud.qualityMultiplier.toFixed(2)}x
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Créer une nouvelle audience</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAudName.trim()) return;
                onCreateAudience({
                  name: newAudName.trim(),
                  type: newAudType,
                  details: newAudDetails.trim() || 'Audience créée manuellement par l’étudiant',
                  estimatedSize:
                    newAudType === 'Personnalisée (Custom)'
                      ? '14 500 personnes'
                      : newAudType === 'Similaire (Lookalike)'
                        ? '380 000 personnes'
                        : '1,2M personnes',
                  numericSize:
                    newAudType === 'Personnalisée (Custom)'
                      ? 14500
                      : newAudType === 'Similaire (Lookalike)'
                        ? 380000
                        : 1200000,
                  qualityMultiplier:
                    newAudType === 'Personnalisée (Custom)'
                      ? 1.38
                      : newAudType === 'Similaire (Lookalike)'
                        ? 1.24
                        : 1.02,
                });
                setNewAudName('');
                setNewAudDetails('');
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Type d’audience</label>
                <select
                  value={newAudType}
                  onChange={(e) => setNewAudType(e.target.value as Audience['type'])}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="Principale (Core)">Principale (Core — Intérêts / Démographie)</option>
                  <option value="Personnalisée (Custom)">Personnalisée (Custom — Retargeting Pixel)</option>
                  <option value="Similaire (Lookalike)">Similaire (Lookalike 1%-2%)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Nom de l’audience</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Visiteurs Panier 14j (FR)"
                  value={newAudName}
                  onChange={(e) => setNewAudName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Critères de ciblage</label>
                <textarea
                  rows={2}
                  placeholder="Âge, zone, événements Pixel ou source Lookalike..."
                  value={newAudDetails}
                  onChange={(e) => setNewAudDetails(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>
              <button
                type="submit"
                className="w-full px-4 py-2 text-xs font-medium text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-lg transition-colors"
              >
                Enregistrer l’audience
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function AndromedaScoreCard({ analysis }: { analysis: AndromedaAnalysis }) {
  return (
    <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-[#1E293B]">
        <div>
          <div className="text-xs font-semibold text-[#059669] dark:text-[#34D399]">
            Évaluation Multimodale Andromeda
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{analysis.verdictHeadline}</div>
        </div>
        <div className="text-right font-mono-num">
          <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{analysis.overallScore}/100</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Résistance fatigue : {analysis.fatigueResistance}</div>
        </div>
      </div>

      {analysis.similarityAlert && (
        <div className="p-2.5 bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#FECACA] dark:border-[#DC2626]/30 rounded-md text-xs text-[#DC2626] dark:text-[#FCA5A5] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Alerte Diversité Andromeda :</strong> cette créative est trop proche d’une annonce existante. Variez l’angle ou le visuel pour éviter la cannibalisation et la fatigue rapide.
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-[#1E293B] rounded">
          <div className="text-slate-500 dark:text-slate-400">Clarté visuelle</div>
          <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {analysis.visualClarityScore}/100
          </div>
        </div>
        <div className="p-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-[#1E293B] rounded">
          <div className="text-slate-500 dark:text-slate-400">Impact texte</div>
          <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {analysis.copyImpactScore}/100
          </div>
        </div>
        <div className="p-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-[#1E293B] rounded">
          <div className="text-slate-500 dark:text-slate-400">Adéquation offre</div>
          <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {analysis.offerFitScore}/100
          </div>
        </div>
        <div className="p-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-[#1E293B] rounded">
          <div className="text-slate-500 dark:text-slate-400">Diversité créative</div>
          <div
            className={`font-mono-num font-semibold mt-0.5 ${
              analysis.diversityScore >= 70 ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#DC2626] dark:text-[#FCA5A5]'
            }`}
          >
            {analysis.diversityScore}/100
          </div>
        </div>
      </div>

      <div className="text-xs text-slate-600 dark:text-slate-300">{analysis.comparedAnglesSummary}</div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <div className="font-semibold text-[#059669] dark:text-[#34D399] mb-1">Points forts</div>
          <ul className="space-y-0.5 text-slate-700 dark:text-slate-300">
            {analysis.strengths.map((s, i) => (
              <li key={i}>• {s}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="font-semibold text-[#B45309] dark:text-[#FBBF24] mb-1">Pistes d’amélioration</div>
          <ul className="space-y-0.5 text-slate-700 dark:text-slate-300">
            {analysis.improvements.map((imp, i) => (
              <li key={i}>• {imp}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="text-xs text-slate-700 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
        <strong>Variante complémentaire suggérée :</strong> {analysis.suggestedVariation}
      </div>
    </div>
  );
}
