import { TrackedJobItem } from '../types';

export const DEFAULT_USD_TO_INR = 84;
const EUR_TO_USD = 1.08;
const GBP_TO_USD = 1.27;
const HOURS_PER_YEAR = 2080;
const DAY_MS = 86_400_000;

export type GhostRiskLevel = 'fresh' | 'watch' | 'stale' | 'ghost-risk' | 'active';

export interface JobFreshnessAssessment {
  level: GhostRiskLevel;
  score: number;
  postedAgeDays: number | null;
  updatedAgeDays: number | null;
  label: string;
  reasons: string[];
  toneClass: string;
}

const EVERGREEN_RE =
  /\b(evergreen|always hiring|talent pool|future openings?|continuous recruitment|rolling basis|expression of interest|build our pipeline)\b/i;

function parseDateMs(raw?: string): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

export function assessJobFreshnessAndRisk(
  job: TrackedJobItem,
  nowMs: number = Date.now()
): JobFreshnessAssessment {
  const postedMs = parseDateMs(job.postedAt) ?? parseDateMs(job.createdAt);
  const updatedMs = parseDateMs(job.updatedAt) ?? parseDateMs(job.createdAt);
  const postedAgeDays = postedMs !== null ? Math.max(0, Math.floor((nowMs - postedMs) / DAY_MS)) : null;
  const updatedAgeDays = updatedMs !== null ? Math.max(0, Math.floor((nowMs - updatedMs) / DAY_MS)) : null;

  // Active interview / offer / rejected stages are not ghost listings
  if (job.stage === 'interview' || job.stage === 'offer' || job.stage === 'rejected') {
    return {
      level: 'active',
      score: 0,
      postedAgeDays,
      updatedAgeDays,
      label: job.stage === 'rejected' ? 'Closed' : 'Active Process',
      reasons: [
        job.stage === 'rejected'
          ? 'Application closed.'
          : 'You are actively engaged with the hiring team.',
      ],
      toneClass:
        'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    };
  }

  let score = 0;
  const reasons: string[] = [];

  if (postedAgeDays !== null) {
    if (postedAgeDays >= 45) {
      score += 45;
      reasons.push(`Posted ${postedAgeDays}d ago — high repost / ghost risk.`);
    } else if (postedAgeDays >= 30) {
      score += 30;
      reasons.push(`Posted ${postedAgeDays}d ago — aging listing.`);
    } else if (postedAgeDays >= 21) {
      score += 18;
      reasons.push(`Posted ${postedAgeDays}d ago — response rates start dropping.`);
    }
  }

  const combinedText = `${job.title} ${job.descriptionSnippet || ''} ${job.notes || ''}`;
  if (EVERGREEN_RE.test(combinedText)) {
    score += 28;
    reasons.push('Contains evergreen/talent-pool phrasing rather than an immediate req.');
  }

  if (job.stage === 'applied' && updatedAgeDays !== null && updatedAgeDays >= 14) {
    score += 22;
    reasons.push(`No stage update in ${updatedAgeDays}d after applying.`);
  }

  if (!job.salary?.trim()) {
    score += 12;
    reasons.push('No compensation range disclosed.');
  }

  const snippetLen = (job.descriptionSnippet || '').trim().length;
  const notesLen = (job.notes || '').trim().length;
  if (snippetLen < 40 && notesLen < 25) {
    score += 12;
    reasons.push('Very thin role details saved — verify listing before investing heavy tailoring.');
  }

  if (!job.url?.trim()) {
    score += 8;
    reasons.push('No direct job posting URL attached.');
  }

  const clamped = Math.min(100, Math.max(0, score));

  if (clamped >= 55) {
    return {
      level: 'ghost-risk',
      score: clamped,
      postedAgeDays,
      updatedAgeDays,
      label: postedAgeDays !== null ? `Ghost Risk · ${postedAgeDays}d` : 'Ghost Risk',
      reasons,
      toneClass:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
    };
  }
  if (clamped >= 30) {
    return {
      level: 'stale',
      score: clamped,
      postedAgeDays,
      updatedAgeDays,
      label: postedAgeDays !== null ? `Stale · ${postedAgeDays}d` : 'Stale Listing',
      reasons,
      toneClass:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
    };
  }
  if (clamped >= 15) {
    return {
      level: 'watch',
      score: clamped,
      postedAgeDays,
      updatedAgeDays,
      label: postedAgeDays !== null ? `Aging · ${postedAgeDays}d` : 'Monitor',
      reasons,
      toneClass:
        'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60',
    };
  }
  return {
    level: 'fresh',
    score: clamped,
    postedAgeDays,
    updatedAgeDays,
    label: postedAgeDays !== null ? `Fresh · ${postedAgeDays}d` : 'Fresh',
    reasons: reasons.length > 0 ? reasons : ['Recently posted with healthy transparency signals.'],
    toneClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  };
}

export interface NormalizedSalary {
  raw: string;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  period: 'year' | 'month' | 'hour';
  minLpa: number;
  maxLpa: number;
  midLpa: number;
  minUsdAnnual: number;
  maxUsdAnnual: number;
  midUsdAnnual: number;
  formattedInrLpa: string;
  formattedUsd: string;
}

export function formatInrLpa(lpa: number): string {
  if (!Number.isFinite(lpa) || lpa <= 0) return '—';
  const rounded = lpa >= 10 ? Math.round(lpa * 10) / 10 : Math.round(lpa * 100) / 100;
  return `₹${rounded} LPA`;
}

export function formatUsdAnnual(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return '—';
  if (usd >= 1000) {
    return `$${Math.round(usd / 1000)}k/yr`;
  }
  return `$${Math.round(usd).toLocaleString('en-US')}/yr`;
}

function formatRange(min: number, max: number, fmt: (n: number) => string): string {
  if (Math.abs(max - min) < 0.01 * Math.max(1, min)) return fmt(min);
  return `${fmt(min)} – ${fmt(max)}`;
}

export function parseAndNormalizeSalary(
  rawSalary?: string,
  usdToInrRate: number = DEFAULT_USD_TO_INR
): NormalizedSalary | null {
  const raw = (rawSalary || '').trim();
  if (!raw) return null;
  if (/not disclosed|competitive|negotiable|tbd|n\/a/i.test(raw)) return null;

  const rate = Number.isFinite(usdToInrRate) && usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR;
  const cleaned = raw.replace(/,/g, '').replace(/\u2013|\u2014|to/gi, '-');

  const isCrore = /\b(cr|crore|crores)\b/i.test(cleaned);
  const isLpaOrLakh = /\b(lpa|lakh|lakhs|lac|lacs)\b/i.test(cleaned) || /\d\s*l\b/i.test(cleaned);
  const isInr = /₹|\binr\b|\brs\.?\b/i.test(cleaned) || isCrore || isLpaOrLakh;
  const isEur = /€|\beur\b/i.test(cleaned);
  const isGbp = /£|\bgbp\b/i.test(cleaned);
  const isUsd = /\$|\busd\b/i.test(cleaned);

  const isHourly = /\/\s*(hr|hour)\b|\b(per hour|hourly|an hour)\b/i.test(cleaned);
  const isMonthly = /\/\s*(mo|mon|month)\b|\b(per month|monthly|pm)\b/i.test(cleaned);
  const period: 'year' | 'month' | 'hour' = isHourly ? 'hour' : isMonthly ? 'month' : 'year';

  // Extract numeric values with optional k/m suffix
  const matches = [...cleaned.matchAll(/(\d+(?:\.\d+)?)\s*(k|m|cr|l)?/gi)].filter(
    (m) => Number.isFinite(Number(m[1])) && Number(m[1]) > 0
  );
  if (matches.length === 0) return null;

  const parseToken = (m: RegExpMatchArray): number => {
    const base = Number(m[1]);
    const suffix = (m[2] || '').toLowerCase();
    if (suffix === 'k') return base * 1_000;
    if (suffix === 'm') return base * 1_000_000;
    return base;
  };

  let v1 = parseToken(matches[0]);
  let v2 = matches.length >= 2 ? parseToken(matches[1]) : v1;
  if (v2 < v1) {
    // Handle shorthand like "$120-150k" where first token lacks the 'k'
    if (matches.length >= 2 && (matches[1][2] || '').toLowerCase() === 'k' && !matches[0][2]) {
      v1 *= 1_000;
    } else if (v2 < v1 * 0.25) {
      // Second number is likely an unrelated bonus/experience digit
      v2 = v1;
    } else {
      [v1, v2] = [v2, v1];
    }
  } else if (
    matches.length >= 2 &&
    (matches[1][2] || '').toLowerCase() === 'k' &&
    !matches[0][2] &&
    v1 < 1000
  ) {
    v1 *= 1_000;
  }

  let currency: 'INR' | 'USD' | 'EUR' | 'GBP' = isInr
    ? 'INR'
    : isEur
      ? 'EUR'
      : isGbp
        ? 'GBP'
        : isUsd
          ? 'USD'
          : v1 < 120
            ? 'INR' // Heuristic: bare "18-24" in Indian job boards denotes LPA
            : 'USD';

  let minLpa = 0;
  let maxLpa = 0;
  let minUsdAnnual = 0;
  let maxUsdAnnual = 0;

  if (currency === 'INR') {
    const annualMultiplier = period === 'month' ? 12 : period === 'hour' ? HOURS_PER_YEAR : 1;
    if (isCrore) {
      minLpa = v1 * 100;
      maxLpa = v2 * 100;
    } else if (isLpaOrLakh || (v1 < 500 && period === 'year')) {
      minLpa = v1 * annualMultiplier;
      maxLpa = v2 * annualMultiplier;
    } else {
      // Raw INR rupees
      minLpa = (v1 * annualMultiplier) / 100_000;
      maxLpa = (v2 * annualMultiplier) / 100_000;
    }
    minUsdAnnual = (minLpa * 100_000) / rate;
    maxUsdAnnual = (maxLpa * 100_000) / rate;
  } else {
    const fxToUsd = currency === 'EUR' ? EUR_TO_USD : currency === 'GBP' ? GBP_TO_USD : 1;
    const annualMultiplier = period === 'hour' ? HOURS_PER_YEAR : period === 'month' ? 12 : 1;
    minUsdAnnual = v1 * annualMultiplier * fxToUsd;
    maxUsdAnnual = v2 * annualMultiplier * fxToUsd;
    minLpa = (minUsdAnnual * rate) / 100_000;
    maxLpa = (maxUsdAnnual * rate) / 100_000;
  }

  // Sanity guard against nonsense parses (e.g., "5 years experience")
  if (minUsdAnnual < 500 || maxUsdAnnual > 5_000_000) return null;

  const midLpa = (minLpa + maxLpa) / 2;
  const midUsdAnnual = (minUsdAnnual + maxUsdAnnual) / 2;

  return {
    raw,
    currency,
    period,
    minLpa,
    maxLpa,
    midLpa,
    minUsdAnnual,
    maxUsdAnnual,
    midUsdAnnual,
    formattedInrLpa: formatRange(minLpa, maxLpa, formatInrLpa),
    formattedUsd: formatRange(minUsdAnnual, maxUsdAnnual, formatUsdAnnual),
  };
}

export function lpaToUsdAnnual(lpa: number, usdToInrRate: number = DEFAULT_USD_TO_INR): number {
  const rate = Number.isFinite(usdToInrRate) && usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR;
  return (Math.max(0, lpa) * 100_000) / rate;
}

export function usdAnnualToLpa(usd: number, usdToInrRate: number = DEFAULT_USD_TO_INR): number {
  const rate = Number.isFinite(usdToInrRate) && usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR;
  return (Math.max(0, usd) * rate) / 100_000;
}

export interface OfferScenario {
  id: string;
  jobId?: string;
  company: string;
  role: string;
  location: string;
  workMode: 'remote' | 'hybrid' | 'onsite';
  currency: 'INR' | 'USD';
  /** In LPA when currency === 'INR', or annual USD when currency === 'USD'. */
  baseAnnual: number;
  bonusAnnual: number;
  equityAnnual: number;
  signOnYear1: number;
  /** Relative cost-of-living index (100 = Bengaluru baseline, ~220 = SF/NYC). */
  colIndex: number;
  growthScore: number; // 1–5
  wlbScore: number; // 1–5
  brandScore: number; // 1–5
}

export interface EvaluatedOffer {
  offer: OfferScenario;
  recurringLpa: number;
  recurringUsd: number;
  year1Lpa: number;
  year1Usd: number;
  colAdjustedUsd: number;
  colAdjustedLpa: number;
  compositeScore: number;
  rank: number;
}

export const COL_PRESETS: { label: string; colIndex: number }[] = [
  { label: 'Remote India (Tier 2)', colIndex: 82 },
  { label: 'Pune / Ahmedabad', colIndex: 88 },
  { label: 'Hyderabad / Chennai', colIndex: 90 },
  { label: 'Delhi NCR / Noida', colIndex: 98 },
  { label: 'Bengaluru (Baseline 100)', colIndex: 100 },
  { label: 'Mumbai', colIndex: 115 },
  { label: 'Remote Global (India Base)', colIndex: 100 },
  { label: 'US Austin / Seattle', colIndex: 185 },
  { label: 'US SF Bay / NYC', colIndex: 225 },
  { label: 'London / Zurich', colIndex: 210 },
];

export function compareOffers(
  offers: OfferScenario[],
  usdToInrRate: number = DEFAULT_USD_TO_INR
): { evaluated: EvaluatedOffer[]; winnerId: string | null } {
  if (offers.length === 0) return { evaluated: [], winnerId: null };
  const rate = Number.isFinite(usdToInrRate) && usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR;

  const base = offers.map((offer) => {
    const recurringNative =
      Math.max(0, offer.baseAnnual) +
      Math.max(0, offer.bonusAnnual) +
      Math.max(0, offer.equityAnnual);
    const year1Native = recurringNative + Math.max(0, offer.signOnYear1);
    const col = Math.max(40, Number.isFinite(offer.colIndex) ? offer.colIndex : 100);

    const recurringLpa = offer.currency === 'INR' ? recurringNative : usdAnnualToLpa(recurringNative, rate);
    const recurringUsd = offer.currency === 'USD' ? recurringNative : lpaToUsdAnnual(recurringNative, rate);
    const year1Lpa = offer.currency === 'INR' ? year1Native : usdAnnualToLpa(year1Native, rate);
    const year1Usd = offer.currency === 'USD' ? year1Native : lpaToUsdAnnual(year1Native, rate);

    const colAdjustedUsd = (year1Usd * 100) / col;
    const colAdjustedLpa = usdAnnualToLpa(colAdjustedUsd, rate);

    return {
      offer,
      recurringLpa,
      recurringUsd,
      year1Lpa,
      year1Usd,
      colAdjustedUsd,
      colAdjustedLpa,
    };
  });

  const maxColUsd = Math.max(...base.map((b) => b.colAdjustedUsd), 1);

  const scored: EvaluatedOffer[] = base.map((b) => {
    const compComponent = (b.colAdjustedUsd / maxColUsd) * 55;
    const growthComponent = (Math.min(5, Math.max(1, b.offer.growthScore)) / 5) * 20;
    const wlbComponent = (Math.min(5, Math.max(1, b.offer.wlbScore)) / 5) * 15;
    const brandComponent = (Math.min(5, Math.max(1, b.offer.brandScore)) / 5) * 10;
    const compositeScore = Math.round(compComponent + growthComponent + wlbComponent + brandComponent);
    return { ...b, compositeScore, rank: 1 };
  });

  const sorted = [...scored].sort((a, b) => b.compositeScore - a.compositeScore || b.colAdjustedUsd - a.colAdjustedUsd);
  sorted.forEach((item, idx) => {
    item.rank = idx + 1;
  });

  return { evaluated: sorted, winnerId: sorted[0]?.offer.id ?? null };
}
