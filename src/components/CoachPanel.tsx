import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Copy,
  History,
  Loader2,
  Lock,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  buildDeterministicRecommendations,
  computePedagogicalScore,
  hasValidUtmParams,
} from '../engine/simulationEngine';
import { formatMoney } from '../lib/currency';
import {
  CoachAnalysisReport,
  CoachMode,
  CoachRecommendation,
  SimulatorState,
  WorkspaceTab,
} from '../types/simulator';

interface CoachPanelProps {
  state: SimulatorState;
  aiHelpBlocked?: boolean;
  onSetMode: (mode: CoachMode) => void;
  onSetReport: (report: CoachAnalysisReport | null) => void;
  onApplyRecommendation: (rec: CoachRecommendation) => string;
  onCustomizeRecommendation: (rec: CoachRecommendation) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onCollapse: () => void;
}

export function CoachPanel({
  state,
  aiHelpBlocked = false,
  onSetMode,
  onSetReport,
  onApplyRecommendation,
  onCustomizeRecommendation,
  onNavigateTab,
  onCollapse,
}: CoachPanelProps) {
  const [innerTab, setInnerTab] = useState<'actions' | 'steps' | 'brand' | 'logs'>('actions');
  const [question, setQuestion] = useState('');
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);
  const [copiedUtm, setCopiedUtm] = useState(false);

  const lastAnalyzedDayRef = useRef<number | null>(
    state.lastCoachReport ? state.currentDay : null
  );
  const prevScenarioRef = useRef(state.scenarioId);

  const score = computePedagogicalScore(state);
  const deterministicRecs = buildDeterministicRecommendations(state);
  const displayedRecs =
    !aiHelpBlocked && state.coachMode === 'ia_master' && state.lastCoachReport?.recommendations?.length
      ? state.lastCoachReport.recommendations
      : deterministicRecs;

  async function triggerAiMasterAnalysis(customQuestion?: string) {
    if (aiHelpBlocked) {
      setAiError('IA Master désactivée par votre formateur.');
      return;
    }
    setAiError(null);
    setIsLoadingAi(true);
    lastAnalyzedDayRef.current = state.currentDay;
    try {
      const stateSummary = {
        currentDay: state.currentDay,
        scenario: state.scenarioName,
        aovEur: state.aovEur,
        adCreditBalanceEur: state.adCreditBalanceEur,
        pixelConnected: state.pixelConnected,
        ga4Connected: state.ga4Connected,
        trackingTested: state.trackingTested,
        brandName: state.brandProfile.analysis?.companyName || null,
        campaignsCount: state.campaigns.length,
        adSets: state.adSets.map((s) => ({
          name: s.name,
          dailyBudgetEur: s.dailyBudgetEur,
          learningStatus: s.learningStatus,
          rolling7dConversions: s.rolling7dConversions,
          learningResetPenaltyDays: s.learningResetPenaltyDays,
          frequency: s.frequency,
          spend: s.spend,
          revenue: s.revenue,
        })),
        ads: state.ads.map((a) => ({
          name: a.name,
          creativeAngle: a.creativeAngle,
          hasValidUtm: hasValidUtmParams(a),
          frequency: a.frequency,
          andromedaScore: a.andromedaAnalysis?.overallScore ?? null,
          andromedaDiversity: a.andromedaAnalysis?.diversityScore ?? null,
        })),
        gscUnindexedPages: state.gscPages
          .filter((p) => p.indexStatus !== 'Indexed')
          .map((p) => p.path),
      };

      const res = await fetch('/api/coach/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'ia_master',
          stateSummary,
          userQuestion: customQuestion,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || "Erreur lors de l'analyse IA Master.");
        return;
      }
      onSetReport(data);
    } catch {
      setAiError('Connexion au serveur IA Master impossible.');
    } finally {
      setIsLoadingAi(false);
    }
  }

  useEffect(() => {
    if (prevScenarioRef.current !== state.scenarioId) {
      prevScenarioRef.current = state.scenarioId;
      lastAnalyzedDayRef.current = state.lastCoachReport ? state.currentDay : null;
    }
  }, [state.scenarioId, state.lastCoachReport, state.currentDay]);

  useEffect(() => {
    if (aiHelpBlocked && state.coachMode === 'ia_master') {
      onSetMode('diagnostic');
    }
  }, [aiHelpBlocked, state.coachMode, onSetMode]);

  useEffect(() => {
    if (
      !aiHelpBlocked &&
      state.coachMode === 'ia_master' &&
      state.currentDay > 1 &&
      lastAnalyzedDayRef.current !== state.currentDay &&
      !isLoadingAi
    ) {
      void triggerAiMasterAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiHelpBlocked, state.coachMode, state.currentDay]);

  function handleSwitchMode(mode: CoachMode) {
    if (mode === 'ia_master' && aiHelpBlocked) {
      onSetMode('diagnostic');
      return;
    }
    onSetMode(mode);
    if (mode === 'ia_master' && !state.lastCoachReport) {
      void triggerAiMasterAnalysis();
    }
  }

  function handleApply(rec: CoachRecommendation) {
    const msg = onApplyRecommendation(rec);
    setAppliedBanner(msg || `Action appliquée : ${rec.title}`);
    setTimeout(() => setAppliedBanner(null), 3500);
  }

  const checklistSteps = [
    {
      done: state.pixelConnected && state.ga4Connected,
      label: '1. Connecter le Pixel Meta et GA4 sur le Mini-Site',
      tab: 'minisite' as WorkspaceTab,
    },
    {
      done: state.trackingTested,
      label: '2. Valider un événement test dans le débogueur',
      tab: 'minisite' as WorkspaceTab,
    },
    {
      done: state.campaigns.length > 0,
      label: '3. Structurer et lancer une campagne Meta Ads avec UTM',
      tab: 'meta' as WorkspaceTab,
    },
    {
      done: state.ads.some((a) => Boolean(a.andromedaAnalysis)),
      label: '4. Analyser une créative avec le module Andromeda',
      tab: 'meta' as WorkspaceTab,
    },
    {
      done: state.currentDay > 1,
      label: '5. Simuler +24h / +7 jours et auditer GA4',
      tab: 'ga4' as WorkspaceTab,
    },
    {
      done: state.gscPages.every((p) => p.indexStatus === 'Indexed'),
      label: '6. Corriger et indexer la page bloquée dans Search Console',
      tab: 'gsc' as WorkspaceTab,
    },
  ];

  return (
    <aside className="w-full xl:w-[360px] shrink-0 bg-white dark:bg-[#0F172A] border-l border-[#E2E8F0] dark:border-[#1E293B] flex flex-col h-full">
      {/* Top Panel Header */}
      <div className="p-4 border-b border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#059669]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Coach & IA Master</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono-num font-semibold text-slate-700 dark:text-slate-200">
              Score {score.total}/100
            </span>
            <button
              type="button"
              onClick={onCollapse}
              title="Réduire le panneau Coach"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded hidden xl:inline-flex"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Toggle: Diagnostic vs IA Master */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#162032] rounded-lg">
          <button
            type="button"
            onClick={() => handleSwitchMode('diagnostic')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              state.coachMode === 'diagnostic' || aiHelpBlocked
                ? 'bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Mode Diagnostic
          </button>
          <button
            type="button"
            disabled={aiHelpBlocked}
            title={aiHelpBlocked ? 'IA Master désactivée par votre formateur' : undefined}
            onClick={() => handleSwitchMode('ia_master')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1 ${
              aiHelpBlocked
                ? 'text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-70'
                : state.coachMode === 'ia_master'
                  ? 'bg-[#059669] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {aiHelpBlocked ? <Lock className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
            <span>{aiHelpBlocked ? 'IA bloquée' : 'IA Master'}</span>
          </button>
        </div>

        {aiHelpBlocked && (
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>Aides IA désactivées par votre formateur. Travaillez avec les vérifications manuelles ci-dessous.</span>
          </div>
        )}

        {/* Inner Tabs */}
        <div className="flex items-center gap-3 text-xs border-t border-slate-100 dark:border-[#1E293B] pt-2.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setInnerTab('actions')}
            className={`font-medium pb-1 border-b-2 transition-colors whitespace-nowrap ${
              innerTab === 'actions'
                ? 'border-[#059669] text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Actions ({displayedRecs.length})
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('steps')}
            className={`font-medium pb-1 border-b-2 transition-colors inline-flex items-center gap-1 whitespace-nowrap ${
              innerTab === 'steps'
                ? 'border-[#059669] text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Compass className="w-3 h-3" /> Pas-à-Pas
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('brand')}
            className={`font-medium pb-1 border-b-2 transition-colors inline-flex items-center gap-1 whitespace-nowrap ${
              innerTab === 'brand'
                ? 'border-[#059669] text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Building2 className="w-3 h-3" /> Marque
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('logs')}
            className={`font-medium pb-1 border-b-2 transition-colors inline-flex items-center gap-1 whitespace-nowrap ${
              innerTab === 'logs'
                ? 'border-[#059669] text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-3 h-3" /> Journal
          </button>
        </div>
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {appliedBanner && (
          <div className="p-3 bg-[#ECFDF5] dark:bg-[#059669]/15 border border-[#A7F3D0] dark:border-[#059669]/30 rounded-lg text-xs text-[#065F46] dark:text-[#34D399] flex items-start gap-2">
            <Check className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{appliedBanner}</span>
          </div>
        )}

        {innerTab === 'actions' && (
          <>
            {!aiHelpBlocked && state.coachMode === 'ia_master' && (
              <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#059669] dark:text-[#34D399]">
                    Guidage actif IA Master
                  </span>
                  <button
                    type="button"
                    onClick={() => triggerAiMasterAnalysis()}
                    disabled={isLoadingAi}
                    className="text-xs font-medium text-[#059669] dark:text-[#34D399] hover:underline disabled:opacity-50"
                  >
                    {isLoadingAi ? 'Analyse...' : 'Actualiser l’audit'}
                  </button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!question.trim()) return;
                    triggerAiMasterAnalysis(question.trim());
                    setQuestion('');
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    placeholder="Poser une question stratégie..."
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={isLoadingAi}
                    className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#059669] hover:bg-[#047857] rounded-md"
                  >
                    OK
                  </button>
                </form>

                {isLoadingAi && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 py-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#059669]" />
                    <span>Audit de votre compte en cours...</span>
                  </div>
                )}

                {aiError && <div className="text-xs text-[#DC2626] dark:text-[#FCA5A5]">{aiError}</div>}

                {state.lastCoachReport && !isLoadingAi && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pt-1">
                    {state.lastCoachReport.summary}
                  </p>
                )}
              </div>
            )}

            {displayedRecs.length === 0 ? (
              <div className="p-4 bg-[#ECFDF5] dark:bg-[#059669]/15 border border-[#A7F3D0] dark:border-[#059669]/30 rounded-lg text-xs text-[#065F46] dark:text-[#34D399] space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Situation saine</span>
                </div>
                <p>
                  Toutes les vérifications critiques sont validées. Avancez le temps (+24h ou +7j) pour observer l’évolution des KPIs.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {displayedRecs.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 bg-white dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-semibold uppercase tracking-wide ${
                          rec.priority === 'critique'
                            ? 'text-[#DC2626] dark:text-[#FCA5A5]'
                            : rec.priority === 'haute'
                              ? 'text-[#D97706] dark:text-[#FBBF24]'
                              : 'text-[#059669] dark:text-[#34D399]'
                        }`}
                      >
                        Priorité {rec.priority}
                      </span>
                      <span className="text-slate-400">· {rec.targetTab.toUpperCase()}</span>
                    </div>

                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {rec.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{rec.rationale}</p>
                    <div className="text-[11px] text-[#059669] dark:text-[#34D399] bg-[#ECFDF5]/60 dark:bg-[#059669]/15 px-2.5 py-1.5 rounded">
                      Impact : {rec.expectedImpact}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleApply(rec)}
                        className="flex-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#059669] hover:bg-[#047857] rounded-md transition-colors whitespace-nowrap"
                      >
                        Appliquer la recommandation
                      </button>
                      <button
                        type="button"
                        onClick={() => onCustomizeRecommendation(rec)}
                        title="Ouvrir dans le module et personnaliser"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0F172A] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors whitespace-nowrap"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>Personnaliser</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {innerTab === 'steps' && (
          <div className="space-y-2.5">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Progression pédagogique recommandée sur le bac à sable :
            </div>
            {checklistSteps.map((step, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onNavigateTab(step.tab)}
                className={`w-full text-left p-3 rounded-lg border text-xs flex items-start gap-2.5 transition-colors ${
                  step.done
                    ? 'bg-[#ECFDF5]/50 dark:bg-[#059669]/15 border-[#A7F3D0] dark:border-[#059669]/30 text-slate-800 dark:text-slate-200'
                    : 'bg-white dark:bg-[#162032] border-[#E2E8F0] dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E293B]'
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    step.done ? 'text-[#059669] dark:text-[#34D399]' : 'text-slate-300 dark:text-slate-600'
                  }`}
                />
                <span className={step.done ? 'line-through text-slate-500 dark:text-slate-400' : 'font-medium'}>
                  {step.label}
                </span>
              </button>
            ))}
          </div>
        )}

        {innerTab === 'brand' && (
          <div className="space-y-3">
            {!state.brandProfile.analysis ? (
              <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Aucune entreprise réelle analysée
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Importez l’URL et les réseaux sociaux d’une vraie marque dans le module Brief pour générer sa fiche identité, son plan TOFU/MOFU/BOFU et une estimation réelle séparée.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('brief')}
                  className="w-full px-3 py-2 text-xs font-medium text-white bg-[#059669] hover:bg-[#047857] rounded-md transition-colors"
                >
                  Analyser une entreprise réelle
                </button>
              </div>
            ) : (
              <>
                <div className="p-3.5 bg-white dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {state.brandProfile.analysis.companyName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {state.brandProfile.analysis.sector} · Panier cible{' '}
                        <span className="font-mono-num">
                          {formatMoney(state.brandProfile.analysis.suggestedAovEur, state.currency || 'EUR', { compactZeroDecimals: true })}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {state.brandProfile.analysis.positioning}
                  </p>
                </div>

                <div className="p-3.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Plan Funnel recommandé</div>
                  <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">TOFU :</span>{' '}
                      {state.brandProfile.analysis.campaignPlan.funnel.tofu}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">MOFU :</span>{' '}
                      {state.brandProfile.analysis.campaignPlan.funnel.mofu}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">BOFU :</span>{' '}
                      {state.brandProfile.analysis.campaignPlan.funnel.bofu}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 bg-white dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">Convention UTM</span>
                    <button
                      type="button"
                      onClick={() => {
                        const utm = state.brandProfile.analysis?.campaignPlan.utmConvention;
                        if (!utm) return;
                        const str = `utm_source=${utm.source}&utm_medium=${utm.medium}&utm_campaign=${utm.campaignExample}&utm_content=${utm.contentExample}`;
                        navigator.clipboard?.writeText(str);
                        setCopiedUtm(true);
                        setTimeout(() => setCopiedUtm(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#059669] dark:text-[#34D399] hover:underline"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedUtm ? 'Copié' : 'Copier'}</span>
                    </button>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded font-mono-num text-[11px] text-slate-700 dark:text-slate-200 break-all">
                    ?utm_source={state.brandProfile.analysis.campaignPlan.utmConvention.source}
                    &amp;utm_medium={state.brandProfile.analysis.campaignPlan.utmConvention.medium}
                    &amp;utm_campaign=
                    {state.brandProfile.analysis.campaignPlan.utmConvention.campaignExample}
                  </div>
                </div>

                <div className="p-3.5 bg-[#EFF6FF]/60 dark:bg-[#1877F2]/15 border border-[#BFDBFE] dark:border-[#1877F2]/30 rounded-lg space-y-2 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Ce que pourrait donner une vraie campagne (Estimation)
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono-num text-[11px]">
                    <div className="bg-white dark:bg-[#0F172A] p-2 rounded border border-[#DBEAFE] dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400 font-sans">CPM estimé</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {state.brandProfile.analysis.benchmarks?.targetCpmEur
                          ? formatMoney(
                              state.brandProfile.analysis.benchmarks.targetCpmEur,
                              state.currency || 'EUR'
                            )
                          : state.brandProfile.analysis.realWorldProjection.cpmRangeEur}
                      </div>
                    </div>
                    <div className="bg-white dark:bg-[#0F172A] p-2 rounded border border-[#DBEAFE] dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400 font-sans">CTR estimé</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {state.brandProfile.analysis.realWorldProjection.ctrRangePercent}%
                      </div>
                    </div>
                    <div className="bg-white dark:bg-[#0F172A] p-2 rounded border border-[#DBEAFE] dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400 font-sans">ROAS estimé</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {state.brandProfile.analysis.realWorldProjection.roasRange}x
                      </div>
                    </div>
                    <div className="bg-white dark:bg-[#0F172A] p-2 rounded border border-[#DBEAFE] dark:border-[#1E293B]">
                      <div className="text-slate-500 dark:text-slate-400 font-sans">Conversions</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {state.brandProfile.analysis.realWorldProjection.estimatedConversions}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {state.brandProfile.analysis.realWorldProjection.disclaimer}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab('brief')}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] hover:bg-slate-200 dark:hover:bg-[#1E293B] rounded-md transition-colors"
                >
                  Ouvrir le dossier Marque complet
                </button>
              </>
            )}
          </div>
        )}

        {innerTab === 'logs' && (
          <div className="space-y-2">
            {state.decisionLogs.map((log) => (
              <div
                key={log.id}
                className="p-2.5 border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-xs space-y-1 bg-[#F8FAFC] dark:bg-[#162032]"
              >
                <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  <span>Jour {log.day}</span>
                  <span>{log.category}</span>
                </div>
                <div className="text-slate-700 dark:text-slate-200">{log.summary}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
