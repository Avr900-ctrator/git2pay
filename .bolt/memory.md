# Project memory

## Product intent & audience

- Invoicing/freelance payment app: users turn proof of work (GitHub PRs/commits or work notes) into invoices with a shareable payment link.
- Multi-country invoicing supported (e.g., India → US clients, with names and tax IDs on invoices).
- Value proposition: zero-friction flow — never block the user with validation errors; everything should degrade gracefully.

## Brand personality & voice

- Speed and effortlessness emphasized; uses "Magic Fill" naming and ⚡ accents to convey one-click magic.
- Professional output (clean invoice line items) from rough input; tone in UI is confident, non-alarmist (avoids red/yellow error banners).

## Visual design & UX direction

- Single smart input pattern preferred over multiple boxes: one "proof of work" textarea accepts GitHub URLs (first line) plus plain-text notes below.
- Prominent paired action buttons side by side: "⚡ Load Sample PR Demo" next to "Magic Fill".
- Live invoice preview updates immediately on any input/fill action.
- Header includes a "Star on GitHub" link (currently a placeholder repo URL; user to swap in their real repo).
- No blocking warning/error banners; silent fallbacks instead of validation failures.
- Built on shadcn/ui + Tailwind + lucide-react icons per `.bolt/prompt`.

## Decisions, constraints & rationale

- "Magic Fill" is 100% client-side: GitHub PR/commit titles fetched directly from public REST API (api.github.com) in the browser — no API keys, no backend route needed for this flow.
- Graceful degradation: if GitHub rate-limits or fails, fall back to using the URL text (or raw input lines) as a clean line item — no error state.
- Plain-text input: each line becomes one professional invoice line item.
- Sample demo seeds a realistic scenario: sample PR ("feat: add global multi-currency settlement webhook"), India→US client with tax IDs, $2,500 in line items — plus a full demo settlement rail (Stripe test payment link, sample bank wire details, sample wallet) so the PDF's "SETTLEMENT — PAYMENT INSTRUCTIONS" section is never empty during demos. All demo payment values are fake/test-safe.
- Legacy parse API route still exists but is disconnected from the UI (kept, produces no warnings); unused imports/dead variables were cleaned up to keep the console and error badge clean.
- No auth/secure storage in this flow; no credentials needed anywhere.

## Open questions & assumptions

- Real GitHub repo URL for the header Star link pending from user; placeholder currently in place.
- Legacy parse API route may be removable in a later cleanup pass.
- GitHub public API is unauthenticated → 60 req/hr rate limit per IP; acceptable for now given graceful fallback.
- Assumed sample countries (India → US) are representative of the primary audience; may need localization for other corridors.
- Payment-link flow ("Copy Shareable Payment Link") exists end-to-end but its backend details haven't been reviewed yet.