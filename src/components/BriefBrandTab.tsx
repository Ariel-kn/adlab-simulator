import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  Copy,
  Download,
  Globe,
  Layers,
  Loader2,
  Lock,
  Rocket,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { SCENARIO_TEMPLATES } from '../data/scenarios';
import {
  CURRENCY_CONFIG,
  formatMoney,
  fromEur,
  getCurrencySuffix,
  toEur,
} from '../lib/currency';
import {
  BrandProfile,
  CurrencyCode,
  MetaCampaign,
  ScenarioId,
  SimulatorState,
  WorkspaceTab,
} from '../types/simulator';
import { BrandLiveBenchmarksBar } from './BrandLiveBenchmarksBar';
import type { PreFillCampaignDraft } from './MetaAdsTab';

interface BriefBrandTabProps {
  state: SimulatorState;
  aiHelpBlocked?: boolean;
  onSwitchScenario: (id: ScenarioId) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onUpdateBrandProfile: (patch: Partial<BrandProfile>) => void;
  onSetBrandAnalysis: (analysis: BrandProfile['analysis']) => void;
  onApplyBrandConfig: (config: { budgetEur: number; aovEur: number; applyToMiniSite?: boolean }) => void;
  onDeployFullMediaPlan: (config: { budgetEur: number; aovEur: number; applyToMiniSite?: boolean }) => void;
  onLaunchBrandCampaign: (draft: PreFillCampaignDraft) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

export function BriefBrandTab({
  state,
  aiHelpBlocked = false,
  onSwitchScenario,
  onChangeCurrency,
  onUpdateBrandProfile,
  onSetBrandAnalysis,
  onApplyBrandConfig,
  onDeployFullMediaPlan,
  onLaunchBrandCampaign,
  onNavigateTab,
}: BriefBrandTabProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUtm, setCopiedUtm] = useState(false);
  const [brandBudgetDraft, setBrandBudgetDraft] = useState(state.initialAdCreditEur);
  const [brandAovDraft, setBrandAovDraft] = useState(
    state.brandProfile.analysis?.suggestedAovEur || state.aovEur
  );
  const [brandDailyBudget, setBrandDailyBudget] = useState(30);
  const [brandBudgetMode, setBrandBudgetMode] = useState<'ABO' | 'CBO'>('ABO');
  const [brandObjective, setBrandObjective] = useState<MetaCampaign['objective']>(
    state.scenarioId === 'ecommerce' ? 'Ventes' : 'Prospects'
  );
  const [configSavedNotice, setConfigSavedNotice] = useState<string | null>(null);

  const currency = state.currency || 'EUR';
  const currencySuffix = getCurrencySuffix(currency);
  const tpl = SCENARIO_TEMPLATES[state.scenarioId];
  const { brandProfile } = state;
  const analysis = brandProfile.analysis;

  useEffect(() => {
    setBrandBudgetDraft(state.initialAdCreditEur);
    if (analysis?.suggestedAovEur) {
      setBrandAovDraft(analysis.suggestedAovEur);
    } else {
      setBrandAovDraft(state.aovEur);
    }
  }, [state.scenarioId, state.initialAdCreditEur, state.aovEur, analysis?.suggestedAovEur]);

