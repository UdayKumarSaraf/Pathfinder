import React from 'react';
import { Crown, Lock, MessageSquare, ShieldAlert, Sparkles } from 'lucide-react';
import { FeatureAccessResult, usePlatformConfig } from '../context/PlatformConfigContext';

export function FeatureGateBanner({
  access,
  onOpenSupport,
  onGoOverview,
}: {
  access: FeatureAccessResult;
  onOpenSupport: (prefill?: string) => void;
  onGoOverview: () => void;
}) {
  const { config, setPricingModalOpen } = usePlatformConfig();
  const featureName = access.feature?.label || 'This feature';
  const proPlan = config?.plans.pro;

  const isDisabled = access.reason === 'disabled';
  const isSuspended = access.reason === 'suspended';
  const isInviteOnly = access.reason === 'invite-only';

  return (
    <div className="max-w-2xl mx-auto py-12">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 text-center shadow-xs">
        <div className="w-12 h-12 mx-auto rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center mb-4">
          {isSuspended ? (
            <ShieldAlert className="w-6 h-6 text-rose-500" />
          ) : isDisabled ? (
            <Lock className="w-6 h-6 text-slate-500" />
          ) : (
            <Crown className="w-6 h-6 text-amber-500" />
          )}
        </div>

        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
          {isSuspended
            ? 'Workspace Access Paused'
            : isDisabled
              ? `${featureName} is Currently Paused`
              : isInviteOnly
                ? `${featureName} Requires Invite / Pro Access`
                : `Unlock ${featureName} with Pro`}
        </h2>

        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
          {isSuspended
            ? 'Your account access is currently suspended by the administrator. Reach out to support for assistance.'
            : isDisabled
              ? 'The platform administrator has temporarily disabled this module globally. It will reappear automatically in real time as soon as it is re-enabled.'
              : isInviteOnly
                ? 'PathFinder Studio is currently in Invite-Only mode. Request Pro activation from the Admin Support team to unlock this module.'
                : `${access.feature?.description || 'This advanced module is part of the Paid Pro plan.'} Upgrade to ${proPlan?.name || 'Pro'} ($${proPlan?.priceUsdMonthly ?? 12}/mo or ₹${proPlan?.priceInrMonthly ?? 499}/mo) to unlock instant access.`}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!isDisabled && !isSuspended && (
            <button
              type="button"
              onClick={() => setPricingModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-white accent-bg"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Compare Free vs. Pro Plans
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onOpenSupport(`Hi, I would like help unlocking access to "${featureName}".`)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Ask AI Support / Request Access
          </button>

          <button
            type="button"
            onClick={onGoOverview}
            className="px-4 py-2.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          >
            Back to Overview
          </button>
        </div>
      </div>
    </div>
  );
}
