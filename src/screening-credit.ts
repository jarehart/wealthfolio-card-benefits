import { benefitSchema } from './benefits.ts';
import { catalogDate, type Program } from './catalog.ts';

type ScreeningTerms = { cap: string; tsaCap?: string; nexus?: boolean; effective?: string };
const terms: Record<string, ScreeningTerms> = {
  'chase-reserve': { cap: '120', nexus: true },
  'chase-preferred': { cap: '120', nexus: true, effective: '2026-06-15' },
  'amex-platinum': { cap: '120', tsaCap: '85' },
  'amex-business-platinum': { cap: '120', tsaCap: '85' },
  'capital-one-venture-x': { cap: '120' },
  'capital-one-venture': { cap: '120' },
  'bofa-premium-elite': { cap: '120' },
  'bofa-premium': { cap: '100' },
  'citi-strata-elite': { cap: '120' },
  'robinhood-platinum': { cap: '120' },
};

export function screeningCredit(program: Program) {
  const term = terms[program.id];
  if (!term) return undefined;
  return benefitSchema.parse({
    id: `preset:${program.id}:trusted-traveler`, name: 'Global Entry / TSA PreCheck',
    match: `GLOBAL ENTRY | TSA PRECHECK | TSA PRE CHECK${term.nexus ? ' | NEXUS' : ''}`,
    cap: term.cap, tsaCap: term.tsaCap,
    cadence: 'yearly', estimatedWindow: true, multiYear: true,
    startsOn: term.effective ?? '1900-01-01', endsOn: null,
    preset: { programId: program.id, creditId: 'trusted-traveler', checkedOn: catalogDate, source: program.url },
  });
}
