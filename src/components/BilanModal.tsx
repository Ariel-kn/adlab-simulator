import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  Loader2,
  MessageSquareText,
  Printer,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { computePedagogicalScore } from '../engine/simulationEngine';
import { formatMoney } from '../lib/currency';
import { signInWithGoogle, subscribeToAuth } from '../lib/firebase';
import {
  ensureUserProfile,
  fetchLearnerCloudReview,
  normalizeClassCode,
  submitLearnerBilanToCloud,
} from '../lib/trainerService';
import { SimulatorState, StudentIdentity } from '../types/simulator';
import { TrainerReview } from '../types/trainer';

interface BilanModalProps {
  state: SimulatorState;
  onUpdateStudent: (student: StudentIdentity) => void;
  onDownloadJson: () => void;
  onClose: () => void;
}

export function BilanModal({
  state,
  onUpdateStudent,
  onDownloadJson,
  onClose,
}: BilanModalProps) {
  const [studentDraft, setStudentDraft] = useState<StudentIdentity>(state.student);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [webhookResult, setWebhookResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isCloudSubmitting, setIsCloudSubmitting] = useState(false);
  const [cloudResult, setCloudResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [cloudReview, setCloudReview] = useState<TrainerReview | null>(null);

  const currency = state.currency || 'EUR';
  const score = computePedagogicalScore(state);
  const totalSpend = state.ads.reduce((a, ad) => a + ad.spend, 0);
  const totalRevenue = state.ads.reduce((a, ad) => a + ad.revenue, 0);
  const totalConversions = state.ads.reduce((a, ad) => a + ad.conversions, 0);
  const roas = totalSpend > 0 ? totalRevenue / totalSpend : 0;

  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setAuthUser(user);
      if (user && studentDraft.classCode) {
        void fetchLearnerCloudReview(user, studentDraft.classCode).then((rev) => {
          if (rev) setCloudReview(rev);
        });
      }
    });
    return () => unsub();
  }, [studentDraft.classCode]);

  function handleSaveStudent() {
    onUpdateStudent({
      ...studentDraft,
      identifiedAt: studentDraft.identifiedAt || new Date().toISOString(),
    });
  }

  async function handleCloudSubmit() {
    setCloudResult(null);
    setIsCloudSubmitting(true);
    try {
      const updatedStudent: StudentIdentity = {
        ...studentDraft,
        classCode: normalizeClassCode(studentDraft.classCode || 'SESSION-1'),
        identifiedAt: studentDraft.identifiedAt || new Date().toISOString(),
      };
      onUpdateStudent(updatedStudent);

      let user = authUser;
      if (!user) {
        user = await signInWithGoogle();
        await ensureUserProfile(user);
      }

      const nextState: SimulatorState = {
        ...state,
        student: updatedStudent,
      };
      const res = await submitLearnerBilanToCloud(user, nextState);
      if (res.review) {
        setCloudReview(res.review);
      }
      if (!res.ok) {
        setCloudResult({ ok: false, msg: res.error || 'Échec de l’envoi vers le Cloud.' });
      } else {
        setCloudResult({
          ok: true,
          msg: `Copie synchronisée en temps réel dans la cohorte ${updatedStudent.classCode}.`,
        });
      }
    } catch (err) {
      setCloudResult({
        ok: false,
        msg:
          err instanceof Error
            ? err.message
            : 'Connexion ou envoi Cloud impossible. Utilisez l’export .json.',
      });
    } finally {
      setIsCloudSubmitting(false);
    }
  }

  async function handleSendWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!webhookUrl.trim()) return;
    handleSaveStudent();
    setIsSending(true);
    setWebhookResult(null);
    try {
      const payload = {
        submittedAt: new Date().toISOString(),
        sessionGroup: studentDraft.classCode,
        student: {
          ...studentDraft,
          identifiedAt: studentDraft.identifiedAt || new Date().toISOString(),
        },
        scenario: {
          id: state.scenarioId,
          name: state.scenarioName,
          currentDay: state.currentDay,
          analyzedBrand: state.brandProfile.analysis?.companyName || null,
        },
        score,
        metrics: {
          pixelConnected: state.pixelConnected,
          ga4Connected: state.ga4Connected,
          campaignsCount: state.campaigns.length,
          adsCount: state.ads.length,
          totalSpendEur: Number(totalSpend.toFixed(2)),
          totalRevenueEur: Number(totalRevenue.toFixed(2)),
          totalConversions,
          roas: Number(roas.toFixed(2)),
          indexedPages: state.gscPages.filter((p) => p.indexStatus === 'Indexed').length,
        },
        decisionLogs: state.decisionLogs.slice(0, 25),
      };

      const res = await fetch('/api/bilan/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWebhookResult({ ok: false, msg: data.error || 'Échec de l’envoi au webhook.' });
      } else {
        setWebhookResult({
          ok: true,
          msg: `Bilan transmis avec succès (HTTP ${data.status}).`,
        });
      }
    } catch {
      setWebhookResult({ ok: false, msg: 'Erreur réseau lors de la transmission du bilan.' });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Soumettre mon bilan pédagogique"
    >
      <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto print:max-h-none print:border-0 print:bg-white print:text-slate-900">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between no-print">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Bilan Pédagogique & Soumission Étudiant
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {studentDraft.fullName || 'Apprenant'} · Session {studentDraft.classCode || '—'} · Scénario {state.scenarioName} · Jour {state.currentDay}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 print:p-2">
          {/* Print-only Header Banner */}
          <div className="hidden print:block pb-3 border-b border-slate-300">
            <h1 className="text-xl font-bold text-slate-900">
              Rapport Pédagogique — AdLab & Analytics Simulator
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Scénario : {state.scenarioName} · Jour {state.currentDay} · Édité le{' '}
              {new Date().toLocaleDateString('fr-FR')}
            </p>
          </div>

          {/* Student Identification Form & Traceability */}
          <section className="p-4 bg-[#F8FAFC] dark:bg-[#162032] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-3 print:bg-slate-50 print:border-slate-300">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100 print:text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#1877F2] dark:text-blue-400" />
                <span>Identification & Traçabilité de l’apprenant</span>
              </h3>
              <button
                type="button"
                onClick={handleSaveStudent}
                className="text-xs font-medium text-[#1877F2] dark:text-blue-400 hover:underline no-print"
              >
                Mettre à jour
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Prénom & Nom
                </label>
                <input
                  type="text"
                  placeholder="Prénom & Nom"
                  value={studentDraft.fullName}
                  onChange={(e) => setStudentDraft((p) => ({ ...p, fullName: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg print:bg-white print:text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Email ou Matricule
                </label>
                <input
                  type="text"
                  placeholder="Email ou Matricule étudiant"
                  value={studentDraft.studentIdOrEmail}
                  onChange={(e) =>
                    setStudentDraft((p) => ({ ...p, studentIdOrEmail: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg print:bg-white print:text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Filière
                </label>
                <select
                  value={
                    studentDraft.program === 'Business Digital'
                      ? 'Business Digital'
                      : 'Marketing Digital'
                  }
                  onChange={(e) => setStudentDraft((p) => ({ ...p, program: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg print:bg-white print:text-slate-900"
                >
                  <option value="Marketing Digital">Marketing Digital</option>
                  <option value="Business Digital">Business Digital</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Code Session / Groupe
                </label>
                <input
                  type="text"
                  placeholder="Code Session (ex: MKT-2026)"
                  value={studentDraft.classCode}
                  onChange={(e) =>
                    setStudentDraft((p) => ({ ...p, classCode: e.target.value.toUpperCase() }))
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num uppercase bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg print:bg-white print:text-slate-900"
                />
              </div>
            </div>
            {studentDraft.identifiedAt && (
              <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                Session enregistrée le {new Date(studentDraft.identifiedAt).toLocaleString('fr-FR')}
              </div>
            )}
          </section>

          {/* Score /100 Summary */}
          <section className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-5 space-y-4 print:border-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-[#1E293B]">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Note pédagogique calculée</div>
                <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100 print:text-slate-900 mt-0.5">
                  {score.total} / 100
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4 text-right font-mono-num text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Dépense Meta</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {formatMoney(totalSpend, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Conversions</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {totalConversions}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">ROAS</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {roas.toFixed(2)}x
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {score.details.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 print:text-slate-800">
                      {item.label}
                    </span>
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                      {item.earned} / {item.max} pts
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${(item.earned / item.max) * 100}%` }}
                      className="h-full bg-[#059669]"
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.feedback}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Analyzed Real Brand Summary (if any) */}
          {state.brandProfile.analysis && (
            <section className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-4 bg-[#F8FAFC] dark:bg-[#162032] space-y-2 print:bg-slate-50 print:border-slate-300">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                  Entreprise réelle associée : {state.brandProfile.analysis.companyName}
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {state.brandProfile.analysis.sector} · Panier cible{' '}
                  {formatMoney(state.brandProfile.analysis.suggestedAovEur, currency, {
                    compactZeroDecimals: true,
                  })}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 print:text-slate-700">
                {state.brandProfile.analysis.positioning}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] font-mono-num">
                <div className="p-2 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded print:bg-white">
                  <div className="text-slate-500 dark:text-slate-400 font-sans">CPM réel estimé</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {state.brandProfile.analysis.benchmarks?.targetCpmEur
                      ? formatMoney(state.brandProfile.analysis.benchmarks.targetCpmEur, currency)
                      : state.brandProfile.analysis.realWorldProjection.cpmRangeEur}
                  </div>
                </div>
                <div className="p-2 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded print:bg-white">
                  <div className="text-slate-500 dark:text-slate-400 font-sans">CTR réel estimé</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {state.brandProfile.analysis.realWorldProjection.ctrRangePercent}%
                  </div>
                </div>
                <div className="p-2 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded print:bg-white">
                  <div className="text-slate-500 dark:text-slate-400 font-sans">ROAS estimé</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {state.brandProfile.analysis.realWorldProjection.roasRange}x
                  </div>
                </div>
                <div className="p-2 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded print:bg-white">
                  <div className="text-slate-500 dark:text-slate-400 font-sans">Conv. estimées</div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {state.brandProfile.analysis.realWorldProjection.estimatedConversions}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Decision Log Highlights for Print/PDF */}
          {state.decisionLogs.length > 0 && (
            <section className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-4 space-y-2 print:border-slate-300">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                Journal des décisions stratégiques ({Math.min(8, state.decisionLogs.length)} dernières actions)
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-[#1E293B] text-xs">
                {state.decisionLogs.slice(0, 8).map((log) => (
                  <div key={log.id} className="py-1.5 flex items-baseline gap-2.5">
                    <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      Jour {log.day} · {log.category}
                    </span>
                    <span className="text-slate-700 dark:text-slate-300 print:text-slate-800">
                      {log.summary}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Trainer Cloud Review Display (if reviewed) */}
          {cloudReview && (cloudReview.status !== 'pending' || cloudReview.comment) && (
            <section
              className={`border rounded-lg p-4 space-y-2 text-xs ${
                cloudReview.status === 'validated'
                  ? 'bg-[#ECFDF5] dark:bg-emerald-950/35 border-[#A7F3D0] dark:border-emerald-800/60'
                  : 'bg-[#FFFBEB] dark:bg-amber-950/35 border-[#FDE68A] dark:border-amber-800/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <MessageSquareText className="w-4 h-4 text-[#1877F2]" />
                  <span>
                    Retour du formateur (
                    {cloudReview.status === 'validated'
                      ? 'Rendu validé'
                      : cloudReview.status === 'needs_revision'
                        ? 'Révision demandée'
                        : 'En cours'}
                    )
                  </span>
                </span>
                {cloudReview.trainerGrade != null && (
                  <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    Note finale : {cloudReview.trainerGrade} / 100
                  </span>
                )}
              </div>
              {cloudReview.comment && (
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {cloudReview.comment}
                </p>
              )}
            </section>
          )}

          {/* Export Actions: Cloud Trainer + PDF Print + JSON + Teacher Webhook */}
          <section className="space-y-4 no-print">
            <div className="p-4 border border-[#1877F2]/30 bg-[#EFF6FF]/60 dark:bg-[#1877F2]/10 rounded-lg space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Remise Cloud vers l’Espace Formateur
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Envoie votre copie en temps réel dans la cohorte{' '}
                    <span className="font-mono-num font-semibold">
                      {normalizeClassCode(studentDraft.classCode || 'SESSION-1')}
                    </span>
                    {authUser ? ` (${authUser.email || authUser.displayName})` : ' (connexion Google requise)'}.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isCloudSubmitting}
                  onClick={() => void handleCloudSubmit()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1877F2] hover:bg-[#1565D8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {isCloudSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CloudUpload className="w-4 h-4" />
                  )}
                  <span>
                    {authUser ? 'Publier dans le Cloud Formateur' : 'Se connecter & Publier'}
                  </span>
                </button>
              </div>
              {cloudResult && (
                <div
                  className={`text-xs flex items-start gap-1.5 ${
                    cloudResult.ok
                      ? 'text-[#059669] dark:text-emerald-400'
                      : 'text-[#DC2626] dark:text-red-400'
                  }`}
                >
                  {cloudResult.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>{cloudResult.msg}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  handleSaveStudent();
                  window.print();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-[#059669] hover:bg-slate-800 dark:hover:bg-[#047857] rounded-lg transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimer / Exporter en PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSaveStudent();
                  onDownloadJson();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] border border-transparent dark:border-[#1E293B] hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger sauvegarde (.json)</span>
              </button>
            </div>

            <form
              onSubmit={handleSendWebhook}
              className="p-4 border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-2.5 bg-[#F8FAFC] dark:bg-[#162032]"
            >
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Transmission vers Webhook Enseignant (HTTPS optionnel)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder="https://votre-lms-ou-webhook.fr/api/rendu"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={isSending || !webhookUrl.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1877F2] hover:bg-[#1565D8] disabled:opacity-50 rounded-lg whitespace-nowrap"
                >
                  {isSending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Envoyer le bilan</span>
                </button>
              </div>
              {webhookResult && (
                <div
                  className={`text-xs flex items-center gap-1.5 ${
                    webhookResult.ok
                      ? 'text-[#059669] dark:text-emerald-400'
                      : 'text-[#DC2626] dark:text-red-400'
                  }`}
                >
                  {webhookResult.ok && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{webhookResult.msg}</span>
                </div>
              )}
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
