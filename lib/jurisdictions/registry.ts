import type { CompliancePack, JurisdictionNotice, Party } from '@/lib/types';

export interface JurisdictionPack {
  code: string;
  name: string;
  flag: string;
  requiredForms: string[];
  legalClauses: string[];
  generateTaxSummary: (sender: Party, client: Party) => CompliancePack;
}

export const COUNTRIES: { code: string; name: string; flag: string }[] = [
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱' },
  { code: 'IE', name: 'Ireland', flag: '🇮🇪' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹' },
  { code: 'PL', name: 'Poland', flag: '🇵🇱' },
  { code: 'SE', name: 'Sweden', flag: '🇸🇪' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪' },
  { code: 'SG', name: 'Singapore', flag: '🇸🇬' },
  { code: 'OTHER', name: 'Other / Rest of world', flag: '🌍' },
];

const EU_CODES = ['DE', 'FR', 'ES', 'IT', 'NL', 'IE', 'PT', 'PL', 'SE'];
export const isEU = (code: string) => EU_CODES.includes(code);

function basePack(sender: Party, client: Party): CompliancePack {
  return { notices: [], forms: [] };
}

function universalExportNotice(sender: Party, client: Party): JurisdictionNotice {
  return {
    code: 'EXPORT-00',
    title: 'Cross-Border Digital Services Export',
    detail:
      client.country === sender.country
        ? 'Domestic supply — no export declaration required. Apply your local standard VAT/GST treatment.'
        : 'Services are supplied cross-border as a B2B export of digital services. Under general OECD place-of-supply rules for business recipients, the supply is treated as delivered where the client is established. Keep this invoice and the proof-of-work reference as supporting evidence.',
    clause:
      'Digital services rendered remotely by the Supplier (established in ' +
      sender.country +
      ') to the Recipient (established in ' +
      client.country +
      '). Place of supply: Recipient jurisdiction. B2B cross-border supply of services.',
  };
}

function form(
  id: string,
  title: string,
  summary: string,
  sender: Party,
  client: Party,
  extra: { label: string; value: string }[] = []
) {
  const fields: { label: string; value: string }[] = [];
  if (sender.name) fields.push({ label: 'Beneficial owner / supplier', value: sender.name });
  if (sender.taxId) fields.push({ label: 'Foreign Tax Identification Number (FTIN)', value: sender.taxId });
  if (sender.country) fields.push({ label: 'Country of residence', value: sender.country });
  if (client.name) fields.push({ label: 'Withholding agent / recipient', value: client.name });
  if (client.country) fields.push({ label: 'Recipient country', value: client.country });
  fields.push(...extra);
  return { id, title, summary, fields };
}

export const US_PACK: JurisdictionPack = {
  code: 'US',
  name: 'United States',
  flag: '🇺🇸',
  requiredForms: ['W-8BEN', 'W-8BEN-E'],
  legalClauses: [
    'Chapters 3 and 4 withholding statement under IRC §§ 1441, 1442, 1445, 1471–1474.',
    'Claim of treaty benefits requires a foreign TIN and country of residence.',
  ],
  generateTaxSummary(sender, client) {
    const pack = basePack(sender, client);
    if (sender.country === 'US') {
      pack.notices.push({
        code: 'US-DOM',
        title: 'US Domestic Supply',
        detail:
          'Both parties are US-established. No withholding applies to the recipient; record the supplier\u2019s TIN (SSN/ITIN/EIN) on Form 1099-NEC where applicable.',
      });
      return pack;
    }
    pack.notices.push({
      code: 'US-W8BEN',
      title: 'US Client Detected: Auto-attaching W-8BEN Tax Treaty Exemption',
      detail:
        'Because you are not a US person, the client is your withholding agent under IRC § 1441. Attach a completed Form W-8BEN (individuals) or W-8BEN-E (entities) so the client can claim the treaty rate — typically 0% on business services (Withholding Article, e.g. "Independent Personal Services" / "Business Profits") — instead of default 30% withholding.',
    });
    pack.forms.push(
      form(
        'W-8BEN',
        'Form W-8BEN — Certificate of Foreign Status (summary sheet)',
        'Not an IRS filing. This summary is prepared for the US withholding agent (your client) to file the original W-8BEN. A 0% treaty claim on services requires a Foreign Tax ID and a tax-residence claim.',
        sender,
        client,
        [
          { label: 'Claim of treaty benefits (Part II, line 9)', value: '0% — services not effectively connected with a US trade or business' },
          { label: 'Certification (Part III)', value: 'Beneficial owner is a resident of ' + (sender.country || '—') + ' within the meaning of the income tax treaty' },
        ]
      )
    );
    pack.notices.push({
      code: 'US-FATCA',
      title: 'Chapter 4 (FATCA) Status',
      detail:
        'On W-8BEN-E, foreign entities must state Chapter 4 status (most commonly "active NFFE") and, where required, a GIIN. Individual contractors (W-8BEN) are exempt from Chapter 4 classification.',
    });
    return pack;
  },
};

function euPack(code: string, name: string, flag: string, vatIdLabel: string): JurisdictionPack {
  return {
    code,
    name,
    flag,
    requiredForms: ['VAT Reverse Charge Statement'],
    legalClauses: [
      'Council Directive 2006/112/EC as amended by Directive 2018/1910 (quick fixes), Article 196 reverse charge for cross-border B2B services.',
    ],
    generateTaxSummary(sender, client) {
      const pack = basePack(sender, client);
      if (sender.country === client.country) {
        pack.notices.push({
          code: 'EU-DOM',
          title: 'Domestic ' + name + ' Supply',
          detail:
            'Both parties are established in ' + name + '. Charge local VAT at your standard rate and show your ' + vatIdLabel + ' on the invoice. No reverse charge applies.',
        });
        return pack;
      }
      if (isEU(client.country)) {
        pack.notices.push({
          code: 'EU-RC',
          title: 'EU B2B Detected: Applying Reverse Charge VAT Clause',
          detail:
            'Intra-EU B2B services under Article 196 of the VAT Directive: VAT is accounted for by the client via the reverse charge. You must validate the client\u2019s VAT ID via VIES (https://ec.europa.eu/taxation_customs/vies/) and note the validation on your records. Report the supply in your EC Sales List. No VAT is charged on this invoice.',
        });
        pack.forms.push(
          form(
            'VAT-REVERSE-CHARGE',
            'VAT Reverse Charge Statement (Article 196, Directive 2006/112/EC)',
            'Mandatory phrasing for intra-EU B2B service invoices.',
            sender,
            client,
            [
              { label: 'Mandatory invoice clause', value: 'Reverse charge: Customer to account for VAT to their local tax authority' },
              { label: 'Supplier VAT status', value: sender.taxId ? vatIdLabel + ': ' + sender.taxId : vatIdLabel + ': (add your VAT ID for a fully compliant invoice)' },
              { label: 'Recipient VAT ID', value: client.taxId || '(ask the client for their VAT ID and verify on VIES)' },
              { label: 'Reporting', value: 'Include in EC Sales List; supplier may be registered for OSS only for B2C digital supplies' },
            ]
          )
        );
      } else {
        pack.notices.push({
          code: 'EU-EXPORT',
          title: 'Export of Services from ' + name,
          detail:
            'Services supplied to a business established outside the EU are generally outside the scope of ' + name + ' VAT (place of supply follows the recipient, Art. 44). Zero-rated / no VAT charged. Retain proof of the client\u2019s business status.',
        });
        pack.forms.push(
          form(
            'EXPORT-DECL',
            'Zero-Rated Export of Services Declaration',
            'Out-of-scope / zero-rated treatment statement for services exported from the EU to a foreign business client.',
            sender,
            client,
            [
              { label: 'Treatment', value: 'Outside the scope of EU VAT — B2B place-of-supply rules (recipient jurisdiction)' },
              { label: 'Evidence retained', value: 'Client VAT/business registration, contract or SOW, and this invoice' },
            ]
          )
        );
      }
      return pack;
    },
  };
}

function genericPack(code: string, name: string, flag: string, note: string): JurisdictionPack {
  return {
    code,
    name,
    flag,
    requiredForms: ['Export of Services Declaration'],
    legalClauses: ['Treat cross-border B2B digital services per OECD place-of-supply guidance; local rules may vary.'],
    generateTaxSummary(sender, client) {
      const pack = basePack(sender, client);
      pack.notices.push({
        code: 'GEN-' + code,
        title: 'Billing ' + name + (client.country === code ? ' (domestic)' : ' (cross-border)'),
        detail: client.country === code
          ? 'Domestic supply — apply standard local VAT/GST treatment in ' + name + '. ' + note
          : 'You are exporting services to ' + name + '. ' + note + ' Most jurisdictions treat B2B digital services as taxed where the recipient is established; confirm locally.',
      });
      pack.forms.push(
        form(
          'EXPORT-DECL',
          'Cross-Border Services Declaration',
          'Supporting statement for the client\u2019s accounting team documenting the B2B cross-border service supply.',
          sender,
          client
        )
      );
      return pack;
    },
  };
}

export const JURISDICTIONS: JurisdictionPack[] = [
  US_PACK,
  euPack('DE', 'Germany', '🇩🇪', 'USt-IdNr.'),
  euPack('FR', 'France', '🇫🇷', 'n° TVA intracommunautaire'),
  euPack('ES', 'Spain', '🇪🇸', 'NIF-IVA'),
  euPack('IT', 'Italy', '🇮🇹', 'Partita IVA'),
  euPack('NL', 'Netherlands', '🇳🇱', 'BTW-nummer'),
  euPack('IE', 'Ireland', '🇮🇪', 'VAT number'),
  euPack('PT', 'Portugal', '🇵🇹', 'NIPC'),
  euPack('PL', 'Poland', '🇵🇹', 'NIP'),
  euPack('SE', 'Sweden', '🇸🇪', 'Momsregistreringsnummer'),
  genericPack('GB', 'United Kingdom', '🇬🇧', 'UK reverse charge (Domestic Reverse Charge for VAT, s.55A VATA 1994) may apply if both parties are UK VAT-registered.'),
  genericPack('IN', 'India', '🇮🇳', 'Export of services (GST) is zero-rated under Section 16 of the IGST Act with a LUT; the client may owe OIDAR/18% IGST via reverse charge for notified services.'),
  genericPack('JP', 'Japan', '🇯🇵', 'Cross-border digital services to a Japanese business: the recipient self-accounts for Japanese consumption tax (invoice/qualified-invoice rules apply).'),
  genericPack('CA', 'Canada', '🇨🇦', 'GST/HST place-of-supply rules determine whether registration is required; B2B supplies to a non-resident are generally zero-rated.'),
  genericPack('AU', 'Australia', '🇦🇺', 'GST-free treatment can apply for supplies to non-residents not acquired for private use; the client may self-assess under limited NGRS rules.'),
  genericPack('BR', 'Brazil', '🇧🇷', 'IOF may apply on inbound FX; verify withholding (IRRF) treatment on technical services with a local advisor.'),
  genericPack('MX', 'Mexico', '🇲🇽', 'IVA withholding and withholding on fees (retenciones) may apply for residents abroad rendering services in Mexico; confirm with a local advisor.'),
  genericPack('NG', 'Nigeria', '🇳🇬', 'VAT on foreign digital suppliers (Finance Act 2019/2021) may require the supplier to register and charge 7.5% VAT for B2C; B2B may shift via reverse charge.'),
  genericPack('ZA', 'South Africa', '🇿🇦', 'Electronic services VAT rules apply to foreign suppliers for B2C; B2B supplies to a VAT-registered recipient are typically zero-rated.'),
  genericPack('AE', 'United Arab Emirates', '🇦🇪', 'UAE VAT 5% may apply based on place of supply; free-zone/entity setup can change treatment.'),
  genericPack('SG', 'Singapore', '🇸🇬', 'GST overseas vendor registration (OVR) applies to B2C digital supplies; B2B contracts may use the customer-account (SROV) scheme.'),
];

const BY_CODE = new Map(JURISDICTIONS.map((j) => [j.code, j]));

export function getJurisdiction(code: string): JurisdictionPack {
  return BY_CODE.get(code) ?? genericPack('OTHER', 'Other / Rest of world', '🌍', 'No specific jurisdiction pack is loaded; general cross-border principles apply.');
}

export function buildCompliancePack(senderCountry: string, clientCountry: string, sender: Party, client: Party): CompliancePack {
  const clientPack = getJurisdiction(clientCountry);
  const pack = clientPack.generateTaxSummary(sender, client);
  if (senderCountry !== clientCountry) {
    pack.notices.unshift(universalExportNotice(sender, client));
  }
  return pack;
}
