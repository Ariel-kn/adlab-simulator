import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Eye,
  FileSpreadsheet,
  FolderPlus,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageSquareText,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { formatMoney } from '../lib/currency';
import { signInWithGoogle, signOutFirebase, subscribeToAuth } from '../lib/firebase';
import {
  createOrUpdateCohort,
  ensureUserProfile,
  exportCohortSubmissionsCsv,
  fetchTrainerCohorts,
  getLocalAiLock,
  normalizeClassCode,
  parseJsonFileToSubmission,
  saveImportedSubmissionToCohort,
  saveSubmissionReview,
  setCohortAiHelpBlocked,
  setLocalAiLock,
  subscribeCohortSubmissions,
} from '../lib/trainerService';
import { CurrencyCode, ScenarioId } from '../types/simulator';
import { TrainerCohort, TrainerReviewStatus, TrainerSubmission } from '../types/trainer';

const TRAINER_ACCESS_CODE = 'ADLAB-FORMATEUR';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class TrainerErrorBoundary extends Component<
  { children: React.ReactNode; onReset: () => void },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Erreur Firestore inattendue.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 max-w-xl mx-auto my-8 bg-[#FEF2F2] dark:bg-red-950/35 border border-[#FECACA] dark:border-red-900/60 rounded-xl space-y-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[#DC2626] dark:text-red-300 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Erreur de synchronisation Cloud</span>
          </div>
          <p className="text-slate-700 dark:text-slate-300 break-words font-mono-num text-[11px]">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              this.props.onReset();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#DC2626] hover:bg-red-700 rounded-md"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Réessayer</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface TrainerDashboardModalProps {
  defaultClassCode?: string;
  defaultCurrency?: CurrencyCode;
  onClose: () => void;
}

