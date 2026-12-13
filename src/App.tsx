import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  Briefcase,
  CalendarClock,
  Download,
  FastForward,
  FileCheck2,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  Lock,
  Menu,
  Moon,
  RotateCcw,
  Search,
  Sun,
  Upload,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { BilanModal } from './components/BilanModal';
import { BriefBrandTab } from './components/BriefBrandTab';
import { CampaignExerciseTab } from './components/CampaignExerciseTab';
import { CoachPanel } from './components/CoachPanel';
import { Ga4Tab } from './components/Ga4Tab';
import { GscTab } from './components/GscTab';
import { LearnerOnboardingModal, SwitchLearnerModal } from './components/LearnerOnboardingModal';
import { MeleeEvaluationTab } from './components/MeleeEvaluationTab';
import { MetaAdsTab, PreFillCampaignDraft } from './components/MetaAdsTab';
import { MiniSiteTab } from './components/MiniSiteTab';
import { TrainerDashboardModal } from './components/TrainerDashboardModal';
import { TrainerEvaluationReviewModal } from './components/TrainerEvaluationReviewModal';
import { SCENARIO_TEMPLATES } from './data/scenarios';
import { computePedagogicalScore } from './engine/simulationEngine';
import { useSimulatorStore } from './hooks/useSimulatorStore';
import { CURRENCY_CONFIG, formatMoney } from './lib/currency';
import {
  AI_LOCK_CHANGED_EVENT,
  getLocalAiLock,
  LOCAL_AI_LOCK_KEY,
  subscribeCohortAiPolicy,
  subscribeCohortDetails,
} from './lib/trainerService';
import {
  CoachRecommendation,
  CurrencyCode,
  MetaCampaign,
  ScenarioId,
  WorkspaceTab,
} from './types/simulator';
import { TrainerCohort } from './types/trainer';

const THEME_STORAGE_KEY = 'adlab_theme_v1';

