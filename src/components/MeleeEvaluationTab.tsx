import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Timer,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { MeleeSubmission, TrainerCohort } from '../types/trainer';
import { StudentIdentity } from '../types/simulator';

interface MeleeEvaluationTabProps {
  student: StudentIdentity;
  cohort: TrainerCohort | null;
  currency: string;
}

const EVALUATION_DURATION_SECONDS = 30 * 60; // 30 minutes

export function MeleeEvaluationTab({ student, cohort, currency }: MeleeEvaluationTabProps) {
  const isBusinessDigital = student.program === 'Business Digital';
  const isUnlocked = Boolean(cohort?.evaluationUnlocked);

  const storageKey = `adlab_melee_${student.classCode}_${student.studentIdOrEmail || student.fullName}`;

  const [testStarted, setTestStarted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(EVALUATION_DURATION_SECONDS);
  const [answers, setAnswers] = useState({
    briefAnalysis: '',
    metaAdsAnalysis: '',
    analyticsAnalysis: '',
    causesAndConsequences: '',
    recommendedActions: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submission, setSubmission] = useState<MeleeSubmission | null>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return null;
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Timer countdown
  useEffect(() => {
    if (!testStarted || !isUnlocked || submission || timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [testStarted, isUnlocked, submission, timeLeft]);

  function handleAutoSubmit() {
    if (submission) return;
    executeSubmission(true);
  }

  async function executeSubmission(isAuto = false) {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    const timeSpent = EVALUATION_DURATION_SECONDS - timeLeft;

    try {
      const res = await fetch('/api/evaluation/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          program: student.program,
          answers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la notation IA');

      const newSubmission: MeleeSubmission = {
        id: `melee_${Date.now()}`,
        ownerUid: student.studentIdOrEmail,
        classCode: student.classCode || 'DEFAULT',
        student,
        program: student.program as any,
        answers,
        aiEvaluation: {
          score100: data.score100 || 75,
          officialCorrectionType: data.officialCorrectionType || 'Corrigé type indisponible.',
          strengths: data.strengths || [],
          improvements: data.improvements || [],
          gradedAt: data.gradedAt || new Date().toISOString(),
        },
        trainerReview: {
          status: 'pending',
          comment: isAuto ? 'Soumise automatiquement à l’expiration du chrono (30 min).' : 'Soumise et pré-notée par l’IA.',
        },
        timeSpentSeconds: timeSpent,
        submittedAt: new Date().toISOString(),
      };

      setSubmission(newSubmission);
      try {
        localStorage.setItem(storageKey, JSON.stringify(newSubmission));
      } catch {
        // ignore
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setIsSubmitting(false);
    }
  }

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!isUnlocked) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-2xl p-8 shadow-sm">
          <div className="w-16 h-16 bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto mb-4">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            Évaluation de Mêlée & Analyse Croisée (30 min)
          </h2>
          <p className="text-slate-600 dark:text-slate-400 max-w-xl mx-auto mb-6">
            Cette épreuve chronométrée est actuellement verrouillée pour votre cohorte (<span className="font-semibold">{student.classCode || 'Session'}</span>). Le formateur doit débloquer l'évaluation depuis son espace formateur pour y accéder.
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 rounded-lg text-sm font-medium">
            <Clock className="w-4 h-4" /> Durée réglementaire : 30 minutes · Filière : {student.program}
          </div>
        </div>
      </div>
    );
  }

  if (submission) {
    const isTrainerValidated = submission.trainerReview.status === 'validated';
    return (
      <div className="max-w-4xl mx-auto py-8 px-4 space-y-8 animate-fadeIn">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-semibold mb-1">
                <CheckCircle2 className="w-5 h-5" /> Épreuve de mêlée soumise avec succès
              </div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Bilan de votre Évaluation (Filière {student.program})
              </h1>
            </div>
            <div className="text-right">
              <div className="text-3xl font-black text-indigo-600 dark:text-indigo-400">
                {submission.trainerReview.trainerGrade ?? submission.aiEvaluation?.score100 ?? 0}
                <span className="text-sm font-normal text-slate-500"> /100</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {isTrainerValidated ? 'Note validée par le formateur' : 'Pré-notation IA (En attente de validation formateur)'}
              </div>
            </div>
          </div>

          {/* Review status banner */}
          <div className={`mt-6 p-4 rounded-xl border ${isTrainerValidated ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300' : 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900 text-blue-800 dark:text-blue-300'}`}>
            <div className="flex items-start gap-3">
              {isTrainerValidated ? <UserCheck className="w-5 h-5 mt-0.5 shrink-0" /> : <Clock className="w-5 h-5 mt-0.5 shrink-0" />}
              <div>
                <h4 className="font-semibold">
                  {isTrainerValidated ? 'Résultat validé par votre formateur' : 'Copie transmise au formateur'}
                </h4>
                <p className="text-sm mt-0.5 opacity-90">
                  {submission.trainerReview.comment || 'Votre analyse a été évaluée par l’intelligence artificielle et examinée par l’équipe pédagogique.'}
                </p>
              </div>
            </div>
          </div>

          {/* AI / Official Correction Type */}
          {submission.aiEvaluation && (
            <div className="mt-8 space-y-6">
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl p-6">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
                  <Sparkles className="w-5 h-5 text-indigo-500" /> Corrigé Type Officiel & Analyse IA
                </h3>
                <div className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed whitespace-pre-wrap bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                  {submission.aiEvaluation.officialCorrectionType}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-5">
                  <h4 className="font-semibold text-emerald-800 dark:text-emerald-400 mb-3 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> Points Forts Identifiés
                  </h4>
                  <ul className="space-y-2 text-sm text-emerald-900 dark:text-emerald-300">
                    {submission.aiEvaluation.strengths.map((str, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0" />
                        {str}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 rounded-xl p-5">
                  <h4 className="font-semibold text-amber-800 dark:text-amber-400 mb-3 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> Axes d’Amélioration
                  </h4>
                  <ul className="space-y-2 text-sm text-amber-900 dark:text-amber-300">
                    {submission.aiEvaluation.improvements.map((imp, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 shrink-0" />
                        {imp}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!testStarted) {
    return (
      <div className="max-w-3xl mx-auto py-10 px-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Épreuve Pratique · Filière {student.program}
              </span>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Évaluation de Mêlée & Analyse Croisée (30 min)
              </h1>
            </div>
          </div>

          <div className="space-y-4 text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-8">
            <p>
              Vous allez examiner un jeu de données analytiques <strong>pêle-mêle</strong> regroupant les performances marketing de trois départements (Brief d'entreprise, Campagnes Meta Ads ABO/CBO, et Web Analytics).
            </p>
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-semibold text-slate-900 dark:text-slate-100">Règles de l’épreuve :</div>
              <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
                <li>Durée stricte : <strong>30 minutes</strong> (chronomètre actif dès le démarrage).</li>
                <li>Soumission automatique à l'expiration du temps imparti.</li>
                <li>Analyse requise : Diagnostic des causes, conséquences et propositions de solutions.</li>
                <li>Spécificité filière : {isBusinessDigital ? 'Focus ROI, arbitrage budgétaire CBO/ABO & conversion (sans SEO/GSC).' : 'Analyse complète incluant l’écosystème SEO/GSC et GA4.'}</li>
              </ul>
            </div>
          </div>

          <button
            onClick={() => setTestStarted(true)}
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 transition-all"
          >
            <Play className="w-5 h-5 fill-current" /> Démarrer l'Évaluation (30 minutes)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 space-y-8 animate-fadeIn">
      {/* Top Sticky Timer Bar */}
      <div className="sticky top-20 z-30 bg-slate-900/95 backdrop-blur text-white px-6 py-4 rounded-2xl shadow-xl flex items-center justify-between border border-slate-800">
        <div className="flex items-center gap-3">
          <Timer className="w-6 h-6 text-indigo-400 animate-pulse" />
          <div>
            <div className="text-xs text-slate-400">Évaluation en cours ({student.program})</div>
            <div className="font-bold text-slate-100">{student.fullName}</div>
          </div>
        </div>
        <div className={`text-2xl font-black px-4 py-1.5 rounded-xl ${timeLeft < 300 ? 'bg-red-500/20 text-red-400 border border-red-500/30 animate-bounce' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'}`}>
          {formatTimer(timeLeft)}
        </div>
        <button
          onClick={() => executeSubmission(false)}
          disabled={isSubmitting}
          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm flex items-center gap-2 shadow transition-all disabled:opacity-50"
        >
          <Send className="w-4 h-4" /> {isSubmitting ? 'Évaluation...' : 'Soumettre mon Bilan'}
        </button>
      </div>

      {errorMsg && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 p-4 rounded-xl text-sm">
          {errorMsg}
        </div>
      )}

      {/* Pêle-Mêle Analytics Data Deck */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Données Analytiques Pêle-Mêle
            </span>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Dossier de Cas Pratique & Indicateurs Clés
            </h2>
          </div>
          <div className="text-xs bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 font-medium">
            Devise : {currency}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Bloc 1: Brief & Marque */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-2">
            <div className="text-xs font-bold text-slate-500 uppercase">Bloc 1 · Brief & Positionnement</div>
            <div className="font-bold text-slate-900 dark:text-slate-100">Startup D2C E-commerce Mode & Accessoires</div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Panier moyen (AOV) : <strong>45 {currency}</strong>. Cible prioritaire : 18-35 ans urbains. Budget publicitaire mensuel engagé : <strong>2 500 {currency}</strong>.
            </p>
          </div>

          {/* Bloc 2: Meta Ads */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-2">
            <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">Bloc 2 · Meta Ads (ABO / CBO)</div>
            <div className="font-bold text-slate-900 dark:text-slate-100">Campagne Testing ABO vs Scaling CBO</div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Dépense totale : 1 840 {currency} · ROAS enregistré : <strong>1.42</strong> (Seuil de rentabilité : 1.85). Fréquence moyenne : 3.4 (alerte fatigue).
            </p>
          </div>

          {/* Bloc 3: Analytics */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-2">
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase">
              Bloc 3 · Web Analytics {isBusinessDigital ? '(GA4 Allégé)' : '(GA4 & SEO GSC)'}
            </div>
            <div className="font-bold text-slate-900 dark:text-slate-100">Trafic & Attribution Tiers</div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Trafic Paid Social : 68% · Trafic Unassigned/Direct : 24% (problème UTM). Taux de conversion global : <strong>1.1%</strong>.
              {!isBusinessDigital && ' Pages GSC non indexées détectées sur le catalogue.'}
            </p>
          </div>
        </div>
      </div>

      {/* Structured Analysis Question Forms */}
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <label className="block font-bold text-slate-900 dark:text-slate-100 text-sm">
            1. Analyse du Brief & Positionnement de l'Entreprise
          </label>
          <p className="text-xs text-slate-500">
            Évaluez l'adéquation entre l'offre, le panier moyen et le budget publicitaire initial dans ce contexte.
          </p>
          <textarea
            rows={4}
            value={answers.briefAnalysis}
            onChange={(e) => setAnswers({ ...answers, briefAnalysis: e.target.value })}
            placeholder="Rédigez votre analyse du positionnement..."
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <label className="block font-bold text-slate-900 dark:text-slate-100 text-sm">
            2. Analyse des Campagnes Meta Ads (ABO vs CBO, Budgets & Créatives)
          </label>
          <p className="text-xs text-slate-500">
            Commentez la structure des campagnes, la gestion des budgets et l'indice de fatigue créative.
          </p>
          <textarea
            rows={4}
            value={answers.metaAdsAnalysis}
            onChange={(e) => setAnswers({ ...answers, metaAdsAnalysis: e.target.value })}
            placeholder="Analysez la stratégie Meta Ads..."
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <label className="block font-bold text-slate-900 dark:text-slate-100 text-sm">
            3. Analyse des Données Analytiques & du Tracking GA4
          </label>
          <p className="text-xs text-slate-500">
            Interprétez la répartition du trafic, le taux de conversion et les anomalies d'attribution (Unassigned).
          </p>
          <textarea
            rows={4}
            value={answers.analyticsAnalysis}
            onChange={(e) => setAnswers({ ...answers, analyticsAnalysis: e.target.value })}
            placeholder="Interprétez les données GA4 et le tracking..."
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <label className="block font-bold text-slate-900 dark:text-slate-100 text-sm">
            4. Diagnostic des Causes & Conséquences
          </label>
          <p className="text-xs text-slate-500">
            Quelles sont les causes racines du ROAS insuffisant (1.42) et quelles en sont les conséquences financières ?
          </p>
          <textarea
            rows={4}
            value={answers.causesAndConsequences}
            onChange={(e) => setAnswers({ ...answers, causesAndConsequences: e.target.value })}
            placeholder="Exposez les causes et conséquences..."
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <label className="block font-bold text-slate-900 dark:text-slate-100 text-sm">
            5. Pistes de Solutions & Recommandations Prioritaires
          </label>
          <p className="text-xs text-slate-500">
            Proposez un plan d'action immédiat et chiffré pour redresser la rentabilité.
          </p>
          <textarea
            rows={4}
            value={answers.recommendedActions}
            onChange={(e) => setAnswers({ ...answers, recommendedActions: e.target.value })}
            placeholder="Listez vos recommandations..."
            className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div className="flex justify-end pt-4 pb-12">
        <button
          onClick={() => executeSubmission(false)}
          disabled={isSubmitting}
          className="px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl flex items-center gap-3 shadow-xl shadow-indigo-500/25 transition-all disabled:opacity-50 text-lg"
        >
          <Send className="w-5 h-5" /> {isSubmitting ? 'Évaluation par l’IA en cours...' : 'Soumettre mon Bilan Définitif'}
        </button>
      </div>
    </div>
  );
}
