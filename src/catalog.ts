export const catalogDate = '2026-12-27';

export type PresetCredit = {
  id: string;
  name: string;
  cap: string;
  cadence: 'monthly' | 'quarterly' | 'half-year' | 'yearly' | 'anniversary';
  match: string;
  terms: string;
  effective?: string;
};
export type Program = {
  id: string;
  name: string;
  aliases: string[];
  rewards: string;
  annualFee?: number;
  perks?: string[];
  url: string;
  credits?: PresetCredit[];
};
type Issuer = { name: string; programs: Program[] };

function credit(
  id: string, name: string, cap: string, cadence: PresetCredit['cadence'], match: string, terms: string,
  effective?: string,
): PresetCredit {
  return { id, name, cap, cadence, match, terms, effective };
}
const amex = 'https://www.americanexpress.com/us/credit-cards';
const chase = 'https://creditcards.chase.com';
const bofa = 'https://www.bankofamerica.com/credit-cards/products';
const capOne = 'https://www.capitalone.com/credit-cards';
const citi = 'https://www.citi.com/credit-cards';
const bilt = 'https://support.biltrewards.com/hc/en-us/articles/42897766682381-Bilt-Card-2-0-Program-Overview';
const selectedAirline = 'Select one eligible airline with Amex. Only eligible incidental charges qualify.';
const disneyPlans = 'Enrollment required. Pay an eligible subscription directly through the participating U.S. Disney+, Hulu, or ESPN sites.';

