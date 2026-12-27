import type { CashActivity } from '@wealthfolio/addon-sdk';

export type Unit = 'points' | 'miles' | 'cash';

export const earnLabels = {
  'chase-travel': 'Chase Travel',
  'chase-direct-travel': 'Direct airlines and hotels',
  'prime-merchants': 'Amazon and Whole Foods',
  'direct-airline': 'Direct airline bookings',
  'preferred-gas': 'Gas and EV charging',
  'preferred-vacation-homes': 'Eligible vacation homes',
  'amex-flights': 'Amex Travel flights',
  'amex-hotels': 'Amex Travel hotels',
  'robinhood-flights': 'Robinhood Travel flights',
  'robinhood-hotels': 'Robinhood Travel hotels',
  'capital-one-travel': 'Capital One Travel',
  'capital-one-hotels-cars': 'Capital One Travel hotels and rental cars',
  'capital-one-rentals': 'Capital One Travel vacation rentals',
  'capital-one-activities': 'Capital One Travel activities',
  'capital-one-entertainment': 'Capital One Entertainment',
  'citi-flights': 'Citi Travel flights',
  'citi-hotels-cars': 'Citi Travel hotels, rental cars, and attractions',
  'usbank-flights': 'U.S. Bank Travel Center flights',
  'usbank-hotels-cars': 'U.S. Bank Travel Center hotels and rental cars',
  'apple-direct': 'Apple purchases',
  'apple-pay-partner': 'Apple Pay partner purchases',
  'apple-pay': 'Apple Pay',
  jetblue: 'JetBlue',
  airfare: 'Airfare',
  hotels: 'Hotels',
  dining: 'Dining',
  drugstores: 'Drugstores',
  groceries: 'Groceries',
  gas: 'Gas and fuel',
  transit: 'Transit',
  travel: 'Travel',
  online: 'Online shopping',
  entertainment: 'Entertainment',
  streaming: 'Streaming',
  telecom: 'Internet and phone services',
  housing: 'Housing excluded from estimate',
  other: 'Other spending',
  rule: 'Card rules',
  manual: 'Manual rates',
} as const;

type BonusCategory = Exclude<keyof typeof earnLabels, 'other' | 'manual' | 'rule'>;
export type EarnCategory = keyof typeof earnLabels;

export type Rate = {
  pool: string;
  unit: Unit;
  perDollar: string;
  categories?: Partial<Record<BonusCategory, string>>;
  // Rates requiring information such as enrollment or booking channel are shown as override choices.
  manualRates?: string[];
};

const chase = 'Chase Ultimate Rewards';
const amex = 'American Express Membership Rewards';
const amexCash = 'Amex Reward Dollars';
const citi = 'Citi ThankYou';
const bofa = 'Bank of America Premium Rewards';
const bofaCash = 'Bank of America cash rewards';
const capitalOne = 'Capital One miles';
const wells = 'Wells Fargo Rewards';
const bilt = 'Bilt Points';

