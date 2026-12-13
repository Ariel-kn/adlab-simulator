import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Lock,
  Search,
  ShieldAlert,
  Sparkles,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { TrainerCohort, TrainerSubmission, MeleeSubmission } from '../types/trainer';

interface TrainerEvaluationReviewModalProps {
  cohort: TrainerCohort | null;
  onUpdateCohort: (patch: Partial<TrainerCohort>) => void;
  submissions: TrainerSubmission[];
  meleeSubmissions: MeleeSubmission[];
  onSaveReview: (subId: string, type: 'standard' | 'melee', grade: number, comment: string, status: 'validated' | 'needs_revision') => void;
  onClose: () => void;
}

export function TrainerEvaluationReviewModal({
  cohort,
  onUpdateCohort,
  submissions,
  meleeSubmissions,
  onSaveReview,
  onClose,
}: TrainerEvaluationReviewModalProps) {
  const [activeTab, setActiveTab] = useState<'melee' | 'bilans' | 'settings'>('melee');
  const [selectedSubmission, setSelectedSubmission] = useState<MeleeSubmission | TrainerSubmission | null>(null);
  const [subType, setSubType] = useState<'melee' | 'standard'>('melee');

  const [editGrade, setEditGrade] = useState<number>(75);
  const [editComment, setEditComment] = useState<string>('');
  const [isGradingAi, setIsGradingAi] = useState(false);

  const isUnlocked = Boolean(cohort?.evaluationUnlocked);

  function handleOpenSubmission(sub: MeleeSubmission | TrainerSubmission, type: 'melee' | 'standard') {
    setSelectedSubmission(sub);
    setSubType(type);
    setEditGrade(
      type === 'melee'
        ? (sub as MeleeSubmission).trainerReview.trainerGrade ?? (sub as MeleeSubmission).aiEvaluation?.score100 ?? 75
        : (sub as TrainerSubmission).trainerReview.trainerGrade ?? (sub as TrainerSubmission).aiGrading?.score100 ?? (sub as TrainerSubmission).score?.total ?? 75
    );
    setEditComment(sub.trainerReview.comment || '');
  }

  async function handleTriggerAiGrading(sub: MeleeSubmission | TrainerSubmission, type: 'melee' | 'standard') {
    setIsGradingAi(true);
    try {
      const endpoint = type === 'melee' ? '/api/evaluation/grade' : '/api/bilan/grade';
      const body = type === 'melee' ? { program: (sub as MeleeSubmission).program, answers: (sub as MeleeSubmission).answers } : { submission: sub };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur IA');

      setEditGrade(data.score100);
      setEditComment(`Correction IA : ${data.officialCorrectionType?.slice(0, 200)}...`);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setIsGradingAi(false);
    }
  }

  function handleSave() {
    if (!selectedSubmission) return;
    onSaveReview(selectedSubmission.id, subType, editGrade, editComment, 'validated');
    setSelectedSubmission(null);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Espace Formateur · Évaluations & Corrections IA
              </h2>
              <p className="text-xs text-slate-500">
                Session : <span className="font-semibold text-slate-700 dark:text-slate-300">{cohort?.classCode || 'Toutes'}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="flex border-b border-slate-100 dark:border-slate-800 px-6 gap-6 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            onClick={() => setActiveTab('melee')}
            className={`py-3.5 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'melee' ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
          >
            <FileText className="w-4 h-4" /> Soumissions Mêlée (30 min) ({meleeSubmissions.length})
          </button>
          <button
            onClick={() => setActiveTab('bilans')}
            className={`py-3.5 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'bilans' ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
          >
            <FileCheck2 className="w-4 h-4" /> Bilans Scénarios Standards ({submissions.length})
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`py-3.5 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'settings' ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
          >
            <Unlock className="w-4 h-4" /> Paramètres & Déblocage Mêlée
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === 'settings' && (
            <div className="space-y-6 max-w-2xl mx-auto py-4">
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 space-y-4">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Lock className="w-5 h-5 text-indigo-500" /> Contrôle d'Accès Évaluation de Mêlée
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Débloquez l'accès à l'épreuve chronométrée de 30 minutes pour l'ensemble des apprenants de la cohorte <strong>{cohort?.classCode}</strong>.
                </p>
                <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-700">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">État actuel de l'épreuve</div>
                    <div className="text-xs text-slate-500">{isUnlocked ? 'Débloquée (accessible aux apprenants)' : 'Verrouillée (en attente)'}</div>
                  </div>
                  <button
                    onClick={() => onUpdateCohort({ evaluationUnlocked: !isUnlocked })}
                    className={`px-6 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all ${isUnlocked ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}`}
                  >
                    {isUnlocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                    {isUnlocked ? 'Verrouiller l’épreuve' : 'Débloquer l’épreuve'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'melee' && (
            <div className="space-y-4">
              {meleeSubmissions.length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  Aucune soumission d'évaluation de mêlée pour l'instant.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {meleeSubmissions.map((sub) => (
                    <div key={sub.id} className="p-4 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-all">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">{sub.student.fullName}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>Filière : {sub.student.program}</span>
                          <span>·</span>
                          <span>Temps : {Math.round(sub.timeSpentSeconds / 60)} min</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                            {sub.trainerReview.trainerGrade ?? sub.aiEvaluation?.score100 ?? 0}
                            <span className="text-xs font-normal text-slate-500"> /100</span>
                          </div>
                          <div className="text-[11px] font-medium text-slate-500">
                            {sub.trainerReview.status === 'validated' ? 'Validé' : 'En attente'}
                          </div>
                        </div>
                        <button
                          onClick={() => handleOpenSubmission(sub, 'melee')}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow transition-all"
                        >
                          Corriger / Noter
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'bilans' && (
            <div className="space-y-4">
              {submissions.length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  Aucun bilan de scénario soumis pour l'instant.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {submissions.map((sub) => (
                    <div key={sub.id} className="p-4 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-all">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">{sub.student.fullName}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>Scénario : {sub.scenarioSummary.scenarioName}</span>
                          <span>·</span>
                          <span>ROAS : {sub.metaSnapshot.roas.toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                            {sub.trainerReview.trainerGrade ?? sub.aiGrading?.score100 ?? sub.score.total}
                            <span className="text-xs font-normal text-slate-500"> /100</span>
                          </div>
                          <div className="text-[11px] font-medium text-slate-500">
                            {sub.trainerReview.status === 'validated' ? 'Validé' : 'En attente'}
                          </div>
                        </div>
                        <button
                          onClick={() => handleOpenSubmission(sub, 'standard')}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow transition-all"
                        >
                          Corriger / Noter
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Grading / Review Detail Sub-Modal */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-60 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Correction de la copie de {(selectedSubmission as any).student.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {subType === 'melee' ? `Évaluation de Mêlée · ${(selectedSubmission as MeleeSubmission).student.program}` : `Bilan Scénario · ${(selectedSubmission as TrainerSubmission).scenarioSummary.scenarioName}`}
                </p>
              </div>
              <button
                onClick={() => setSelectedSubmission(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* Student answers or snapshot */}
              {subType === 'melee' ? (
                <div className="space-y-4">
                  <div className="text-xs font-bold uppercase text-indigo-500 tracking-wider">Réponses de l'apprenant</div>
                  {Object.entries((selectedSubmission as MeleeSubmission).answers).map(([key, val]) => (
                    <div key={key} className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                      <div className="text-xs font-semibold text-slate-500 uppercase mb-1">{key}</div>
                      <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">{val || '(Vide)'}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-2">
                  <div className="text-xs font-bold uppercase text-indigo-500 tracking-wider">Résumé Bilan Scénario</div>
                  <div className="text-sm text-slate-800 dark:text-slate-200">
                    Score brut calculé : <strong>{(selectedSubmission as TrainerSubmission).score.total}/100</strong> · ROAS : {(selectedSubmission as TrainerSubmission).metaSnapshot.roas.toFixed(2)}
                  </div>
                </div>
              )}

              {/* AI Evaluation & Correction Type */}
              <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/60 p-5 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-indigo-900 dark:text-indigo-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600" /> Analyse & Correction Type IA
                  </h4>
                  <button
                    onClick={() => handleTriggerAiGrading(selectedSubmission, subType)}
                    disabled={isGradingAi}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> {isGradingAi ? 'Génération...' : 'Relancer Notation IA'}
                  </button>
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-indigo-100 dark:border-indigo-900 whitespace-pre-wrap leading-relaxed">
                  {subType === 'melee'
                    ? (selectedSubmission as MeleeSubmission).aiEvaluation?.officialCorrectionType || 'Cliquez sur Relancer Notation IA pour générer le corrigé type.'
                    : (selectedSubmission as TrainerSubmission).aiGrading?.officialCorrectionType || 'Cliquez sur Relancer Notation IA pour générer le corrigé type.'}
                </div>
              </div>

              {/* Trainer Override Form */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-4">
                <h4 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600" /> Attribution de la Note Formateur
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Note finale (/100)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={editGrade}
                      onChange={(e) => setEditGrade(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Commentaire pédagogique & Feedback pour l'apprenant
                  </label>
                  <textarea
                    rows={3}
                    value={editComment}
                    onChange={(e) => setEditComment(e.target.value)}
                    placeholder="Écrivez votre commentaire..."
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                onClick={() => setSelectedSubmission(null)}
                className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold rounded-xl"
              >
                Annuler
              </button>
              <button
                onClick={handleSave}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow transition-all flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" /> Valider & Publier à l'Apprenant
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
