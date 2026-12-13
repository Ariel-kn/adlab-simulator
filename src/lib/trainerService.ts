import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { computePedagogicalScore, hasValidUtmParams } from '../engine/simulationEngine';
import { formatMoney } from './currency';
import { db, handleFirestoreError, OperationType } from './firebase';
import { CurrencyCode, SimulatorState } from '../types/simulator';
import {
  MeleeSubmission,
  TrainerCohort,
  TrainerReview,
  TrainerSubmission,
} from '../types/trainer';

export function normalizeClassCode(raw: string): string {
  return (
    raw
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'SESSION-1'
  );
}

export function buildSubmissionIdFromStudent(studentIdOrEmail: string): string {
  const clean = studentIdOrEmail
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `sub_${clean || 'apprenant'}`;
}

function computeSimpleChecksum(raw: string): string {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function formatFirestoreTimestamp(ts: unknown): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function buildCompactSubmissionPayload(
  state: SimulatorState,
  ownerUid: string,
  source: 'cloud' | 'json_import',
  overrideClassCode?: string
): Omit<TrainerSubmission, 'id' | 'submittedAt' | 'updatedAt'> {
  const score = computePedagogicalScore(state);
  const classCode = normalizeClassCode(overrideClassCode || state.student.classCode || 'SESSION-1');
  const totalSpend = state.ads.reduce((a, x) => a + x.spend, 0);
  const totalRevenue = state.ads.reduce((a, x) => a + x.revenue, 0);
  const totalConversions = state.ads.reduce((a, x) => a + x.conversions, 0);
  const totalClicks = state.ads.reduce((a, x) => a + x.clicks, 0);
  const totalImpressions = state.ads.reduce((a, x) => a + x.impressions, 0);
  const roas = totalSpend > 0 ? Number((totalRevenue / totalSpend).toFixed(2)) : 0;

  return {
    ownerUid,
    classCode,
    source,
    currency: (state.currency || 'EUR') as CurrencyCode,
    student: {
      fullName: (state.student.fullName || 'Apprenant').trim().slice(0, 120),
      studentIdOrEmail: (state.student.studentIdOrEmail || 'non-renseigne').trim().slice(0, 160),
      program: (state.student.program || 'Marketing Digital').trim().slice(0, 60),
      classCode,
      ...(state.student.identifiedAt ? { identifiedAt: state.student.identifiedAt.slice(0, 64) } : {}),
    },
    score: {
      total: score.total,
      trackingScore: score.trackingScore,
      strategyUtmScore: score.strategyUtmScore,
      learningScalingScore: score.learningScalingScore,
      seoGscScore: score.seoGscScore,
      performanceRoiScore: score.performanceRoiScore,
      details: score.details.slice(0, 10),
    },
    scenarioSummary: {
      scenarioId: state.scenarioId,
      scenarioName: state.scenarioName.slice(0, 140),
      currentDay: state.currentDay,
      aovEur: Number(state.aovEur.toFixed(2)),
      adCreditBalanceEur: Number(state.adCreditBalanceEur.toFixed(2)),
      initialAdCreditEur: Number(state.initialAdCreditEur.toFixed(2)),
      brandCompanyName: state.brandProfile.analysis?.companyName?.slice(0, 140) || null,
      brandSector: state.brandProfile.analysis?.sector?.slice(0, 140) || null,
      brandWebsiteUrl: state.brandProfile.websiteUrl?.slice(0, 300) || null,
    },
    trackingSnapshot: {
      pixelConnected: Boolean(state.pixelConnected),
      ga4Connected: Boolean(state.ga4Connected),
      trackingTested: Boolean(state.trackingTested),
      eventsCount: state.pixelEventLogs.length,
    },
    metaSnapshot: {
      campaignsCount: state.campaigns.length,
      adSetsCount: state.adSets.length,
      adsCount: state.ads.length,
      totalSpendEur: Number(totalSpend.toFixed(2)),
      totalRevenueEur: Number(totalRevenue.toFixed(2)),
      totalConversions,
      totalClicks,
      totalImpressions,
      roas,
      campaigns: state.campaigns.slice(0, 25).map((c) => ({
        id: c.id,
        name: c.name.slice(0, 120),
        objective: c.objective,
        budgetOptimization: c.budgetOptimization,
        status: c.status,
      })),
      adSets: state.adSets.slice(0, 50).map((s) => ({
        id: s.id,
        campaignId: s.campaignId,
        name: s.name.slice(0, 120),
        dailyBudgetEur: Number(s.dailyBudgetEur.toFixed(2)),
        placement: s.placement,
        learningStatus: s.learningStatus,
        learningResetPenaltyDays: s.learningResetPenaltyDays,
        spend: Number(s.spend.toFixed(2)),
        conversions: s.conversions,
        revenue: Number(s.revenue.toFixed(2)),
        frequency: Number(s.frequency.toFixed(2)),
      })),
      ads: state.ads.slice(0, 80).map((ad) => ({
        id: ad.id,
        adSetId: ad.adSetId,
        name: ad.name.slice(0, 120),
        format: ad.format,
        creativeAngle: ad.creativeAngle,
        headline: ad.headline.slice(0, 160),
        primaryText: ad.primaryText.slice(0, 320),
        cta: ad.cta,
        hasValidUtm: hasValidUtmParams(ad),
        andromedaScore: ad.andromedaAnalysis ? Math.round(ad.andromedaAnalysis.overallScore) : null,
        diversityScore: ad.andromedaAnalysis ? Math.round(ad.andromedaAnalysis.diversityScore) : null,
        spend: Number(ad.spend.toFixed(2)),
        clicks: ad.clicks,
        impressions: ad.impressions,
        conversions: ad.conversions,
        revenue: Number(ad.revenue.toFixed(2)),
        frequency: Number(ad.frequency.toFixed(2)),
      })),
    },
    ga4GscSnapshot: {
      paidSocialSessions: state.ga4DailySeries.reduce((a, p) => a + p.paidSocial, 0),
      organicSessions: state.ga4DailySeries.reduce((a, p) => a + p.organic, 0),
      directSessions: state.ga4DailySeries.reduce((a, p) => a + p.direct, 0),
      unassignedSessions: state.ga4DailySeries.reduce((a, p) => a + p.unassigned, 0),
      indexedPages: state.gscPages.filter((p) => p.indexStatus === 'Indexed').length,
      totalGscPages: state.gscPages.length,
      gscClicks90d: state.gscPages.reduce((a, p) => a + p.clicks90d, 0),
      decisionLogs: state.decisionLogs.slice(0, 30).map((l) => ({
        id: l.id,
        day: l.day,
        category: l.category,
        summary: l.summary.slice(0, 220),
      })),
    },
    trainerReview: {
      status: 'pending',
      trainerGrade: null,
      comment: '',
      reviewerName: null,
      reviewedAt: null,
    },
  };
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || user.email || 'Utilisateur').slice(0, 120),
        email: (user.email || '').slice(0, 180),
        role: 'learner',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (user.displayName || user.email || 'Utilisateur').slice(0, 120),
        email: (user.email || '').slice(0, 180),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export const LOCAL_AI_LOCK_KEY = 'adlab_local_ai_lock_v1';
export const AI_LOCK_CHANGED_EVENT = 'adlab:ai-lock-changed';

export function getLocalAiLock(): boolean {
  try {
    return localStorage.getItem(LOCAL_AI_LOCK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setLocalAiLock(blocked: boolean): void {
  try {
    localStorage.setItem(LOCAL_AI_LOCK_KEY, blocked ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(AI_LOCK_CHANGED_EVENT, { detail: blocked }));
  } catch {
    // ignore storage errors
  }
}

export async function createOrUpdateCohort(
  user: User,
  input: {
    classCode: string;
    title: string;
    program: 'Marketing Digital' | 'Business Digital' | 'Mixte';
    expectedScenario: 'ecommerce' | 'restaurant' | 'b2b' | 'libre';
    currency: CurrencyCode;
    aiHelpBlocked?: boolean;
  }
): Promise<TrainerCohort> {
  const code = normalizeClassCode(input.classCode);
  const path = `cohorts/${code}`;
  const ref = doc(db, 'cohorts', code);
  const policyRef = doc(db, 'cohort_policies', code);
  const aiHelpBlocked = Boolean(input.aiHelpBlocked);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const payload: TrainerCohort = {
        classCode: code,
        title: input.title.trim().slice(0, 140),
        program: input.program,
        trainerUid: user.uid,
        trainerName: (user.displayName || user.email || 'Formateur').slice(0, 120),
        expectedScenario: input.expectedScenario,
        currency: input.currency,
        aiHelpBlocked,
      };
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(policyRef, {
        classCode: code,
        aiHelpBlocked,
        updatedAt: serverTimestamp(),
      });
      return payload;
    } else {
      const data = existing.data();
      const nextBlocked =
        input.aiHelpBlocked !== undefined ? Boolean(input.aiHelpBlocked) : Boolean(data.aiHelpBlocked);
      await updateDoc(ref, {
        title: input.title.trim().slice(0, 140),
        program: input.program,
        trainerName: (user.displayName || user.email || 'Formateur').slice(0, 120),
        expectedScenario: input.expectedScenario,
        currency: input.currency,
        aiHelpBlocked: nextBlocked,
        updatedAt: serverTimestamp(),
      });
      await setDoc(policyRef, {
        classCode: code,
        aiHelpBlocked: nextBlocked,
        updatedAt: serverTimestamp(),
      });
      return {
        classCode: code,
        title: input.title.trim().slice(0, 140),
        program: input.program,
        trainerUid: String(data.trainerUid || user.uid),
        trainerName: (user.displayName || user.email || 'Formateur').slice(0, 120),
        expectedScenario: input.expectedScenario,
        currency: input.currency,
        aiHelpBlocked: nextBlocked,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setCohortAiHelpBlocked(
  classCode: string,
  blocked: boolean
): Promise<void> {
  const code = normalizeClassCode(classCode);
  const cohortRef = doc(db, 'cohorts', code);
  const policyRef = doc(db, 'cohort_policies', code);
  const path = `cohort_policies/${code}`;
  try {
    await updateDoc(cohortRef, {
      aiHelpBlocked: blocked,
      updatedAt: serverTimestamp(),
    });
    await setDoc(policyRef, {
      classCode: code,
      aiHelpBlocked: blocked,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeCohortAiPolicy(
  classCode: string,
  onChange: (blocked: boolean) => void
): () => void {
  const trimmed = (classCode || '').trim();
  if (trimmed.length < 2) {
    onChange(false);
    return () => {};
  }
  const code = normalizeClassCode(trimmed);
  const policyRef = doc(db, 'cohort_policies', code);
  return onSnapshot(
    policyRef,
    (snap) => {
      if (!snap.exists()) {
        onChange(false);
        return;
      }
      onChange(Boolean(snap.data()?.aiHelpBlocked));
    },
    () => {
      // Non-blocking fallback when policy doc is absent or offline
      onChange(false);
    }
  );
}

export function subscribeCohortDetails(
  classCode: string,
  onChange: (cohort: TrainerCohort | null) => void
): () => void {
  const trimmed = (classCode || '').trim();
  if (trimmed.length < 2) {
    onChange(null);
    return () => {};
  }
  const code = normalizeClassCode(trimmed);
  const ref = doc(db, 'cohorts', code);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(snap.data() as TrainerCohort);
    },
    () => {
      onChange(null);
    }
  );
}



export async function fetchTrainerCohorts(user: User): Promise<TrainerCohort[]> {
  const path = 'cohorts';
  try {
    const q = query(
      collection(db, path),
      where('trainerUid', '==', user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TrainerCohort);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeCohortSubmissions(
  classCode: string,
  onData: (rows: TrainerSubmission[]) => void,
  onError: (err: Error) => void
): () => void {
  const code = normalizeClassCode(classCode);
  const path = `cohorts/${code}/submissions`;
  const q = query(
    collection(db, 'cohorts', code, 'submissions'),
    orderBy('updatedAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: TrainerSubmission[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<TrainerSubmission, 'id' | 'submittedAt' | 'updatedAt'>),
          id: d.id,
          submittedAt: formatFirestoreTimestamp(data.submittedAt),
          updatedAt: formatFirestoreTimestamp(data.updatedAt),
        };
      });
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export function subscribeMeleeSubmissions(
  classCode: string,
  onData: (rows: MeleeSubmission[]) => void,
  onError: (err: Error) => void
): () => void {
  const code = normalizeClassCode(classCode);
  const path = `cohorts/${code}/melee_submissions`;
  const q = query(
    collection(db, 'cohorts', code, 'melee_submissions'),
    orderBy('submittedAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: MeleeSubmission[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          ...(data as Omit<MeleeSubmission, 'id'>),
          id: d.id,
          submittedAt: formatFirestoreTimestamp(data.submittedAt),
          updatedAt: formatFirestoreTimestamp(data.updatedAt),
        };
      });
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export async function saveMeleeReview(
  classCode: string,
  submissionId: string,
  grade: number,
  comment: string,
  status: 'validated' | 'needs_revision',
  reviewerName?: string
): Promise<void> {
  const code = normalizeClassCode(classCode);
  const ref = doc(db, 'cohorts', code, 'melee_submissions', submissionId);
  try {
    await updateDoc(ref, {
      'trainerReview.trainerGrade': Number(grade),
      'trainerReview.comment': (comment || '').trim(),
      'trainerReview.status': status,
      ...(reviewerName ? { 'trainerReview.reviewerName': reviewerName } : {}),
      'trainerReview.reviewedAt': new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `cohorts/${code}/melee_submissions/${submissionId}`);
  }
}


export async function submitLearnerBilanToCloud(
  user: User,
  state: SimulatorState
): Promise<{ ok: boolean; error?: string; review?: TrainerReview }> {
  const code = normalizeClassCode(state.student.classCode);
  const cohortRef = doc(db, 'cohorts', code);
  try {
    const cohortSnap = await getDoc(cohortRef);
    if (!cohortSnap.exists()) {
      return {
        ok: false,
        error: `Le code session "${code}" n'est pas encore ouvert par votre formateur dans l'Espace Formateur. Demandez-lui de créer cette cohorte ou exportez votre fichier .json.`,
      };
    }

    const subId = `sub_${user.uid}`;
    const subPath = `cohorts/${code}/submissions/${subId}`;
    const subRef = doc(db, 'cohorts', code, 'submissions', subId);
    const existingSnap = await getDoc(subRef);
    const payload = buildCompactSubmissionPayload(state, user.uid, 'cloud', code);

    if (!existingSnap.exists()) {
      await setDoc(subRef, {
        ...payload,
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { ok: true, review: payload.trainerReview };
    } else {
      const prevData = existingSnap.data();
      if (prevData?.trainerReview?.status === 'validated') {
        return {
          ok: false,
          error: 'Votre bilan a déjà été validé par le formateur et ne peut plus être écrasé.',
          review: prevData.trainerReview as TrainerReview,
        };
      }
      await updateDoc(subRef, {
        student: payload.student,
        currency: payload.currency,
        score: payload.score,
        scenarioSummary: payload.scenarioSummary,
        trackingSnapshot: payload.trackingSnapshot,
        metaSnapshot: payload.metaSnapshot,
        ga4GscSnapshot: payload.ga4GscSnapshot,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, review: prevData?.trainerReview as TrainerReview };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cohorts/${code}/submissions`);
  }
}

export async function fetchLearnerCloudReview(
  user: User,
  classCode: string
): Promise<TrainerReview | null> {
  const code = normalizeClassCode(classCode);
  const subId = `sub_${user.uid}`;
  const path = `cohorts/${code}/submissions/${subId}`;
  try {
    const snap = await getDoc(doc(db, 'cohorts', code, 'submissions', subId));
    if (!snap.exists()) return null;
    return (snap.data().trainerReview as TrainerReview) || null;
  } catch {
    // Silent fallback if cohort/submission does not exist yet
    void path;
    return null;
  }
}

export async function saveSubmissionReview(
  classCode: string,
  submissionId: string,
  review: TrainerReview
): Promise<void> {
  const code = normalizeClassCode(classCode);
  const path = `cohorts/${code}/submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'cohorts', code, 'submissions', submissionId), {
      trainerReview: {
        status: review.status,
        trainerGrade: review.trainerGrade ?? null,
        comment: review.comment.trim().slice(0, 2000),
        reviewerName: review.reviewerName ? review.reviewerName.slice(0, 120) : null,
        reviewedAt: new Date().toISOString(),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function parseJsonFileToSubmission(
  rawText: string,
  fallbackClassCode: string,
  trainerUid = 'local_trainer'
): { ok: true; submission: TrainerSubmission } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText);
    const candidate: SimulatorState = parsed.state ? parsed.state : parsed;
    if (!candidate || !candidate.scenarioId || !Array.isArray(candidate.ga4DailySeries)) {
      return { ok: false, error: 'Format .json incompatible avec AdLab.' };
    }
    if (parsed.checksum && parsed.state) {
      const check = computeSimpleChecksum(JSON.stringify(parsed.state));
      if (check !== parsed.checksum) {
        return { ok: false, error: 'Empreinte d’intégrité invalide : fichier altéré.' };
      }
    }

    const code = normalizeClassCode(
      candidate.student?.classCode || parsed.sessionGroup || fallbackClassCode
    );
    const compact = buildCompactSubmissionPayload(candidate, trainerUid, 'json_import', code);
    const subId = buildSubmissionIdFromStudent(
      `${candidate.student?.studentIdOrEmail || candidate.student?.fullName || Date.now()}`
    );

    return {
      ok: true,
      submission: {
        ...compact,
        id: subId,
        submittedAt: parsed.exportedAt || candidate.lastSavedAt || new Date().toISOString(),
        updatedAt: candidate.lastSavedAt || new Date().toISOString(),
      },
    };
  } catch {
    return { ok: false, error: 'Impossible de parser ce fichier .json.' };
  }
}

export async function saveImportedSubmissionToCohort(
  user: User,
  classCode: string,
  submission: TrainerSubmission
): Promise<void> {
  const code = normalizeClassCode(classCode);
  const path = `cohorts/${code}/submissions/${submission.id}`;
  const ref = doc(db, 'cohorts', code, 'submissions', submission.id);
  try {
    const existingSnap = await getDoc(ref);
    const payload = {
      ownerUid: user.uid,
      classCode: code,
      source: 'json_import' as const,
      currency: submission.currency,
      student: { ...submission.student, classCode: code },
      score: submission.score,
      scenarioSummary: submission.scenarioSummary,
      trackingSnapshot: submission.trackingSnapshot,
      metaSnapshot: submission.metaSnapshot,
      ga4GscSnapshot: submission.ga4GscSnapshot,
      trainerReview: submission.trainerReview,
    };
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function exportCohortSubmissionsCsv(
  submissions: TrainerSubmission[],
  cohortCode: string
): void {
  const statusLabel = (s: TrainerReview['status']) =>
    s === 'validated' ? 'Validé' : s === 'needs_revision' ? 'À revoir' : 'En attente';

  const headers = [
    'Code Session',
    'Apprenant',
    'Matricule / Email',
    'Filière',
    'Source',
    'Scénario / Marque',
    'Jour simulé',
    'Devise',
    'Score Auto /100',
    'Note Formateur /100',
    'Statut Validation',
    'Tracking (/20)',
    'Stratégie & UTM (/25)',
    'Scaling (/25)',
    'SEO GSC (/15)',
    'ROI (/15)',
    'Dépense Meta',
    'Revenu Meta',
    'Conversions',
    'ROAS',
    'Pages Indexées',
    'Commentaire Formateur',
    'Dernière mise à jour',
  ];

  const rows = submissions.map((sub) => [
    sub.classCode,
    sub.student.fullName,
    sub.student.studentIdOrEmail,
    sub.student.program,
    sub.source === 'cloud' ? 'Cloud temps réel' : 'Import .json',
    sub.scenarioSummary.brandCompanyName || sub.scenarioSummary.scenarioName,
    `J${sub.scenarioSummary.currentDay}`,
    sub.currency,
    String(sub.score.total),
    sub.trainerReview.trainerGrade != null ? String(sub.trainerReview.trainerGrade) : '',
    statusLabel(sub.trainerReview.status),
    String(sub.score.trackingScore),
    String(sub.score.strategyUtmScore),
    String(sub.score.learningScalingScore),
    String(sub.score.seoGscScore),
    String(sub.score.performanceRoiScore),
    formatMoney(sub.metaSnapshot.totalSpendEur, sub.currency),
    formatMoney(sub.metaSnapshot.totalRevenueEur, sub.currency),
    String(sub.metaSnapshot.totalConversions),
    `${sub.metaSnapshot.roas.toFixed(2)}x`,
    `${sub.ga4GscSnapshot.indexedPages}/${sub.ga4GscSnapshot.totalGscPages}`,
    sub.trainerReview.comment || '',
    sub.updatedAt ? new Date(sub.updatedAt).toLocaleString('fr-FR') : '',
  ]);

  const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
  const csvContent =
    '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.map(escapeCsv).join(';'))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `adlab_notes_${normalizeClassCode(cohortCode).toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
