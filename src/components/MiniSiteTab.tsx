import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Code2,
  Eye,
  ShoppingBag,
  Unplug,
  Zap,
} from 'lucide-react';
import { formatMoney } from '../lib/currency';
import { BrandLiveBenchmarksBar } from './BrandLiveBenchmarksBar';
import { ProductIllustration } from './ProductIllustration';
import { StatusBadge } from './StatusBadge';
import { PixelEventLog, SimulatorState, WorkspaceTab } from '../types/simulator';

interface MiniSiteTabProps {
  state: SimulatorState;
  onSetPixelConnected: (connected: boolean) => void;
  onSetGa4Connected: (connected: boolean) => void;
  onFireEvent: (
    eventName: PixelEventLog['eventName'],
    pagePath: string,
    valueEur?: number,
    markTested?: boolean
  ) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

export function MiniSiteTab({
  state,
  onSetPixelConnected,
  onSetGa4Connected,
  onFireEvent,
  onNavigateTab,
}: MiniSiteTabProps) {
  const [activePagePath, setActivePagePath] = useState(state.miniSitePages[0]?.path || '/');
  const [showSnippet, setShowSnippet] = useState(false);

  useEffect(() => {
    if (!state.miniSitePages.some((p) => p.path === activePagePath)) {
      setActivePagePath(state.miniSitePages[0]?.path || '/');
    }
  }, [state.miniSitePages, activePagePath]);

  const displayBrandName =
    state.brandProfile.applyToMiniSite && state.brandProfile.analysis?.companyName
      ? state.brandProfile.analysis.companyName
      : state.scenarioName;

  const currentPage =
    state.miniSitePages.find((p) => p.path === activePagePath) || state.miniSitePages[0];

  function handleRunTrackingTest() {
    onFireEvent('PageView', activePagePath, undefined, true);
    onFireEvent('ViewContent', activePagePath, state.aovEur, true);
  }

  const currency = state.currency || 'EUR';

  return (
    <div className="space-y-6">
      <BrandLiveBenchmarksBar state={state} context="minisite" />

      {/* Tracking Installation Bar */}
      <section className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
              <span>Module 2 · Infrastructure Tracking</span>
              <span aria-hidden="true">·</span>
              <span>Site de test interactif</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Mini-Site & Déploiement Pixel Meta / GA4
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Connectez vos balises ci-dessous avant de lancer vos publicités, puis testez la remontée des événements en naviguant sur le mini-site.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSnippet((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162032] border border-transparent dark:border-[#1E293B] hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{showSnippet ? 'Masquer le code' : 'Voir le code balise'}</span>
            </button>
            <button
              type="button"
              onClick={handleRunTrackingTest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#059669] hover:bg-[#047857] rounded-lg transition-colors whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Test d’événements</span>
            </button>
          </div>
        </div>

        {/* Two tracking connectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5">
          <div className="p-4 border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg bg-[#F8FAFC] dark:bg-[#162032] flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pixel Meta</span>
                <StatusBadge status={state.pixelConnected ? 'Connecté' : 'Non connecté'} />
              </div>
              <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-1">
                ID : {state.pixelId}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Indispensable pour que Meta Ads mesure les conversions et optimise la phase d’apprentissage.
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetPixelConnected(!state.pixelConnected)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                state.pixelConnected
                  ? 'bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'bg-[#1877F2] text-white hover:bg-[#1565D8]'
              }`}
            >
              {state.pixelConnected ? 'Déconnecter' : 'Connecter le Pixel'}
            </button>
          </div>

          <div className="p-4 border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg bg-[#F8FAFC] dark:bg-[#162032] flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Google Analytics 4
                </span>
                <StatusBadge status={state.ga4Connected ? 'Connecté' : 'Non connecté'} />
              </div>
              <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-1">
                ID de mesure : {state.ga4MeasurementId}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Requis pour suivre les sessions, canaux UTM (Paid Social vs Unassigned) et revenus.
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetGa4Connected(!state.ga4Connected)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                state.ga4Connected
                  ? 'bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'bg-[#E37400] text-white hover:bg-[#C96500]'
              }`}
            >
              {state.ga4Connected ? 'Déconnecter' : 'Connecter GA4'}
            </button>
          </div>
        </div>

        {showSnippet && (
          <div className="mt-4 p-4 bg-slate-900 dark:bg-[#0B1120] border border-slate-800 text-slate-100 rounded-lg font-mono-num text-xs overflow-x-auto space-y-1">
            <div className="text-slate-400">{`<!-- Balise simulée <head> de ${displayBrandName} -->`}</div>
            <div>{`<script>fbq('init', '${state.pixelId}'); fbq('track', 'PageView');</script>`}</div>
            <div>{`<script async src="https://www.googletagmanager.com/gtag/js?id=${state.ga4MeasurementId}"></script>`}</div>
            <div>{`<script>gtag('config', '${state.ga4MeasurementId}');</script>`}</div>
          </div>
        )}
      </section>

      {/* Interactive Storefront Browser Mockup + Event Debugger */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Mini-Site */}
        <section className="xl:col-span-7 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
          {/* Browser Chrome */}
          <div className="bg-slate-100 dark:bg-[#162032] border-b border-[#E2E8F0] dark:border-[#1E293B] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {state.miniSitePages.map((page) => (
                <button
                  key={page.path}
                  type="button"
                  onClick={() => {
                    setActivePagePath(page.path);
                    onFireEvent('PageView', page.path, undefined, false);
                  }}
                  className={`px-2.5 py-1 text-xs font-mono-num rounded transition-colors whitespace-nowrap ${
                    activePagePath === page.path
                      ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-600 font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {page.path}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              Panier ({state.miniSiteCartCount})
            </span>
          </div>

          {/* Storefront Content */}
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-[#1E293B]">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {displayBrandName}
                  {state.brandProfile.applyToMiniSite && state.brandProfile.analysis?.sector
                    ? ` · ${state.brandProfile.analysis.sector}`
                    : ''}
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {currentPage?.h1}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {currentPage?.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const evtName = state.scenarioId === 'ecommerce' ? 'Purchase' : 'Lead';
                  onFireEvent(evtName, '/merci', state.aovEur, true);
                  setActivePagePath('/merci');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-[#059669] hover:bg-slate-800 dark:hover:bg-[#047857] rounded-lg transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Simuler {state.conversionLabel} ({formatMoney(state.aovEur, currency, { compactZeroDecimals: true })})</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {state.products.map((prod) => (
                <div
                  key={prod.id}
                  className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-3.5 flex flex-col justify-between gap-3 bg-white dark:bg-[#162032]"
                >
                  <div>
                    <ProductIllustration
                      kind={prod.visualKind}
                      accentColor={prod.accentColor}
                      label={prod.name}
                      className="w-full h-32 mb-3"
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{prod.category}</div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {prod.name}
                        </div>
                      </div>
                      <span className="text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 shrink-0">
                        {formatMoney(prod.priceEur, currency, { compactZeroDecimals: true })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{prod.shortDesc}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#1E293B]">
                    <button
                      type="button"
                      onClick={() => onFireEvent('ViewContent', activePagePath, prod.priceEur, true)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#0F172A] hover:bg-slate-200 dark:hover:bg-slate-800 rounded-md transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Voir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onFireEvent('AddToCart', '/panier', prod.priceEur, true)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1877F2] hover:bg-[#1565D8] rounded-md transition-colors"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Ajouter</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Live Event Debugger */}
        <section className="xl:col-span-5 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                <span>Journal des événements en direct</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Vérifie les signaux captés par le Pixel Meta et GA4.
              </p>
            </div>
            {state.trackingTested && (
              <button
                type="button"
                onClick={() => onNavigateTab('meta')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1877F2] dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <span>Aller sur Meta Ads</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!state.pixelConnected && !state.ga4Connected && (
            <div className="p-3 bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900/60 rounded-lg text-xs text-[#DC2626] dark:text-red-300 flex items-start gap-2">
              <Unplug className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Aucune balise connectée : les événements ci-dessous restent bloqués localement et ne remontent pas dans Meta Ads ni GA4.
              </span>
            </div>
          )}

          {state.pixelEventLogs.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aucun événement déclenché pour l’instant. Cliquez sur « Test d’événements » ou interagissez avec un produit du Mini-Site.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-medium">Événement</th>
                    <th className="py-2 px-2 font-medium">Page</th>
                    <th className="py-2 px-2 font-medium text-right">Valeur</th>
                    <th className="py-2 pl-2 font-medium text-right">Pixel / GA4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B] font-mono-num">
                  {state.pixelEventLogs.map((evt) => (
                    <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-[#162032]">
                      <td className="py-2 pr-2 font-medium text-slate-900 dark:text-slate-100">
                        {evt.eventName}
                      </td>
                      <td className="py-2 px-2 text-slate-600 dark:text-slate-300">{evt.pagePath}</td>
                      <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                        {evt.valueEur ? formatMoney(evt.valueEur, currency, { compactZeroDecimals: true }) : '—'}
                      </td>
                      <td className="py-2 pl-2 text-right whitespace-nowrap">
                        <span
                          className={
                            evt.pixelCaptured
                              ? 'text-[#059669] dark:text-emerald-400'
                              : 'text-[#DC2626] dark:text-red-400'
                          }
                        >
                          {evt.pixelCaptured ? 'PX✓' : 'PX✗'}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600 mx-1">/</span>
                        <span
                          className={
                            evt.ga4Captured
                              ? 'text-[#059669] dark:text-emerald-400'
                              : 'text-[#DC2626] dark:text-red-400'
                          }
                        >
                          {evt.ga4Captured ? 'GA✓' : 'GA✗'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
