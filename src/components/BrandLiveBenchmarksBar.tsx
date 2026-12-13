import { Activity } from 'lucide-react';
import { getActiveBenchmarks } from '../engine/simulationEngine';
import { formatMoney } from '../lib/currency';
import { SimulatorState, WorkspaceTab } from '../types/simulator';

interface BrandLiveBenchmarksBarProps {
  state: SimulatorState;
  context: WorkspaceTab;
}

interface BenchmarkMetricItem {
  label: string;
  actual: string;
  target: string;
  status: 'ok' | 'warn' | 'idle';
  statusLabel: string;
}

export function BrandLiveBenchmarksBar({ state, context }: BrandLiveBenchmarksBarProps) {
  const benchmarks = getActiveBenchmarks(state);
  const currency = state.currency || 'EUR';
  const analysis = state.brandProfile.analysis;
  const brandLabel = benchmarks.isBrandSpecific
    ? `${analysis?.companyName} · ${analysis?.sector}`
    : `${benchmarks.sourceLabel} (Référentiel scénario)`;

  const totalSpend = state.ads.reduce((a, x) => a + x.spend, 0);
  const totalImpr = state.ads.reduce((a, x) => a + x.impressions, 0);
  const totalClicks = state.ads.reduce((a, x) => a + x.clicks, 0);
  const totalConv = state.ads.reduce((a, x) => a + x.conversions, 0);
  const totalRev = state.ads.reduce((a, x) => a + x.revenue, 0);
  const avgFreq =
    state.ads.length > 0
      ? state.ads.reduce((a, x) => a + x.frequency, 0) / state.ads.length
      : 0;

  const actualCpm = totalImpr > 0 ? (totalSpend / totalImpr) * 1000 : 0;
  const actualCtr = totalImpr > 0 ? (totalClicks / totalImpr) * 100 : 0;
  const actualCpc = totalClicks > 0 ? totalSpend / totalClicks : 0;
  const actualCpa = totalConv > 0 ? totalSpend / totalConv : 0;
  const actualRoas = totalSpend > 0 ? totalRev / totalSpend : 0;
  const actualCvr = totalClicks > 0 ? (totalConv / totalClicks) * 100 : 0;

  const paidSocial = state.ga4DailySeries.reduce((a, p) => a + p.paidSocial, 0);
  const organic = state.ga4DailySeries.reduce((a, p) => a + p.organic, 0);
  const direct = state.ga4DailySeries.reduce((a, p) => a + p.direct, 0);
  const unassigned = state.ga4DailySeries.reduce((a, p) => a + p.unassigned, 0);
  const totalGa4Sessions = paidSocial + organic + direct + unassigned;
  const paidSharePct =
    totalGa4Sessions > 0 ? (paidSocial / totalGa4Sessions) * 100 : 0;

  const gscTotalClicks = state.gscPages.reduce((a, p) => a + p.clicks90d, 0);
  const gscTotalImpr = state.gscPages.reduce((a, p) => a + p.impressions90d, 0);
  const gscCtr = gscTotalImpr > 0 ? (gscTotalClicks / gscTotalImpr) * 100 : 0;
  const indexedCount = state.gscPages.filter((p) => p.indexStatus === 'Indexed').length;

  const hasDelivery = totalSpend > 0;
  let items: BenchmarkMetricItem[] = [];

  if (context === 'brief') {
    items = [
      {
        label: 'CPM réel vs cible',
        actual: hasDelivery ? formatMoney(actualCpm, currency) : '—',
        target: formatMoney(benchmarks.baseCpmEur, currency),
        status: !hasDelivery ? 'idle' : actualCpm <= benchmarks.baseCpmEur * 1.15 ? 'ok' : 'warn',
        statusLabel: !hasDelivery ? 'En attente' : actualCpm <= benchmarks.baseCpmEur * 1.15 ? 'Dans la cible' : 'Élevé',
      },
      {
        label: 'CTR moyen',
        actual: hasDelivery ? `${actualCtr.toFixed(2)}%` : '—',
        target: `${(benchmarks.baseCtr * 100).toFixed(2)}%`,
        status: !hasDelivery ? 'idle' : actualCtr >= benchmarks.baseCtr * 90 ? 'ok' : 'warn',
        statusLabel: !hasDelivery ? 'En attente' : actualCtr >= benchmarks.baseCtr * 90 ? 'Dans la cible' : 'À renforcer',
      },
      {
        label: 'ROAS global',
        actual: hasDelivery ? `${actualRoas.toFixed(2)}x` : '—',
        target: `${benchmarks.targetRoas.toFixed(2)}x`,
        status: !hasDelivery ? 'idle' : actualRoas >= benchmarks.breakEvenRoas ? 'ok' : 'warn',
        statusLabel: !hasDelivery
          ? 'En attente'
          : actualRoas >= benchmarks.targetRoas
            ? 'Rentable'
            : actualRoas >= benchmarks.breakEvenRoas
              ? 'Seuil atteint'
              : 'Sous seuil',
      },
      {
        label: 'Taux conv. site',
        actual: totalClicks > 0 ? `${actualCvr.toFixed(2)}%` : '—',
        target: `${benchmarks.targetCvrPercent.toFixed(2)}%`,
        status: totalClicks === 0 ? 'idle' : actualCvr >= benchmarks.targetCvrPercent * 0.85 ? 'ok' : 'warn',
        statusLabel: totalClicks === 0 ? 'En attente' : actualCvr >= benchmarks.targetCvrPercent * 0.85 ? 'Nominal' : 'Sous indice',
      },
    ];
  } else if (context === 'minisite') {
    items = [
      {
        label: 'Taux de conv. simulé',
        actual: totalClicks > 0 ? `${actualCvr.toFixed(2)}%` : '—',
        target: `${benchmarks.targetCvrPercent.toFixed(2)}%`,
        status: totalClicks === 0 ? 'idle' : actualCvr >= benchmarks.targetCvrPercent * 0.85 ? 'ok' : 'warn',
        statusLabel: totalClicks === 0 ? 'En attente' : actualCvr >= benchmarks.targetCvrPercent * 0.85 ? 'Dans la cible' : 'À optimiser',
      },
      {
        label: 'Panier / valeur cible',
        actual: formatMoney(state.aovEur, currency),
        target: formatMoney(analysis?.suggestedAovEur || state.aovEur, currency),
        status: 'ok',
        statusLabel: 'Calibré',
      },
      {
        label: 'Signaux Retargeting',
        actual: `${state.pixelEventLogs.length} évts`,
        target: state.pixelConnected && state.ga4Connected ? 'Pixel + GA4 actifs' : 'Pixel + GA4 requis',
        status: state.pixelConnected && state.ga4Connected ? 'ok' : 'warn',
        statusLabel: state.pixelConnected && state.ga4Connected ? 'Collecte active' : 'Tracking incomplet',
      },
      {
        label: 'CPA max tolérable',
        actual: totalConv > 0 ? formatMoney(actualCpa, currency) : '—',
        target: formatMoney(benchmarks.maxCpaEur, currency),
        status: totalConv === 0 ? 'idle' : actualCpa <= benchmarks.maxCpaEur ? 'ok' : 'warn',
        statusLabel: totalConv === 0 ? 'En attente' : actualCpa <= benchmarks.maxCpaEur ? 'Maîtrisé' : 'Trop élevé',
      },
    ];
  } else if (context === 'meta') {
    items = [
      {
        label: 'CPM réel vs Indice',
        actual: hasDelivery ? formatMoney(actualCpm, currency) : '—',
        target: formatMoney(benchmarks.baseCpmEur, currency),
        status: !hasDelivery ? 'idle' : actualCpm <= benchmarks.baseCpmEur * 1.15 ? 'ok' : 'warn',
        statusLabel: !hasDelivery ? 'En attente' : actualCpm <= benchmarks.baseCpmEur * 1.15 ? 'Compétitif' : 'Enchère haute',
      },
      {
        label: 'CTR vs Indice',
        actual: hasDelivery ? `${actualCtr.toFixed(2)}%` : '—',
        target: `${(benchmarks.baseCtr * 100).toFixed(2)}%`,
        status: !hasDelivery ? 'idle' : actualCtr >= benchmarks.baseCtr * 90 ? 'ok' : 'warn',
        statusLabel: !hasDelivery ? 'En attente' : actualCtr >= benchmarks.baseCtr * 90 ? 'Attractif' : 'Créa faible',
      },
      {
        label: 'CPC vs Indice',
        actual: totalClicks > 0 ? formatMoney(actualCpc, currency) : '—',
        target: formatMoney(benchmarks.targetCpcEur, currency),
        status: totalClicks === 0 ? 'idle' : actualCpc <= benchmarks.targetCpcEur * 1.15 ? 'ok' : 'warn',
        statusLabel: totalClicks === 0 ? 'En attente' : actualCpc <= benchmarks.targetCpcEur * 1.15 ? 'Dans la cible' : 'Coûteux',
      },
      {
        label: 'ROAS vs Cible',
        actual: hasDelivery ? `${actualRoas.toFixed(2)}x` : '—',
        target: `${benchmarks.targetRoas.toFixed(2)}x`,
        status: !hasDelivery ? 'idle' : actualRoas >= benchmarks.targetRoas ? 'ok' : actualRoas >= benchmarks.breakEvenRoas ? 'ok' : 'warn',
        statusLabel: !hasDelivery ? 'En attente' : actualRoas >= benchmarks.targetRoas ? 'Objectif atteint' : actualRoas >= benchmarks.breakEvenRoas ? 'Break-even' : 'Déficitaire',
      },
      {
        label: 'Répétition moyenne',
        actual: hasDelivery ? avgFreq.toFixed(2) : '—',
        target: '< 2.80',
        status: !hasDelivery ? 'idle' : avgFreq <= 2.8 ? 'ok' : 'warn',
        statusLabel: !hasDelivery ? 'En attente' : avgFreq <= 2.8 ? 'Saine' : 'Fatigue créa',
      },
    ];
  } else if (context === 'ga4') {
    items = [
      {
        label: 'Part Paid Social',
        actual: `${paidSharePct.toFixed(1)}%`,
        target: `${benchmarks.targetPaidSocialSharePercent.toFixed(0)}%`,
        status: totalGa4Sessions === 0 ? 'idle' : paidSharePct >= benchmarks.targetPaidSocialSharePercent * 0.7 ? 'ok' : 'warn',
        statusLabel: paidSharePct > 0 ? 'Mesuré' : 'En attente',
      },
      {
        label: 'Taux conv. Paid',
        actual: totalClicks > 0 ? `${actualCvr.toFixed(2)}%` : '—',
        target: `${benchmarks.targetCvrPercent.toFixed(2)}%`,
        status: totalClicks === 0 ? 'idle' : actualCvr >= benchmarks.targetCvrPercent * 0.85 ? 'ok' : 'warn',
        statusLabel: totalClicks === 0 ? 'En attente' : actualCvr >= benchmarks.targetCvrPercent * 0.85 ? 'Nominal' : 'Sous cible',
      },
      {
        label: 'Revenu attribué',
        actual: formatMoney(totalRev, currency),
        target: formatMoney(state.initialAdCreditEur * benchmarks.targetRoas, currency),
        status: totalRev > 0 ? 'ok' : 'idle',
        statusLabel: totalRev > 0 ? 'Suivi actif' : 'En attente',
      },
      {
        label: 'Trafic Unassigned',
        actual: `${unassigned} sess.`,
        target: '0 sess. (UTM stricts)',
        status: unassigned === 0 ? 'ok' : 'warn',
        statusLabel: unassigned === 0 ? 'Propre' : 'UTM manquants',
      },
    ];
  } else {
    items = [
      {
        label: 'Pages indexées',
        actual: `${indexedCount} / ${state.gscPages.length}`,
        target: `${state.gscPages.length} / ${state.gscPages.length}`,
        status: indexedCount === state.gscPages.length ? 'ok' : 'warn',
        statusLabel: indexedCount === state.gscPages.length ? '100% indexé' : 'Page à corriger',
      },
      {
        label: 'CTR organique',
        actual: `${gscCtr.toFixed(2)}%`,
        target: `${benchmarks.targetOrganicCtrPercent.toFixed(2)}%`,
        status: gscCtr >= benchmarks.targetOrganicCtrPercent * 0.9 ? 'ok' : 'warn',
        statusLabel: gscCtr >= benchmarks.targetOrganicCtrPercent * 0.9 ? 'Dans la cible' : 'Balises à optimiser',
      },
      {
        label: 'Clics SEO 90j',
        actual: gscTotalClicks.toLocaleString('fr-FR'),
        target: `${Math.round(gscTotalImpr * (benchmarks.targetOrganicCtrPercent / 100)).toLocaleString('fr-FR')} est.`,
        status: 'ok',
        statusLabel: 'Suivi actif',
      },
    ];
  }

  return (
    <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-[#1E293B]">
        <div className="flex items-center gap-2 text-xs">
          <Activity className="w-3.5 h-3.5 text-[#059669] dark:text-emerald-400 shrink-0" />
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Indices temps réel
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-600 dark:text-slate-300 truncate max-w-[340px]">
            {brandLabel}
          </span>
        </div>
        <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
          Jour {state.currentDay} · Devise {currency}
        </div>
      </div>

      <div
        className={`grid grid-cols-2 ${
          items.length >= 5 ? 'lg:grid-cols-5' : items.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        } gap-3 pt-2.5`}
      >
        {items.map((item) => (
          <div
            key={item.label}
            className="flex flex-col justify-between gap-1 pr-2 border-r last:border-r-0 border-slate-100 dark:border-[#1E293B]"
          >
            <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">{item.label}</span>
              <span
                className={`font-medium shrink-0 ${
                  item.status === 'ok'
                    ? 'text-[#059669] dark:text-emerald-400'
                    : item.status === 'warn'
                      ? 'text-[#D97706] dark:text-amber-400'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {item.statusLabel}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100">
                {item.actual}
              </span>
              <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                Cible {item.target}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
