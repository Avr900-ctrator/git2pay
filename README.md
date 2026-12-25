# git2pay

**Turn any GitHub PR into a globally tax-compliant invoice and payment link in 3 seconds.**

git2pay is a 100% open-source (MIT), stateless-first web app and CLI-ready protocol that turns any GitHub Pull Request, commit, or work summary into a globally tax-compliant invoice and a 1-click payment link. Built for any human on Earth billing any client anywhere — zero regional lock-in, zero backend setup, zero fees.

```
 ┌──────────────────────────────────────────────────────────────────────┐
 │                        100% CLIENT-SIDE PRIVACY                      │
 └──────────────────────────────────────────────────────────────────────┘

  Your browser                          Client's browser
 ┌─────────────────────┐               ┌──────────────────────────┐
 │  1. Paste PR link   │               │   /i/<lz-string payload> │
 │  2. Pick countries  │    share      │                          │
 │  3. Edit line items │  ── link ──▶  │   Invoice + Compliance   │
 │  4. Add rail        │   (whole      │   Pack decoded from URL  │
 │                     │    invoice    │   QR / Copy / Pay Now    │
 │  PDF built in-      │    encoded    │   PDF built in-browser   │
 │  browser via        │    in URL)    │                          │
 │  @react-pdf         │               └──────────────────────────┘
 └─────────┬───────────┘                          ▲
           │                                      │
           ▼                                      │
   ┌───────────────┐                     ┌────────────────┐
   │ GitHub API    │                     │  Client's bank │
   │ (public repos,│                     │  / Stripe link │
   │  no auth)     │                     │  / USDC wallet │
   └───────────────┘                     └────────────────┘

  NO DATABASE · NO SERVER STORAGE · NO ACCOUNTS · NO FUNDS TOUCHED
```

Everything — line items, jurisdictions, tax IDs, settlement rails — is compressed into the invoice URL itself with [lz-string](https://github.com/pieroxy/lz-string). There is no database to run, no server storing your tax IDs, and no payment flow that ever touches money. git2pay is a software layer only: it renders your client's direct payment instructions (Stripe Payment Link, Wise, IBAN/SWIFT, ACH routing, or USDC/ETH address).

## Features

- **Magic Fill from GitHub** — paste a public PR or commit URL; the app fetches metadata via the GitHub REST API (no auth needed for public repos) and turns diffs/commits into executive-friendly invoice line items. Rate limits? It degrades gracefully to manual entry.
- **Modular Jurisdiction Engine** — pluggable country packs that auto-attach the right compliance logic:
  - **US client + non-US sender** → auto-generated W-8BEN treaty exemption summary (0% withholding claim)
  - **EU B2B** → mandatory VAT reverse-charge phrasing ("Reverse charge: Customer to account for VAT to their local tax authority")
  - **Cross-border exports** → universal zero-rated digital-services declaration
- **Zero-login client page** — the shared link renders instantly with verified proof-of-work badge, 1-click copy for every bank/wallet field, Pay Now buttons, and a QR code for crypto.
- **Client-side PDF** — the full Compliance PDF Bundle (invoice + tax forms) is generated in the browser with `@react-pdf/renderer`, so sensitive tax IDs never touch a server.
- **Dark-mode-first UI** — Linear/Raycast/Stripe-inspired split-screen generator with a live interactive preview.

## Quickstart

```bash
git clone https://github.com/git2pay/git2pay.git
cd git2pay
npm install
npm run dev
```

Open http://localhost:3000. Fill 4 steps on the left, watch the compliance pack appear on the right, hit **Copy Shareable Payment Link**.

## Architecture

```
app/
  page.tsx                 # Split-screen instant generator
  i/[payload]/page.tsx     # Zero-login client payment page
  api/parse-work/route.ts  # GitHub → line items (graceful rate-limit fallback)
components/generator/      # Generator UI (client component)
lib/
  types.ts                 # Invoice / Party / Rails domain types
  payload.ts               # lz-string encode/decode + localStorage drafts
  github.ts                # GitHub REST client + diff → bullets
  pdf.tsx                  # @react-pdf/renderer document (client-side)
  jurisdictions/
    registry.ts            # ← ADD YOUR COUNTRY HERE
```

## How to Add Your Country

Jurisdiction packs are intentionally boring TypeScript modules so anyone can contribute one in ~20 minutes. **Everything lives in [`lib/jurisdictions/registry.ts`](lib/jurisdictions/registry.ts)**.

1. Fork the repo, open `lib/jurisdictions/registry.ts`.
2. Add your country to `COUNTRIES` (ISO 3166-1 alpha-2 code + name + flag emoji).
3. Create a pack. The interface is:

```ts
interface JurisdictionPack {
  code: string;                // 'JP'
  name: string;                // 'Japan'
  flag: string;                // '🇯🇵'
  requiredForms: string[];     // ['Qualified Invoice Request', ...]
  legalClauses: string[];      // statutory references
  generateTaxSummary: (sender: Party, client: Party) => CompliancePack;
}
```

4. In `generateTaxSummary`, return:
   - `notices[]` — what just happened ("JP client detected: consumption tax self-accounting applies under the qualified invoice system…") and what the user must do.
   - `forms[]` — the form summaries the PDF annex should render, with pre-filled fields from the sender/client parties.

You don't need to be a tax professional — cite the statute or rule you know (the pack renders it as "verify locally"), and reviewers will match you with someone from your country. PRs welcome: this is how invoicing gets global.

## Disclaimer

git2pay generates documentation, not tax advice. Packs are community-contributed starting points; always verify with a local professional. git2pay never holds, pools, or moves funds.

## License

MIT
