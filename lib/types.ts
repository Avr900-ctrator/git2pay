export type Currency = 'USD' | 'EUR' | 'GBP' | 'USDC' | 'INR' | 'JPY';

export interface InvoiceLineItem {
  description: string;
  rate: number;
  quantity: number;
}

export type SettlementRail =
  | { type: 'bank'; bankName: string; accountName: string; iban?: string; swift?: string; routingNumber?: string; accountNumber?: string; }
  | { type: 'link'; label: string; url: string }
  | { type: 'crypto'; asset: 'USDC' | 'ETH'; network?: string; address: string };

export interface ProofOfWork {
  source: 'github' | 'manual';
  url?: string;
  repo?: string;
  prNumber?: number;
  title?: string;
  summary?: string;
  additions?: number;
  deletions?: number;
  filesChanged?: number;
  commits?: number;
}

export interface Party {
  name: string;
  country: string;
  taxId?: string;
  email?: string;
  address?: string;
}

export interface JurisdictionNotice {
  code: string;
  title: string;
  detail: string;
  clause?: string;
}

export interface Invoice {
  id: string;
  number: string;
  issueDate: string;
  dueDate: string;
  currency: Currency;
  sender: Party;
  client: Party;
  items: InvoiceLineItem[];
  notes?: string;
  rails: SettlementRail[];
  pow: ProofOfWork | null;
  version: 1;
}

export interface CompliancePack {
  notices: JurisdictionNotice[];
  forms: { id: string; title: string; summary: string; fields: { label: string; value: string }[] }[];
}

export const CURRENCIES: { code: Currency; symbol: string; label: string; decimals: number }[] = [
  { code: 'USD', symbol: '$', label: 'US Dollar', decimals: 2 },
  { code: 'EUR', symbol: '€', label: 'Euro', decimals: 2 },
  { code: 'GBP', symbol: '£', label: 'British Pound', decimals: 2 },
  { code: 'USDC', symbol: 'USDC', label: 'USD Coin', decimals: 2 },
  { code: 'INR', symbol: '₹', label: 'Indian Rupee', decimals: 2 },
  { code: 'JPY', symbol: '¥', label: 'Japanese Yen', decimals: 0 },
];

export function currencyMeta(code: Currency) {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

export function formatMoney(amount: number, code: Currency): string {
  const meta = currencyMeta(code);
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return meta.symbol === 'USDC' ? `${formatted} USDC` : `${meta.symbol}${formatted}`;
}

export function invoiceTotals(items: InvoiceLineItem[]) {
  const subtotal = items.reduce((sum, it) => sum + (Number(it.rate) || 0) * (Number(it.quantity) || 0), 0);
  const tax = 0;
  return { subtotal, tax, total: subtotal + tax };
}

export function newInvoiceId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `g2p-${Date.now().toString(36)}-${rand}`;
}
