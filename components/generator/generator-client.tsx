'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Sparkles, Zap, Globe2, FileDown, Link2, Copy, Check, Trash2, Plus, Loader2,
  ShieldCheck, Landmark, Wallet, QrCode, ExternalLink, GitPullRequest, CircleDollarSign,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { CompliancePack, Currency, Invoice, InvoiceLineItem, Party, ProofOfWork, SettlementRail } from '@/lib/types';
import { CURRENCIES, currencyMeta, formatMoney, invoiceTotals, newInvoiceId } from '@/lib/types';
import { COUNTRIES, buildCompliancePack } from '@/lib/jurisdictions/registry';
import { diffToBullets, fetchGitHubWork, parseGitHubUrl } from '@/lib/github';
import { decodeInvoice, draftFromInvoice, encodeInvoice, loadDraft, saveDraft } from '@/lib/payload';
import { downloadInvoicePdf } from '@/lib/pdf';

function countryLabel(code: string) {
  const c = COUNTRIES.find((x) => x.code === code);
  return c ? `${c.flag} ${c.name}` : code;
}

function partyFor(name: string, country: string, taxId: string): Party {
  return { name, country, taxId: taxId || undefined };
}

function textToLineItems(lines: string[]): InvoiceLineItem[] {
  return lines
    .map((l) => l.replace(/^\s*(?:[-*+•]|\d+[.)])\s*/, '').trim())
    .filter((l) => l.length > 3 && !/^https?:\/\//i.test(l))
    .slice(0, 8)
    .map((description) => ({ description, rate: 100, quantity: 8 }));
}

function urlFallbackItem(url: string): InvoiceLineItem[] {
  return [
    {
      description: `Software development delivered and verified at ${url}`.slice(0, 180),
      rate: 100,
      quantity: 25,
    },
  ];
}

const GITHUB_URL_RE = /github\.com\//i;