  async function handleAnalyzeBrand(e: React.FormEvent) {
    e.preventDefault();
    if (aiHelpBlocked) {
      setErrorMsg('L’analyse d’entreprise par IA est bloquée par votre formateur pendant cette session.');
      return;
    }
    setErrorMsg(null);
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/brand/analyze-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          websiteUrl: brandProfile.websiteUrl,
          socialLinks: brandProfile.socialLinks,
          brandNotes: brandProfile.brandNotes,
          geoZone: brandProfile.geoZone,
          monthlyBudget: state.initialAdCreditEur,
          currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Impossible d'analyser cette entreprise.");
        return;
      }
      onSetBrandAnalysis(data);
    } catch {
      setErrorMsg('Erreur réseau lors de la connexion au serveur d’analyse.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleCopyUtm() {
    if (!analysis) return;
    const utm = analysis.campaignPlan.utmConvention;
    const str = `?utm_source=${utm.source}&utm_medium=${utm.medium}&utm_campaign=${utm.campaignExample}&utm_content=${utm.contentExample}`;
    navigator.clipboard?.writeText(str);
    setCopiedUtm(true);
    setTimeout(() => setCopiedUtm(false), 1800);
  }

  function handleApplyOnly() {
    onApplyBrandConfig({
      budgetEur: brandBudgetDraft,
      aovEur: brandAovDraft,
      applyToMiniSite: true,
    });
    setConfigSavedNotice('Budget, indices entreprise et Mini-Site/GSC appliqués.');
    setTimeout(() => setConfigSavedNotice(null), 3500);
  }

  function handleDeployCompletePlan() {
    if (!analysis) return;
    onDeployFullMediaPlan({
      budgetEur: brandBudgetDraft,
      aovEur: brandAovDraft,
      applyToMiniSite: true,
    });
    setConfigSavedNotice('Plan complet (Testing + Retargeting + Audiences + Créas) déployé sur Meta Ads.');
    setTimeout(() => setConfigSavedNotice(null), 4000);
    onNavigateTab('meta');
  }

  function handleLaunchOnMeta() {
    if (!analysis) return;
    onApplyBrandConfig({
      budgetEur: brandBudgetDraft,
      aovEur: brandAovDraft,
      applyToMiniSite: true,
    });
    const firstHook = analysis.campaignPlan.creativeHooks[0];
    onLaunchBrandCampaign({
      campaignName: `${analysis.companyName} — ${brandObjective} (${brandBudgetMode})`,
      objective: brandObjective,
      budgetOptimization: brandBudgetMode,
      cboBudgetEur: brandDailyBudget,
      dailyBudgetEur: brandDailyBudget,
      creativeAngle: 'Bénéfice/Offre',
      adHeadline: `${analysis.companyName} — ${firstHook?.angle || 'Offre Phare'}`,
      adPrimaryText:
        firstHook?.hook ||
        `${analysis.positioning} Découvrez notre offre (${formatMoney(brandAovDraft, currency)}) sur ${brandProfile.geoZone || 'France'}.`,
      utmCampaign: analysis.campaignPlan.utmConvention.campaignExample,
      forceNewCampaign: true,
    });
  }

  function handleExportBrandAnalyticsCsv() {
    const company = analysis?.companyName || state.scenarioName;
    const totalSpend = state.ads.reduce((a, x) => a + x.spend, 0);
    const totalImpr = state.ads.reduce((a, x) => a + x.impressions, 0);
    const totalReach = state.adSets.reduce((a, s) => a + (s.reach || 0), 0);
    const totalClicks = state.ads.reduce((a, x) => a + x.clicks, 0);
    const totalConv = state.ads.reduce((a, x) => a + x.conversions, 0);
    const totalRev = state.ads.reduce((a, x) => a + x.revenue, 0);
    const ga4PaidSocial = state.ga4DailySeries.reduce((a, p) => a + p.paidSocial, 0);
    const ga4Organic = state.ga4DailySeries.reduce((a, p) => a + p.organic, 0);
    const gscClicks = state.gscPages.reduce((a, p) => a + p.clicks90d, 0);

    const rows = [
      ['Entreprise', company],
      ['Devise', currency],
      ['Jour simulation', String(state.currentDay)],
      [`Budget alloue (${currency})`, String(fromEur(state.initialAdCreditEur, currency))],
      [`Solde restant (${currency})`, String(fromEur(state.adCreditBalanceEur, currency))],
      [`Panier / Valeur conversion (${currency})`, String(fromEur(state.aovEur, currency))],
      [`Meta - Depense (${currency})`, String(fromEur(totalSpend, currency))],
      ['Meta - Couverture', String(totalReach)],
      ['Meta - Impressions', String(totalImpr)],
      ['Meta - Clics', String(totalClicks)],
      ['Meta - Conversions', String(totalConv)],
      [`Meta - Revenu (${currency})`, String(fromEur(totalRev, currency))],
      ['Meta - ROAS', totalSpend > 0 ? (totalRev / totalSpend).toFixed(2) : '0.00'],
      ['GA4 - Sessions Paid Social', String(ga4PaidSocial)],
      ['GA4 - Sessions Organic', String(ga4Organic)],
      ['Search Console - Clics 90j', String(gscClicks)],
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `retours_analytiques_${company.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_J${state.currentDay}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const presetIds: ScenarioId[] = ['ecommerce', 'restaurant', 'b2b'];

  const totalSpend = state.ads.reduce((a, x) => a + x.spend, 0);
  const totalImpr = state.ads.reduce((a, x) => a + x.impressions, 0);
  const totalClicks = state.ads.reduce((a, x) => a + x.clicks, 0);
  const totalConv = state.ads.reduce((a, x) => a + x.conversions, 0);
  const totalRev = state.ads.reduce((a, x) => a + x.revenue, 0);
  const ga4PaidSocial = state.ga4DailySeries.reduce((a, p) => a + p.paidSocial, 0);

  return (
    <div className="space-y-6">
      <BrandLiveBenchmarksBar state={state} context="brief" />

      {/* 1-Click Scenario Selector Cards + Currency Bar */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Scénarios pré-configurés (sélection en un clic)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Chaque scénario charge ses propres benchmarks d’enchères Meta Ads (CPM, CTR, saturation), son mini-site, son historique GA4 et ses pages Search Console.
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-1">
            {(['EUR', 'XOF', 'USD'] as CurrencyCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeCurrency(code)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  currency === code
                    ? 'bg-slate-900 dark:bg-[#1877F2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {code === 'XOF' ? 'XOF (FCFA)' : code === 'USD' ? 'USD ($)' : 'EUR (€)'}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
          {presetIds.map((id) => {
            const item = SCENARIO_TEMPLATES[id];
            const isSelected = state.scenarioId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSwitchScenario(id)}
                className={`text-left p-4 rounded-lg border transition-colors flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-[#EFF6FF]/60 dark:bg-[#1877F2]/15 border-[#1877F2] text-slate-900 dark:text-slate-100'
                    : 'bg-[#F8FAFC] dark:bg-[#162032] border-[#E2E8F0] dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${isSelected ? 'text-[#1877F2] dark:text-[#60A5FA]' : 'text-slate-600 dark:text-slate-400'}`}>
                      {item.shortTitle}
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1877F2] dark:text-[#60A5FA]">
                        <Check className="w-3.5 h-3.5" /> Actif
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">{item.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.subtitle}</div>
                </div>
                <div className="pt-2 border-t border-slate-200/80 dark:border-[#1E293B] flex items-center justify-between text-[11px] font-mono-num text-slate-600 dark:text-slate-400">
                  <span>Budget {formatMoney(item.initialBudgetEur, currency, { compactZeroDecimals: true })}</span>
                  <span>CPM base {formatMoney(item.marketBenchmarks.baseCpmEur, currency)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: Active Scenario Brief */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <span>Scénario actif</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{tpl.name}</span>
              <span aria-hidden="true">·</span>
              <span>Jour {state.currentDay}</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 text-balance">
              Brief Stratégique & Ancrage Entreprise Réelle
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{tpl.brief}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('minisite')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span>Configurer le Tracking</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Key KPIs strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Solde Média Disponible</div>
            <div className="mt-1 text-lg font-semibold font-mono-num text-slate-900 dark:text-slate-100">
              {formatMoney(state.adCreditBalanceEur, currency, { compactZeroDecimals: true })}{' '}
              <span className="text-xs font-normal text-slate-400">
                / {formatMoney(state.initialAdCreditEur, currency, { compactZeroDecimals: true })}
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Panier / Valeur {state.conversionLabel}</div>
            <div className="mt-1 text-lg font-semibold font-mono-num text-slate-900 dark:text-slate-100">
              {formatMoney(state.aovEur, currency, { compactZeroDecimals: true })}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Tracking Pixel & GA4</div>
            <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {state.pixelConnected && state.ga4Connected
                ? 'Pixel + GA4 actifs'
                : state.pixelConnected || state.ga4Connected
                  ? 'Configuration partielle'
                  : 'Non connectés'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Objectif principal</div>
            <div className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{tpl.targetObjective}</div>
          </div>
        </div>
      </section>

      {/* Section 2: Real Brand & Social Links Connection */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#059669]" />
              <span>Connecter une Entreprise & Liens Réels (Optionnel)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Importez l’URL d’un vrai site web et ses réseaux sociaux pour générer une fiche marketing, un plan de campagne TOFU/MOFU/BOFU et une estimation réelle.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={brandProfile.applyToMiniSite}
              onChange={(e) => onUpdateBrandProfile({ applyToMiniSite: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-600 text-[#059669] focus:ring-[#059669]"
            />
            <span>Adapter le Mini-Site, les offres et Search Console à la marque analysée</span>
          </label>
        </div>

        <form onSubmit={handleAnalyzeBrand} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                URL du site web officiel
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="url"
                  placeholder="https://www.exemple-marque.fr"
                  value={brandProfile.websiteUrl}
                  onChange={(e) => onUpdateBrandProfile({ websiteUrl: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1877F2]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Zone géographique cible
              </label>
              <input
                type="text"
                placeholder="Ex: France métropolitaine, Lyon, Belgique..."
                value={brandProfile.geoZone}
                onChange={(e) => onUpdateBrandProfile({ geoZone: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1877F2]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {(
              [
                ['instagram', 'Instagram'],
                ['facebook', 'Facebook'],
                ['tiktok', 'TikTok'],
                ['linkedin', 'LinkedIn'],
                ['youtube', 'YouTube'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{label}</label>
                <input
                  type="text"
                  placeholder={`Lien ${label}`}
                  value={brandProfile.socialLinks[key]}
                  onChange={(e) =>
                    onUpdateBrandProfile({
                      socialLinks: { ...brandProfile.socialLinks, [key]: e.target.value },
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1877F2]"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Contexte activité, offre phare & panier moyen réel (aide l’analyse si les réseaux bloquent l’accès)
            </label>
            <textarea
              rows={3}
              placeholder="Ex : Marque artisanale de bougies naturelles à Bordeaux, panier moyen 42 €, cible femmes 25-45 ans sensibles à la déco écoresponsable..."
              value={brandProfile.brandNotes}
              onChange={(e) => onUpdateBrandProfile({ brandNotes: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#1877F2]"
            />
          </div>

          {aiHelpBlocked && (
            <div className="flex items-start gap-2 p-3 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 rounded-lg">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                L’analyse d’entreprise par IA est bloquée par votre formateur (mode autonomie). Utilisez les scénarios pré-configurés ci-dessus et créez vos campagnes manuellement.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 p-3 text-xs text-[#DC2626] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#FECACA] dark:border-[#DC2626]/30 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Analyse publique sécurisée via serveur · Aucun identifiant privé requis
            </span>
            <button
              type="submit"
              disabled={isAnalyzing || aiHelpBlocked}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#059669] hover:bg-[#047857] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
            >
              {aiHelpBlocked ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Analyse IA bloquée par le formateur</span>
                </>
              ) : isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyse de la marque en cours...</span>
                </>
              ) : (
                <>
                  <Target className="w-4 h-4" />
                  <span>Analyser l’entreprise & Générer le Plan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Section 3: Connected Brand Budget & Meta Campaign Setup + Collectible Analytics */}
      {analysis && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#0F172A] border border-[#1877F2]/30 dark:border-[#1877F2]/40 rounded-lg p-6 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <div>
                <div className="text-xs font-semibold text-[#1877F2] dark:text-[#60A5FA]">
                  Déploiement Campagne Entreprise Connectée · {analysis.companyName}
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  Définir le budget & lancer la campagne sur Meta Ads Manager
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Configurez votre enveloppe budgétaire réelle, créez la campagne à l’identique dans Meta Ads Manager, avancez le temps (+24h / +7j) et collectez les retours analytiques.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                  Devise active : {CURRENCY_CONFIG[currency].label}
                </span>
                {configSavedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#059669] dark:text-[#34D399] bg-[#ECFDF5] dark:bg-[#059669]/15 px-3 py-1.5 rounded-md border border-[#A7F3D0] dark:border-[#059669]/30">
                    <Check className="w-3.5 h-3.5" /> {configSavedNotice}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Budget média total ({currencySuffix})
                </label>
                <input
                  type="number"
                  min={1}
                  value={fromEur(brandBudgetDraft, currency)}
                  onChange={(e) => setBrandBudgetDraft(toEur(Number(e.target.value), currency))}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Panier / Valeur conversion ({currencySuffix})
                </label>
                <input
                  type="number"
                  min={1}
                  value={fromEur(brandAovDraft, currency)}
                  onChange={(e) => setBrandAovDraft(toEur(Number(e.target.value), currency))}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Budget quotidien Meta ({currencySuffix}/j)
                </label>
                <input
                  type="number"
                  min={1}
                  value={fromEur(brandDailyBudget, currency)}
                  onChange={(e) => setBrandDailyBudget(toEur(Number(e.target.value), currency))}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mode budget (ABO / CBO)
                </label>
                <select
                  value={brandBudgetMode}
                  onChange={(e) => setBrandBudgetMode(e.target.value as 'ABO' | 'CBO')}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="ABO">ABO (Par ensemble)</option>
                  <option value="CBO">CBO Advantage+ (Campagne)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Objectif de campagne
                </label>
                <select
                  value={brandObjective}
                  onChange={(e) => setBrandObjective(e.target.value as MetaCampaign['objective'])}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="Ventes">Ventes (Conversions)</option>
                  <option value="Prospects">Prospects (Leads)</option>
                  <option value="Trafic">Trafic</option>
                  <option value="Notoriété">Notoriété</option>
                  <option value="Engagement">Engagement</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplyOnly}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-lg transition-colors"
                >
                  Appliquer budget & indices ({formatMoney(brandBudgetDraft, currency, { compactZeroDecimals: true })})
                </button>
                <button
                  type="button"
                  onClick={handleLaunchOnMeta}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1877F2] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1877F2]/15 border border-[#BFDBFE] dark:border-[#1877F2]/30 hover:bg-[#DBEAFE] dark:hover:bg-[#1877F2]/25 rounded-lg transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Campagne simple sur Meta</span>
                </button>
              </div>
              <button
                type="button"
                onClick={handleDeployCompletePlan}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-lg transition-colors whitespace-nowrap"
              >
                <Rocket className="w-4 h-4" />
                <span>Déployer le plan complet (Testing + Retargeting + Audiences)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Live Collectible Analytics Block for the Connected Business */}
            <div className="pt-4 border-t border-slate-100 dark:border-[#1E293B] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Retours analytiques à observer & collecter · {analysis.companyName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Données collectées en direct après déploiement et sauts temporels (+24h / +7 jours)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('ga4')}
                    className="px-2.5 py-1.5 text-xs font-medium text-[#E37400] dark:text-[#FBBF24] bg-[#FFF7ED] dark:bg-[#E37400]/15 border border-[#FED7AA] dark:border-[#E37400]/30 rounded-md hover:bg-orange-100/70 dark:hover:bg-[#E37400]/25"
                  >
                    Voir GA4
                  </button>
                  <button
                    type="button"
                    onClick={handleExportBrandAnalyticsCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#1E293B] rounded-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Collecter les données (.csv)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Dépense Meta</div>
                  <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {formatMoney(totalSpend, currency)}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Impressions / Clics</div>
                  <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {totalImpr.toLocaleString('fr-FR')} / {totalClicks}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Conversions Pixel</div>
                  <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {totalConv}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Revenu mesuré</div>
                  <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {formatMoney(totalRev, currency, { compactZeroDecimals: true })}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">ROAS</div>
                  <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                    {totalSpend > 0 ? `${(totalRev / totalSpend).toFixed(2)}x` : '—'}
                  </div>
                </div>
                <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">GA4 Paid Social</div>
                  <div className="text-sm font-semibold font-mono-num text-[#1877F2] dark:text-[#60A5FA] mt-0.5">
                    {ga4PaidSocial.toLocaleString('fr-FR')} sess.
                  </div>
                </div>
              </div>
            </div>
          </section>

          {analysis.scrapeStatus === 'partial_fallback' && analysis.assumptions.length > 0 && (
            <div className="p-4 bg-[#FFFBEB] dark:bg-[#D97706]/15 border border-[#FDE68A] dark:border-[#D97706]/30 rounded-lg text-xs text-[#92400E] dark:text-[#FCD34D] space-y-1">
              <div className="font-semibold">Hypothèses retenues (accès public restreint)</div>
              <ul className="list-disc pl-4 space-y-0.5">
                {analysis.assumptions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Brand Identity Card */}
          <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Fiche d’identité marketing · {analysis.sector}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{analysis.companyName}</h3>
              </div>
              <div className="text-xs font-mono-num text-slate-600 dark:text-slate-400">
                Panier estimé : {formatMoney(analysis.suggestedAovEur, currency, { compactZeroDecimals: true })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 text-sm">
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Positionnement</div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{analysis.positioning}</p>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Résumé de l’offre</div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{analysis.offerSummary}</p>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Audiences cibles</div>
                  <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-1 text-xs">
                    {analysis.targetAudiences.map((aud, i) => (
                      <li key={i}>{aud}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Angles marketing recommandés</div>
                  <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-1 text-xs">
                    {analysis.marketingAngles.map((ang, i) => (
                      <li key={i}>{ang}</li>
                    ))}
                  </ul>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                    <div className="text-xs font-semibold text-[#059669] dark:text-[#34D399] mb-1">Forces perçues</div>
                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      {analysis.strengths.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                    <div className="text-xs font-semibold text-[#B45309] dark:text-[#FBBF24] mb-1">Points de vigilance</div>
                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      {analysis.weaknesses.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Campaign Plan TOFU / MOFU / BOFU */}
          <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Plan de Campagne Stratégique ({analysis.companyName})
              </h3>
              <button
                type="button"
                onClick={handleCopyUtm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors"
              >
                {copiedUtm ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUtm ? 'UTM copiés' : 'Copier convention UTM'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                <div className="text-xs font-semibold text-[#1877F2] dark:text-[#60A5FA] mb-1.5">TOFU · Découverte (Froid)</div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{analysis.campaignPlan.funnel.tofu}</p>
              </div>
              <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                <div className="text-xs font-semibold text-[#4F46E5] dark:text-[#A5B4FC] mb-1.5">MOFU · Considération</div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{analysis.campaignPlan.funnel.mofu}</p>
              </div>
              <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                <div className="text-xs font-semibold text-[#059669] dark:text-[#34D399] mb-1.5">BOFU · Conversion (Chaud)</div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{analysis.campaignPlan.funnel.bofu}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">Accroches & Idées Créatives</div>
                <div className="space-y-2">
                  {analysis.campaignPlan.creativeHooks.map((hook, i) => (
                    <div key={i} className="p-3 bg-white dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-xs space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{hook.angle}</div>
                      <div className="text-slate-700 dark:text-slate-300">« {hook.hook} »</div>
                      <div className="text-slate-500 dark:text-slate-400">Visuel suggéré : {hook.visualIdea}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">Convention UTM Recommandée</div>
                  <div className="p-3 bg-slate-50 dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg font-mono-num text-xs text-slate-800 dark:text-slate-200 break-all">
                    ?utm_source={analysis.campaignPlan.utmConvention.source}&amp;utm_medium=
                    {analysis.campaignPlan.utmConvention.medium}&amp;utm_campaign=
                    {analysis.campaignPlan.utmConvention.campaignExample}&amp;utm_content=
                    {analysis.campaignPlan.utmConvention.contentExample}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">Jalons Opérationnels (14 jours)</div>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {analysis.campaignPlan.dailyMilestones.map((m, i) => (
                      <li key={i}>• {m}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Detailed Media Buying Phases: Testing / Retargeting / Scaling */}
            {analysis.campaignPlan.mediaPhases && analysis.campaignPlan.mediaPhases.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-[#1E293B] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Architecture Media Buying : Testing · Retargeting · Scaling
                  </h4>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Budgets quotidiens calculés en {currency}
                  </span>
                </div>
                <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#F8FAFC] dark:bg-[#162032] text-slate-600 dark:text-slate-300 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Phase & Campagne</th>
                        <th className="py-2.5 px-3 font-semibold">Structure</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Part / Budget j.</th>
                        <th className="py-2.5 px-3 font-semibold">Ciblage & Placement</th>
                        <th className="py-2.5 px-3 font-semibold">Kill-Switch (Coupure)</th>
                        <th className="py-2.5 px-3 font-semibold">Règle de Scaling</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                      {analysis.campaignPlan.mediaPhases.map((mp, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-[#162032]/60">
                          <td className="py-3 px-3 align-top">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {mp.phase}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {mp.campaignName}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top font-mono-num text-slate-700 dark:text-slate-300">
                            <div>{mp.objective}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{mp.budgetOptimization}</div>
                          </td>
                          <td className="py-3 px-3 align-top text-right font-mono-num">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatMoney(mp.recommendedDailyBudgetEur, currency, { compactZeroDecimals: true })}/j
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {mp.budgetSharePercent}% du budget
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top text-slate-700 dark:text-slate-300">
                            <div>{mp.audienceFocus}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{mp.placement}</div>
                          </td>
                          <td className="py-3 px-3 align-top text-[#DC2626] dark:text-[#FCA5A5]">
                            {mp.killSwitchRule}
                          </td>
                          <td className="py-3 px-3 align-top text-[#059669] dark:text-[#34D399]">
                            {mp.scalingRule}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Audiences & Retargeting Architecture */}
            {analysis.campaignPlan.audienceStrategy && analysis.campaignPlan.audienceStrategy.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-[#1E293B] space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1877F2] dark:text-[#60A5FA]" />
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Audiences, Retargeting & Exclusions
                  </h4>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {analysis.campaignPlan.audienceStrategy.map((aud, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{aud.name}</span>
                        <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                          {aud.funnelStage} · ~{aud.estimatedSize}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-[#1877F2] dark:text-[#60A5FA]">{aud.type}</div>
                      <p className="text-slate-700 dark:text-slate-300">{aud.details}</p>
                      <div className="text-[11px] text-[#B45309] dark:text-[#FBBF24]">
                        Exclusions : {aud.exclusions}
                      </div>
                    </div>
                  ))}
                </div>
                {analysis.campaignPlan.retargetingPlaybook && (
                  <div className="p-3.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-xs space-y-1.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Playbook Retargeting ({analysis.campaignPlan.retargetingPlaybook.windows.join(' · ')})
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">
                      {analysis.campaignPlan.retargetingPlaybook.sequenceSummary}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Exclusions obligatoires : {analysis.campaignPlan.retargetingPlaybook.exclusions.join(' · ')}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Andromeda Creative Matrix */}
            {analysis.campaignPlan.creativeMatrix && analysis.campaignPlan.creativeMatrix.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-[#1E293B] space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Matrice Créatives Prêtes à Publier (Diversité Andromeda)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {analysis.campaignPlan.creativeMatrix.map((c, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 bg-white dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {c.phase} · {c.format} · {c.creativeAngle}
                        </span>
                      </div>
                      <div className="font-medium text-[#1877F2] dark:text-[#60A5FA]">
                        Hook : « {c.hook} »
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{c.primaryText}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-[#1E293B] text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Titre : <strong className="text-slate-800 dark:text-slate-200">{c.headline}</strong></span>
                        <span>CTA : {c.cta} · utm_content={c.utmContent}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Testing & Scaling Protocols */}
            {(analysis.campaignPlan.testingProtocol?.length || analysis.campaignPlan.scalingProtocol?.length) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-[#1E293B]">
                {analysis.campaignPlan.testingProtocol && (
                  <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-xs space-y-1.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">Protocole Phase Testing</div>
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {analysis.campaignPlan.testingProtocol.map((step, i) => (
                        <li key={i}>• {step}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {analysis.campaignPlan.scalingProtocol && (
                  <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-xs space-y-1.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">Protocole Phase Scaling (+20% max)</div>
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {analysis.campaignPlan.scalingProtocol.map((step, i) => (
                        <li key={i}>• {step}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Clearly separated Real-World Estimation Box */}
          <section className="bg-slate-50 dark:bg-[#162032] border border-slate-300 dark:border-[#1E293B] rounded-lg p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Ce que pourrait donner une vraie campagne (Estimation)
                </h3>
              </div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Projection indicative — hors données simulées
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 py-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">CPM estimé</div>
                <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {analysis.realWorldProjection.cpmRangeEur}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">CTR attendu</div>
                <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {analysis.realWorldProjection.ctrRangePercent}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">CPC moyen</div>
                <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {analysis.realWorldProjection.cpcRangeEur}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Clics estimés</div>
                <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {analysis.realWorldProjection.estimatedClicks}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Conversions est.</div>
                <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {analysis.realWorldProjection.estimatedConversions}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">ROAS indicatif</div>
                <div className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                  {analysis.realWorldProjection.roasRange}
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#1E293B]">
              <div className="font-medium text-slate-800 dark:text-slate-200">Facteurs de variation en conditions réelles :</div>
              <ul className="list-disc pl-4 space-y-0.5">
                {analysis.realWorldProjection.variationFactors.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
              <p className="text-slate-500 dark:text-slate-400 italic pt-1">{analysis.realWorldProjection.disclaimer}</p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
