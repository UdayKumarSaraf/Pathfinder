import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import { TrackedJobItem } from '../types';
import {
  COL_PRESETS,
  DEFAULT_USD_TO_INR,
  JobFreshnessAssessment,
  OfferScenario,
  compareOffers,
  formatInrLpa,
  formatUsdAnnual,
  lpaToUsdAnnual,
  parseAndNormalizeSalary,
  usdAnnualToLpa,
} from '../utils/ghostJobAndSalary';
import { uid } from '../utils/workspaceHelpers';

const STORAGE_KEY = 'pf_offer_comparator_v1';
const FX_STORAGE_KEY = 'pf_offer_fx_rate_v1';

interface OfferComparatorPanelProps {
  jobs: TrackedJobItem[];
  freshnessMap: Map<string, JobFreshnessAssessment>;
  onSelectJob: (jobId: string) => void;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
}

function loadOffers(): OfferScenario[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadFxRate(): number {
  try {
    const raw = Number(localStorage.getItem(FX_STORAGE_KEY));
    return Number.isFinite(raw) && raw >= 40 && raw <= 160 ? raw : DEFAULT_USD_TO_INR;
  } catch {
    return DEFAULT_USD_TO_INR;
  }
}

export function OfferComparatorPanel({
  jobs,
  freshnessMap,
  onSelectJob,
  onShowToast,
}: OfferComparatorPanelProps) {
  const [fxRate, setFxRate] = useState<number>(loadFxRate);
  const [offers, setOffers] = useState<OfferScenario[]>(loadOffers);

  // Bidirectional quick converter
  const [calcLpa, setCalcLpa] = useState<string>('30');
  const [calcUsd, setCalcUsd] = useState<string>(() =>
    String(Math.round(lpaToUsdAnnual(30, loadFxRate())))
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(offers));
    } catch {
      // ignore storage quota failures
    }
  }, [offers]);

  useEffect(() => {
    try {
      localStorage.setItem(FX_STORAGE_KEY, String(fxRate));
    } catch {
      // ignore storage quota failures
    }
  }, [fxRate]);

  const handleLpaChange = (val: string) => {
    setCalcLpa(val);
    const num = Number(val);
    if (Number.isFinite(num) && num >= 0) {
      setCalcUsd(String(Math.round(lpaToUsdAnnual(num, fxRate))));
    } else {
      setCalcUsd('');
    }
  };

  const handleUsdChange = (val: string) => {
    setCalcUsd(val);
    const num = Number(val);
    if (Number.isFinite(num) && num >= 0) {
      const lpa = usdAnnualToLpa(num, fxRate);
      setCalcLpa(String(Math.round(lpa * 100) / 100));
    } else {
      setCalcLpa('');
    }
  };

  const handleFxChange = (val: string) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 40 || num > 160) return;
    setFxRate(num);
    const lpaNum = Number(calcLpa);
    if (Number.isFinite(lpaNum) && lpaNum >= 0) {
      setCalcUsd(String(Math.round(lpaToUsdAnnual(lpaNum, num))));
    }
  };

  const { evaluated, winnerId } = useMemo(
    () => compareOffers(offers, fxRate),
    [offers, fxRate]
  );

  const jobsWithSalary = useMemo(() => {
    return jobs
      .map((job) => ({
        job,
        norm: parseAndNormalizeSalary(job.salary, fxRate),
        risk: freshnessMap.get(job.id),
      }))
      .filter((item) => item.norm !== null || item.job.stage === 'offer' || item.job.stage === 'interview')
      .slice(0, 12);
  }, [jobs, fxRate, freshnessMap]);

  const handleAddBlankOffer = (currency: 'INR' | 'USD') => {
    const next: OfferScenario = {
      id: uid(),
      company: `Offer ${offers.length + 1}`,
      role: 'Software Engineer',
      location: currency === 'INR' ? 'Bengaluru' : 'Seattle / Remote US',
      workMode: 'hybrid',
      currency,
      baseAnnual: currency === 'INR' ? 28 : 130000,
      bonusAnnual: currency === 'INR' ? 3 : 12000,
      equityAnnual: currency === 'INR' ? 5 : 25000,
      signOnYear1: 0,
      colIndex: currency === 'INR' ? 100 : 185,
      growthScore: 4,
      wlbScore: 3,
      brandScore: 3,
    };
    setOffers((prev) => [...prev, next]);
  };

  const handleImportJobOffer = (job: TrackedJobItem) => {
    if (offers.some((o) => o.jobId === job.id)) {
      onShowToast?.(`${job.company} is already in your comparator.`);
      return;
    }
    const norm = parseAndNormalizeSalary(job.salary, fxRate);
    const isUsd = norm?.currency === 'USD' || norm?.currency === 'EUR' || norm?.currency === 'GBP';
    const currency: 'INR' | 'USD' = isUsd ? 'USD' : 'INR';
    const baseAnnual = norm
      ? currency === 'USD'
        ? Math.round(norm.midUsdAnnual)
        : Math.round(norm.midLpa * 10) / 10
      : currency === 'INR'
        ? 25
        : 120000;
    const isIndiaLoc = !job.location || /india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|noida|gurgaon|chennai/i.test(job.location);
    const next: OfferScenario = {
      id: uid(),
      jobId: job.id,
      company: job.company,
      role: job.title,
      location: job.location || (isIndiaLoc ? 'Bengaluru' : 'United States'),
      workMode: job.workMode === 'unknown' ? 'hybrid' : job.workMode,
      currency,
      baseAnnual,
      bonusAnnual: 0,
      equityAnnual: 0,
      signOnYear1: 0,
      colIndex: /mumbai/i.test(job.location || '')
        ? 115
        : /pune|ahmedabad/i.test(job.location || '')
          ? 88
          : /hyderabad|chennai/i.test(job.location || '')
            ? 90
            : !isIndiaLoc
              ? 185
              : 100,
      growthScore: 4,
      wlbScore: 3,
      brandScore: 3,
    };
    setOffers((prev) => [...prev, next]);
    onShowToast?.(`Added ${job.company} to Offer Comparator.`, 'success');
  };

  const updateOffer = (id: string, patch: Partial<OfferScenario>) => {
    setOffers((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const removeOffer = (id: string) => {
    setOffers((prev) => prev.filter((o) => o.id !== id));
  };

  const ghostSummary = useMemo(() => {
    let ghost = 0;
    let stale = 0;
    let fresh = 0;
    for (const r of freshnessMap.values()) {
      if (r.level === 'ghost-risk') ghost += 1;
      else if (r.level === 'stale') stale += 1;
      else if (r.level === 'fresh') fresh += 1;
    }
    return { ghost, stale, fresh };
  }, [freshnessMap]);

  return (
    <div className="space-y-4">
      {/* Top Strip: Freshness Audit + Bidirectional LPA ↔ USD Normalizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Pipeline Listing Health (Ghost &amp; Staleness Scan)
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Flags aged postings (30d–45d+), evergreen talent-pool wording, missing salary ranges,
            and stalled applications so you focus effort on live roles.
          </p>
          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5">
              <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">Fresh</div>
              <div className="font-display text-lg font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                {ghostSummary.fresh}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-2.5">
              <div className="text-[10px] font-medium text-amber-700 dark:text-amber-300">Stale</div>
              <div className="font-display text-lg font-bold tabular-nums text-amber-800 dark:text-amber-200">
                {ghostSummary.stale}
              </div>
            </div>
            <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-2.5">
              <div className="text-[10px] font-medium text-rose-700 dark:text-rose-300">Ghost Risk</div>
              <div className="font-display text-lg font-bold tabular-nums text-rose-800 dark:text-rose-200">
                {ghostSummary.ghost}
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5 accent-text" />
              Instant Salary Normalizer (INR LPA ↔ USD Annual)
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              FX rate: ₹
              <input
                type="number"
                min={40}
                max={160}
                step={0.5}
                value={fxRate}
                onChange={(e) => handleFxChange(e.target.value)}
                aria-label="USD to INR exchange rate"
                className="w-16 px-2 py-0.5 text-[11px] tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              / $1
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                India CTC (₹ LPA)
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={calcLpa}
                onChange={(e) => handleLpaChange(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                Gross monthly: ₹{Math.round(((Number(calcLpa) || 0) * 100_000) / 12).toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Global Equivalent ($ USD / year)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={calcUsd}
                onChange={(e) => handleUsdChange(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                Gross monthly: ${Math.round((Number(calcUsd) || 0) / 12).toLocaleString('en-US')}
              </p>
            </div>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Reference FX conversion only — excludes taxes, ESOP liquidity discounts, and employer PF/401(k).
          </p>
        </section>
      </div>

      {/* Offer Comparator Builder */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 accent-text" />
              Side-by-Side Offer Comparator (COL-Adjusted)
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Ranks offers using purchasing-power adjusted comp (55%), growth (20%), WLB (15%), and brand (10%).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleAddBlankOffer('INR')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add INR Offer
            </button>
            <button
              type="button"
              onClick={() => handleAddBlankOffer('USD')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white accent-bg rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Add USD Offer
            </button>
          </div>
        </div>

        {evaluated.length === 0 ? (
          <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No offers added yet. Add an INR or USD offer above, or click <strong>Add to Compare</strong> on any tracked job below.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                  <th className="py-2 pr-3 min-w-[170px]">Company &amp; Role</th>
                  <th className="py-2 px-2">Currency / Base</th>
                  <th className="py-2 px-2">Bonus / Equity / Sign-on</th>
                  <th className="py-2 px-2 min-w-[155px]">City / COL Index</th>
                  <th className="py-2 px-2">G / W / B (1–5)</th>
                  <th className="py-2 px-2 text-right">Year 1 Total</th>
                  <th className="py-2 px-2 text-right">COL-Adjusted</th>
                  <th className="py-2 px-2 text-right">Score</th>
                  <th className="py-2 pl-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {evaluated.map(({ offer, year1Lpa, year1Usd, colAdjustedLpa, colAdjustedUsd, compositeScore, rank }) => {
                  const isWinner = offer.id === winnerId && evaluated.length >= 2;
                  return (
                    <tr
                      key={offer.id}
                      className={
                        isWinner
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-900/40'
                      }
                    >
                      <td className="py-2.5 pr-3 align-top space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-500 tabular-nums">#{rank}</span>
                          {isWinner && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <Award className="w-3 h-3" /> Best Fit
                            </span>
                          )}
                        </div>
                        <input
                          value={offer.company}
                          onChange={(e) => updateOffer(offer.id, { company: e.target.value })}
                          aria-label="Offer company"
                          className="w-full px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          value={offer.role}
                          onChange={(e) => updateOffer(offer.id, { role: e.target.value })}
                          aria-label="Offer role"
                          className="w-full px-2 py-0.5 text-[10px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                        />
                      </td>
                      <td className="py-2.5 px-2 align-top space-y-1">
                        <select
                          value={offer.currency}
                          onChange={(e) =>
                            updateOffer(offer.id, { currency: e.target.value as 'INR' | 'USD' })
                          }
                          aria-label="Offer currency"
                          className="w-full px-1.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                        >
                          <option value="INR">INR (LPA)</option>
                          <option value="USD">USD ($/yr)</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          value={offer.baseAnnual}
                          onChange={(e) => updateOffer(offer.id, { baseAnnual: Number(e.target.value) || 0 })}
                          aria-label="Base compensation"
                          placeholder="Base"
                          className="w-24 px-2 py-1 text-[11px] tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-2 align-top space-y-1">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-slate-400 w-9">Bonus</span>
                          <input
                            type="number"
                            min={0}
                            value={offer.bonusAnnual}
                            onChange={(e) => updateOffer(offer.id, { bonusAnnual: Number(e.target.value) || 0 })}
                            className="w-20 px-1.5 py-0.5 text-[11px] tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-slate-400 w-9">Equity</span>
                          <input
                            type="number"
                            min={0}
                            value={offer.equityAnnual}
                            onChange={(e) => updateOffer(offer.id, { equityAnnual: Number(e.target.value) || 0 })}
                            className="w-20 px-1.5 py-0.5 text-[11px] tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-slate-400 w-9">Sign</span>
                          <input
                            type="number"
                            min={0}
                            value={offer.signOnYear1}
                            onChange={(e) => updateOffer(offer.id, { signOnYear1: Number(e.target.value) || 0 })}
                            className="w-20 px-1.5 py-0.5 text-[11px] tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-2 align-top space-y-1">
                        <select
                          value={offer.colIndex}
                          onChange={(e) => updateOffer(offer.id, { colIndex: Number(e.target.value) || 100 })}
                          aria-label="Cost of living preset"
                          className="w-full px-1.5 py-1 text-[10px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                        >
                          {COL_PRESETS.map((p) => (
                            <option key={p.label} value={p.colIndex}>
                              {p.label} ({p.colIndex})
                            </option>
                          ))}
                        </select>
                        <div className="text-[10px] text-slate-500">Index: {offer.colIndex} (BLR = 100)</div>
                      </td>
                      <td className="py-2.5 px-2 align-top">
                        <div className="flex items-center gap-1">
                          {(['growthScore', 'wlbScore', 'brandScore'] as const).map((field, idx) => (
                            <input
                              key={field}
                              type="number"
                              min={1}
                              max={5}
                              value={offer[field]}
                              title={['Growth (1–5)', 'Work-Life Balance (1–5)', 'Brand (1–5)'][idx]}
                              onChange={(e) =>
                                updateOffer(offer.id, {
                                  [field]: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                                })
                              }
                              className="w-10 px-1 py-1 text-center text-[11px] tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            />
                          ))}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">Growth · WLB · Brand</div>
                      </td>
                      <td className="py-2.5 px-2 align-top text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatInrLpa(year1Lpa)}
                        </div>
                        <div className="text-[10px] text-slate-500">{formatUsdAnnual(year1Usd)}</div>
                      </td>
                      <td className="py-2.5 px-2 align-top text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {formatInrLpa(colAdjustedLpa)}
                        </div>
                        <div className="text-[10px] text-slate-500">{formatUsdAnnual(colAdjustedUsd)}</div>
                      </td>
                      <td className="py-2.5 px-2 align-top text-right whitespace-nowrap tabular-nums">
                        <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                          {compositeScore}
                        </span>
                        <span className="text-[10px] text-slate-400">/100</span>
                      </td>
                      <td className="py-2.5 pl-2 align-top text-right">
                        <button
                          type="button"
                          onClick={() => removeOffer(offer.id)}
                          aria-label={`Remove ${offer.company}`}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Tracked Jobs with Parsed Salaries or Active Offer/Interview Stage */}
      {jobsWithSalary.length > 0 && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Tracked Jobs with Compensation or Active Offers
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {jobsWithSalary.map(({ job, norm, risk }) => (
              <div
                key={job.id}
                className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectJob(job.id)}
                    className="font-semibold text-slate-900 dark:text-slate-100 hover:underline truncate text-left"
                  >
                    {job.title} · <span className="font-normal text-slate-500">{job.company}</span>
                  </button>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                    {norm ? (
                      <span className="tabular-nums">
                        {norm.formattedInrLpa} <span className="text-slate-400">({norm.formattedUsd})</span>
                      </span>
                    ) : (
                      <span>Salary not listed</span>
                    )}
                    {risk && risk.level !== 'active' && (
                      <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${risk.toneClass}`}>
                        {risk.label}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleImportJobOffer(job)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  Add to Compare
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
