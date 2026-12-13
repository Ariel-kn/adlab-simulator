import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Globe,
  Search,
  Send,
} from 'lucide-react';
import { SimulatorState } from '../types/simulator';
import { BrandLiveBenchmarksBar } from './BrandLiveBenchmarksBar';
import { StatusBadge } from './StatusBadge';

interface GscTabProps {
  state: SimulatorState;
  onUpdatePage: (path: string, patch: { title: string; metaDescription: string; h1: string }) => void;
  onRequestIndexing: (path: string) => void;
}

type GscSection = 'performance' | 'inspection' | 'pages';

export function GscTab({ state, onUpdatePage, onRequestIndexing }: GscTabProps) {
  const defaultSelected =
    state.gscPages.find((p) => p.indexStatus !== 'Indexed')?.path || state.gscPages[0]?.path || '/';

  const [section, setSection] = useState<GscSection>('performance');
  const [bottomTab, setBottomTab] = useState<'queries' | 'pages'>('queries');
  const [selectedPath, setSelectedPath] = useState(defaultSelected);
  const [showClicks, setShowClicks] = useState(true);
  const [showImpressions, setShowImpressions] = useState(true);
  const [showCtr, setShowCtr] = useState(false);
  const [showPosition, setShowPosition] = useState(false);

  const selectedPage =
    state.gscPages.find((p) => p.path === selectedPath) || state.gscPages[0];

  const [titleDraft, setTitleDraft] = useState(selectedPage?.title || '');
  const [metaDraft, setMetaDraft] = useState(selectedPage?.metaDescription || '');
  const [h1Draft, setH1Draft] = useState(selectedPage?.h1 || '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const match = state.gscPages.find((p) => p.path === selectedPath);
    const target =
      match ||
      state.gscPages.find((p) => p.indexStatus !== 'Indexed') ||
      state.gscPages[0];
    if (target) {
      if (!match) setSelectedPath(target.path);
      setTitleDraft(target.title);
      setMetaDraft(target.metaDescription);
      setH1Draft(target.h1);
    }
  }, [state.gscPages, selectedPath]);

  const brandName =
    state.brandProfile.applyToMiniSite && state.brandProfile.analysis?.companyName
      ? state.brandProfile.analysis.companyName
      : state.scenarioName;

  const domainHost = (() => {
    if (state.brandProfile.applyToMiniSite && state.brandProfile.websiteUrl) {
      try {
        const parsed = new URL(
          state.brandProfile.websiteUrl.startsWith('http')
            ? state.brandProfile.websiteUrl
            : `https://${state.brandProfile.websiteUrl}`
        );
        return parsed.hostname.replace(/^www\./, '');
      } catch {
        // fallback below
      }
    }
    const slug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'entreprise';
    return `${slug}.fr`;
  })();

  function selectPage(path: string) {
    setSelectedPath(path);
    const found = state.gscPages.find((p) => p.path === path);
    if (found) {
      setTitleDraft(found.title);
      setMetaDraft(found.metaDescription);
      setH1Draft(found.h1);
      setSavedNotice(false);
    }
  }

  const totalClicks = state.gscPages.reduce((a, p) => a + p.clicks90d, 0);
  const totalImpr = state.gscPages.reduce((a, p) => a + p.impressions90d, 0);
  const avgCtr = totalImpr > 0 ? (totalClicks / totalImpr) * 100 : 0;
  const avgPos =
    state.gscPages.length > 0
      ? state.gscPages.reduce((a, p) => a + p.avgPosition, 0) / state.gscPages.length
      : 12.0;
  const indexedCount = state.gscPages.filter((p) => p.indexStatus === 'Indexed').length;

  const recentGsc = state.gscDailySeries.slice(-30);
  const maxImpr = Math.max(100, ...recentGsc.map((d) => d.impressions));
  const maxClicks = Math.max(20, ...recentGsc.map((d) => d.clicks));

  function handleExportGscCsv() {
    const header = ['Requete', 'Page cible', 'Clics', 'Impressions', 'CTR (%)', 'Position'];
    const rows = state.gscQueries.map((q) => [
      q.query,
      q.targetPath,
      String(q.clicks),
      String(q.impressions),
      q.ctrPercent.toFixed(2),
      q.position.toFixed(1),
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
    a.download = `search_console_${domainHost.replace(/[^a-z0-9]+/g, '_')}_J${state.currentDay}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const svgW = 720;
  const svgH = 200;
  const padL = 38;
  const padR = 38;
  const padT = 14;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  function buildLine(values: number[], maxVal: number) {
    if (values.length === 0) return '';
    return values
      .map((v, i) => {
        const x = padL + (values.length === 1 ? plotW / 2 : (i / (values.length - 1)) * plotW);
        const y = padT + plotH - (v / maxVal) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  const clicksLine = buildLine(
    recentGsc.map((d) => d.clicks),
    maxClicks
  );
  const imprLine = buildLine(
    recentGsc.map((d) => d.impressions),
    maxImpr
  );

  return (
    <div className="space-y-5">
      <BrandLiveBenchmarksBar state={state} context="gsc" />

      {/* Authentic Google Search Console Header */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#FAFAFA] dark:bg-[#162032] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#EEF2FF] dark:bg-indigo-950/50 border border-[#C7D2FE] dark:border-indigo-800/60 flex items-center justify-center text-[#4F46E5] dark:text-indigo-400 shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-[#4F46E5] dark:text-indigo-400">
                  Google Search Console
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-slate-700 dark:text-slate-300">
                  https://{domainHost}/
                </span>
              </div>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Performances dans les résultats de recherche & Indexation
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-slate-700 dark:text-slate-200">
              Indexées : {indexedCount}/{state.gscPages.length}
            </span>
            <button
              type="button"
              onClick={handleExportGscCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exporter (.csv)</span>
            </button>
          </div>
        </div>

        {/* GSC Sub-Navigation Tabs */}
        <div className="px-5 bg-white dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-6 text-xs overflow-x-auto">
          {(
            [
              ['performance', 'Performances (Résultats de recherche)'],
              ['inspection', 'Inspection d’URL'],
              ['pages', `Indexation · Pages (${state.gscPages.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`py-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
                section === id
                  ? 'border-[#4285F4] text-[#4285F4] dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Authentic 4 Clickable GSC Metric Cards */}
        {section === 'performance' && (
          <div>
            <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setShowClicks((v) => !v)}
                className={`text-left p-5 border-r border-[#E2E8F0] dark:border-[#1E293B] transition-colors ${
                  showClicks
                    ? 'bg-[#4285F4] text-white'
                    : 'bg-white dark:bg-[#0F172A] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162032]'
                }`}
              >
                <div
                  className={`text-xs font-medium ${
                    showClicks ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Clics totaux
                </div>
                <div className="text-2xl font-bold font-mono-num mt-1">
                  {totalClicks.toLocaleString('fr-FR')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowImpressions((v) => !v)}
                className={`text-left p-5 border-r border-[#E2E8F0] dark:border-[#1E293B] transition-colors ${
                  showImpressions
                    ? 'bg-[#5E35B1] text-white'
                    : 'bg-white dark:bg-[#0F172A] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162032]'
                }`}
              >
                <div
                  className={`text-xs font-medium ${
                    showImpressions ? 'text-purple-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Impressions totales
                </div>
                <div className="text-2xl font-bold font-mono-num mt-1">
                  {totalImpr.toLocaleString('fr-FR')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowCtr((v) => !v)}
                className={`text-left p-5 border-r border-[#E2E8F0] dark:border-[#1E293B] transition-colors ${
                  showCtr
                    ? 'bg-[#00897B] text-white'
                    : 'bg-white dark:bg-[#0F172A] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162032]'
                }`}
              >
                <div
                  className={`text-xs font-medium ${
                    showCtr ? 'text-teal-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  CTR moyen
                </div>
                <div className="text-2xl font-bold font-mono-num mt-1">{avgCtr.toFixed(2)}%</div>
              </button>

              <button
                type="button"
                onClick={() => setShowPosition((v) => !v)}
                className={`text-left p-5 transition-colors ${
                  showPosition
                    ? 'bg-[#E65100] text-white'
                    : 'bg-white dark:bg-[#0F172A] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#162032]'
                }`}
              >
                <div
                  className={`text-xs font-medium ${
                    showPosition ? 'text-orange-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Position moyenne
                </div>
                <div className="text-2xl font-bold font-mono-num mt-1">{avgPos.toFixed(1)}</div>
              </button>
            </div>

            {/* Dual-Axis SVG Performance Line Chart */}
            <div className="p-5">
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full min-w-[600px] h-52 overflow-visible"
                  role="img"
                  aria-label="Graphique Google Search Console Clics et Impressions"
                >
                  {[0, 0.5, 1].map((ratio) => {
                    const y = padT + plotH - ratio * plotH;
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          x2={svgW - padR}
                          y1={y}
                          y2={y}
                          className="stroke-[#E2E8F0] dark:stroke-[#1E293B]"
                          strokeDasharray={ratio > 0 ? '3 3' : undefined}
                        />
                        {showClicks && (
                          <text
                            x={padL - 6}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-[#4285F4] dark:fill-blue-400 text-[10px] font-mono-num"
                          >
                            {Math.round(maxClicks * ratio)}
                          </text>
                        )}
                        {showImpressions && (
                          <text
                            x={svgW - padR + 6}
                            y={y + 3}
                            textAnchor="start"
                            className="fill-[#5E35B1] dark:fill-violet-400 text-[10px] font-mono-num"
                          >
                            {Math.round(maxImpr * ratio)}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {showImpressions && (
                    <polyline
                      fill="none"
                      stroke="#7C3AED"
                      strokeWidth="2"
                      points={imprLine}
                    />
                  )}
                  {showClicks && (
                    <polyline
                      fill="none"
                      stroke="#4285F4"
                      strokeWidth="2.4"
                      points={clicksLine}
                    />
                  )}

                  {recentGsc.map((pt, i) => {
                    const showLabel =
                      i === 0 ||
                      i === Math.floor(recentGsc.length / 2) ||
                      i === recentGsc.length - 1;
                    if (!showLabel) return null;
                    const x =
                      padL +
                      (recentGsc.length === 1 ? plotW / 2 : (i / (recentGsc.length - 1)) * plotW);
                    return (
                      <text
                        key={`${pt.dateLabel}-${i}`}
                        x={x}
                        y={svgH - 6}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono-num"
                      >
                        {pt.dateLabel}
                      </text>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* URL Inspection & Indexation Section */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-5 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#162032] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pages explorées & couverture
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Sélectionnez une URL
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
            {state.gscPages.map((page) => (
              <button
                key={page.path}
                type="button"
                onClick={() => {
                  selectPage(page.path);
                  if (section === 'pages') setSection('inspection');
                }}
                className={`w-full text-left px-5 py-3.5 transition-colors flex items-start justify-between gap-3 ${
                  selectedPath === page.path
                    ? 'bg-[#EEF2FF]/70 dark:bg-indigo-950/35'
                    : 'hover:bg-slate-50 dark:hover:bg-[#162032]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {page.path}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {page.title}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-1">
                    {page.clicks90d} clics · Pos. {page.avgPosition.toFixed(1)}
                  </div>
                </div>
                <StatusBadge status={page.indexStatus} />
              </button>
            ))}
          </div>
        </section>

        {selectedPage && (
          <section className="xl:col-span-7 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
            {/* Authentic Google URL Inspection Banner */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC] dark:bg-[#162032]">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <Globe className="w-4 h-4 text-[#4285F4] dark:text-blue-400" />
                <span>Inspection de l’URL :</span>
                <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                  https://{domainHost}
                  {selectedPage.path}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdatePage(selectedPage.path, {
                    title: titleDraft,
                    metaDescription: metaDraft,
                    h1: h1Draft,
                  });
                  onRequestIndexing(selectedPage.path);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#4285F4] hover:bg-[#3367D6] rounded-md transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Demander l’indexation</span>
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Google Indexing Verdict Card */}
              <div
                className={`p-4 rounded-lg border flex items-start gap-3 ${
                  selectedPage.indexStatus === 'Indexed'
                    ? 'bg-[#ECFDF5]/60 dark:bg-emerald-950/35 border-[#A7F3D0] dark:border-emerald-800/60 text-[#065F46] dark:text-emerald-300'
                    : 'bg-[#FFFBEB] dark:bg-amber-950/35 border-[#FDE68A] dark:border-amber-800/60 text-[#92400E] dark:text-amber-300'
                }`}
              >
                {selectedPage.indexStatus === 'Indexed' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-[#D97706] dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="text-xs space-y-1">
                  <div className="font-semibold text-sm">
                    {selectedPage.indexStatus === 'Indexed'
                      ? 'L’URL est sur Google'
                      : 'L’URL n’est pas sur Google'}
                  </div>
                  <div>
                    {selectedPage.indexStatus === 'Indexed'
                      ? 'Cette page est indexée et peut apparaître dans les résultats de recherche Google.'
                      : `Statut : ${selectedPage.indexStatus}. Corrigez les balises SEO ci-dessous puis cliquez sur « Demander l’indexation ».`}
                  </div>
                  {selectedPage.issues.length > 0 && (
                    <ul className="list-disc pl-4 pt-1 space-y-0.5">
                      {selectedPage.issues.map((iss, idx) => (
                        <li key={idx}>{iss}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* SERP Snippet Preview (adapts cleanly to Dark Mode per user confirmation) */}
              <div className="p-4 bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Aperçu résultats Google (SERP)
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 font-mono-num">
                  https://{domainHost}
                  {selectedPage.path}
                </div>
                <div className="text-sm font-medium text-[#1A0DAB] dark:text-[#93C5FD] leading-snug">
                  {titleDraft || 'Titre manquant'}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {metaDraft ||
                    'Aucune meta description définie — Google génère un extrait automatique peu optimisé.'}
                </div>
              </div>

              {/* On-Page SEO Tag Editor */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdatePage(selectedPage.path, {
                    title: titleDraft,
                    metaDescription: metaDraft,
                    h1: h1Draft,
                  });
                  setSavedNotice(true);
                  setTimeout(() => setSavedNotice(false), 2000);
                }}
                className="space-y-3"
              >
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label className="font-medium text-slate-700 dark:text-slate-300">
                      Balise Title (idéal 45–60 car.)
                    </label>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">
                      {titleDraft.length} car.
                    </span>
                  </div>
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label className="font-medium text-slate-700 dark:text-slate-300">
                      Meta Description (idéal 120–155 car.)
                    </label>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">
                      {metaDraft.length} car.
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={metaDraft}
                    onChange={(e) => setMetaDraft(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Titre principal H1
                  </label>
                  <input
                    type="text"
                    value={h1Draft}
                    onChange={(e) => setH1Draft(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#1E293B] text-slate-900 dark:text-slate-100 rounded-lg"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  {savedNotice ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[#059669] dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Balises sauvegardées
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Après sauvegarde, demandez l’indexation puis avancez le temps (+24h / +7j).
                    </span>
                  )}
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] border border-transparent dark:border-[#1E293B] hover:bg-slate-200 dark:hover:bg-slate-800 rounded-md"
                  >
                    Enregistrer les balises
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}
      </div>

      {/* Bottom Search Console Tabs: Requêtes / Pages */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-5 bg-[#F8FAFC] dark:bg-[#162032] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-6 text-xs">
          <button
            type="button"
            onClick={() => setBottomTab('queries')}
            className={`py-3 font-medium border-b-2 transition-colors ${
              bottomTab === 'queries'
                ? 'border-[#4285F4] text-[#4285F4] dark:text-blue-400 font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Requêtes principales ({state.gscQueries.length})
          </button>
          <button
            type="button"
            onClick={() => setBottomTab('pages')}
            className={`py-3 font-medium border-b-2 transition-colors ${
              bottomTab === 'pages'
                ? 'border-[#4285F4] text-[#4285F4] dark:text-blue-400 font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Pages ({state.gscPages.length})
          </button>
        </div>

        <div className="overflow-x-auto">
          {bottomTab === 'queries' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5 font-medium">Requête principale</th>
                  <th className="py-2.5 px-4 font-medium">Page cible</th>
                  <th className="py-2.5 px-4 font-medium text-right">Clics</th>
                  <th className="py-2.5 px-4 font-medium text-right">Impressions</th>
                  <th className="py-2.5 px-4 font-medium text-right">CTR</th>
                  <th className="py-2.5 px-5 font-medium text-right">Position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {state.gscQueries.map((q) => (
                  <tr key={q.query} className="hover:bg-slate-50 dark:hover:bg-[#162032]">
                    <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                      {q.query}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-600 dark:text-slate-400">
                      {q.targetPath}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#4285F4] dark:text-blue-400">
                      {q.clicks}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {q.impressions.toLocaleString('fr-FR')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {q.ctrPercent.toFixed(2)}%
                    </td>
                    <td className="py-3 px-5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {q.position.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5 font-medium">Page</th>
                  <th className="py-2.5 px-4 font-medium">Statut d’indexation</th>
                  <th className="py-2.5 px-4 font-medium text-right">Clics</th>
                  <th className="py-2.5 px-4 font-medium text-right">Impressions</th>
                  <th className="py-2.5 px-5 font-medium text-right">Position moy.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {state.gscPages.map((p) => (
                  <tr
                    key={p.path}
                    className="hover:bg-slate-50 dark:hover:bg-[#162032] cursor-pointer"
                    onClick={() => selectPage(p.path)}
                  >
                    <td className="py-3 px-5 font-mono-num font-medium text-[#4285F4] dark:text-blue-400">
                      {p.path}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={p.indexStatus} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      {p.clicks90d}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {p.impressions90d.toLocaleString('fr-FR')}
                    </td>
                    <td className="py-3 px-5 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {p.avgPosition.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
