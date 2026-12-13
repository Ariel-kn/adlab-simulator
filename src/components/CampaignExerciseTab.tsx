import React, { useState, useEffect } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Plus,
  Send,
  Sparkles,
  Target,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { CampaignExerciseDefinition, CampaignExerciseSubmission, TrainerCohort } from '../types/trainer';
import { StudentIdentity } from '../types/simulator';

interface CampaignExerciseTabProps {
  student: StudentIdentity;
  cohort: TrainerCohort | null;
  currency: string;
}

export function CampaignExerciseTab({ student, cohort, currency }: CampaignExerciseTabProps) {
  const storageKey = `adlab_campaign_exercise_${student.classCode}_${student.studentIdOrEmail || student.fullName}`;

  const [exercise, setExercise] = useState<CampaignExerciseDefinition>(() => {
    try {
      const saved = localStorage.getItem(`adlab_exercise_${student.classCode}`);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      id: 'default_ex',
      classCode: student.classCode || 'SESSION-1',
      title: 'Exercice Pratique : Campagne Méta A à Z (Testing, Scaling, Retargeting)',
      instructions: 'Concevez une structure publicitaire complète pour une marque e-commerce avec 3 phases distinctes (Testing ABO, Scaling CBO, Retargeting BOFU), des budgets cohérents, et des créatives adaptées.',
      targetMonthlyBudgetEur: 3500,
      requiredPhases: ['Testing', 'Scaling', 'Retargeting'],
      targetObjective: 'Ventes',
      createdAt: new Date().toISOString(),
    };
  });
  const [campaignName, setCampaignName] = useState('Campagne Printemps - A à Z');
  const [objective, setObjective] = useState<string>('Ventes');
  const [budgetOptimization, setBudgetOptimization] = useState<'ABO' | 'CBO'>('CBO');
  const [totalDailyBudgetEur, setTotalDailyBudgetEur] = useState<number>(100);

  const [adSets, setAdSets] = useState<Array<{
    name: string;
    phase: 'Testing' | 'Scaling' | 'Retargeting';
    dailyBudgetEur: number;
    audienceDescription: string;
    placement: string;
  }>>([
    { name: 'Testing - Broad & Interests 18-35', phase: 'Testing', dailyBudgetEur: 30, audienceDescription: 'Intérêts mode urbaine, 18-35 ans', placement: 'Automatique Advantage+' },
    { name: 'Scaling - LAL 2% Achats', phase: 'Scaling', dailyBudgetEur: 50, audienceDescription: 'Lookalike 2% acheteurs 180j', placement: 'Feeds Facebook & Instagram' },
    { name: 'Retargeting - Visiteurs 30j & Panier', phase: 'Retargeting', dailyBudgetEur: 20, audienceDescription: 'Visiteurs site web 30j + InitiatedCheckout', placement: 'Stories & Reels' },
  ]);

  const [ads, setAds] = useState<Array<{
    name: string;
    phase: 'Testing' | 'Scaling' | 'Retargeting';
    creativeAngle: string;
    format: string;
    primaryText: string;
    headline: string;
    cta: string;
    utmCampaign: string;
  }>>([
    { name: 'Ad 1 - Angle Offre & Bénéfice', phase: 'Testing', creativeAngle: 'Bénéfice/Offre', format: 'Image Unique', primaryText: 'Découvrez notre nouvelle collection capsule en édition limitée !', headline: 'Livraison offerte dès 50€', cta: 'Acheter', utmCampaign: 'testing_offer' },
    { name: 'Ad 2 - Preuve Sociale Avis Clients', phase: 'Scaling', creativeAngle: 'Preuve sociale', format: 'Carrousel', primaryText: '+10 000 clients satisfaits à travers le monde.', headline: 'Noté 4.8/5 par nos clients', cta: 'Acheter', utmCampaign: 'scaling_social' },
    { name: 'Ad 3 - Relance Panier BOFU', phase: 'Retargeting', creativeAngle: 'Problème/Douleur', format: 'Vidéo Courte', primaryText: 'Votre panier vous attend avec -15% de réduction exclusive.', headline: '-15% avec le code RENTREE', cta: 'Acheter', utmCampaign: 'retargeting_bofu' },
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submission, setSubmission] = useState<CampaignExerciseSubmission | null>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return null;
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function handleAddAdSet() {
    setAdSets([...adSets, { name: 'Nouvel AdSet', phase: 'Testing', dailyBudgetEur: 20, audienceDescription: 'Cible...', placement: 'Automatique Advantage+' }]);
  }

  function handleRemoveAdSet(index: number) {
    setAdSets(adSets.filter((_, idx) => idx !== index));
  }

  function handleAddAd() {
    setAds([...ads, { name: 'Nouvelle Pub', phase: 'Testing', creativeAngle: 'Bénéfice/Offre', format: 'Image Unique', primaryText: 'Texte...', headline: 'Titre...', cta: 'Acheter', utmCampaign: 'utm_new' }]);
  }

  function handleRemoveAd(index: number) {
    setAds(ads.filter((_, idx) => idx !== index));
  }

  async function handleSubmitExercise() {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    const payloadStructure = {
      campaignName,
      objective,
      budgetOptimization,
      totalDailyBudgetEur,
      adSets,
      ads,
    };

    try {
      const res = await fetch('/api/campaign-exercise/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exercise,
          campaignStructure: payloadStructure,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la notation IA');

      const newSub: CampaignExerciseSubmission = {
        id: `camp_ex_${Date.now()}`,
        ownerUid: student.studentIdOrEmail,
        classCode: student.classCode || 'DEFAULT',
        student,
        campaignStructure: payloadStructure,
        aiEvaluation: {
          score100: data.score100 || 80,
          officialCorrectionType: data.officialCorrectionType || 'Corrigé type indisponible.',
          strengths: data.strengths || [],
          improvements: data.improvements || [],
          gradedAt: data.gradedAt || new Date().toISOString(),
        },
        trainerReview: {
          status: 'pending',
          comment: 'Soumis et pré-noté par l’IA.',
        },
        submittedAt: new Date().toISOString(),
      };

      setSubmission(newSub);
      try {
        localStorage.setItem(storageKey, JSON.stringify(newSub));
      } catch {
        // ignore
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submission) {
    const isTrainerValidated = submission.trainerReview.status === 'validated';
    return (
      <div className="max-w-4xl mx-auto py-8 px-4 space-y-8 animate-fadeIn">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-semibold mb-1">
                <CheckCircle2 className="w-5 h-5" /> Exercice Campagne A à Z soumis avec succès
              </div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Évaluation de votre Campagne · {submission.campaignStructure.campaignName}
              </h1>
            </div>
            <div className="text-right">
              <div className="text-3xl font-black text-indigo-600 dark:text-indigo-400">
                {submission.trainerReview.trainerGrade ?? submission.aiEvaluation?.score100 ?? 0}
                <span className="text-sm font-normal text-slate-500"> /100</span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {isTrainerValidated ? 'Note validée par le formateur' : 'Pré-notation IA (En attente de validation)'}
              </div>
            </div>
          </div>

          <div className={`mt-6 p-4 rounded-xl border ${isTrainerValidated ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300' : 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900 text-blue-800 dark:text-blue-300'}`}>
            <div className="flex items-start gap-3">
              {isTrainerValidated ? <UserCheck className="w-5 h-5 mt-0.5 shrink-0" /> : <Clock className="w-5 h-5 mt-0.5 shrink-0" />}
              <div>
                <h4 className="font-semibold">{isTrainerValidated ? 'Résultat validé par votre formateur' : 'Soumission transmise'}</h4>
                <p className="text-sm mt-0.5 opacity-90">{submission.trainerReview.comment || 'Votre architecture publicitaire de A à Z a été analysée par l’intelligence artificielle.'}</p>
              </div>
            </div>
          </div>

          {submission.aiEvaluation && (
            <div className="mt-8 space-y-6">
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl p-6">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
                  <Sparkles className="w-5 h-5 text-indigo-500" /> Corrigé Type Officiel & Évaluation IA
                </h3>
                <div className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed whitespace-pre-wrap bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                  {submission.aiEvaluation.officialCorrectionType}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-5">
                  <h4 className="font-semibold text-emerald-800 dark:text-emerald-400 mb-3 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> Points Forts
                  </h4>
                  <ul className="space-y-2 text-sm text-emerald-900 dark:text-emerald-300">
                    {submission.aiEvaluation.strengths.map((str, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 shrink-0" /> {str}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 rounded-xl p-5">
                  <h4 className="font-semibold text-amber-800 dark:text-amber-400 mb-3 flex items-center gap-2">
                    <Award className="w-4 h-4" /> Axes d’Amélioration
                  </h4>
                  <ul className="space-y-2 text-sm text-amber-900 dark:text-amber-300">
                    {submission.aiEvaluation.improvements.map((imp, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 shrink-0" /> {imp}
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

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 space-y-8 animate-fadeIn">
      {/* Exercise Brief Box */}
      <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-8 shadow-xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-500/25 rounded-xl flex items-center justify-center text-indigo-300">
            <Target className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">Consignes du Formateur</span>
            <h1 className="text-2xl font-bold">{exercise.title}</h1>
          </div>
        </div>
        <p className="text-slate-300 text-sm leading-relaxed max-w-3xl">
          {exercise.instructions}
        </p>
        <div className="flex flex-wrap gap-3 pt-2 text-xs font-semibold text-indigo-200">
          <span className="px-3 py-1 bg-white/10 rounded-lg">Budget Cible : {exercise.targetMonthlyBudgetEur} {currency} / mois</span>
          <span className="px-3 py-1 bg-white/10 rounded-lg">Objectif : {exercise.targetObjective}</span>
          <span className="px-3 py-1 bg-white/10 rounded-lg">Phases requises : {exercise.requiredPhases.join(' · ')}</span>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 p-4 rounded-xl text-sm">
          {errorMsg}
        </div>
      )}

      {/* Level 1: Campaign Setup */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Niveau 1 : Paramètres de Campagne
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Nom de la Campagne</label>
            <input
              type="text"
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 font-medium"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Objectif Meta Ads</label>
            <select
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 font-medium"
            >
              <option value="Ventes">Ventes (Conversions)</option>
              <option value="Prospects">Prospects (Leads)</option>
              <option value="Trafic">Trafic</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Stratégie Budgétaire</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBudgetOptimization('ABO')}
                className={`py-2 text-xs font-bold rounded-xl border transition-all ${budgetOptimization === 'ABO' ? 'bg-indigo-600 text-white border-indigo-600 shadow' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
              >
                ABO (Par AdSet)
              </button>
              <button
                type="button"
                onClick={() => setBudgetOptimization('CBO')}
                className={`py-2 text-xs font-bold rounded-xl border transition-all ${budgetOptimization === 'CBO' ? 'bg-indigo-600 text-white border-indigo-600 shadow' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
              >
                CBO (Campagne)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Level 2: AdSets */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <Target className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Niveau 2 : Ensembles de Publicités (AdSets - Testing, Scaling, Retargeting)
          </div>
          <button
            onClick={handleAddAdSet}
            className="px-4 py-2 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Ajouter un AdSet
          </button>
        </div>

        <div className="space-y-4">
          {adSets.map((adSet, idx) => (
            <div key={idx} className="bg-slate-50 dark:bg-slate-800/50 p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <input
                  type="text"
                  value={adSet.name}
                  onChange={(e) => {
                    const next = [...adSets];
                    next[idx].name = e.target.value;
                    setAdSets(next);
                  }}
                  className="font-bold text-slate-900 dark:text-slate-100 bg-transparent border-b border-dashed border-slate-300 dark:border-slate-600 pb-1 text-sm flex-1 focus:outline-none"
                />
                <button
                  onClick={() => handleRemoveAdSet(idx)}
                  className="text-red-500 hover:text-red-700 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Phase Funnel</label>
                  <select
                    value={adSet.phase}
                    onChange={(e: any) => {
                      const next = [...adSets];
                      next[idx].phase = e.target.value;
                      setAdSets(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="Testing">Testing (TOFU)</option>
                    <option value="Scaling">Scaling (MOFU)</option>
                    <option value="Retargeting">Retargeting (BOFU)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Budget Quotidien ({currency})</label>
                  <input
                    type="number"
                    value={adSet.dailyBudgetEur}
                    onChange={(e) => {
                      const next = [...adSets];
                      next[idx].dailyBudgetEur = Number(e.target.value);
                      setAdSets(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Placement</label>
                  <input
                    type="text"
                    value={adSet.placement}
                    onChange={(e) => {
                      const next = [...adSets];
                      next[idx].placement = e.target.value;
                      setAdSets(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Description de l'Audience & Ciblage</label>
                <input
                  type="text"
                  value={adSet.audienceDescription}
                  onChange={(e) => {
                    const next = [...adSets];
                    next[idx].audienceDescription = e.target.value;
                    setAdSets(next);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Level 3: Ads & Creatives */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Niveau 3 : Créatives & Publicités (Copywriting, Angles, UTMs)
          </div>
          <button
            onClick={handleAddAd}
            className="px-4 py-2 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" /> Ajouter une Pub
          </button>
        </div>

        <div className="space-y-4">
          {ads.map((ad, idx) => (
            <div key={idx} className="bg-slate-50 dark:bg-slate-800/50 p-5 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <input
                  type="text"
                  value={ad.name}
                  onChange={(e) => {
                    const next = [...ads];
                    next[idx].name = e.target.value;
                    setAds(next);
                  }}
                  className="font-bold text-slate-900 dark:text-slate-100 bg-transparent border-b border-dashed border-slate-300 dark:border-slate-600 pb-1 text-sm flex-1 focus:outline-none"
                />
                <button
                  onClick={() => handleRemoveAd(idx)}
                  className="text-red-500 hover:text-red-700 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Angle Créatif</label>
                  <input
                    type="text"
                    value={ad.creativeAngle}
                    onChange={(e) => {
                      const next = [...ads];
                      next[idx].creativeAngle = e.target.value;
                      setAds(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Format</label>
                  <input
                    type="text"
                    value={ad.format}
                    onChange={(e) => {
                      const next = [...ads];
                      next[idx].format = e.target.value;
                      setAds(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Paramètre UTM Campaign</label>
                  <input
                    type="text"
                    value={ad.utmCampaign}
                    onChange={(e) => {
                      const next = [...ads];
                      next[idx].utmCampaign = e.target.value;
                      setAds(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Texte Principal (Primary Text)</label>
                  <textarea
                    rows={2}
                    value={ad.primaryText}
                    onChange={(e) => {
                      const next = [...ads];
                      next[idx].primaryText = e.target.value;
                      setAds(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Titre (Headline)</label>
                  <input
                    type="text"
                    value={ad.headline}
                    onChange={(e) => {
                      const next = [...ads];
                      next[idx].headline = e.target.value;
                      setAds(next);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-4 pb-12">
        <button
          onClick={handleSubmitExercise}
          disabled={isSubmitting}
          className="px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl flex items-center gap-3 shadow-xl shadow-indigo-500/25 transition-all disabled:opacity-50 text-lg"
        >
          <Send className="w-5 h-5" /> {isSubmitting ? 'Évaluation IA en cours...' : 'Soumettre ma Campagne A à Z'}
        </button>
      </div>
    </div>
  );
}
