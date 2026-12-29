import React, { useState } from 'react';
import { Check, Lock, Sparkles, X, ShieldCheck, ArrowUpRight, Crown } from 'lucide-react';
import { usePlatformConfig } from '../context/PlatformConfigContext';
import { PlanTier } from '../types/platform';
import { ModalPortal } from './ModalPortal';

function formatLimit(n: number, suffix = ''): string {
  if (n < 0) return 'Unlimited';
  return `${n}${suffix}`;
}

export function PlansPricingModal({
  onOpenSupport,
}: {
  onOpenSupport?: (prefill?: string) => void;
}) {
  const { config, entitlement, pricingModalOpen, setPricingModalOpen } = usePlatformConfig();
  const [currency, setCurrency] = useState<'USD' | 'INR'>('INR');
  const [billing, setBilling] = useState<'monthly' | 'annual' | 'lifetime'>('monthly');

  if (!pricingModalOpen || !config) return null;

  const currentTier: PlanTier = entitlement?.tier || 'free';
  const featureList = Object.values(config.features);
  const freeFeatures = featureList.filter((f) =>
    typeof f.enabledFree === 'boolean' ? f.enabledFree : f.enabled && f.tier === 'free'
  );
  const paidFeatures = featureList.filter((f) =>
    typeof f.enabledPaid === 'boolean' ? f.enabledPaid : f.enabled
  );

  const tiers: PlanTier[] = ['free', 'pro', 'enterprise'];

  return (
    <ModalPortal onEscape={() => setPricingModalOpen(false)}>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2.5 sm:p-6 pt-safe pb-safe pl-safe pr-safe"
        role="dialog"
        aria-modal="true"
        aria-label="Free and Paid Plans"
        onClick={(e) => {
          if (e.target === e.currentTarget) setPricingModalOpen(false);
        }}
      >
        <div className="w-full max-w-5xl max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="shrink-0 sticky top-0 z-10 bg-white dark:bg-[#111827] px-4 sm:px-7 py-4 sm:py-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider accent-text">
              <Crown className="w-3.5 h-3.5" />
              <span>PathFinder Studio Plans</span>
              {config.launchMode === 'free-beta' && (
                <span className="ml-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  FREE LAUNCH BETA ACTIVE
                </span>
              )}
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Free vs. Paid Versions — Real-Time Feature Comparison
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {config.launchMode === 'free-beta'
                ? config.launchBannerText
                : 'Plans, feature access, and monthly quotas are controlled live by the Platform Admin Portal.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPricingModalOpen(false)}
            aria-label="Close plans modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content (Controls + Pricing Cards + Feature Summary) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {/* Currency & Billing Controls */}
        <div className="px-4 sm:px-7 py-3 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Your active account tier:{' '}
            <span className="font-semibold uppercase text-slate-900 dark:text-slate-100">
              {currentTier}
            </span>
            {entitlement?.isBetaAllAccess && (
              <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-medium">
                (All Pro features unlocked during Beta)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  currency === 'USD'
                    ? 'accent-bg text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                USD ($)
              </button>
              <button
                type="button"
                onClick={() => setCurrency('INR')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  currency === 'INR'
                    ? 'accent-bg text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                INR (₹)
              </button>
            </div>

            <div className="inline-flex p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  billing === 'monthly'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  billing === 'annual'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Annual (-{config.plans.pro.annualDiscountPct}%)
              </button>
              <button
                type="button"
                onClick={() => setBilling('lifetime')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  billing === 'lifetime'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Lifetime Pass
              </button>
            </div>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="p-4 sm:p-6 auto-grid gap-4">
          {tiers.map((tierKey) => {
            const plan = config.plans[tierKey];
            const isCurrent = currentTier === tierKey;
            const isHighlighted = tierKey === 'pro';
            const rawPrice = currency === 'USD' ? plan.priceUsdMonthly : plan.priceInrMonthly;
            const lifetimePrice =
              currency === 'USD' ? plan.priceUsdLifetime : plan.priceInrLifetime;
            const hasLifetime = billing === 'lifetime' && typeof lifetimePrice === 'number' && lifetimePrice > 0;
            const effectivePrice = hasLifetime
              ? lifetimePrice
              : billing === 'annual' && rawPrice > 0
                ? Math.round(rawPrice * (1 - plan.annualDiscountPct / 100))
                : rawPrice;
            const symbol = currency === 'USD' ? '$' : '₹';
            const formattedPrice =
              currency === 'INR'
                ? effectivePrice.toLocaleString('en-IN')
                : effectivePrice.toLocaleString('en-US');
            const billingLabel = hasLifetime
              ? 'one-time'
              : billing === 'lifetime' && tierKey === 'free'
                ? 'forever'
                : '/month';

            return (
              <div
                key={tierKey}
                className={`min-w-0 rounded-xl border p-5 flex flex-col justify-between ${
                  isHighlighted
                    ? 'border-indigo-500 dark:border-indigo-500/70 bg-indigo-50/30 dark:bg-indigo-950/20 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {plan.name}
                    </h3>
                    {isCurrent && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
                        Active
                      </span>
                    )}
                    {!isCurrent && isHighlighted && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded accent-bg text-white">
                        {hasLifetime ? 'Best Value' : 'Recommended'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 min-h-[34px]">
                    {plan.tagline}
                  </p>

                  <div className="mt-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex items-baseline gap-1">
                      <span className="font-display text-3xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                        {symbol}
                        {formattedPrice}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {billingLabel}
                      </span>
                    </div>
                    {hasLifetime && (
                      <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                        Optional Lifetime Pass · One-time payment, no recurring fees
                      </p>
                    )}
                    {!hasLifetime && billing === 'lifetime' && tierKey === 'enterprise' && (
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Cohorts billed monthly or per semester batch
                      </p>
                    )}
                    {!hasLifetime && billing === 'annual' && rawPrice > 0 && (
                      <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                        Billed annually ({plan.annualDiscountPct}% off {symbol}
                        {rawPrice}/mo)
                      </p>
                    )}
                    {isHighlighted && !hasLifetime && billing === 'monthly' && (
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Switch to <strong>Lifetime Pass</strong> for{' '}
                        {currency === 'INR'
                          ? `₹${(plan.priceInrLifetime || 3999).toLocaleString('en-IN')}`
                          : `$${plan.priceUsdLifetime || 49}`}{' '}
                        one-time
                      </p>
                    )}
                  </div>

                  {/* Quotas */}
                  <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>
                        <strong>{formatLimit(plan.maxWorkspaces)}</strong> workspaces
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>
                        <strong>{formatLimit(plan.dailyAiReframes, '/day')}</strong> AI Brain Dump reframes
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>
                        <strong>{formatLimit(plan.monthlyCustomRoadmaps, '/mo')}</strong> Custom AI Roadmaps
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>
                        <strong>{formatLimit(plan.monthlyMockInterviews, '/mo')}</strong> Real-Time Interviews
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>
                        <strong>{formatLimit(plan.monthlyAtsScans, '/mo')}</strong> Global ATS & Outreach kits
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>
                        <strong>{formatLimit(plan.maxPortfolioProjects)}</strong> Portfolio & Git projects
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      {plan.proModeEnabled ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className={!plan.proModeEnabled ? 'text-slate-400' : ''}>
                        Pro shortcuts, custom scoring & Cloud Sync
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
                  {tierKey === 'free' ? (
                    <button
                      type="button"
                      onClick={() => setPricingModalOpen(false)}
                      className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {plan.ctaLabel || 'Continue Free'}
                    </button>
                  ) : plan.upgradeUrl && plan.upgradeUrl.startsWith('http') ? (
                    <a
                      href={plan.upgradeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold ${
                        isHighlighted
                          ? 'accent-bg text-white'
                          : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      }`}
                    >
                      <span>{plan.ctaLabel || `Upgrade to ${plan.name}`}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPricingModalOpen(false);
                        onOpenSupport?.(
                          `I would like to request ${plan.name} (${symbol}${formattedPrice}${hasLifetime ? ' one-time Lifetime Pass' : '/mo'}) access for my account.`
                        );
                      }}
                      className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold ${
                        isHighlighted
                          ? 'accent-bg text-white'
                          : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {hasLifetime
                          ? `Get Lifetime Pass (${symbol}${formattedPrice})`
                          : plan.ctaLabel || `Request ${plan.name}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Feature Allocation Summary */}
        <div className="px-4 sm:px-6 pb-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 auto-grid gap-4 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-2 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Included in Free Tier ({freeFeatures.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {freeFeatures.map((f) => (
                  <span
                    key={f.key}
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    {f.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-2 flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                Included in Pro / Paid Tier ({paidFeatures.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {paidFeatures.map((f) => {
                  const isFree =
                    typeof f.enabledFree === 'boolean'
                      ? f.enabledFree
                      : f.enabled && f.tier === 'free';
                  return (
                    <span
                      key={f.key}
                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      {f.label}
                      {!isFree ? ' · Pro' : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        </div>
        {/* Sticky Footer */}
        <div className="shrink-0 sticky bottom-0 z-10 px-4 sm:px-7 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Active plan: <strong className="uppercase text-slate-900 dark:text-slate-100">{currentTier}</strong>
          </span>
          <button
            type="button"
            onClick={() => setPricingModalOpen(false)}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
