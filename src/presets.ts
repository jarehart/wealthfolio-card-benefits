import { benefitSchema, type Benefit, type Card } from './benefits.ts';
import { catalogDate, type PresetCredit, type Program } from './catalog.ts';
import { screeningCredit } from './screening-credit.ts';

export type CreditDraft = { creditId: string; name: string; cap: string; match: string; startsOn: string; anniversaryAnchor: string };

export function savedPreset(benefits: Benefit[], programId: string, creditId: string) {
  return benefits.find(({ preset }) => preset?.programId === programId && preset.creditId === creditId);
}

export function initialDraft(term: PresetCredit, today: string): CreditDraft {
  return {
    creditId: term.id, cap: term.cap, match: term.match, name: term.name,
    startsOn: term.effective && term.effective > today ? term.effective : today, anniversaryAnchor: '',
  };
}

export function addPresets(card: Card, program: Program, drafts: CreditDraft[], currency: string): Card {
  if (currency !== 'USD') throw new Error('These U.S. statement-credit presets use USD.');
  const benefits = [...card.benefits];
  for (const draft of drafts) {
    const term = program.credits?.find(({ id }) => id === draft.creditId);
    if (!term) throw new Error('Choose a statement credit from the selected program.');
    if (savedPreset(benefits, program.id, term.id)) continue;
    if (term.effective && draft.startsOn < term.effective) {
      throw new Error(`Choose a start date on or after ${term.effective} for ${term.name}. Use a custom rule for older terms.`);
    }
    if (term.cadence === 'anniversary' && !draft.anniversaryAnchor && !card.anniversaryAnchor) {
      throw new Error(`Enter the issuer’s benefit reset date for ${term.name}.`);
    }
    if (!draft.match.split('|').some((piece) => piece.trim())) {
      throw new Error(`Enter statement search text for ${term.name}.`);
    }
    const parsed = benefitSchema.safeParse({
      ...draft, cadence: term.cadence, id: `preset:${program.id}:${term.id}`, endsOn: null,
      anniversaryAnchor: term.cadence === 'anniversary' ? draft.anniversaryAnchor || undefined : undefined,
      preset: { programId: program.id, creditId: term.id, checkedOn: catalogDate, source: program.url },
    });
    if (!parsed.success) {
      throw new Error(`Check the name, limit, statement text, and dates for ${term.name}.`);
    }
    benefits.push(parsed.data);
  }
  return { ...card, programId: program.id, benefits };
}

export function withProgramBenefits(card: Card, program: Program | undefined, currency: string): Card {
  const saved = card.benefits.map((benefit) => benefit.cadence === 'anniversary' && !benefit.anniversaryAnchor && card.anniversaryAnchor
    ? { ...benefit, anniversaryAnchor: card.anniversaryAnchor } : benefit);
  if (!program || currency !== 'USD') return { ...card, benefits: saved };
  const defaults: Benefit[] = (program.credits ?? []).flatMap((term) => {
    if (savedPreset(card.benefits, program.id, term.id)) return [];
    const estimatedWindow = term.cadence === 'anniversary' && !card.anniversaryAnchor;
    return [benefitSchema.parse({
      id: `preset:${program.id}:${term.id}`, name: term.name, cap: term.cap, match: term.match,
      cadence: estimatedWindow ? 'yearly' : term.cadence, estimatedWindow,
      anniversaryAnchor: term.cadence === 'anniversary' ? card.anniversaryAnchor : undefined,
      startsOn: term.effective ?? `${catalogDate.slice(0, 4)}-01-01`, endsOn: null,
      preset: { programId: program.id, creditId: term.id, checkedOn: catalogDate, source: program.url },
    })];
  });
  const screening = screeningCredit(program);
  if (screening && !savedPreset(card.benefits, program.id, 'trusted-traveler')) defaults.push(screening);
  return { ...card, benefits: [...saved, ...defaults] };
}