export function TrainerDashboardModal({
  defaultClassCode = 'MKT-2026',
  defaultCurrency = 'EUR',
  onClose,
}: TrainerDashboardModalProps) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Fallback local trainer access gate when working offline with .json files
  const [localAccessUnlocked, setLocalAccessUnlocked] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState('');

  // Cohorts
  const [cohorts, setCohorts] = useState<TrainerCohort[]>([]);
  const [activeCohortCode, setActiveCohortCode] = useState<string>(
    normalizeClassCode(defaultClassCode || 'MKT-2026')
  );
  const [showCreateCohort, setShowCreateCohort] = useState(false);
  const [newCode, setNewCode] = useState(normalizeClassCode(defaultClassCode || 'MKT-2026'));
  const [newTitle, setNewTitle] = useState('Promotion Marketing Digital 2026');
  const [newProgram, setNewProgram] = useState<'Marketing Digital' | 'Business Digital' | 'Mixte'>(
    'Mixte'
  );
  const [newExpectedScenario, setNewExpectedScenario] = useState<ScenarioId | 'libre'>('libre');
  const [newCohortCurrency, setNewCohortCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [newCohortBlockAi, setNewCohortBlockAi] = useState(false);
  const [localAiLock, setLocalAiLockState] = useState<boolean>(() => getLocalAiLock());
  const [togglingAiLock, setTogglingAiLock] = useState(false);
  const [cohortSaving, setCohortSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Submissions (Cloud + local JSON imports)
  const [cloudSubmissions, setCloudSubmissions] = useState<TrainerSubmission[]>([]);
  const [localSubmissions, setLocalSubmissions] = useState<TrainerSubmission[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  // Filters & Selection
  const [searchQuery, setSearchQuery] = useState('');
  const [programFilter, setProgramFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TrainerReviewStatus>('ALL');
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'score' | 'meta' | 'analytics'>('score');

  // Review Draft
  const [gradeDraft, setGradeDraft] = useState<string>('');
  const [commentDraft, setCommentDraft] = useState<string>('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        void ensureUserProfile(user).catch(() => undefined);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authUser) {
      setCohorts([]);
      return;
    }
    let cancelled = false;
    setLoadingCloud(true);
    fetchTrainerCohorts(authUser)
      .then((list) => {
        if (cancelled) return;
        setCohorts(list);
        if (list.length > 0 && !list.some((c) => c.classCode === activeCohortCode)) {
          setActiveCohortCode(list[0].classCode);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSyncError(err instanceof Error ? err.message : 'Impossible de charger vos cohortes.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCloud(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser]);

  const activeCohort = cohorts.find((c) => c.classCode === activeCohortCode) || null;

  useEffect(() => {
    if (!authUser || !activeCohort) {
      setCloudSubmissions([]);
      return;
    }
    setSyncError(null);
    const unsub = subscribeCohortSubmissions(
      activeCohort.classCode,
      (rows) => {
        setCloudSubmissions(rows);
      },
      (err) => {
        setSyncError(err.message);
      }
    );
    return () => unsub();
  }, [authUser, activeCohort?.classCode]);

  const mergedSubmissions = useMemo(() => {
    const map = new Map<string, TrainerSubmission>();
    for (const row of localSubmissions) {
      map.set(`${row.classCode}::${row.id}`, row);
    }
    for (const row of cloudSubmissions) {
      map.set(`${row.classCode}::${row.id}`, row);
    }
    return Array.from(map.values()).sort((a, b) => {
      const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return tb - ta;
    });
  }, [cloudSubmissions, localSubmissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedSubmissions.filter((sub) => {
      if (programFilter !== 'ALL' && sub.student.program !== programFilter) return false;
      if (statusFilter !== 'ALL' && sub.trainerReview.status !== statusFilter) return false;
      if (q) {
        const hay = [
          sub.student.fullName,
          sub.student.studentIdOrEmail,
          sub.classCode,
          sub.scenarioSummary.brandCompanyName || '',
          sub.scenarioSummary.scenarioName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mergedSubmissions, programFilter, statusFilter, searchQuery]);

  const selectedSubmission =
    filteredSubmissions.find((s) => s.id === selectedSubId) ||
    mergedSubmissions.find((s) => s.id === selectedSubId) ||
    filteredSubmissions[0] ||
    null;

  useEffect(() => {
    if (selectedSubmission) {
      setSelectedSubId(selectedSubmission.id);
      setGradeDraft(
        selectedSubmission.trainerReview.trainerGrade !== null &&
          selectedSubmission.trainerReview.trainerGrade !== undefined
          ? String(selectedSubmission.trainerReview.trainerGrade)
          : ''
      );
      setCommentDraft(selectedSubmission.trainerReview.comment || '');
      setReviewFeedback(null);
    }
  }, [selectedSubmission?.id]);

  // Cohort KPIs
  const cohortKpis = useMemo(() => {
    const total = filteredSubmissions.length;
    if (total === 0) {
      return { total: 0, avgScore: 0, validatedPct: 0, medianRoas: 0 };
    }
    const avgScore = Math.round(
      filteredSubmissions.reduce(
        (acc, s) => acc + (s.trainerReview.trainerGrade ?? s.score.total),
        0
      ) / total
    );
    const validatedCount = filteredSubmissions.filter(
      (s) => s.trainerReview.status === 'validated'
    ).length;
    const roasValues = filteredSubmissions
      .map((s) => s.metaSnapshot.roas)
      .sort((a, b) => a - b);
    const mid = Math.floor(roasValues.length / 2);
    const medianRoas =
      roasValues.length % 2 !== 0
        ? roasValues[mid]
        : (roasValues[mid - 1] + roasValues[mid]) / 2;
    return {
      total,
      avgScore,
      validatedPct: Math.round((validatedCount / total) * 100),
      medianRoas,
    };
  }, [filteredSubmissions]);

  async function handleGoogleLogin() {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const user = await signInWithGoogle();
      await ensureUserProfile(user);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Connexion Google impossible. Vous pouvez aussi utiliser le code formateur hors-ligne.'
      );
    } finally {
      setAuthLoading(false);
    }
  }

  function handleUnlockLocalCode(e: React.FormEvent) {
    e.preventDefault();
    if (accessCodeInput.trim().toUpperCase() === TRAINER_ACCESS_CODE) {
      setLocalAccessUnlocked(true);
      setAuthError(null);
    } else {
      setAuthError(`Code formateur invalide (indice : ${TRAINER_ACCESS_CODE}).`);
    }
  }

  async function handleCreateCohortSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!authUser) return;
    setCohortSaving(true);
    setSyncError(null);
    try {
      const created = await createOrUpdateCohort(authUser, {
        classCode: newCode,
        title: newTitle,
        program: newProgram,
        expectedScenario: newExpectedScenario,
        currency: newCohortCurrency,
        aiHelpBlocked: newCohortBlockAi,
      });
      setCohorts((prev) => {
        const filtered = prev.filter((c) => c.classCode !== created.classCode);
        return [created, ...filtered];
      });
      setActiveCohortCode(created.classCode);
      setShowCreateCohort(false);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Erreur création cohorte.');
    } finally {
      setCohortSaving(false);
    }
  }

  const effectiveAiBlocked =
    authUser && activeCohort ? Boolean(activeCohort.aiHelpBlocked) : localAiLock;

  async function handleToggleAiLock() {
    const nextBlocked = !effectiveAiBlocked;
    setSyncError(null);
    if (authUser && activeCohort) {
      setTogglingAiLock(true);
      try {
        await setCohortAiHelpBlocked(activeCohort.classCode, nextBlocked);
        setCohorts((prev) =>
          prev.map((c) =>
            c.classCode === activeCohort.classCode ? { ...c, aiHelpBlocked: nextBlocked } : c
          )
        );
        setImportNotice(
          nextBlocked
            ? `Toutes les aides IA (IA Master, Andromeda, Analyse URL) sont bloquées pour la cohorte ${activeCohort.classCode}.`
            : `Les aides IA sont de nouveau autorisées pour la cohorte ${activeCohort.classCode}.`
        );
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Impossible de mettre à jour le verrouillage IA.'
        );
      } finally {
        setTogglingAiLock(false);
      }
    } else {
      setLocalAiLock(nextBlocked);
      setLocalAiLockState(nextBlocked);
      setImportNotice(
        nextBlocked
          ? 'Toutes les aides IA sont bloquées sur cette session navigateur (mode examen).'
          : 'Les aides IA sont de nouveau autorisées sur cette session.'
      );
    }
    setTimeout(() => setImportNotice(null), 5000);
  }

  async function handleImportJsonFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    let importedCount = 0;
    const errors: string[] = [];
    const parsedRows: TrainerSubmission[] = [];

    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        const res = parseJsonFileToSubmission(
          text,
          activeCohortCode,
          authUser?.uid || 'local_trainer'
        );
        if (res.ok) {
          parsedRows.push(res.submission);
          importedCount++;
        } else {
          errors.push(`${file.name} : ${res.error}`);
        }
      } catch {
        errors.push(`${file.name} : lecture impossible`);
      }
    }

    if (parsedRows.length > 0) {
      setLocalSubmissions((prev) => {
        const map = new Map(prev.map((p) => [`${p.classCode}::${p.id}`, p]));
        for (const r of parsedRows) {
          map.set(`${r.classCode}::${r.id}`, r);
        }
        return Array.from(map.values());
      });
      setSelectedSubId(parsedRows[0].id);

      if (authUser && activeCohort) {
        let cloudSaved = 0;
        for (const row of parsedRows) {
          try {
            await saveImportedSubmissionToCohort(authUser, activeCohort.classCode, row);
            cloudSaved++;
          } catch {
            // keep in local state if offline or rule mismatch
          }
        }
        setImportNotice(
          `${importedCount} copie(s) importée(s)${cloudSaved > 0 ? ` et synchronisée(s) dans ${activeCohort.classCode}` : ''}.`
        );
      } else {
        setImportNotice(`${importedCount} copie(s) .json chargée(s) pour inspection.`);
      }
    }

    if (errors.length > 0) {
      setSyncError(errors.join(' | '));
    }
    setTimeout(() => setImportNotice(null), 5000);
  }

  async function handleSaveReviewStatus(nextStatus: TrainerReviewStatus) {
    if (!selectedSubmission) return;
    const parsedGrade =
      gradeDraft.trim() === ''
        ? null
        : Math.max(0, Math.min(100, Math.round(Number(gradeDraft))));

    const reviewPayload = {
      status: nextStatus,
      trainerGrade: Number.isNaN(parsedGrade as number) ? null : parsedGrade,
      comment: commentDraft.trim(),
      reviewerName: authUser?.displayName || authUser?.email || 'Formateur',
      reviewedAt: new Date().toISOString(),
    };

    setSavingReview(true);
    setReviewFeedback(null);
    try {
      if (authUser && activeCohort && selectedSubmission.classCode === activeCohort.classCode) {
        await saveSubmissionReview(activeCohort.classCode, selectedSubmission.id, reviewPayload);
      }
      setLocalSubmissions((prev) =>
        prev.map((s) =>
          s.id === selectedSubmission.id && s.classCode === selectedSubmission.classCode
            ? { ...s, trainerReview: reviewPayload }
            : s
        )
      );
      setCloudSubmissions((prev) =>
        prev.map((s) =>
          s.id === selectedSubmission.id && s.classCode === selectedSubmission.classCode
            ? { ...s, trainerReview: reviewPayload }
            : s
        )
      );
      setReviewFeedback(
        nextStatus === 'validated'
          ? 'Rendu validé et enregistré.'
          : nextStatus === 'needs_revision'
            ? 'Demande de révision enregistrée.'
            : 'Statut remis en attente.'
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingReview(false);
    }
  }

  const isAuthorized = Boolean(authUser) || localAccessUnlocked;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Espace Formateur"
    >
      <div className="w-full max-w-[1320px] min-h-[82vh] max-h-[94vh] bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden flex flex-col shadow-2xl">
        {/* Top Modal Header */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#162032] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1877F2] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#1877F2] dark:text-blue-400">
                <span>Espace Formateur · AdLab</span>
                {authUser && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#059669] dark:text-emerald-400">Sync Cloud Active</span>
                  </>
                )}
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Suivi de promotion, inspection des campagnes & validation des rendus
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {authUser && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                <span className="text-slate-700 dark:text-slate-200 font-medium truncate max-w-[180px]">
                  {authUser.displayName || authUser.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOutFirebase()}
                  title="Déconnecter le compte Google"
                  className="text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              <X className="w-4 h-4" />
              <span>Fermer</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <TrainerErrorBoundary onReset={() => setSyncError(null)}>
          {!authReady ? (
            <div className="flex-1 flex items-center justify-center p-12 text-xs text-slate-500 dark:text-slate-400 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#1877F2]" />
              <span>Vérification de la session formateur...</span>
            </div>
          ) : !isAuthorized ? (
            /* Auth / Access Gate */
            <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
              <div className="w-full max-w-xl grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-6 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-4">
                  <div className="w-10 h-10 rounded-lg bg-[#1877F2]/15 text-[#1877F2] dark:text-blue-400 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Connexion Cloud Formateur (Google)
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      Créez vos codes de session en ligne, recevez les rendus de vos apprenants en temps réel et archivez vos corrections.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void handleGoogleLogin()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] disabled:opacity-60 rounded-lg transition-colors"
                  >
                    {authLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Users className="w-4 h-4" />
                    )}
                    <span>Se connecter avec Google</span>
                  </button>
                </div>

                <form
                  onSubmit={handleUnlockLocalCode}
                  className="p-6 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl space-y-4"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#162032] text-slate-700 dark:text-slate-300 flex items-center justify-center">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Mode Correction .JSON (Code Formateur)
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      Importez en lot les sauvegardes <span className="font-mono-num">.json</span> remises par les étudiants, inspectez et exportez vos notes CSV hors-ligne.
                    </p>
                  </div>
                  <input
                    type="password"
                    placeholder="Code formateur (ex: ADLAB-FORMATEUR)"
                    value={accessCodeInput}
                    onChange={(e) => setAccessCodeInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-num bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 dark:bg-[#059669] hover:bg-slate-800 dark:hover:bg-[#047857] rounded-lg transition-colors"
                  >
                    Accéder au tableau de bord
                  </button>
                </form>

                {authError && (
                  <div className="md:col-span-2 p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900/60 text-xs text-[#DC2626] dark:text-red-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Authorized Trainer Workspace */
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Top Cohort Management & Batch Import Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                <div className="flex flex-wrap items-center gap-2.5">
                  {authUser ? (
                    <>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Cohorte Cloud :
                      </label>
                      {cohorts.length > 0 ? (
                        <select
                          value={activeCohortCode}
                          onChange={(e) => setActiveCohortCode(e.target.value)}
                          className="px-3 py-1.5 text-xs font-mono-num font-semibold bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100"
                        >
                          {cohorts.map((c) => (
                            <option key={c.classCode} value={c.classCode}>
                              {c.classCode} — {c.title}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {loadingCloud ? 'Chargement...' : 'Aucune cohorte créée'}
                        </span>
                      )}

                      {activeCohort && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeCohort.classCode);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 2000);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#1877F2] dark:text-blue-400 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <ClipboardCopy className="w-3 h-3" />
                          <span>{copiedCode ? 'Code copié ✓' : `Copier ${activeCohort.classCode}`}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowCreateCohort((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-md whitespace-nowrap"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>{cohorts.length === 0 ? 'Créer ma 1ère cohorte' : 'Nouvelle cohorte'}</span>
                      </button>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">
                        Mode local .json actif
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleGoogleLogin()}
                        className="text-[#1877F2] dark:text-blue-400 font-semibold hover:underline"
                      >
                        Activer la Sync Cloud Google
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={togglingAiLock}
                    onClick={() => void handleToggleAiLock()}
                    title={
                      authUser && activeCohort
                        ? `Bloquer ou autoriser toutes les aides IA pour les apprenants de ${activeCohort.classCode}`
                        : 'Bloquer ou autoriser toutes les aides IA sur cet appareil'
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                      effectiveAiBlocked
                        ? 'bg-[#FEF2F2] dark:bg-red-950/50 text-[#DC2626] dark:text-red-300 border-[#FECACA] dark:border-red-800/70 hover:bg-red-100 dark:hover:bg-red-950/70'
                        : 'bg-white dark:bg-[#0B1120] text-slate-700 dark:text-slate-200 border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {togglingAiLock ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : effectiveAiBlocked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {effectiveAiBlocked ? 'Aides IA bloquées (Débloquer)' : 'Bloquer toutes aides IA'}
                    </span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".json,application/json"
                    onChange={(e) => {
                      void handleImportJsonFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Importer des copies (.json)</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredSubmissions.length === 0}
                    onClick={() =>
                      exportCohortSubmissionsCsv(filteredSubmissions, activeCohortCode || 'PROMO')
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] disabled:opacity-50 rounded-md whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Exporter CSV ({filteredSubmissions.length})</span>
                  </button>
                </div>
              </div>

              {/* Create Cohort Form */}
              {showCreateCohort && authUser && (
                <form
                  onSubmit={(e) => void handleCreateCohortSubmit(e)}
                  className="p-4 bg-white dark:bg-[#0B1120] border border-[#1877F2]/40 rounded-lg space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Créer / Mettre à jour une cohorte étudiante
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowCreateCohort(false)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Annuler
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Code Session *
                      </label>
                      <input
                        type="text"
                        required
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                        placeholder="MKT-2026-G1"
                        className="w-full px-2.5 py-1.5 font-mono-num uppercase bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Intitulé de la promotion *
                      </label>
                      <input
                        type="text"
                        required
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Filière
                      </label>
                      <select
                        value={newProgram}
                        onChange={(e) =>
                          setNewProgram(
                            e.target.value as 'Marketing Digital' | 'Business Digital' | 'Mixte'
                          )
                        }
                        className="w-full px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                      >
                        <option value="Mixte">Mixte</option>
                        <option value="Marketing Digital">Marketing Digital</option>
                        <option value="Business Digital">Business Digital</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Devise & Scénario
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={newCohortCurrency}
                          onChange={(e) => setNewCohortCurrency(e.target.value as CurrencyCode)}
                          className="w-20 px-2 py-1.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                        >
                          <option value="EUR">EUR</option>
                          <option value="XOF">XOF</option>
                          <option value="USD">USD</option>
                        </select>
                        <select
                          value={newExpectedScenario}
                          onChange={(e) =>
                            setNewExpectedScenario(e.target.value as ScenarioId | 'libre')
                          }
                          className="flex-1 px-2 py-1.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                        >
                          <option value="libre">Libre</option>
                          <option value="ecommerce">E-commerce</option>
                          <option value="restaurant">Local</option>
                          <option value="b2b">B2B</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newCohortBlockAi}
                        onChange={(e) => setNewCohortBlockAi(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-600 text-[#DC2626] focus:ring-[#DC2626]"
                      />
                      <span>Bloquer toutes les aides IA pour les apprenants (Mode Examen)</span>
                    </label>
                    <button
                      type="submit"
                      disabled={cohortSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] disabled:opacity-50 rounded-md"
                    >
                      {cohortSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Enregistrer la cohorte</span>
                    </button>
                  </div>
                </form>
              )}

              {importNotice && (
                <div className="p-3 rounded-lg bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800/60 text-xs text-[#065F46] dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{importNotice}</span>
                </div>
              )}

              {syncError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900/60 text-xs text-[#DC2626] dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="break-all">{syncError}</span>
                </div>
              )}

              {/* Cohort 4-KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Copies reçues</div>
                  <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                    {cohortKpis.total}
                  </div>
                </div>
                <div className="p-3.5 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Moyenne promo</div>
                  <div className="text-xl font-bold font-mono-num text-[#1877F2] dark:text-blue-400 mt-1">
                    {cohortKpis.avgScore} / 100
                  </div>
                </div>
                <div className="p-3.5 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Taux de validation</div>
                  <div className="text-xl font-bold font-mono-num text-[#059669] dark:text-emerald-400 mt-1">
                    {cohortKpis.validatedPct}%
                  </div>
                </div>
                <div className="p-3.5 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">ROAS médian</div>
                  <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                    {cohortKpis.medianRoas.toFixed(2)}x
                  </div>
                </div>
              </div>

              {/* Filters Row */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Rechercher un apprenant, matricule, entreprise..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <select
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">Toutes les filières</option>
                  <option value="Marketing Digital">Marketing Digital</option>
                  <option value="Business Digital">Business Digital</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TrainerReviewStatus)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">Tous les statuts</option>
                  <option value="pending">En attente</option>
                  <option value="needs_revision">À revoir</option>
                  <option value="validated">Validé</option>
                </select>
              </div>

              {/* Split View: Cohort Table (left 7 cols) + Detailed Copy Inspector (right 5 cols) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Left Table */}
                <section className="xl:col-span-7 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
                  {filteredSubmissions.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {authUser && !activeCohort
                          ? 'Créez une cohorte ci-dessus et partagez son code session avec vos apprenants pour recevoir leurs rendus en temps réel.'
                          : 'Aucune copie trouvée. Attendez les soumissions Cloud des étudiants ou importez des fichiers .json.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1877F2] dark:text-blue-400 bg-[#EFF6FF] dark:bg-blue-950/40 rounded-md"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Importer un ou plusieurs .json</span>
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-3 font-semibold">Apprenant</th>
                            <th className="py-2.5 px-3 font-semibold">Scénario / Marque</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Note /100</th>
                            <th className="py-2.5 px-3 font-semibold text-right">ROAS · Dép.</th>
                            <th className="py-2.5 px-3 font-semibold">Statut</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                          {filteredSubmissions.map((sub) => {
                            const isSelected = selectedSubmission?.id === sub.id && selectedSubmission?.classCode === sub.classCode;
                            const effectiveGrade = sub.trainerReview.trainerGrade ?? sub.score.total;
                            const statusText =
                              sub.trainerReview.status === 'validated'
                                ? 'Validé'
                                : sub.trainerReview.status === 'needs_revision'
                                  ? 'À revoir'
                                  : 'En attente';
                            const statusCls =
                              sub.trainerReview.status === 'validated'
                                ? 'text-[#059669] dark:text-emerald-400'
                                : sub.trainerReview.status === 'needs_revision'
                                  ? 'text-[#D97706] dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400';

                            return (
                              <tr
                                key={`${sub.classCode}-${sub.id}`}
                                onClick={() => setSelectedSubId(sub.id)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-[#EFF6FF]/70 dark:bg-blue-950/35'
                                    : 'hover:bg-slate-50 dark:hover:bg-[#162032]'
                                }`}
                              >
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                                    {sub.student.fullName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {sub.student.program} ·{' '}
                                    <span className="font-mono-num">{sub.classCode}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="text-slate-800 dark:text-slate-200 font-medium truncate max-w-[160px]">
                                    {sub.scenarioSummary.brandCompanyName ||
                                      sub.scenarioSummary.scenarioName}
                                  </div>
                                  <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                    J{sub.scenarioSummary.currentDay} ·{' '}
                                    {sub.source === 'cloud' ? 'Cloud' : '.json'}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right font-mono-num">
                                  <span className="font-bold text-slate-900 dark:text-slate-100">
                                    {effectiveGrade}
                                  </span>
                                  <span className="text-slate-400">/100</span>
                                  {sub.trainerReview.trainerGrade != null && (
                                    <div className="text-[10px] text-slate-400">
                                      Auto : {sub.score.total}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-right font-mono-num">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                                    {sub.metaSnapshot.roas.toFixed(2)}x
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {formatMoney(sub.metaSnapshot.totalSpendEur, sub.currency, {
                                      compactZeroDecimals: true,
                                    })}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className={`font-semibold text-[11px] ${statusCls}`}>
                                    {statusText}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedSubId(sub.id);
                                    }}
                                    className="inline-flex items-center gap-1 text-[#1877F2] dark:text-blue-400 font-medium hover:underline"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Inspecter</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Right Detailed Copy Inspector */}
                <section className="xl:col-span-5 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
                  {!selectedSubmission ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      Sélectionnez une copie apprenant à gauche pour inspecter les campagnes, ensembles, créatives, UTM, GA4/GSC et noter le rendu.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                      {/* Copy Header */}
                      <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {selectedSubmission.student.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {selectedSubmission.student.studentIdOrEmail} ·{' '}
                              {selectedSubmission.student.program} ·{' '}
                              <span className="font-mono-num">{selectedSubmission.classCode}</span>
                            </div>
                          </div>
                          <div className="text-right font-mono-num">
                            <div className="text-lg font-bold text-[#1877F2] dark:text-blue-400">
                              {selectedSubmission.trainerReview.trainerGrade ??
                                selectedSubmission.score.total}
                              /100
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              Devise : {selectedSubmission.currency}
                            </div>
                          </div>
                        </div>

                        {/* Sub-tabs */}
                        <div className="flex items-center gap-4 pt-2 border-t border-slate-200 dark:border-[#1E293B] text-xs">
                          {(
                            [
                              ['score', 'Score & Tracking'],
                              ['meta', `Meta Ads (${selectedSubmission.metaSnapshot.adsCount})`],
                              ['analytics', 'GA4, GSC & Journal'],
                            ] as const
                          ).map(([id, label]) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setInspectorTab(id)}
                              className={`pb-1.5 font-medium border-b-2 transition-colors ${
                                inspectorTab === id
                                  ? 'border-[#1877F2] text-[#1877F2] dark:text-blue-400 font-semibold'
                                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Inspector Body */}
                      <div className="p-4 max-h-[340px] overflow-y-auto space-y-3 text-xs">
                        {inspectorTab === 'score' && (
                          <>
                            <div className="grid grid-cols-3 gap-2 font-mono-num">
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  Pixel Meta
                                </div>
                                <div
                                  className={`font-semibold ${
                                    selectedSubmission.trackingSnapshot.pixelConnected
                                      ? 'text-[#059669] dark:text-emerald-400'
                                      : 'text-[#DC2626] dark:text-red-400'
                                  }`}
                                >
                                  {selectedSubmission.trackingSnapshot.pixelConnected
                                    ? 'Connecté'
                                    : 'Absent'}
                                </div>
                              </div>
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  GA4
                                </div>
                                <div
                                  className={`font-semibold ${
                                    selectedSubmission.trackingSnapshot.ga4Connected
                                      ? 'text-[#059669] dark:text-emerald-400'
                                      : 'text-[#DC2626] dark:text-red-400'
                                  }`}
                                >
                                  {selectedSubmission.trackingSnapshot.ga4Connected
                                    ? 'Connecté'
                                    : 'Absent'}
                                </div>
                              </div>
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  Test évts
                                </div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {selectedSubmission.trackingSnapshot.trackingTested ? 'Validé' : 'Non'} (
                                  {selectedSubmission.trackingSnapshot.eventsCount})
                                </div>
                              </div>
                            </div>

                            {selectedSubmission.score.details.map((d) => (
                              <div key={d.label} className="space-y-1">
                                <div className="flex justify-between">
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    {d.label}
                                  </span>
                                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                    {d.earned}/{d.max}
                                  </span>
                                </div>
                                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    style={{ width: `${(d.earned / d.max) * 100}%` }}
                                    className="h-full bg-[#059669]"
                                  />
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {d.feedback}
                                </div>
                              </div>
                            ))}
                          </>
                        )}

                        {inspectorTab === 'meta' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-3 gap-2 font-mono-num">
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  Dépensé
                                </div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {formatMoney(
                                    selectedSubmission.metaSnapshot.totalSpendEur,
                                    selectedSubmission.currency
                                  )}
                                </div>
                              </div>
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  Revenu
                                </div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {formatMoney(
                                    selectedSubmission.metaSnapshot.totalRevenueEur,
                                    selectedSubmission.currency
                                  )}
                                </div>
                              </div>
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  Conv. / ROAS
                                </div>
                                <div className="font-semibold text-[#059669] dark:text-emerald-400">
                                  {selectedSubmission.metaSnapshot.totalConversions} ·{' '}
                                  {selectedSubmission.metaSnapshot.roas.toFixed(2)}x
                                </div>
                              </div>
                            </div>

                            {selectedSubmission.metaSnapshot.adSets.map((set) => (
                              <div
                                key={set.id}
                                className="p-2.5 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1">
                                    <Layers className="w-3 h-3 text-[#1877F2]" />
                                    {set.name}
                                  </span>
                                  <span className="font-mono-num text-[11px] text-slate-600 dark:text-slate-300">
                                    {formatMoney(set.dailyBudgetEur, selectedSubmission.currency, {
                                      compactZeroDecimals: true,
                                    })}
                                    /j · {set.learningStatus}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                  {set.placement} · Rép. {set.frequency.toFixed(2)} · {set.conversions} conv.
                                  {set.learningResetPenaltyDays > 0 &&
                                    ` · Reset apprentissage (${set.learningResetPenaltyDays}j)`}
                                </div>
                              </div>
                            ))}

                            {selectedSubmission.metaSnapshot.ads.map((ad) => (
                              <div
                                key={ad.id}
                                className="p-2.5 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {ad.name}
                                  </span>
                                  <span className="text-[11px] font-mono-num">
                                    {ad.hasValidUtm ? (
                                      <span className="text-[#059669] dark:text-emerald-400">UTM OK</span>
                                    ) : (
                                      <span className="text-[#DC2626] dark:text-red-400">UTM manquant</span>
                                    )}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                  <strong>{ad.creativeAngle}</strong> · {ad.headline}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                  {ad.primaryText}
                                </div>
                                <div className="flex items-center justify-between text-[11px] font-mono-num pt-1 text-slate-500 dark:text-slate-400">
                                  <span className="inline-flex items-center gap-1">
                                    <Sparkles className="w-3 h-3 text-[#059669]" />
                                    Andromeda :{' '}
                                    {ad.andromedaScore != null ? `${ad.andromedaScore}/100` : 'Non analysée'}
                                  </span>
                                  <span>
                                    {ad.clicks} clics · {ad.conversions} conv.
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {inspectorTab === 'analytics' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2 font-mono-num">
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  GA4 Paid Social / Unassigned
                                </div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {selectedSubmission.ga4GscSnapshot.paidSocialSessions} /{' '}
                                  <span
                                    className={
                                      selectedSubmission.ga4GscSnapshot.unassignedSessions > 0
                                        ? 'text-[#DC2626] dark:text-red-400'
                                        : 'text-[#059669] dark:text-emerald-400'
                                    }
                                  >
                                    {selectedSubmission.ga4GscSnapshot.unassignedSessions}
                                  </span>
                                </div>
                              </div>
                              <div className="p-2 bg-[#F8FAFC] dark:bg-[#162032] rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                                <div className="text-[10px] font-sans text-slate-500 dark:text-slate-400">
                                  GSC Indexation & Clics
                                </div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {selectedSubmission.ga4GscSnapshot.indexedPages}/
                                  {selectedSubmission.ga4GscSnapshot.totalGscPages} ·{' '}
                                  {selectedSubmission.ga4GscSnapshot.gscClicks90d} clics
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div className="font-semibold text-slate-800 dark:text-slate-200">
                                Dernières décisions apprenant
                              </div>
                              {selectedSubmission.ga4GscSnapshot.decisionLogs.map((log) => (
                                <div
                                  key={log.id}
                                  className="p-2 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[11px]"
                                >
                                  <span className="font-mono-num text-slate-500 dark:text-slate-400">
                                    J{log.day} · {log.category} :
                                  </span>{' '}
                                  <span className="text-slate-700 dark:text-slate-200">{log.summary}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Trainer Review & Validation Form */}
                      <div className="p-4 bg-[#F8FAFC] dark:bg-[#162032] space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <MessageSquareText className="w-4 h-4 text-[#1877F2]" />
                            <span>Évaluation & Validation Formateur</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] text-slate-500 dark:text-slate-400">
                              Note /100 :
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              placeholder={String(selectedSubmission.score.total)}
                              value={gradeDraft}
                              onChange={(e) => setGradeDraft(e.target.value)}
                              className="w-16 px-2 py-1 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          placeholder="Commentaire pédagogique (ex: Bonne diversité Andromeda, corrigez les UTM de la pub 2...)"
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg text-slate-900 dark:text-slate-100"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={savingReview}
                              onClick={() => void handleSaveReviewStatus('validated')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#059669] hover:bg-[#047857] disabled:opacity-50 rounded-md"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Valider le rendu</span>
                            </button>
                            <button
                              type="button"
                              disabled={savingReview}
                              onClick={() => void handleSaveReviewStatus('needs_revision')}
                              className="px-3 py-1.5 text-xs font-medium text-[#D97706] dark:text-amber-300 bg-[#FFFBEB] dark:bg-amber-950/40 border border-[#FDE68A] dark:border-amber-800/50 hover:bg-amber-100 dark:hover:bg-amber-950/60 disabled:opacity-50 rounded-md"
                            >
                              Demander révision
                            </button>
                            <button
                              type="button"
                              disabled={savingReview}
                              onClick={() => void handleSaveReviewStatus('pending')}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md"
                            >
                              En attente
                            </button>
                          </div>
                          {reviewFeedback && (
                            <span className="text-[11px] font-medium text-[#059669] dark:text-emerald-400">
                              {reviewFeedback}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </TrainerErrorBoundary>
      </div>
    </div>
  );
}
