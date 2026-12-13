import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Search,
  TrendingUp,
} from 'lucide-react';
import { formatMoney, fromEur, getCurrencySuffix } from '../lib/currency';
import { BrandLiveBenchmarksBar } from './BrandLiveBenchmarksBar';
import { SimulatorState, WorkspaceTab } from '../types/simulator';

interface Ga4TabProps {
  state: SimulatorState;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

type Ga4View = 'acquisition' | 'realtime' | 'overview';

export function Ga4Tab({ state, onNavigateTab }: Ga4TabProps) {
  const [view, setView] = useState<Ga4View>('acquisition');
  const [chartType, setChartType] = useState<'line' | 'bars'>('line');
  const [channelSearch, setChannelSearch] = useState('');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const brandName =
    state.brandProfile.applyToMiniSite && state.brandProfile.analysis?.companyName
      ? state.brandProfile.analysis.companyName
      : state.scenarioName;

  const series = state.ga4DailySeries;
  const totalOrganic = series.reduce((a, p) => a + p.organic, 0);
  const totalDirect = series.reduce((a, p) => a + p.direct, 0);
  const totalPaidSocial = series.reduce((a, p) => a + p.paidSocial, 0);
  const totalUnassigned = series.reduce((a, p) => a + p.unassigned, 0);
  const totalSessions = totalOrganic + totalDirect + totalPaidSocial + totalUnassigned;
  const totalUsers = Math.round(totalSessions * 0.84);
  const totalConversions = series.reduce((a, p) => a + p.conversions, 0);
  const totalRevenue = series.reduce((a, p) => a + p.revenue, 0);

  const maxDaySessions = Math.max(
    10,
    ...series.map((p) => p.organic + p.direct + p.paidSocial + p.unassigned)
  );

  const engagedSessions =
    Math.round(totalOrganic * 0.68) +
    Math.round(totalPaidSocial * 0.61) +
    Math.round(totalDirect * 0.56) +
    Math.round(totalUnassigned * 0.52);
  const engagementRate = totalSessions > 0 ? (engagedSessions / totalSessions) * 100 : 0;

  const channelRows = [
    {
      channel: 'Organic Search',
      users: Math.round(totalOrganic * 0.85),
      sessions: totalOrganic,
      engaged: Math.round(totalOrganic * 0.68),
      engRate: 68.0,
      avgDuration: '2m 14s',
      conv: Math.round(totalOrganic * 0.015),
      rev: Math.round(totalOrganic * 0.015) * state.aovEur,
      color: '#4F46E5',
    },
    {
      channel: 'Paid Social',
      users: Math.round(totalPaidSocial * 0.87),
      sessions: totalPaidSocial,
      engaged: Math.round(totalPaidSocial * 0.61),
      engRate: 61.2,
      avgDuration: '1m 38s',
      conv: Math.round(totalPaidSocial * 0.036),
      rev: Math.round(totalPaidSocial * 0.036) * state.aovEur,
      color: '#1A73E8',
    },
    {
      channel: 'Direct',
      users: Math.round(totalDirect * 0.81),
      sessions: totalDirect,
      engaged: Math.round(totalDirect * 0.56),
      engRate: 56.4,
      avgDuration: '1m 29s',
      conv: Math.round(totalDirect * 0.014),
      rev: Math.round(totalDirect * 0.014) * state.aovEur,
      color: '#0F766E',
    },
    {
      channel: 'Unassigned',
      users: Math.round(totalUnassigned * 0.88),
      sessions: totalUnassigned,
      engaged: Math.round(totalUnassigned * 0.52),
      engRate: 52.0,
      avgDuration: '1m 05s',
      conv: Math.round(totalUnassigned * 0.032),
      rev: Math.round(totalUnassigned * 0.032) * state.aovEur,
      color: '#DC2626',
    },
  ].filter((r) =>
    channelSearch.trim()
      ? r.channel.toLowerCase().includes(channelSearch.trim().toLowerCase())
      : true
  );

  const currency = state.currency || 'EUR';

  function handleExportGa4Csv() {
    const curSuffix = getCurrencySuffix(currency);
    const header = [
      'Date',
      'Organic Search',
      'Direct',
      'Paid Social',
      'Unassigned',
      'Total Sessions',
      'Evenements cles',
      `Revenu (${currency} / ${curSuffix})`,
    ];
    const rows = series.map((p) => [
      p.dateLabel,
      String(p.organic),
      String(p.direct),
      String(p.paidSocial),
      String(p.unassigned),
      String(p.organic + p.direct + p.paidSocial + p.unassigned),
      String(p.conversions),
      String(fromEur(p.revenue, currency)),
    ]);
    const csv =
      '\uFEFF' +
      [header, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ga4_acquisition_${state.ga4MeasurementId}_J${state.currentDay}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // SVG line coordinates for GA4 chart
  const svgW = 720;
  const svgH = 210;
  const padL = 36;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  function toPoints(values: number[]) {
    if (values.length === 0) return '';
    return values
      .map((v, i) => {
        const x = padL + (values.length === 1 ? plotW / 2 : (i / (values.length - 1)) * plotW);
        const y = padT + plotH - (v / maxDaySessions) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  const totalLinePts = toPoints(
    series.map((p) => p.organic + p.direct + p.paidSocial + p.unassigned)
  );
  const paidLinePts = toPoints(series.map((p) => p.paidSocial));
  const orgLinePts = toPoints(series.map((p) => p.organic));
  const hoveredPt = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div className="space-y-5">
      <BrandLiveBenchmarksBar state={state} context="ga4" />

      {/* Authentic GA4 Top Property Bar */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#FAFAFA] dark:bg-[#162032] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#FFF3E0] dark:bg-[#E37400]/20 border border-[#FFE0B2] dark:border-[#E37400]/40 flex items-center justify-center text-[#E37400] dark:text-[#FBBF24] shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-[#E37400] dark:text-[#FBBF24]">Google Analytics 4</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">{brandName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-slate-500 dark:text-slate-400">{state.ga4MeasurementId}</span>
              </div>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Acquisition de trafic : Session — Groupe de canaux par défaut
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-700 dark:text-slate-200">
              14j + Jour {state.currentDay}
            </span>
            <button
              type="button"
              onClick={handleExportGa4Csv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#1E293B] rounded-md"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exporter (.csv)</span>
            </button>
            {!state.ga4Connected && (
              <button
                type="button"
                onClick={() => onNavigateTab('minisite')}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#E37400] hover:bg-[#C96500] rounded-md whitespace-nowrap"
              >
                Connecter GA4
              </button>
            )}
          </div>
        </div>

        {/* GA4 Report Sub-Tabs */}
        <div className="px-5 bg-white dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-6 text-xs overflow-x-auto">
          {(
            [
              ['acquisition', 'Acquisition de trafic'],
              ['overview', 'Vue d’ensemble'],
              ['realtime', `Temps réel (${state.pixelEventLogs.length} évts)`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`py-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
                view === id
                  ? 'border-[#1A73E8] text-[#1A73E8] dark:text-[#60A5FA] font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {!state.ga4Connected && (
          <div className="mx-5 mt-4 p-3 bg-[#FFFBEB] dark:bg-[#D97706]/15 border border-[#FDE68A] dark:border-[#D97706]/30 rounded-md text-xs text-[#92400E] dark:text-[#FCD34D] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Balise {state.ga4MeasurementId} déconnectée sur le Mini-Site : aucune nouvelle session ni conversion simulée n’est collectée tant qu’elle n’est pas activée.
            </span>
          </div>
        )}

        {totalUnassigned > 0 && (
          <div className="mx-5 mt-4 p-3 bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#FECACA] dark:border-[#DC2626]/30 rounded-md text-xs text-[#DC2626] dark:text-[#FCA5A5] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>Problème d’attribution :</strong> {totalUnassigned} sessions Meta Ads ont été classées dans <strong>Unassigned</strong> car leurs paramètres UTM sont incomplets.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('meta')}
              className="px-2.5 py-1 text-xs font-medium bg-white dark:bg-[#0B1120] border border-[#FECACA] dark:border-[#DC2626]/40 rounded text-[#DC2626] dark:text-[#FCA5A5] hover:bg-red-50 dark:hover:bg-[#DC2626]/20 whitespace-nowrap"
            >
              Corriger UTM
            </button>
          </div>
        )}

        {/* Authentic GA4 Scorecards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 p-5">
          <div className="p-3 border-t-2 border-[#1A73E8] bg-[#F8FAFC] dark:bg-[#162032] rounded-b-md">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Utilisateurs</div>
            <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
              {totalUsers.toLocaleString('fr-FR')}
            </div>
          </div>
          <div className="p-3 border-t-2 border-[#E37400] bg-[#F8FAFC] dark:bg-[#162032] rounded-b-md">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Sessions</div>
            <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
              {totalSessions.toLocaleString('fr-FR')}
            </div>
          </div>
          <div className="p-3 border-t-2 border-slate-300 dark:border-slate-500 bg-[#F8FAFC] dark:bg-[#162032] rounded-b-md">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Taux d’engagement</div>
            <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
              {engagementRate.toFixed(1)}%
            </div>
          </div>
          <div className="p-3 border-t-2 border-[#1877F2] bg-[#F8FAFC] dark:bg-[#162032] rounded-b-md">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Paid Social</div>
            <div className="text-lg font-bold font-mono-num text-[#1877F2] dark:text-[#60A5FA] mt-1">
              {totalPaidSocial.toLocaleString('fr-FR')}
            </div>
          </div>
          <div className="p-3 border-t-2 border-[#059669] bg-[#F8FAFC] dark:bg-[#162032] rounded-b-md">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Événements clés</div>
            <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
              {totalConversions}
            </div>
          </div>
          <div className="p-3 border-t-2 border-slate-800 dark:border-slate-300 bg-[#F8FAFC] dark:bg-[#162032] rounded-b-md">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Revenu total</div>
            <div className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
              {formatMoney(totalRevenue, currency, { compactZeroDecimals: true })}
            </div>
          </div>
        </div>
      </section>

      {view === 'realtime' ? (
        <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#1A73E8] dark:text-[#60A5FA]" />
                <span>Temps réel · Événements au cours des 30 dernières minutes</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Flux en direct des événements captés par {state.ga4MeasurementId} depuis le Mini-Site et les campagnes.
              </p>
            </div>
            <div className="px-3 py-1.5 bg-[#EFF6FF] dark:bg-[#1877F2]/15 border border-[#BFDBFE] dark:border-[#1877F2]/30 rounded-md text-xs font-mono-num text-[#1A73E8] dark:text-[#60A5FA] font-semibold">
              {state.ga4Connected ? `${Math.max(1, state.pixelEventLogs.filter((e) => e.ga4Captured).length)} utilisateurs actifs` : '0 actif (balise off)'}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-4 font-medium">Nom de l’événement</th>
                  <th className="py-2 px-4 font-medium">Page</th>
                  <th className="py-2 px-4 font-medium">Source / Canal</th>
                  <th className="py-2 px-4 font-medium text-right">Valeur</th>
                  <th className="py-2 px-4 font-medium text-right">Statut GA4</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B] font-mono-num">
                {state.pixelEventLogs.slice(0, 15).map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-[#162032]">
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100">{evt.eventName}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{evt.pagePath}</td>
                    <td className="py-2.5 px-4 font-sans text-slate-600 dark:text-slate-300">{evt.sourceChannel}</td>
                    <td className="py-2.5 px-4 text-right text-slate-800 dark:text-slate-200">
                      {evt.valueEur ? formatMoney(evt.valueEur, currency, { compactZeroDecimals: true }) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <span className={evt.ga4Captured ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#DC2626] dark:text-[#FCA5A5]'}>
                        {evt.ga4Captured ? 'Collecté' : 'Ignoré'}
                      </span>
                    </td>
                  </tr>
                ))}
                {state.pixelEventLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center font-sans text-slate-500 dark:text-slate-400">
                      Aucun événement temps réel enregistré pour le moment. Visitez le Mini-Site ou avancez le temps.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          {/* Authentic GA4 Multi-Line Time-Series & Stacked Channels Chart */}
          <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#1A73E8] dark:text-[#60A5FA]" />
                  <span>Sessions par jour selon le groupe de canaux par défaut</span>
                </h2>
                {hoveredPt && (
                  <p className="text-xs font-mono-num text-slate-600 dark:text-slate-300 mt-0.5">
                    {hoveredPt.dateLabel} : Total {hoveredPt.organic + hoveredPt.direct + hoveredPt.paidSocial + hoveredPt.unassigned} · Organic {hoveredPt.organic} · Paid Social {hoveredPt.paidSocial} · Direct {hoveredPt.direct} · Unassigned {hoveredPt.unassigned}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-[#1A73E8]" /> Total
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-[#1877F2]" /> Paid Social
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-[#4F46E5]" /> Organic
                  </span>
                </div>
                <div className="inline-flex p-0.5 bg-slate-100 dark:bg-[#162032] rounded-md text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChartType('line')}
                    className={`px-2 py-1 rounded ${
                      chartType === 'line' ? 'bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-semibold shadow-xs' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Courbe GA4
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('bars')}
                    className={`px-2 py-1 rounded ${
                      chartType === 'bars' ? 'bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-semibold shadow-xs' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Barres
                  </button>
                </div>
              </div>
            </div>

            {chartType === 'line' ? (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full min-w-[600px] h-52 overflow-visible"
                  role="img"
                  aria-label="Graphique GA4 des sessions quotidiennes"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + plotH - ratio * plotH;
                    const val = Math.round(maxDaySessions * ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          x2={svgW - padR}
                          y1={y}
                          y2={y}
                          stroke="currentColor"
                          className="text-slate-200 dark:text-[#1E293B]"
                          strokeDasharray={ratio > 0 ? '3 3' : undefined}
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono-num"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  <polyline
                    fill="none"
                    stroke="#1A73E8"
                    strokeWidth="2.2"
                    points={totalLinePts}
                  />
                  <polyline
                    fill="none"
                    stroke="#4F46E5"
                    strokeWidth="1.8"
                    points={orgLinePts}
                  />
                  <polyline
                    fill="none"
                    stroke="#1877F2"
                    strokeWidth="2"
                    strokeDasharray="4 2"
                    points={paidLinePts}
                  />

                  {series.map((pt, i) => {
                    const total = pt.organic + pt.direct + pt.paidSocial + pt.unassigned;
                    const x = padL + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
                    const y = padT + plotH - (total / maxDaySessions) * plotH;
                    const showLabel = i === 0 || i === Math.floor(series.length / 2) || i === series.length - 1;
                    return (
                      <g key={`${pt.dateLabel}-${i}`}>
                        <circle
                          cx={x}
                          cy={y}
                          r={hoverIdx === i ? 4.5 : 2.5}
                          fill="#1A73E8"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoverIdx(i)}
                          onMouseLeave={() => setHoverIdx(null)}
                        />
                        {showLabel && (
                          <text
                            x={x}
                            y={svgH - 6}
                            textAnchor="middle"
                            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono-num"
                          >
                            {pt.dateLabel}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <div className="min-w-[620px] h-52 flex items-end gap-1.5 pt-4 pb-1 border-b border-slate-200 dark:border-[#1E293B]">
                  {series.map((pt, idx) => {
                    const orgH = (pt.organic / maxDaySessions) * 100;
                    const dirH = (pt.direct / maxDaySessions) * 100;
                    const paidH = (pt.paidSocial / maxDaySessions) * 100;
                    const unasH = (pt.unassigned / maxDaySessions) * 100;
                    const total = pt.organic + pt.direct + pt.paidSocial + pt.unassigned;

                    return (
                      <div
                        key={`${pt.dateLabel}-${idx}`}
                        className="flex-1 flex flex-col items-center h-full justify-end"
                        title={`${pt.dateLabel} : ${total} sessions (Organic ${pt.organic}, Direct ${pt.direct}, Paid Social ${pt.paidSocial}, Unassigned ${pt.unassigned})`}
                      >
                        <div className="w-full max-w-[20px] h-full flex flex-col justify-end rounded-t overflow-hidden">
                          {unasH > 0 && <div style={{ height: `${unasH}%` }} className="bg-[#DC2626]" />}
                          {paidH > 0 && <div style={{ height: `${paidH}%` }} className="bg-[#1877F2]" />}
                          {dirH > 0 && <div style={{ height: `${dirH}%` }} className="bg-[#0F766E]" />}
                          {orgH > 0 && <div style={{ height: `${orgH}%` }} className="bg-[#4F46E5]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="min-w-[620px] flex justify-between text-[10px] font-mono-num text-slate-400 dark:text-slate-500 pt-1.5">
                  <span>{series[0]?.dateLabel}</span>
                  <span>{series[Math.floor(series.length / 2)]?.dateLabel}</span>
                  <span>{series[series.length - 1]?.dateLabel}</span>
                </div>
              </div>
            )}
          </section>

          {/* Authentic GA4 Acquisition Table */}
          <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  placeholder="Filtrer les canaux..."
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>
              {totalPaidSocial > 0 && totalUnassigned === 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#059669] dark:text-[#34D399]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Attribution UTM propre
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-5 font-semibold">Session — Groupe de canaux par défaut</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Utilisateurs</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Sessions</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Sessions avec eng.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Taux d’eng.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Durée moy.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Événements clés</th>
                    <th className="py-2.5 px-5 font-semibold text-right">Revenu total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {channelRows.map((row) => (
                    <tr key={row.channel} className="hover:bg-slate-50 dark:hover:bg-[#162032]">
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span>{row.channel}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {row.users.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        {row.sessions.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {row.engaged.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-slate-600 dark:text-slate-400">
                        {row.sessions > 0 ? `${row.engRate.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-slate-600 dark:text-slate-400">
                        {row.sessions > 0 ? row.avgDuration : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-slate-900 dark:text-slate-100">{row.conv}</td>
                      <td className="py-3 px-5 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(row.rev, currency, { compactZeroDecimals: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
