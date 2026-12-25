'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Copy, Check, ExternalLink, FileDown, ShieldCheck, GitPullRequest, Loader2,
  Wallet, AlertTriangle, Sparkles,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useSearchParams } from 'next/navigation';
import type { CompliancePack, Invoice, SettlementRail } from '@/lib/types';
import { formatMoney, invoiceTotals } from '@/lib/types';
import { decodeInvoice } from '@/lib/payload';
import { buildCompliancePack } from '@/lib/jurisdictions/registry';
import { downloadInvoicePdf } from '@/lib/pdf';

function CopyField({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`truncate text-sm ${mono ? 'font-mono' : ''}`}>{value}</p>
      </div>
      <Button variant="outline" size="sm" onClick={copy} className="shrink-0">
        {copied ? <Check className="h-4 w-4 text-teal-400" /> : <Copy className="h-4 w-4" />}
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

function InvoiceView({ invoice }: { invoice: Invoice }) {
  const pack: CompliancePack = useMemo(
    () => buildCompliancePack(invoice.sender.country || 'OTHER', invoice.client.country || 'OTHER', invoice.sender, invoice.client),
    [invoice]
  );
  const { total } = invoiceTotals(invoice.items);
  const [pdfError, setPdfError] = useState<string | null>(null);

  function downloadPdf() {
    setPdfError(null);
    try {
      downloadInvoicePdf(invoice, pack);
    } catch (e) {
      setPdfError(e instanceof Error ? e.message : 'PDF generation failed.');
    }
  }

  const bank = invoice.rails.find((r): r is Extract<SettlementRail, { type: 'bank' }> => r.type === 'bank');
  const links = invoice.rails.filter((r): r is Extract<SettlementRail, { type: 'link' }> => r.type === 'link');
  const crypto = invoice.rails.find((r): r is Extract<SettlementRail, { type: 'crypto' }> => r.type === 'crypto');

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-8">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-xl">{invoice.number}</CardTitle>
              <p className="text-sm text-muted-foreground">
                Issued {invoice.issueDate} · Due {invoice.dueDate}
              </p>
            </div>
            <Badge variant="outline" className="border-teal-500/40 text-teal-300">{invoice.currency}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">From</p>
              <p className="font-medium">{invoice.sender.name || '—'}</p>
              {invoice.sender.taxId && <p className="text-sm text-muted-foreground">Tax ID: {invoice.sender.taxId}</p>}
              <p className="text-sm text-muted-foreground">{invoice.sender.country}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bill to</p>
              <p className="font-medium">{invoice.client.name || '—'}</p>
              {invoice.client.taxId && <p className="text-sm text-muted-foreground">Tax ID: {invoice.client.taxId}</p>}
              <p className="text-sm text-muted-foreground">{invoice.client.country}</p>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            {invoice.items.map((it, i) => (
              <div key={i} className="flex items-start justify-between gap-4 text-sm">
                <span className="text-muted-foreground">{it.description || '—'}</span>
                <span className="shrink-0 font-medium">
                  {formatMoney((it.rate || 0) * (it.quantity || 0), invoice.currency)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="font-semibold">Total due</span>
              <span className="text-2xl font-bold text-teal-300">{formatMoney(total, invoice.currency)}</span>
            </div>
          </div>

          {invoice.pow && (
            <div className="rounded-lg border border-border bg-card/60 p-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                <GitPullRequest className="h-4 w-4 text-teal-400" /> Proof of Work
              </p>
              {invoice.pow.url ? (
                <a
                  href={invoice.pow.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-300 transition-colors hover:bg-teal-500/20"
                >
                  Verified on GitHub <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <Badge variant="secondary" className="mt-2">Self-reported summary</Badge>
              )}
              {invoice.pow.title && <p className="mt-2 text-sm">{invoice.pow.title}</p>}
              {invoice.pow.summary && <p className="mt-1 text-sm text-muted-foreground">{invoice.pow.summary}</p>}
            </div>
          )}

          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Wallet className="h-4 w-4 text-teal-400" /> How to pay
            </p>

            {links.map((l, i) => (
              <a key={i} href={l.url} target="_blank" rel="noreferrer" className="block">
                <Button className="w-full bg-teal-600 text-base hover:bg-teal-500">
                  Pay Now with {l.label} <ExternalLink className="ml-2 h-4 w-4" />
                </Button>
              </a>
            ))}

            {bank && (
              <div className="space-y-2">
                {bank.bankName && <CopyField label="Bank" value={bank.bankName} mono={false} />}
                {bank.accountName && <CopyField label="Account holder" value={bank.accountName} mono={false} />}
                {bank.iban && <CopyField label="IBAN" value={bank.iban} />}
                {bank.swift && <CopyField label="SWIFT / BIC" value={bank.swift} />}
                {bank.routingNumber && <CopyField label="ACH routing number" value={bank.routingNumber} />}
                {bank.accountNumber && <CopyField label="Account number" value={bank.accountNumber} />}
              </div>
            )}

            {crypto && (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row">
                <div className="rounded-lg bg-white p-2">
                  <QRCodeSVG value={crypto.address} size={112} />
                </div>
                <div className="w-full min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {crypto.asset}
                    {crypto.network ? ` · ${crypto.network}` : ''}
                  </p>
                  <p className="mb-2 text-xs text-muted-foreground">Scan with your wallet, or copy the address:</p>
                  <CopyField label={`${crypto.asset} address`} value={crypto.address} />
                </div>
              </div>
            )}

            {invoice.rails.length === 0 && (
              <p className="text-sm text-muted-foreground">The sender has not added payment details yet — ask them to regenerate the link with a settlement rail.</p>
            )}
          </div>

          <Separator />

          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-teal-400" /> Compliance Pack
            </p>
            {pack.notices.map((n, i) => (
              <div key={i} className="rounded-lg border border-teal-500/20 bg-teal-500/5 p-3 text-sm">
                <p className="font-medium text-teal-300">{n.title}</p>
                <p className="mt-1 text-muted-foreground">{n.detail}</p>
              </div>
            ))}
            <Button variant="outline" onClick={downloadPdf} className="w-full">
              <FileDown className="mr-2 h-4 w-4" />
              Download Tax Pack (Invoice PDF + Forms)
            </Button>
            {pdfError && <p className="text-sm text-red-400">{pdfError}</p>}
            <p className="text-xs text-muted-foreground">
              PDF is generated entirely in your browser — no tax IDs are sent to any server.
            </p>
          </div>
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        <Link href="/" className="inline-flex items-center gap-1 transition-colors hover:text-teal-300">
          <Sparkles className="h-3 w-3" /> Generated with git2pay — open-source global invoicing for builders. Create yours in 5 seconds →
        </Link>
      </p>
    </div>
  );
}

function InvoiceLoader() {
  const params = useSearchParams();
  const rawPayload = params.get('p') || '';
  const invoice = useMemo(() => (rawPayload ? decodeInvoice(rawPayload) : null), [rawPayload]);

  if (!invoice) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
        <AlertTriangle className="h-10 w-10 text-amber-400" />
        <h1 className="text-xl font-semibold">Invoice link is invalid or corrupted</h1>
        <p className="text-sm text-muted-foreground">
          The link was truncated or mistyped. Ask the sender to copy the full payment link again — it is one long URL that contains the entire invoice.
        </p>
        <Link href="/">
          <Button variant="outline">Create your own invoice →</Button>
        </Link>
      </div>
    );
  }
  return <InvoiceView invoice={invoice} />;
}

export default function InvoicePage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-background/80 px-4 py-3 backdrop-blur">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-xs font-bold text-white">g2</span>
          <span className="font-semibold tracking-tight">git2pay</span>
        </Link>
      </header>
      <div className="px-4">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-24">
              <Loader2 className="h-8 w-8 animate-spin text-teal-400" />
            </div>
          }
        >
          <InvoiceLoader />
        </Suspense>
      </div>
    </div>
  );
}
