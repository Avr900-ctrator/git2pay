import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { Invoice } from '@/lib/types';
import { newInvoiceId } from '@/lib/types';

const KEY = 'git2pay:draft:v1';

export function encodeInvoice(invoice: Invoice): string {
  return compressToEncodedURIComponent(JSON.stringify(invoice));
}

export function decodeInvoice(payload: string): Invoice | null {
  try {
    const json = decompressFromEncodedURIComponent(payload);
    if (!json) return null;
    const parsed = JSON.parse(json) as Invoice;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function draftFromInvoice(invoice: Partial<Invoice>): Invoice {
  const id = invoice.id ?? newInvoiceId();
  const now = new Date();
  const due = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  return {
    version: 1,
    currency: invoice.currency ?? 'USD',
    notes: invoice.notes,
    rails: invoice.rails ?? [],
    pow: invoice.pow ?? null,
    id,
    number: invoice.number ?? 'INV-' + id.slice(-6).toUpperCase(),
    issueDate: invoice.issueDate ?? now.toISOString().slice(0, 10),
    dueDate: invoice.dueDate ?? due.toISOString().slice(0, 10),
    sender: invoice.sender ?? { name: '', country: '' },
    client: invoice.client ?? { name: '', country: '' },
    items: invoice.items ?? [],
  };
}

export function saveDraft(invoice: Invoice): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(KEY, JSON.stringify(invoice));
  } catch {
    // storage unavailable (private mode) — draft simply won't persist
  }
}

export function loadDraft(): Invoice | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Invoice;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}