export const rates: Readonly<Record<string, Rate>> = {
  'chase-reserve': { pool: chase, unit: 'points', perDollar: '1', categories: {
    'chase-travel': '8', 'chase-direct-travel': '4', dining: '3',
  } },
  'chase-preferred': { pool: chase, unit: 'points', perDollar: '1', categories: {
    'chase-travel': '5', 'preferred-gas': '3', 'preferred-vacation-homes': '3', dining: '3', streaming: '3', travel: '2',
  } },
  'chase-freedom-unlimited': { pool: chase, unit: 'points', perDollar: '1.5', categories: { 'chase-travel': '5', dining: '3', drugstores: '3' } },
  'chase-freedom-flex': { pool: chase, unit: 'points', perDollar: '1', categories: { 'chase-travel': '5', dining: '3', drugstores: '3' } },
  'chase-ink-preferred': { pool: chase, unit: 'points', perDollar: '1', categories: { 'chase-travel': '3', travel: '3', telecom: '3' } },
  'chase-prime-visa': { pool: 'Prime Visa rewards', unit: 'points', perDollar: '1', categories: {
    'chase-travel': '5', 'prime-merchants': '5', dining: '2', gas: '2', transit: '2',
  } },
  'amex-platinum': { pool: amex, unit: 'points', perDollar: '1', categories: { 'amex-flights': '5', 'amex-hotels': '5', 'direct-airline': '5' } },
  'amex-gold': { pool: amex, unit: 'points', perDollar: '1', categories: {
    'amex-flights': '3', 'amex-hotels': '5', 'direct-airline': '3', dining: '4', groceries: '4',
  }, manualRates: ['2'] },
  'amex-blue-preferred': { pool: amexCash, unit: 'cash', perDollar: '0.01', categories: {
    groceries: '0.06', streaming: '0.06', gas: '0.03', transit: '0.03',
  } },
  'amex-blue-everyday': { pool: amexCash, unit: 'cash', perDollar: '0.01', categories: {
    groceries: '0.03', gas: '0.03', online: '0.03',
  } },
  'amex-business-platinum': { pool: amex, unit: 'points', perDollar: '1',
    categories: { 'amex-flights': '5', 'amex-hotels': '5' }, manualRates: ['2'] },
  'amex-business-gold': { pool: amex, unit: 'points', perDollar: '1',
    categories: { 'amex-flights': '3', 'amex-hotels': '3' }, manualRates: ['4'] },
  'bofa-premium-elite': { pool: bofa, unit: 'points', perDollar: '1.5', categories: { travel: '2', dining: '2' } },
  'bofa-premium': { pool: bofa, unit: 'points', perDollar: '1.5', categories: { travel: '2', dining: '2' } },
  'bofa-customized': { pool: bofaCash, unit: 'cash', perDollar: '0.01', categories: { groceries: '0.02' }, manualRates: ['0.03'] },
  'bofa-unlimited': { pool: bofaCash, unit: 'cash', perDollar: '0.015' },
  'robinhood-gold': { pool: 'Robinhood Gold rewards', unit: 'points', perDollar: '3' },
  'robinhood-platinum': { pool: 'Robinhood Platinum rewards', unit: 'points', perDollar: '1', categories: {
    'robinhood-flights': '5', 'robinhood-hotels': '10', dining: '5',
  } },
  'apple-card': { pool: 'Apple Daily Cash', unit: 'cash', perDollar: '0.01',
    categories: { 'apple-direct': '0.03', 'apple-pay-partner': '0.03', 'apple-pay': '0.02' } },
  'capital-one-venture-x': { pool: capitalOne, unit: 'miles', perDollar: '2', categories: {
    'capital-one-hotels-cars': '10', 'capital-one-travel': '5', 'capital-one-entertainment': '5',
  } },
  'capital-one-venture': { pool: capitalOne, unit: 'miles', perDollar: '2', categories: {
    'capital-one-hotels-cars': '5', 'capital-one-rentals': '5', 'capital-one-activities': '5', 'capital-one-entertainment': '5',
  } },
  'capital-one-savor': { pool: 'Capital One cash back', unit: 'cash', perDollar: '0.01', categories: {
    'capital-one-hotels-cars': '0.05', 'capital-one-rentals': '0.05', 'capital-one-activities': '0.05', 'capital-one-entertainment': '0.08',
    dining: '0.03', entertainment: '0.03', groceries: '0.03', streaming: '0.03',
  } },
  'citi-strata-elite': { pool: citi, unit: 'points', perDollar: '1.5',
    categories: { 'citi-hotels-cars': '12', 'citi-flights': '6', dining: '3' } },
  'citi-strata-premier': { pool: citi, unit: 'points', perDollar: '1', categories: {
    'citi-hotels-cars': '10', 'citi-flights': '3', airfare: '3', hotels: '3', dining: '3', groceries: '3', gas: '3',
  } },
  'citi-double-cash': { pool: citi, unit: 'points', perDollar: '1', categories: { 'citi-hotels-cars': '4' } },
  'wells-autograph-journey': { pool: wells, unit: 'points', perDollar: '1',
    categories: { hotels: '5', airfare: '4', travel: '3', dining: '3' } },
  'wells-active-cash': { pool: 'Wells Fargo cash rewards', unit: 'cash', perDollar: '0.02' },
  'discover-it': { pool: 'Discover Cashback Bonus', unit: 'cash', perDollar: '0.01', manualRates: ['0.05'] },
  'usbank-cash-plus': { pool: 'U.S. Bank Cash+', unit: 'cash', perDollar: '0.01',
    categories: { 'usbank-hotels-cars': '0.05', 'usbank-flights': '0.05' }, manualRates: ['0.02'] },
  'usbank-altitude-connect': { pool: 'U.S. Bank Altitude Rewards', unit: 'points', perDollar: '1', categories: {
    'usbank-hotels-cars': '5', travel: '4', gas: '4', dining: '2', groceries: '2', streaming: '2',
  } },
  'bilt-blue': { pool: bilt, unit: 'points', perDollar: '1', categories: { housing: '0' } },
  'bilt-obsidian': { pool: bilt, unit: 'points', perDollar: '1', categories: { travel: '2', housing: '0' }, manualRates: ['3'] },
  'bilt-palladium': { pool: bilt, unit: 'points', perDollar: '2', categories: { housing: '0' } },
  'barclays-jetblue-plus': { pool: 'JetBlue TrueBlue', unit: 'points', perDollar: '1',
    categories: { jetblue: '6', dining: '2', groceries: '2' } },
};