export function GeneratorClient() {
  const [hydrated, setHydrated] = useState(false);

  // Step 1 — proof of work: ONE smart box (GitHub URL or plain-text notes)
  const [workInput, setWorkInput] = useState('');
  const [magicLoading, setMagicLoading] = useState(false);

  // Step 2 — parties
  const [senderName, setSenderName] = useState('');
  const [senderCountry, setSenderCountry] = useState('');
  const [senderTaxId, setSenderTaxId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientCountry, setClientCountry] = useState('');
  const [clientTaxId, setClientTaxId] = useState('');

  // Step 3 — line items
  const [items, setItems] = useState<InvoiceLineItem[]>([
    { description: 'Software development — see proof of work', rate: 75, quantity: 8 },
  ]);
  const [currency, setCurrency] = useState<Currency>('USD');

  // Step 4 — settlement
  const [railTab, setRailTab] = useState<'bank' | 'link' | 'crypto'>('bank');
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [iban, setIban] = useState('');
  const [swift, setSwift] = useState('');
  const [routing, setRouting] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [linkLabel, setLinkLabel] = useState('Stripe');
  const [linkUrl, setLinkUrl] = useState('');
  const [cryptoAsset, setCryptoAsset] = useState<'USDC' | 'ETH'>('USDC');
  const [cryptoNetwork, setCryptoNetwork] = useState('');
  const [cryptoAddress, setCryptoAddress] = useState('');

  const [copied, setCopied] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    // Restore a draft or a payload passed via #payload= (used by the share flow)
    const hash = window.location.hash;
    if (hash.startsWith('#payload=')) {
      const inv = decodeInvoice(decodeURIComponent(hash.slice('#payload='.length)));
      if (inv) {
        hydrateFromInvoice(inv);
        window.location.hash = '';
        setHydrated(true);
        return;
      }
    }
    const draft = loadDraft();
    if (draft) hydrateFromInvoice(draft);
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function hydrateFromInvoice(inv: Invoice) {
    setSenderName(inv.sender.name || '');
    setSenderCountry(inv.sender.country || '');
    setSenderTaxId(inv.sender.taxId || '');
    setClientName(inv.client.name || '');
    setClientCountry(inv.client.country || '');
    setClientTaxId(inv.client.taxId || '');
    setItems(inv.items.length ? inv.items : items);
    setCurrency(inv.currency || 'USD');
    const first = inv.rails[0];
    if (first) {
      if (first.type === 'bank') {
        setRailTab('bank'); setBankName(first.bankName || ''); setAccountName(first.accountName || '');
        setIban(first.iban || ''); setSwift(first.swift || ''); setRouting(first.routingNumber || ''); setAccountNumber(first.accountNumber || '');
      } else if (first.type === 'link') {
        setRailTab('link'); setLinkLabel(first.label || 'Stripe'); setLinkUrl(first.url || '');
      } else {
        setRailTab('crypto'); setCryptoAsset(first.asset || 'USDC'); setCryptoNetwork(first.network || ''); setCryptoAddress(first.address || '');
      }
    }
    if (inv.pow?.url) setWorkInput(inv.pow.url);
    else if (inv.pow?.summary) setWorkInput(inv.pow.summary);
  }

  const rails: SettlementRail[] = useMemo(() => {
    const out: SettlementRail[] = [];
    if (railTab === 'bank' && (iban || routing || accountNumber)) {
      out.push({
        type: 'bank',
        bankName, accountName: accountName || senderName,
        iban: iban || undefined, swift: swift || undefined,
        routingNumber: routing || undefined, accountNumber: accountNumber || undefined,
      });
    }
    if (railTab === 'link' && linkUrl) out.push({ type: 'link', label: linkLabel || 'Payment link', url: linkUrl });
    if (railTab === 'crypto' && cryptoAddress) out.push({ type: 'crypto', asset: cryptoAsset, network: cryptoNetwork || undefined, address: cryptoAddress });
    return out;
  }, [railTab, bankName, accountName, senderName, iban, swift, routing, accountNumber, linkLabel, linkUrl, cryptoAsset, cryptoNetwork, cryptoAddress]);

  const pow: ProofOfWork | null = useMemo(() => {
    const lines = workInput.trim().split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return null;
    const first = lines[0];
    if (GITHUB_URL_RE.test(first)) {
      return { source: 'github', url: first, summary: lines.length > 1 ? lines.slice(1).join(' · ') : undefined };
    }
    return { source: 'manual', summary: lines.join(' · ') };
  }, [workInput]);

  const invoice: Invoice = useMemo(
    () =>
      draftFromInvoice({
        currency,
        sender: partyFor(senderName, senderCountry, senderTaxId),
        client: partyFor(clientName, clientCountry, clientTaxId),
        items,
        rails,
        pow,
      }),
    [currency, senderName, senderCountry, senderTaxId, clientName, clientCountry, clientTaxId, items, rails, pow]
  );

  useEffect(() => {
    if (hydrated) saveDraft(invoice);
  }, [hydrated, invoice]);

  const pack: CompliancePack = useMemo(
    () => buildCompliancePack(senderCountry || 'OTHER', clientCountry || 'OTHER', invoice.sender, invoice.client),
    [senderCountry, clientCountry, invoice.sender, invoice.client]
  );

  const { total } = invoiceTotals(items);
  const sharePath = `/i/${encodeURIComponent(encodeInvoice(invoice))}`;

  async function magicFill() {
    const value = workInput.trim();
    if (!value) return;
    setMagicLoading(true);
    try {
      const lines = value.split('\n').map((l) => l.trim()).filter(Boolean);
      const firstLine = lines[0] || '';
      let handled = false;
      if (GITHUB_URL_RE.test(firstLine)) {
        const ref = parseGitHubUrl(firstLine);
        if (ref) {
          // Public GitHub REST API, called straight from the browser — no keys, no backend.
          const work = await fetchGitHubWork(ref);
          const built = textToLineItems(diffToBullets(work));
          if (built.length) {
            setItems(built);
            handled = true;
          }
        }
      }
      if (!handled) {
        const fromText = textToLineItems(lines);
        if (fromText.length) {
          setItems(fromText);
          handled = true;
        }
      }
      // A bare URL with no usable text still becomes a clean, verifiable line item.
      if (!handled && /^https?:\/\//i.test(firstLine)) {
        setItems(urlFallbackItem(firstLine));
      }
    } catch {
      // Rate-limited, offline, or private repo: never block — degrade to a manual line item.
      const firstLine = workInput.trim().split('\n')[0] || '';
      setItems(
        /^https?:\/\//i.test(firstLine)
          ? urlFallbackItem(firstLine)
          : [{ description: 'Software development services', rate: 100, quantity: 8 }]
      );
    } finally {
      setMagicLoading(false);
    }
  }

  function loadSampleDemo() {
    setWorkInput('https://github.com/acme-labs/payments/pull/42');
    setSenderName('Alex Rivera — Independent Contractor');
    setSenderCountry('IN');
    setSenderTaxId('ABCDE1234F');
    setClientName('Acme AI, Inc.');
    setClientCountry('US');
    setCurrency('USD');
    setItems([
      { description: 'feat: add global multi-currency settlement webhook', rate: 150, quantity: 12 },
      { description: 'Integration tests covering FX conversion and retry edge cases', rate: 150, quantity: 4 },
      { description: 'Documentation: settlement rail quickstart for self-hosters', rate: 100, quantity: 1 },
    ]);
    // Sample settlement rail: bank wire + a Stripe payment link, so the PDF and
    // the client page always have payment instructions during demos.
    setRailTab('bank');
    setBankName('Mercury Business Banking');
    setAccountName('Acme AI, Inc.');
    setRouting('021000021');
    setAccountNumber('8104562971');
    setIban('');
    setSwift('CHASUS33');
    setLinkLabel('Stripe');
    setLinkUrl('https://buy.stripe.com/test_demo');
    setCryptoAsset('USDC');
    setCryptoNetwork('base');
    setCryptoAddress('0x71C7656EC7ab88b098defB751B7401B5f6d8976F');
  }

  async function copyShareLink() {
    const url = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadPdf() {
    setPdfError(null);
    try {
      downloadInvoicePdf(invoice, pack);
    } catch (e) {
      setPdfError(e instanceof Error ? e.message : 'PDF generation failed.');
    }
  }

  function updateItem(idx: number, patch: Partial<InvoiceLineItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  const usdcOnCrypto = railTab === 'crypto' && cryptoAsset === 'USDC';

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* LEFT — input engine */}
      <div className="order-2 border-t lg:border-t-0 lg:border-r lg:order-1 border-border bg-card/40">
        <ScrollArea className="h-[calc(100vh-64px)]">
          <div className="mx-auto max-w-2xl space-y-8 p-6 pb-24">
            {/* STEP 1 */}
            <section className="space-y-3">
              <StepHeader n={1} title="Proof of Work" icon={<GitPullRequest className="h-4 w-4 text-teal-400" />} />
              <Textarea
                id="work-input"
                rows={5}
                placeholder={`Paste a GitHub PR/commit URL, or type your work — one line per item:

https://github.com/owner/repo/pull/123
- Built Stripe checkout webhook with retries
- Added integration tests covering 12 edge cases`}
                value={workInput}
                onChange={(e) => setWorkInput(e.target.value)}
                className="font-mono text-sm"
              />
              <div className="flex flex-wrap gap-2">
                <Button onClick={magicFill} disabled={magicLoading || !workInput.trim()} className="bg-teal-600 hover:bg-teal-500">
                  {magicLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                  Magic Fill
                </Button>
                <Button
                  variant="outline"
                  onClick={loadSampleDemo}
                  className="border-teal-500/40 font-medium text-teal-300 hover:bg-teal-500/10"
                >
                  <Zap className="mr-2 h-4 w-4" /> Load Sample PR Demo
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                GitHub URLs are read directly from GitHub's public API in your browser — no keys, no server. Plain-text lines become invoice line items instantly, and Magic Fill never blocks: worst case it uses your input as the line item.
              </p>
            </section>

            <Separator />

            {/* STEP 2 */}
            <section className="space-y-3">
              <StepHeader n={2} title="Jurisdictions" icon={<Globe2 className="h-4 w-4 text-teal-400" />} />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Your country (sender)</Label>
                  <CountrySelect value={senderCountry} onChange={setSenderCountry} />
                  <Input placeholder="Your name / company" value={senderName} onChange={(e) => setSenderName(e.target.value)} className="text-sm" />
                  <Input placeholder="Your tax ID (optional)" value={senderTaxId} onChange={(e) => setSenderTaxId(e.target.value)} className="text-sm" />
                </div>
                <div className="space-y-2">
                  <Label>Client country (recipient)</Label>
                  <CountrySelect value={clientCountry} onChange={setClientCountry} />
                  <Input placeholder="Client name / company" value={clientName} onChange={(e) => setClientName(e.target.value)} className="text-sm" />
                  <Input placeholder="Client tax ID (optional)" value={clientTaxId} onChange={(e) => setClientTaxId(e.target.value)} className="text-sm" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Tax IDs and party details are stored only in your browser (localStorage). Nothing is sent to a server.
              </p>
            </section>

            <Separator />

            {/* STEP 3 */}
            <section className="space-y-3">
              <StepHeader n={3} title="Line Items & Currency" icon={<CircleDollarSign className="h-4 w-4 text-teal-400" />} />
              <div className="space-y-3">
                {items.map((item, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-border bg-card p-3">
                    <div className="flex items-start gap-2">
                      <Textarea
                        rows={2}
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        className="min-h-0 flex-1 text-sm"
                      />
                      <Button variant="ghost" size="icon" aria-label="Remove line" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}>
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Rate</Label>
                        <Input
                          type="number" min={0} step="0.01"
                          value={item.rate}
                          onChange={(e) => updateItem(idx, { rate: Number(e.target.value) })}
                          className="text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Qty (hrs)</Label>
                        <Input
                          type="number" min={0} step="0.5"
                          value={item.quantity}
                          onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                          className="text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Amount</Label>
                        <div className="flex h-9 items-center rounded-md border border-input bg-muted/40 px-3 text-sm font-medium">
                          {formatMoney((item.rate || 0) * (item.quantity || 0), currency)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <Button variant="outline" size="sm" onClick={() => setItems((p) => [...p, { description: '', rate: 75, quantity: 8 }])}>
                    <Plus className="mr-2 h-4 w-4" /> Add line
                  </Button>
                  <div className="w-40">
                    <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {CURRENCIES.map((c) => (
                          <SelectItem key={c.code} value={c.code}>{c.code} — {c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </section>

            <Separator />

            {/* STEP 4 */}
            <section className="space-y-3">
              <StepHeader n={4} title="Settlement Rail" icon={<Landmark className="h-4 w-4 text-teal-400" />} />
              <Tabs value={railTab} onValueChange={(v) => setRailTab(v as typeof railTab)}>
                <TabsList className="w-full">
                  <TabsTrigger value="bank" className="flex-1">Bank / IBAN</TabsTrigger>
                  <TabsTrigger value="link" className="flex-1">Payment Link</TabsTrigger>
                  <TabsTrigger value="crypto" className="flex-1">Crypto</TabsTrigger>
                </TabsList>
              </Tabs>
              {railTab === 'bank' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input placeholder="Bank name" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                  <Input placeholder="Account holder name" value={accountName} onChange={(e) => setAccountName(e.target.value)} />
                  <Input placeholder="IBAN" value={iban} onChange={(e) => setIban(e.target.value)} className="font-mono text-sm" />
                  <Input placeholder="SWIFT / BIC" value={swift} onChange={(e) => setSwift(e.target.value)} className="font-mono text-sm" />
                  <Input placeholder="ACH routing number" value={routing} onChange={(e) => setRouting(e.target.value)} className="font-mono text-sm" />
                  <Input placeholder="Account number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className="font-mono text-sm" />
                </div>
              )}
              {railTab === 'link' && (
                <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
                  <Select value={linkLabel} onValueChange={setLinkLabel}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['Stripe', 'Wise', 'PayPal', 'Razorpay', 'Other'].map((l) => (
                        <SelectItem key={l} value={l}>{l}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input placeholder="https://buy.stripe.com/…" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} className="font-mono text-sm" />
                </div>
              )}
              {railTab === 'crypto' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Select value={cryptoAsset} onValueChange={(v) => setCryptoAsset(v as 'USDC' | 'ETH')}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="USDC">USDC</SelectItem>
                      <SelectItem value="ETH">ETH</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input placeholder="Network (e.g. base, mainnet, polygon)" value={cryptoNetwork} onChange={(e) => setCryptoNetwork(e.target.value)} />
                  <div className="sm:col-span-2">
                    <Input placeholder="0x… wallet address" value={cryptoAddress} onChange={(e) => setCryptoAddress(e.target.value)} className="font-mono text-sm" />
                  </div>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                git2pay never holds funds. Payment details are rendered straight from your input to the client page.
              </p>
            </section>
          </div>
        </ScrollArea>
      </div>

      {/* RIGHT — live preview */}
      <div className="order-1 lg:order-2">
        <ScrollArea className="h-[calc(100vh-64px)]">
          <div className="mx-auto max-w-2xl space-y-6 p-6 pb-24">
            <Card className="border-teal-500/20 bg-card/60">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-lg">
                  <span>Live Preview</span>
                  <Badge variant="outline" className="border-teal-500/40 text-teal-300">{invoice.currency}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-2xl font-semibold tracking-tight">{formatMoney(total, currency)}</p>
                    <p className="text-sm text-muted-foreground">{invoice.number} · due in 14 days</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-medium">{senderName || 'Your name'}</p>
                    <p className="text-muted-foreground">→ {clientName || 'Client name'}</p>
                    <p className="text-muted-foreground text-xs">{countryLabel(senderCountry)} → {countryLabel(clientCountry)}</p>
                  </div>
                </div>

                <Separator />

                {/* compliance */}
                <div className="space-y-2">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <ShieldCheck className="h-4 w-4 text-teal-400" /> Compliance Pack
                  </p>
                  {pack.notices.map((n, i) => (
                    <div key={i} className="rounded-lg border border-teal-500/20 bg-teal-500/5 p-3 text-sm">
                      <p className="font-medium text-teal-300">{n.title}</p>
                      <p className="mt-1 leading-relaxed text-muted-foreground">{n.detail}</p>
                    </div>
                  ))}
                  {pack.forms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {pack.forms.map((f) => (
                        <Badge key={f.id} variant="secondary" className="text-xs">{f.title.split('—')[0].trim()}</Badge>
                      ))}
                    </div>
                  )}
                </div>

                {/* items */}
                <div className="space-y-1.5 text-sm">
                  {items.map((it, i) => (
                    <div key={i} className="flex items-start justify-between gap-4">
                      <span className="text-muted-foreground">{it.description || '—'}</span>
                      <span className="shrink-0 font-medium">{formatMoney((it.rate || 0) * (it.quantity || 0), currency)}</span>
                    </div>
                  ))}
                </div>

                {/* rails preview */}
                {rails.length > 0 && (
                  <div className="space-y-2">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      <Wallet className="h-4 w-4 text-teal-400" /> Client pays via
                    </p>
                    {rails.map((r, i) => (
                      <div key={i} className="rounded-lg border border-border p-3 text-sm">
                        {r.type === 'bank' && (
                          <p className="text-muted-foreground">
                            Bank transfer{r.iban ? ` · IBAN ${r.iban}` : ''}{r.routingNumber ? ` · ACH ${r.routingNumber}` : ''}
                          </p>
                        )}
                        {r.type === 'link' && <p className="truncate text-muted-foreground">{r.label}: {r.url}</p>}
                        {r.type === 'crypto' && (
                          <p className="break-all font-mono text-xs text-muted-foreground">{r.asset}{r.network ? ` (${r.network})` : ''}: {r.address}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* actions */}
                <div className="grid gap-2 pt-1 sm:grid-cols-2">
                  <Button onClick={copyShareLink} className="bg-teal-600 hover:bg-teal-500">
                    {copied ? <Check className="mr-2 h-4 w-4" /> : <Link2 className="mr-2 h-4 w-4" />}
                    {copied ? 'Copied!' : 'Copy Shareable Payment Link'}
                  </Button>
                  <Button variant="outline" onClick={downloadPdf}>
                    <FileDown className="mr-2 h-4 w-4" />
                    Download Compliance PDF
                  </Button>
                </div>
                {pdfError && <p className="text-sm text-red-400">{pdfError}</p>}
                {rails.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Tip: add at least one settlement rail in Step 4 so the client has a way to pay.
                  </p>
                )}
              </CardContent>
            </Card>

            {usdcOnCrypto && cryptoAddress && (
              <Card className="items-center border-border bg-card/60 p-4 text-center">
                <QrCode className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />
                <div className="mx-auto inline-block rounded-lg bg-white p-2">
                  <QRCodeSVG value={cryptoAddress} size={120} />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Preview of the client-side QR</p>
              </Card>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

function StepHeader({ n, title, icon }: { n: number; title: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-teal-500/40 text-xs font-semibold text-teal-300">{n}</span>
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {icon}
    </div>
  );
}

function CountrySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
      <SelectContent className="max-h-72">
        {COUNTRIES.map((c) => (
          <SelectItem key={c.code} value={c.code}>{c.flag} {c.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
