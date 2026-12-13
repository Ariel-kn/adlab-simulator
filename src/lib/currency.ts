import { CurrencyCode } from '../types/simulator';

export const CURRENCY_CONFIG: Record<
  CurrencyCode,
  {
    code: CurrencyCode;
    label: string;
    shortSymbol: string;
    rateFromEur: number;
    decimals: number;
  }
> = {
  EUR: {
    code: 'EUR',
    label: 'Euro (EUR €)',
    shortSymbol: '€',
    rateFromEur: 1,
    decimals: 2,
  },
  XOF: {
    code: 'XOF',
    label: 'Franc CFA (XOF)',
    shortSymbol: 'FCFA',
    rateFromEur: 655.957,
    decimals: 0,
  },
  USD: {
    code: 'USD',
    label: 'Dollar US (USD $)',
    shortSymbol: '$',
    rateFromEur: 1.08,
    decimals: 2,
  },
};

export function fromEur(eurAmount: number, currency: CurrencyCode): number {
  const safe = Number.isFinite(eurAmount) ? eurAmount : 0;
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.EUR;
  const converted = safe * cfg.rateFromEur;
  if (cfg.decimals === 0) {
    return Math.round(converted);
  }
  return Number(converted.toFixed(cfg.decimals));
}

export function toEur(localAmount: number, currency: CurrencyCode): number {
  const safe = Number.isFinite(localAmount) ? localAmount : 0;
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.EUR;
  return Number((safe / cfg.rateFromEur).toFixed(4));
}

export function formatMoney(
  eurAmount: number,
  currency: CurrencyCode,
  options?: { decimals?: number; compactZeroDecimals?: boolean }
): string {
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.EUR;
  const val = fromEur(eurAmount, currency);
  const maxDecimals =
    options?.decimals !== undefined
      ? Math.min(options.decimals, cfg.decimals)
      : cfg.decimals;
  const minDecimals =
    options?.compactZeroDecimals && Math.abs(val - Math.round(val)) < 0.005
      ? 0
      : maxDecimals;

  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  }).format(val);

  if (currency === 'USD') {
    return `${formatted} $`;
  }
  if (currency === 'XOF') {
    return `${formatted} FCFA`;
  }
  return `${formatted} €`;
}

export function getCurrencySuffix(currency: CurrencyCode): string {
  return CURRENCY_CONFIG[currency]?.shortSymbol || '€';
}