const spendingCodes: Partial<Record<BonusCategory, string[]>> = {
  dining: ['cat_food', 'cat_food_restaurants', 'cat_food_coffee', 'cat_food_delivery'],
  drugstores: ['cat_health_pharmacy'],
  groceries: ['cat_groceries'],
  gas: ['cat_transport_gas'],
  transit: ['cat_transport_public', 'cat_transport_rideshare', 'cat_transport_parking'],
  travel: ['cat_travel'],
  online: ['cat_shopping_online'],
  entertainment: ['cat_entertainment_movies'],
  streaming: ['cat_entertainment_streaming'],
  telecom: ['cat_bills_phone', 'cat_bills_internet'],
  housing: ['cat_housing_rent'],
};

const diningBrands = new Set(['chipotle', 'doordash', 'grubhub', 'mcdonalds', 'panera', 'panera-bread', 'starbucks']);
const chaseTravel = /\bchase[\s._-]*travel\b/i;
const chaseAgency = /\b(?:frosch|valerie[\s_-]+wilson|reserve[\s_-]+travel[\s_-]+designers)\b/i;
const amexTravel = /\b(?:amex|american[\s_-]+express)[\s._-]*travel\b/i;
const robinhoodTravel = /\brobinhood(?:[\s_-]+(?:gold|platinum|credit|card))*[\s._-]+travel\b/i;
const capitalOneTravel = /\bcapital[\s_-]*one[\s._-]*travel\b/i;
const citiTravel = /\bciti[\s._-]*travel\b/i;
const usbankTravel = /\bu\.?\s*s\.?\s*bank[\s._-]+travel\b/i;
const airfare = /\b(?:airfare|flight|flights|airline|airlines|airways)\b/i;
const hotels = /\b(?:hotels?|inns?|resorts?)\b/i;
const cars = /\b(?:rental cars?|car rentals?)\b/i;
const rentals = /\bvacation rentals?\b/i;
const bookingIntermediary = /\b(?:expedia|booking\s*\.\s*com|hotels\s*\.\s*com|priceline|agoda|orbitz|travelocity|hopper|trip\s*\.\s*com|travel agenc(?:y|ies))\b/i;
const airlineBrand = /^(?:american\s+airlines|delta(?:\s+air\s*lines|(?=\s*[*#\d]|$))|united\s+airlines|southwest(?:\s+airlines)?|jetblue|alaska\s+airlines|air\s+canada|air\s+france|british\s+airways|lufthansa|klm|qantas|emirates|virgin\s+atlantic)\b/i;
const hotelBrand = /^(?:marriott|westin|sheraton|hilton|doubletree|hampton inn|hyatt|ihg|intercontinental|holiday inn|crowne plaza|fairmont|four seasons|ritz[- ]carlton|best western)\b/i;
const directBooking = /\b(?:booked direct(?:ly)?|direct booking)\b/i;
const applePay = /\bapple[ _-]+pay\b/i;
const applePayPartner = /^(?:ace hardware|chargepoint|duane reade|nike|uber(?: eats)?|walgreens)\b/i;

type Evidence = { labels: string[]; categories: string[]; brand?: string | null; description: string; date: string };
const intermediaryLabels = [chaseTravel, chaseAgency, amexTravel, robinhoodTravel, capitalOneTravel, citiTravel, usbankTravel, bookingIntermediary];
const primeExcluded = /\b(?:amazon[\s_-]+(?:pay|uk|canada)|amzn\s+mktp\s+(?:ca|uk|de|fr|it|es|jp|au)|amazon\.(?!com(?=[\s*#-]|$))\w+)\b/i;

function directTravel({ labels, categories }: Evidence) {
  return (!categories.length || categories.every((id) => id === 'cat_travel')) &&
    !labels.some((label) => intermediaryLabels.some((intermediary) => intermediary.test(label)));
}
function matchPortal(portal: RegExp, booking: RegExp) {
  return ({ labels }: Evidence) => labels.some((label) => portal.test(label)) && labels.some((label) => booking.test(label));
}

// Checkout-channel rules precede spending categories when both can apply.
const matchers: Partial<Record<BonusCategory, (evidence: Evidence) => boolean>> = {
  'chase-travel': ({ labels }) => labels.some((label) => chaseTravel.test(label)) && !labels.some((label) => chaseAgency.test(label)),
  'chase-direct-travel': (evidence) => directTravel(evidence) &&
    (evidence.labels.some((label) => airlineBrand.test(label) || hotelBrand.test(label)) ||
      (evidence.labels.some((label) => directBooking.test(label)) && evidence.labels.some((label) => airfare.test(label) || hotels.test(label)))),
  'direct-airline': (evidence) => directTravel(evidence) && evidence.labels.some((label) => airlineBrand.test(label)),
  'preferred-gas': ({ date, categories }) => date >= '2026-06-15' &&
    categories.length > 0 && categories.every((id) => id === 'cat_transport_gas'),
  'preferred-vacation-homes': ({ date, labels }) => date >= '2026-06-15' &&
    labels.some((label) => /^(?:airbnb|vrbo)\b/i.test(label)),
  'prime-merchants': ({ labels }) => !labels.some((label) => primeExcluded.test(label)) &&
    labels.some((label) => /^(?:amazon(?:\.com)?|amzn(?:\s+mktp)?|whole foods(?: market)?|prime video)(?:[\s*#-]|$)/i.test(label)),
  'amex-flights': matchPortal(amexTravel, airfare),
  'amex-hotels': matchPortal(amexTravel, hotels),
  'robinhood-flights': matchPortal(robinhoodTravel, airfare),
  'robinhood-hotels': matchPortal(robinhoodTravel, hotels),
  'capital-one-travel': ({ labels }) => labels.some((label) => capitalOneTravel.test(label)),
  'capital-one-hotels-cars': ({ labels }) => labels.some((label) => capitalOneTravel.test(label)) &&
    labels.some((label) => (hotels.test(label) || cars.test(label)) && !rentals.test(label)),
  'capital-one-rentals': matchPortal(capitalOneTravel, rentals),
  'capital-one-activities': matchPortal(capitalOneTravel, /\bactivit(?:y|ies)\b/i),
  'capital-one-entertainment': ({ labels }) => labels.some((label) => /\bcapital[\s_-]*one[\s._-]+entertainment\b/i.test(label)),
  'citi-flights': matchPortal(citiTravel, airfare),
  'citi-hotels-cars': ({ labels }) => labels.some((label) => citiTravel.test(label)) &&
    labels.some((label) => hotels.test(label) || cars.test(label) || /\battractions?\b/i.test(label)),
  'usbank-flights': matchPortal(usbankTravel, airfare),
  'usbank-hotels-cars': ({ labels }) => labels.some((label) => usbankTravel.test(label)) &&
    labels.some((label) => hotels.test(label) || cars.test(label)),
  'apple-direct': ({ labels }) => labels.some((label) => /^apple(?: inc\.?)?$/i.test(label) || /^(?:apple\.com\/(?:bill|us)|apple store|apple services|app store|itunes\.com)(?:[\s*#/-]|$)/i.test(label)),
  'apple-pay-partner': ({ description, labels }) => applePay.test(description)
    && labels.some((label) => applePayPartner.test(label)),
  'apple-pay': ({ description }) => applePay.test(description),
  jetblue: ({ labels }) => labels.some((label) => /^(?:jetblue(?: airways| vacations)?|trueblue travel)(?:[\s*#-]|$)/i.test(label)),
  airfare: (evidence) => directTravel(evidence) && evidence.labels.some((label) => airfare.test(label) || airlineBrand.test(label)),
  hotels: (evidence) => directTravel(evidence) && evidence.labels.some((label) => hotels.test(label) || hotelBrand.test(label)),
  dining: ({ categories, brand }) => categories.length === 0 && Boolean(brand && diningBrands.has(brand)),
};

export function detectEarnCategory(rate: Rate, activity: CashActivity, categories: string[]): BonusCategory | 'other' {
  if (!rate.categories) return 'other';
  const labels = [activity.payee?.name, activity.importedPayee, activity.description]
    .flatMap((label) => label?.trim() || []);
  const evidence = {
    labels, categories, brand: activity.payee?.brandKey, description: activity.description ?? '', date: activity.activityDate.slice(0, 10),
  };
  for (const category of Object.keys(rate.categories) as BonusCategory[]) {
    if (matchers[category]?.(evidence) ||
      (categories.length > 0 && categories.every((id) => spendingCodes[category]?.includes(id)))) return category;
  }
  return 'other';
}