export const issuers: Issuer[] = [
  { name: 'Chase', programs: [
    {
      id: 'chase-reserve', name: 'Sapphire Reserve', aliases: ['sapphire reserve', 'chase sapphire reserve personal'],
      rewards: 'Ultimate Rewards points with travel and dining bonuses. See Chase for portal redemption rates and transfer partners.',
      annualFee: 795, url: chase + '/rewards-credit-cards/sapphire/reserve',
      perks: ['Airport lounge access has its own membership and guest terms.', 'Select partner subscriptions and statement credits may have their own end dates.'],
      credits: [
        credit('travel', 'Travel credit', '300', 'anniversary', 'TRAVEL CREDIT', 'Eligible purchases in Chase’s travel category. Use your issuer’s benefit reset date, which can follow the statement closing cycle.'),
        credit('edit', 'The Edit hotel credit', '500', 'yearly', 'THE EDIT', 'Up to $250 per eligible prepaid booking of at least two nights, with a $500 combined calendar-year cap.', '2026-01-01'),
        credit('dining', 'Exclusive Tables dining credit', '150', 'half-year', 'DINING CREDIT', 'Eligible restaurants in the Sapphire Reserve Exclusive Tables program. Separate Jan–Jun and Jul–Dec limits.'),
      ],
    },
    {
      id: 'chase-preferred', name: 'Sapphire Preferred', aliases: ['sapphire preferred'],
      rewards: 'Ultimate Rewards points, with bonus categories for Chase Travel and eligible everyday spending.',
      annualFee: 95, url: chase + '/rewards-credit-cards/sapphire/preferred',
      credits: [
        credit('hotel', 'Chase Travel hotel credit', '100', 'anniversary', 'HOTEL CREDIT', 'Book an eligible hotel through Chase Travel. Use the benefit reset date shown by Chase.', '2026-06-15'),
      ],
      perks: ['Application fee reimbursement for eligible security programs follows a multi-year schedule.'],
    },
    {
      id: 'chase-freedom-unlimited', name: 'Freedom Unlimited', aliases: ['freedom unlimited'],
      rewards: 'Base 1.5% cash back with higher rates on eligible dining, drugstores, and Chase Travel.',
      annualFee: 0, url: chase + '/cash-back-credit-cards/freedom/unlimited',
    },
    {
      id: 'chase-freedom-flex', name: 'Freedom Flex', aliases: ['freedom flex'],
      rewards: '5% in activated quarterly categories on up to $1,500 in combined qualifying purchases. Other earnings categories have their own rates.',
      annualFee: 0, url: chase + '/cash-back-credit-cards/freedom/flex',
    },
    {
      id: 'chase-ink-preferred', name: 'Ink Business Preferred', aliases: ['ink business preferred', 'ink preferred'],
      rewards: 'Ultimate Rewards points with a combined anniversary-year spending cap on select business and travel bonus categories.',
      annualFee: 95, url: chase + '/business-credit-cards/ink/business-preferred',
    },
    {
      id: 'chase-prime-visa', name: 'Amazon Prime Visa', aliases: ['amazon prime visa', 'chase prime visa', 'amazon prime rewards visa', 'prime visa'],
      rewards: '5% back at eligible Amazon, Whole Foods Market, Prime Video, and Chase Travel purchases with eligible Prime membership.',
      annualFee: 0, url: chase + '/cash-back-credit-cards/amazon-prime-rewards',
      perks: ['Prime membership has its own cost and eligibility terms.'],
    },
  ] },
  { name: 'American Express', programs: [
    {
      id: 'amex-platinum', name: 'Platinum Card', aliases: ['amex platinum', 'american express platinum', 'platinum card from american express', 'the platinum card american express', 'american express the platinum card'],
      rewards: 'Membership Rewards points with elevated earnings on qualifying flights and prepaid hotels. Lounge access varies by network.',
      annualFee: 895, url: amex + '/card/platinum/',
      perks: ['Uber Cash lives in Uber and has a different December amount. The Uber One statement credit is separate.'],
      credits: [
        credit('hotel', 'Prepaid hotel credit', '300', 'half-year', 'HOTEL CREDIT', 'Prepaid Fine Hotels + Resorts or The Hotel Collection through Amex Travel. The Hotel Collection requires two nights, and Fine Hotels + Resorts has that minimum starting January 1, 2027.'),
        credit('airline', 'Airline fee credit', '200', 'yearly', 'AIRLINE FEE CREDIT', selectedAirline),
        credit('resy', 'Resy credit', '100', 'quarterly', 'RESY', 'Enrollment required. Use the card at qualifying U.S. Resy restaurants.'),
        credit('digital', 'Digital entertainment credit', '25', 'monthly', 'DIGITAL ENTERTAINMENT', 'Enrollment required. Eligible subscriptions from participating partners only.'),
        credit('lululemon', 'lululemon credit', '75', 'quarterly', 'LULULEMON', 'Enrollment required. Qualifying U.S. store or direct online purchases. Outlets are excluded.'),
        credit('oura', 'Oura Ring credit', '200', 'yearly', 'OURA', 'Enrollment required. Eligible Oura Ring purchase from ouraring.com.'),
        credit('clear', 'CLEAR+ credit', '219', 'yearly', 'CLEAR', 'Eligible auto-renewing CLEAR+ membership charges, excluding taxes and fees.'),
        credit('uber-one', 'Uber One credit', '120', 'yearly', 'UBER ONE', 'Pay an eligible auto-renewing Uber One membership with the card.'),
      ],
    },
    {
      id: 'amex-gold', name: 'Gold Card', aliases: ['amex gold', 'american express gold', 'gold card from american express', 'the gold card american express'],
      rewards: 'Membership Rewards points with higher rates for eligible dining and U.S. supermarket purchases, subject to program limits.',
      annualFee: 325, url: 'https://www.americanexpress.com/en-us/account/get-started/gold/explore-benefits',
      perks: ['$10 each month in eligible U.S. Uber Cash after adding the card to Uber.'],
      credits: [
        credit('dining', 'Dining credit', '10', 'monthly', 'DINING CREDIT', 'Enrollment required. Qualifying purchases at Amex’s named dining partners.'),
        credit('resy', 'Resy credit', '50', 'half-year', 'RESY', 'Enrollment required. Qualifying U.S. Resy restaurants, with separate Jan–Jun and Jul–Dec limits.'),
        credit('dunkin', 'Dunkin’ credit', '7', 'monthly', 'DUNKIN', 'Enrollment required. Eligible purchases at U.S. Dunkin’ locations.'),
      ],
    },
    {
      id: 'amex-blue-preferred', name: 'Blue Cash Preferred', aliases: ['blue cash preferred'],
      rewards: 'Reward Dollars with elevated rates on qualifying U.S. supermarket and streaming purchases.',
      annualFee: 95, url: amex + '/card/blue-cash-preferred/',
      credits: [credit('disney', 'Disney streaming credit', '10', 'monthly', 'DISNEY | HULU | ESPN', disneyPlans)],
    },
    {
      id: 'amex-blue-everyday', name: 'Blue Cash Everyday', aliases: ['blue cash everyday'],
      rewards: 'Reward Dollars with bonus rates on eligible U.S. groceries, gas, and online retail up to category caps.',
      annualFee: 0, url: 'https://global.americanexpress.com/card-benefits/terms/blue-cash-everyday',
      credits: [credit('disney', 'Disney streaming credit', '7', 'monthly', 'DISNEY | HULU | ESPN', disneyPlans)],
    },
    {
      id: 'amex-business-platinum', name: 'Business Platinum Card', aliases: ['business platinum', 'amex biz platinum'],
      rewards: 'Membership Rewards points with category bonuses for eligible business and travel purchases.',
      annualFee: 895, url: amex + '/business/business-credit-cards/american-express-business-platinum-credit-card-amex/',
      credits: [credit('airline', 'Airline fee credit', '200', 'yearly', 'AIRLINE FEE CREDIT', selectedAirline)],
      perks: ['Airport lounge access and business partner benefits have separate terms.'],
    },
    {
      id: 'amex-business-gold', name: 'Business Gold Card', aliases: ['business gold', 'amex biz gold'],
      rewards: 'Membership Rewards points with higher rates in eligible top-spend business categories.',
      annualFee: 375, url: amex + '/business/business-credit-cards/american-express-business-gold-card-amex/',
      credits: [credit('flexible', 'Flexible business credit', '20', 'monthly', 'FLEXIBLE BUSINESS CREDIT',
        'Enrollment required. Eligible U.S. charges at the office supply, shipment, and food delivery partners listed by Amex.')],
    },
  ] },
  { name: 'Bank of America', programs: [
    {
      id: 'bofa-premium-elite', name: 'Premium Rewards Elite', aliases: ['premium rewards elite', 'bofa premium rewards elite', 'bank of america premium rewards elite'],
      rewards: 'BofA points earned on travel, dining, and other purchases. Some relationship tiers can change earnings.',
      annualFee: 550, url: bofa + '/premium-rewards-elite-credit-card/',
      perks: ['The issuer advertises up to $300 annually in qualifying airline incidental statement credits.', 'Eligible airport lounge access has separate membership terms.'],
      credits: [credit('lifestyle', 'Lifestyle credit', '150', 'yearly', 'LIFESTYLE CREDIT',
        'Qualifying rideshare, food delivery, streaming, and fitness transactions at select merchants.')],
    },
    {
      id: 'bofa-premium', name: 'Premium Rewards', aliases: ['bofa premium rewards', 'bank of america premium rewards', 'premium rewards'],
      rewards: 'BofA points with a higher base rate on eligible travel and dining purchases.',
      annualFee: 95, url: bofa + '/premium-rewards-credit-card/',
      credits: [credit('airline', 'Airline incidental credit', '100', 'yearly', 'AIRLINE INCIDENTAL',
        'Eligible incidental charges on select domestic carriers, such as qualifying baggage and seat fees. Check exclusions with BofA.')],
    },
    {
      id: 'bofa-customized', name: 'Customized Cash Rewards', aliases: ['customized cash rewards', 'bofa customized cash'],
      rewards: 'Cash back in a category you choose, with a combined quarterly cap that also covers eligible grocery and wholesale club spending.',
      annualFee: 0, url: bofa + '/cash-back-credit-card/',
    },
    {
      id: 'bofa-unlimited', name: 'Unlimited Cash Rewards', aliases: ['unlimited cash rewards'],
      rewards: 'Base 1.5% cash back on purchases. Promotional and BofA Rewards rates can differ.',
      annualFee: 0, url: bofa + '/unlimited-cash-back-credit-card/',
    },
  ] },
  { name: 'Robinhood', programs: [
    {
      id: 'robinhood-gold', name: 'Gold Card', aliases: ['robinhood gold', 'robinhood credit card'],
      rewards: '3% back on eligible purchases, earned as points. Redemption method can affect the value you receive.',
      annualFee: 0, url: 'https://api.robinhood.com/creditcard/legal/terms#how-do-you-earn-points',
      perks: ['The card requires a separate annual Robinhood Gold subscription. Rewards can be moved to an eligible Robinhood account.'],
    },
    {
      id: 'robinhood-platinum', name: 'Platinum Card', aliases: ['robinhood platinum', 'platinum card robinhood'],
      rewards: 'Elevated cash back on eligible dining and Robinhood portal travel, with spending limits on dining.',
      annualFee: 695, url: 'https://robinhood.com/us/en/creditcard/platinum/',
      perks: ['Robinhood publishes $150 flight and $250 eligible hotel statement-credit limits per six-month period. Check your benefit dates in the app.', 'Lounge access, checkout discounts, and property credits have separate terms.'],
    },
  ] },
  { name: 'Apple', programs: [
    {
      id: 'apple-card', name: 'Apple Card', aliases: ['apple card', 'applecard'],
      rewards: 'Daily Cash rates depend on merchant and payment method. Apple advertises 2% with Apple Pay and 3% on eligible Apple and partner purchases.',
      annualFee: 0, url: 'https://www.apple.com/apple-card/',
      perks: ['Daily Cash can be routed to Apple Cash or eligible Apple Card Savings.'],
    },
  ] },
  { name: 'Capital One', programs: [
    {
      id: 'capital-one-venture-x', name: 'Venture X', aliases: ['capital one venture x', 'venture x', 'venturex'],
      rewards: 'Capital One miles with higher earnings on qualifying portal travel and an anniversary miles bonus.',
      annualFee: 395, url: capOne + '/venture-x/',
      perks: ['$300 annual Capital One Travel credit applied at portal checkout. Lounge access has its own entry and guest terms.'],
    },
    {
      id: 'capital-one-venture', name: 'Venture Rewards', aliases: ['capital one venture rewards', 'capital one venture', 'venture rewards'],
      rewards: 'Base 2 miles per dollar on purchases. Select travel bookings through Capital One Travel earn more.',
      annualFee: 95, url: capOne + '/venture/',
      perks: ['Qualifying Global Entry or TSA PreCheck reimbursement follows a multi-year schedule.'],
    },
    {
      id: 'capital-one-savor', name: 'Savor Rewards', aliases: ['capital one savor', 'savor rewards', 'savorone'],
      rewards: 'Cash back with bonus categories for eligible dining, entertainment, grocery, and streaming purchases.',
      annualFee: 0, url: capOne + '/savor/',
    },
  ] },
  { name: 'Citi', programs: [
    {
      id: 'citi-strata-elite', name: 'Strata Elite', aliases: ['strata elite'],
      rewards: 'ThankYou points with elevated rates for eligible Citi Travel and dining purchases.',
      annualFee: 595, url: citi + '/credit-card-rewards/citi-strata-elite-benefits',
      perks: ['$300 hotel discount for an eligible booking of at least two nights through Citi Travel. Lounge memberships and passes have separate terms.'],
      credits: [
        credit('splurge', 'Splurge credit', '200', 'yearly', 'SPLURGE CREDIT', 'Choose up to two participating brands. Citi’s transaction exclusions apply.'),
        credit('blacklane', 'Blacklane credit', '100', 'half-year', 'BLACKLANE', 'Eligible Blacklane purchases. Separate Jan–Jun and Jul–Dec limits.'),
      ],
    },
    {
      id: 'citi-strata-premier', name: 'Strata Premier', aliases: ['strata premier', 'citi premier'],
      rewards: 'ThankYou points on travel and everyday bonus categories.',
      url: citi + '/citi-strata-premier-credit-card',
      perks: ['$100 discount on an eligible Citi Travel hotel stay of at least $500 before taxes and fees, once per calendar year.'],
    },
    {
      id: 'citi-double-cash', name: 'Double Cash', aliases: ['double cash'],
      rewards: 'Earn 1% when you buy and another 1% as you pay, subject to Citi’s rewards terms.',
      annualFee: 0, url: citi + '/citi-double-cash-credit-card',
    },
  ] },
  { name: 'Wells Fargo', programs: [
    {
      id: 'wells-autograph-journey', name: 'Autograph Journey', aliases: ['autograph journey'],
      rewards: 'Wells Fargo Rewards points with bonus rates on hotels, airfare, other travel, and dining.',
      annualFee: 95, url: 'https://creditcards.wellsfargo.com/autograph-journey-visa-credit-card/',
      perks: ['Wells Fargo describes a $50 annual airfare statement credit. Confirm when your benefit resets before tracking it.'],
    },
    {
      id: 'wells-active-cash', name: 'Active Cash', aliases: ['wells fargo active cash', 'active cash'],
      rewards: 'Base 2% cash rewards on eligible purchases.',
      annualFee: 0, url: 'https://newsroom.wf.com/news-releases/news-details/2021/Wells-Fargo-Announces-Active-Cash-Credit-Card-Cash-Back-Card-is-First-in-New-Multi-Card-Suite/',
    },
  ] },
  { name: 'Discover', programs: [
    {
      id: 'discover-it', name: 'Discover it Cash Back', aliases: ['discover it cash back', 'discover it'],
      rewards: '5% in activated rotating categories on eligible spending up to the quarterly maximum.',
      url: 'https://www.discover.com/credit-cards/cash-back/it-card/',
    },
  ] },
  { name: 'U.S. Bank', programs: [
    {
      id: 'usbank-cash-plus', name: 'Cash+', aliases: ['us bank cash plus', 'u s bank cash plus', 'usbank cash plus'],
      rewards: 'Up to 5% cash back in two eligible categories you choose, subject to the quarterly limit and activation.',
      annualFee: 0, url: 'https://www.usbank.com/credit-cards/cash-plus-visa-signature-credit-card.html',
    },
    {
      id: 'usbank-altitude-connect', name: 'Altitude Connect', aliases: ['altitude connect'],
      rewards: 'U.S. Bank points with elevated travel earnings. Some categories have spending caps.',
      annualFee: 0, url: 'https://www.usbank.com/credit-cards/altitude-connect-visa-signature-credit-card.html',
      perks: ['Airport lounge access and security application reimbursement have separate terms.'],
    },
  ] },
  { name: 'Bilt', programs: [
    {
      id: 'bilt-blue', name: 'Blue', aliases: ['bilt blue'],
      rewards: 'Bilt Points and Bilt Cash are distinct balances, with card-specific housing and everyday purchase rules.',
      annualFee: 0, url: bilt,
    },
    {
      id: 'bilt-obsidian', name: 'Obsidian', aliases: ['bilt obsidian'],
      rewards: 'Bilt Points with higher rates in eligible bonus categories.',
      annualFee: 95, url: bilt,
      perks: ['Bilt describes a transition from hotel credits to an annual Bilt Cash credit on the individual account’s first anniversary.'],
    },
    {
      id: 'bilt-palladium', name: 'Palladium', aliases: ['bilt palladium'],
      rewards: 'Bilt Points and separate Bilt Cash rewards.',
      annualFee: 495, url: bilt,
      perks: ['Bilt describes different hotel and Bilt Cash terms before and after the account’s first anniversary.'],
    },
  ] },
  { name: 'Barclays', programs: [
    {
      id: 'barclays-jetblue-plus', name: 'JetBlue Plus Card', aliases: ['jetblue plus'],
      rewards: 'TrueBlue points and JetBlue travel benefits, including qualifying checked bags.',
      annualFee: 99, url: 'https://www.jetblue.com/trueblue/credit-cards/jetblue-card-comparison',
      credits: [credit('vacations', 'JetBlue Vacations credit', '100', 'yearly', 'JETBLUE VACATIONS',
        'Purchase an eligible JetBlue Vacations package through the designated site or phone channel.')],
    },
  ] },
];

export const programs = issuers.flatMap((issuer) => issuer.programs.map((program) => ({ ...program, issuer: issuer.name })));

function normalized(value: string) {
  return value.toLowerCase().replace(/\+/g, ' plus ').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function suggestProgram(accountName: string) {
  const name = ` ${normalized(accountName)} `;
  const candidates = programs.flatMap((program) => {
    const lengths = program.aliases.map(normalized).filter((alias) => name.includes(` ${alias} `)).map((alias) => alias.length);
    return lengths.length ? [{ program, strength: Math.max(...lengths) }] : [];
  }).sort((a, b) => b.strength - a.strength);
  // Business and other named editions can have different terms, even when a
  // shorter consumer-product alias is also present.
  if (/\b(business|biz|corporate|schwab|morgan stanley|secured|student)\b/.test(name) &&
      !candidates[0]?.program.name.includes('Business')) return undefined;
  const first = candidates[0];
  if (first?.program.id === 'discover-it' && /\b(chrome|miles)\b/.test(name)) return undefined;
  if (first?.program.id === 'capital-one-venture' && /\bventure one\b/.test(name)) return undefined;
  return first && first.strength !== candidates[1]?.strength ? first.program : undefined;
}