export default function App() {
  const {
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
  } = useSimulatorStore();

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('brief');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(true);
  const [mobileCoachOpen, setMobileCoachOpen] = useState(false);
  const [showBilanModal, setShowBilanModal] = useState(false);
  const [showTrainerModal, setShowTrainerModal] = useState(false);
  const [showSwitchLearnerModal, setShowSwitchLearnerModal] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [metaPrefillDraft, setMetaPrefillDraft] = useState<PreFillCampaignDraft | null>(null);
  const [cloudAiBlocked, setCloudAiBlocked] = useState(false);
  const [localAiBlocked, setLocalAiBlocked] = useState<boolean>(() => getLocalAiLock());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const syncLocal = () => setLocalAiBlocked(getLocalAiLock());
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_AI_LOCK_KEY) syncLocal();
    };
    window.addEventListener(AI_LOCK_CHANGED_EVENT, syncLocal);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AI_LOCK_CHANGED_EVENT, syncLocal);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const [cohort, setCohort] = useState<TrainerCohort | null>(null);

  useEffect(() => {
    const classCode = hasActiveSession ? state.student.classCode : '';
    if (!classCode) {
      setCloudAiBlocked(false);
      setCohort(null);
      return;
    }
    const unsubPolicy = subscribeCohortAiPolicy(classCode, (blocked) => {
      setCloudAiBlocked(blocked);
    });
    const unsubDetails = subscribeCohortDetails(classCode, (c) => {
      setCohort(c);
    });
    return () => {
      unsubPolicy();
      unsubDetails();
    };
  }, [hasActiveSession, state.student.classCode]);

  const aiHelpBlocked = cloudAiBlocked || localAiBlocked;

  useEffect(() => {
    if (aiHelpBlocked && state.coachMode === 'ia_master') {
      setCoachMode('diagnostic');
    }
  }, [aiHelpBlocked, state.coachMode, setCoachMode]);

  const score = computePedagogicalScore(state);
  const activeBrandLabel =
    state.brandProfile.applyToMiniSite && state.brandProfile.analysis?.companyName
      ? state.brandProfile.analysis.companyName
      : state.scenarioName;

  const savedTimeFormatted = (() => {
    try {
      return new Date(state.lastSavedAt).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'OK';
    }
  })();

  function handleDownloadJson() {
    const jsonContent = exportJsonBundle();
    const blob = new Blob([jsonContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const sessionSlug = (state.student.classCode || 'session')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const learnerSlug = (state.student.fullName || 'apprenant')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `adlab_${sessionSlug}_${learnerSlug}_${state.scenarioId}_J${state.currentDay}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importJsonBundle(String(reader.result || ''));
      setImportFeedback(
        res.ok
          ? res.needsIdentity
            ? 'Sauvegarde chargée. Complétez l’identification apprenant.'
            : 'Sauvegarde restaurée avec succès.'
          : res.error || 'Fichier invalide.'
      );
      setTimeout(() => setImportFeedback(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleCustomizeRecommendation(rec: CoachRecommendation) {
    if (rec.actionType === 'create_campaign' || rec.actionType === 'refresh_creative') {
      setMetaPrefillDraft({
        campaignName: rec.payload?.campaignName,
        objective: (rec.payload?.objective as MetaCampaign['objective']) || undefined,
        dailyBudgetEur: rec.payload?.dailyBudgetEur,
        adHeadline: rec.payload?.adHeadline,
        adPrimaryText: rec.payload?.adPrimaryText,
        creativeAngle: rec.payload?.creativeAngle,
        utmCampaign: rec.payload?.utmCampaign,
      });
    }
    setActiveTab(rec.targetTab);
  }

  const navItems: Array<{
    id: WorkspaceTab;
    num: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accentText: string;
  }> = [
    {
      id: 'brief',
      num: '1.',
      label: 'Brief & Entreprise Réelle',
      icon: Briefcase,
      accentText: 'text-slate-900 dark:text-slate-100',
    },
    {
      id: 'minisite',
      num: '2.',
      label: 'Mini-Site & Tracking',
      icon: Globe,
      accentText: 'text-[#059669] dark:text-emerald-400',
    },
    {
      id: 'meta',
      num: '3.',
      label: 'Meta Business Suite',
      icon: Layers,
      accentText: 'text-[#1877F2] dark:text-blue-400',
    },
    {
      id: 'ga4',
      num: '4.',
      label: 'Google Analytics 4',
      icon: BarChart3,
      accentText: 'text-[#E37400] dark:text-amber-400',
    },
    {
      id: 'gsc',
      num: '5.',
      label: 'Search Console',
      icon: Search,
      accentText: 'text-[#4F46E5] dark:text-indigo-400',
    },
    {
      id: 'melee_eval',
      num: '6.',
      label: 'Évaluation Mêlée (30 min)',
      icon: FileText,
      accentText: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      id: 'campaign_exercise',
      num: '7.',
      label: 'Exercice Campagne A à Z',
      icon: Layers,
      accentText: 'text-blue-600 dark:text-blue-400',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* ZONE 1: Modern Organized Top Header (56px) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-2.5 no-print select-none shadow-xs">
        {/* Left: Mobile Drawer Toggle + Logo + Scenario Switcher */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            aria-label="Menu de navigation"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Brand Logo & Badge */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-xs shrink-0">
              A
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 font-display">
                AdLab
              </span>
              <span className="hidden md:inline text-[10px] font-semibold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                Simulator
              </span>
            </div>
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />

          {/* Scenario Selector Dropdown */}
          <div className="hidden sm:flex items-center relative shrink-0">
            <select
              aria-label="Sélectionner un scénario"
              value={state.scenarioId}
              onChange={(e) => switchScenario(e.target.value as ScenarioId)}
              className="h-8 pl-2.5 pr-6 text-xs font-medium bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors appearance-none cursor-pointer max-w-[170px] xl:max-w-[190px] truncate"
            >
              {(Object.keys(SCENARIO_TEMPLATES) as ScenarioId[]).map((id) => (
                <option key={id} value={id}>
                  {SCENARIO_TEMPLATES[id].shortTitle}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-2 text-slate-400 text-[10px]">▼</span>
          </div>
        </div>

        {/* Center: High-Precision Simulation Time Controller */}
        <div className="flex items-center bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 rounded-lg p-0.5 shadow-2xs shrink-0">
          <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-mono">J{state.currentDay}</span>
          </div>
          <div className="w-px h-3.5 bg-slate-200 dark:bg-slate-700 my-auto" />
          <button
            type="button"
            onClick={() => advanceTime(1)}
            title="Avancer le simulateur de 24 heures (1 jour)"
            className="h-6 sm:h-7 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-md transition-all whitespace-nowrap"
          >
            +24h
          </button>
          <button
            type="button"
            onClick={() => advanceTime(7)}
            title="Avancer le simulateur de 7 jours"
            className="h-6 sm:h-7 px-2 sm:px-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-all flex items-center gap-1 shadow-2xs whitespace-nowrap"
          >
            <FastForward className="w-3 h-3 shrink-0" />
            <span className="hidden md:inline">+7 jours</span>
            <span className="md:hidden">+7j</span>
          </button>
        </div>

        {/* Right: Learner Profile, Tools Group, Formateur, & Submit CTA */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 shrink-0">
          {/* Active Learner Profile Pill */}
          {hasActiveSession && state.student.fullName && (
            <button
              type="button"
              onClick={() => setShowSwitchLearnerModal(true)}
              title={`Apprenant actif : ${state.student.fullName} (${state.student.classCode}) — Cliquer pour changer`}
              className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors max-w-[190px] truncate"
            >
              <div className="relative flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-emerald-500 rounded-full" />
              </div>
              <span className="truncate font-semibold">{state.student.fullName}</span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                {state.student.classCode}
              </span>
            </button>
          )}

          {/* Currency Selector */}
          <div className="relative inline-flex items-center shrink-0">
            <select
              aria-label="Devise d'affichage"
              value={state.currency || 'EUR'}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="h-8 pl-2 pr-5 text-xs font-mono font-semibold bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors appearance-none cursor-pointer"
            >
              {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-1.5 text-slate-400 text-[10px]">▼</span>
          </div>

          {/* Trainer Portal Button */}
          <button
            type="button"
            onClick={() => setShowTrainerModal(true)}
            title="Ouvrir l'Espace Formateur"
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 hover:bg-indigo-100/80 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800/80 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-2xs"
          >
            <GraduationCap className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="hidden xl:inline">Espace Formateur</span>
            <span className="xl:hidden">Formateur</span>
          </button>

          {/* Grouped Secondary Utilities (Import, Export, Reset, Theme) */}
          <div className="hidden xl:flex items-center bg-slate-100/90 dark:bg-slate-800/90 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Importer une sauvegarde .json"
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-md transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              title="Exporter la sauvegarde en .json"
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
            <button
              type="button"
              onClick={resetCurrentScenario}
              title="Réinitialiser le scénario courant"
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-white dark:hover:bg-slate-700 rounded-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre analyste'}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-md transition-colors"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Standalone Theme Toggle for smaller screens where utility group is hidden */}
          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre analyste'}
            className="xl:hidden inline-flex items-center justify-center p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg shrink-0 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Coach toggle when collapsed */}
          {!coachOpen && (
            <button
              type="button"
              onClick={() => setCoachOpen(true)}
              className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/80 rounded-lg whitespace-nowrap shrink-0 transition-colors"
            >
              <Bot className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Coach</span>
            </button>
          )}

          {/* Primary CTA: Soumettre mon bilan */}
          <button
            type="button"
            onClick={() => setShowBilanModal(true)}
            title="Soumettre votre bilan pédagogique"
            className="inline-flex items-center gap-1.5 h-8 px-3 sm:px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg shadow-xs hover:shadow transition-all whitespace-nowrap shrink-0"
          >
            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Soumettre mon bilan</span>
            <span className="sm:hidden">Bilan</span>
          </button>
        </div>
      </header>

      {importFeedback && (
        <div className="bg-slate-900 dark:bg-[#1877F2] text-white text-xs text-center py-1.5 px-4 no-print">
          {importFeedback}
        </div>
      )}

      {/* 4-ZONE BODY */}
      <div className="flex-1 flex min-h-0 relative">
        {/* ZONE 2: Left Sidebar (230px desktop, drawer on mobile) */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-14 left-0 z-40 block shadow-lg' : 'hidden'
          } lg:block w-[230px] shrink-0 bg-white dark:bg-[#0F172A] border-r border-[#E2E8F0] dark:border-[#1E293B] flex flex-col justify-between no-print`}
        >
          <div className="p-3 space-y-6">
            {/* Mobile Scenario Switcher */}
            <div className="sm:hidden">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Scénario
              </label>
              <select
                value={state.scenarioId}
                onChange={(e) => switchScenario(e.target.value as ScenarioId)}
                className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] dark:border-[#1E293B] rounded-md bg-white dark:bg-[#162032] text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(SCENARIO_TEMPLATES) as ScenarioId[]).map((id) => (
                  <option key={id} value={id}>
                    {SCENARIO_TEMPLATES[id].name}
                  </option>
                ))}
              </select>
            </div>

            <nav className="space-y-1" aria-label="Navigation modules">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors text-left ${
                      active
                        ? 'bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? item.accentText : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span className="truncate">
                      {item.num} {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Compact Context Summary */}
            <div className="p-3 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                {activeBrandLabel}
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Solde média</span>
                <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                  {formatMoney(state.adCreditBalanceEur, state.currency || 'EUR', {
                    compactZeroDecimals: true,
                  })}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Pixel Meta</span>
                <span
                  className={
                    state.pixelConnected
                      ? 'text-[#059669] dark:text-emerald-400 font-medium'
                      : 'text-slate-400 dark:text-slate-500'
                  }
                >
                  {state.pixelConnected ? 'Actif' : 'Inactif'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Balise GA4</span>
                <span
                  className={
                    state.ga4Connected
                      ? 'text-[#059669] dark:text-emerald-400 font-medium'
                      : 'text-slate-400 dark:text-slate-500'
                  }
                >
                  {state.ga4Connected ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400 pt-1.5 border-t border-slate-200 dark:border-[#1E293B]">
                <span>Score Bilan</span>
                <span className="font-mono-num font-semibold text-[#059669] dark:text-emerald-400">
                  {score.total}/100
                </span>
              </div>
              {aiHelpBlocked && (
                <div className="mt-1.5 px-2 py-1.5 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Mode Examen · IA bloquée</span>
                </div>
              )}
            </div>

            {/* Mobile/Tablet backup utilities */}
            <div className="xl:hidden flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md"
              >
                <Upload className="w-3 h-3" /> Importer
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md"
              >
                <Download className="w-3 h-3" /> Exporter
              </button>
            </div>
          </div>

          <div className="p-3 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5">
            <div className="px-2 py-1 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                {state.student.fullName || 'Apprenant non identifié'}
              </div>
              {state.student.classCode && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {state.student.program} · <span className="font-mono-num">{state.student.classCode}</span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowTrainerModal(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-md transition-colors"
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0 text-[#1877F2] dark:text-blue-400" />
              <span className="truncate">Espace Formateur</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowSwitchLearnerModal(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-md transition-colors"
            >
              <UserCog className="w-3.5 h-3.5 shrink-0 text-[#1877F2] dark:text-blue-400" />
              <span className="truncate">Changer d’apprenant</span>
            </button>
          </div>
        </aside>

        {/* ZONE 3: Central Fluid Workspace */}
        <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-7">
          <div className="max-w-[1140px] mx-auto">
            {activeTab === 'brief' && (
              <BriefBrandTab
                state={state}
                aiHelpBlocked={aiHelpBlocked}
                onSwitchScenario={switchScenario}
                onChangeCurrency={setCurrency}
                onUpdateBrandProfile={updateBrandProfile}
                onSetBrandAnalysis={setBrandAnalysis}
                onApplyBrandConfig={applyConnectedBrandConfig}
                onDeployFullMediaPlan={deployBrandFullMediaPlan}
                onLaunchBrandCampaign={(draft) => {
                  setMetaPrefillDraft(draft);
                  setActiveTab('meta');
                }}
                onNavigateTab={setActiveTab}
              />
            )}
            {activeTab === 'minisite' && (
              <MiniSiteTab
                state={state}
                onSetPixelConnected={setPixelConnected}
                onSetGa4Connected={setGa4Connected}
                onFireEvent={fireMiniSiteEvent}
                onNavigateTab={setActiveTab}
              />
            )}
            {activeTab === 'meta' && (
              <MetaAdsTab
                state={state}
                aiHelpBlocked={aiHelpBlocked}
                prefillDraft={metaPrefillDraft}
                onConsumePrefill={() => setMetaPrefillDraft(null)}
                onCreateAudience={createAudience}
                onCreateCampaignBundle={createCampaignBundle}
                onCreateAdSetOnly={createAdSetOnly}
                onUpdateAdSet={updateAdSet}
                onUpdateCampaign={updateCampaign}
                onCreateAdOnly={createAdOnly}
                onUpdateAd={updateAd}
                onSaveAndromedaAnalysis={saveAdAndromedaAnalysis}
                onToggleCampaign={toggleCampaignStatus}
                onToggleAdSet={toggleAdSetStatus}
                onToggleAd={toggleAdStatus}
                onUpdateAdSetBudget={updateAdSetBudget}
              />
            )}
            {activeTab === 'ga4' && <Ga4Tab state={state} onNavigateTab={setActiveTab} />}
            {activeTab === 'gsc' && (
              <GscTab
                state={state}
                onUpdatePage={updateGscPage}
                onRequestIndexing={requestGscIndexing}
              />
            )}
            {activeTab === 'melee_eval' && (
              <MeleeEvaluationTab student={state.student} cohort={cohort} currency={state.currency} />
            )}
            {activeTab === 'campaign_exercise' && (
              <CampaignExerciseTab student={state.student} cohort={cohort} currency={state.currency} />
            )}
          </div>
        </main>

        {/* ZONE 4: Collapsible Right Coach & IA Master Panel (360px) */}
        {coachOpen && (
          <div className="hidden xl:block h-[calc(100vh-56px)] sticky top-14 no-print">
            <CoachPanel
              state={state}
              aiHelpBlocked={aiHelpBlocked}
              onSetMode={setCoachMode}
              onSetReport={setLastCoachReport}
              onApplyRecommendation={applyCoachRecommendation}
              onCustomizeRecommendation={handleCustomizeRecommendation}
              onNavigateTab={setActiveTab}
              onCollapse={() => setCoachOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Mobile / Tablet Coach Drawer Button & Overlay */}
      <div className="xl:hidden fixed bottom-4 right-4 z-30 no-print">
        <button
          type="button"
          onClick={() => setMobileCoachOpen((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-full shadow-md"
        >
          <Bot className="w-4 h-4" />
          <span>Coach IA ({score.total}/100)</span>
        </button>
      </div>

      {mobileCoachOpen && (
        <div className="xl:hidden fixed inset-0 z-40 bg-slate-900/50 dark:bg-slate-950/75 flex justify-end no-print">
          <div className="w-full max-w-[360px] bg-white dark:bg-[#0F172A] h-full flex flex-col">
            <div className="px-4 py-2 border-b border-[#E2E8F0] dark:border-[#1E293B] flex justify-end">
              <button
                type="button"
                onClick={() => setMobileCoachOpen(false)}
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <CoachPanel
                state={state}
                aiHelpBlocked={aiHelpBlocked}
                onSetMode={setCoachMode}
                onSetReport={setLastCoachReport}
                onApplyRecommendation={applyCoachRecommendation}
                onCustomizeRecommendation={handleCustomizeRecommendation}
                onNavigateTab={(t) => {
                  setActiveTab(t);
                  setMobileCoachOpen(false);
                }}
                onCollapse={() => setMobileCoachOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {showBilanModal && (
        <BilanModal
          state={state}
          onUpdateStudent={updateStudent}
          onDownloadJson={handleDownloadJson}
          onClose={() => setShowBilanModal(false)}
        />
      )}

      {showSwitchLearnerModal && (
        <SwitchLearnerModal
          student={state.student}
          onExportJson={handleDownloadJson}
          onConfirmSwitch={() => {
            setShowSwitchLearnerModal(false);
            switchLearnerSession();
          }}
          onCancel={() => setShowSwitchLearnerModal(false)}
        />
      )}

      {!hasActiveSession && !showTrainerModal && (
        <LearnerOnboardingModal
          initialStudent={state.student}
          onIdentify={identifyLearner}
          onImportJson={importJsonBundle}
          onOpenTrainerSpace={() => setShowTrainerModal(true)}
        />
      )}

      {showTrainerModal && (
        <TrainerDashboardModal
          defaultClassCode={state.student.classCode || 'MKT-2026'}
          defaultCurrency={state.currency || 'EUR'}
          onClose={() => setShowTrainerModal(false)}
        />
      )}
    </div>
  );
}
