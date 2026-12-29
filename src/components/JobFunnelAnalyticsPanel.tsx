import React from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckSquare,
  Download,
  ExternalLink,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { TrackedJobItem } from '../types';
import {
  JobFunnelAnalytics,
  addDaysYmd,
  buildGoogleCalendarFollowUpUrl,
  downloadFollowUpIcs,
} from '../utils/jobAnalyticsAndCalendar';
import { ResumeMatchResult } from '../utils/jobTrackerEngine';

interface JobFunnelAnalyticsPanelProps {
  analytics: JobFunnelAnalytics;
  matchMap: Map<string, ResumeMatchResult>;
  onSelectJob: (jobId: string) => void;
  onSetFollowUpDate: (jobId: string, ymd: string) => void;
  onAddGoogleTask: (job: TrackedJobItem) => void;
  taskBusyJobId: string | null;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
}

export function JobFunnelAnalyticsPanel({
  analytics,
  matchMap,
  onSelectJob,
  onSetFollowUpDate,
  onAddGoogleTask,
  taskBusyJobId,
  onShowToast,
}: JobFunnelAnalyticsPanelProps) {
  const fitTotal = Math.max(
    1,
    analytics.fitBuckets.strong + analytics.fitBuckets.good + analytics.fitBuckets.stretch
  );

  return (
    <div className="space-y-4">
      {/* Weekly Momentum Row */}
      <div className="auto-grid-sm gap-3">
        {[
          {
            label: 'Added (Last 7d)',
            value: analytics.weeklyMomentum.addedLast7d,
            sub: 'New jobs captured',
          },
          {
            label: 'Applied (Last 7d)',
            value: analytics.weeklyMomentum.appliedLast7d,
            sub: 'Active weekly momentum',
          },
          {
            label: 'Due Follow-Ups',
            value: analytics.dueFollowUps.length,
            sub: 'Overdue or next 7 days',
          },
          {
            label: 'Needs Nudge (7d+)',
            value: analytics.staleApplications.length,
            sub: 'No follow-up scheduled',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {card.label}
            </div>
            <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {card.value}
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Funnel + Fit Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 accent-text" />
              Stage Conversion Funnel
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
              {analytics.rejectedCount} rejected · {analytics.archivedCount} archived
            </span>
          </div>

          <div className="space-y-3">
            {analytics.funnelSteps.map((step, idx) => {
              const width = analytics.total > 0 ? Math.max(step.shareOfTotalPct, step.count > 0 ? 4 : 0) : 0;
              return (
                <div key={step.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {step.label}
                    </span>
                    <span className="font-mono-num text-slate-600 dark:text-slate-400">
                      <strong className="text-slate-900 dark:text-slate-100">{step.count}</strong>
                      {idx > 0 && ` · ${step.conversionFromPrevPct}% from prev`}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        idx === 0
                          ? 'bg-slate-500'
                          : idx === 1
                          ? 'bg-indigo-500'
                          : idx === 2
                          ? 'bg-sky-500'
                          : idx === 3
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Resume Fit Distribution */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Resume Fit Distribution
          </h3>
          <div className="space-y-3">
            {[
              {
                label: 'Strong Fit (≥75%)',
                count: analytics.fitBuckets.strong,
                bar: 'bg-emerald-500',
                text: 'text-emerald-700 dark:text-emerald-400',
              },
              {
                label: 'Good Fit (50–74%)',
                count: analytics.fitBuckets.good,
                bar: 'bg-amber-500',
                text: 'text-amber-700 dark:text-amber-400',
              },
              {
                label: 'Stretch (<50%)',
                count: analytics.fitBuckets.stretch,
                bar: 'bg-rose-500',
                text: 'text-rose-700 dark:text-rose-400',
              },
            ].map((row) => {
              const share = Math.round((row.count / fitTotal) * 100);
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-medium ${row.text}`}>{row.label}</span>
                    <span className="font-mono-num text-slate-600 dark:text-slate-400">
                      {row.count} ({analytics.total > 0 ? share : 0}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.bar}`}
                      style={{ width: `${analytics.total > 0 ? share : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Tip: Aim to focus outreach on Strong &amp; Good fit roles first, or use <strong>Tailor Resume</strong> on stretch roles to close missing keywords.
          </p>
        </div>
      </div>

      {/* Source Comparison Table */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          Source Performance Comparison (LinkedIn vs. Naukri vs. Direct)
        </h3>
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left text-xs border-collapse min-w-[560px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-2 px-3">Source</th>
                <th className="py-2 px-3 text-right">Tracked</th>
                <th className="py-2 px-3 text-right">Applied</th>
                <th className="py-2 px-3 text-right">Responses</th>
                <th className="py-2 px-3 text-right">Interviews</th>
                <th className="py-2 px-3 text-right">Offers</th>
                <th className="py-2 px-3 text-right">Avg Fit</th>
                <th className="py-2 px-3 text-right">Response Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
              {analytics.sourceStats.map((row) => (
                <tr key={row.source} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                  <td className="py-2 px-3 font-sans font-semibold text-slate-900 dark:text-slate-100">
                    {row.label}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                    {row.total}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                    {row.applied}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                    {row.responded}
                  </td>
                  <td className="py-2 px-3 text-right text-amber-600 dark:text-amber-400 font-semibold">
                    {row.interviews}
                  </td>
                  <td className="py-2 px-3 text-right text-emerald-600 dark:text-emerald-400 font-semibold">
                    {row.offers}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                    {row.avgMatchPct}%
                  </td>
                  <td className="py-2 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                    {row.responseRatePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Follow-Up Queue & Stale Applications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Scheduled Follow-Ups */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <CalendarPlus className="w-4 h-4 text-indigo-500" />
            Upcoming &amp; Overdue Follow-Ups ({analytics.dueFollowUps.length})
          </h3>
          {analytics.dueFollowUps.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No follow-ups due in the next 7 days. Open any job to set a follow-up date and send it to Google Calendar or Google Tasks.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.dueFollowUps.slice(0, 8).map((item) => {
                const matchPct = matchMap.get(item.job.id)?.matchPct;
                const calUrl = buildGoogleCalendarFollowUpUrl(item.job, matchPct);
                return (
                  <div key={item.job.id} className="py-2.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectJob(item.job.id)}
                        className="text-left min-w-0"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate hover:underline">
                          {item.job.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.job.company} · Due {item.followUpDate}
                        </div>
                      </button>
                      <span
                        className={`text-[11px] font-mono-num font-semibold whitespace-nowrap ${
                          item.isOverdue
                            ? 'text-rose-600 dark:text-rose-400'
                            : item.daysDelta === 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {item.isOverdue
                          ? `${Math.abs(item.daysDelta)}d overdue`
                          : item.daysDelta === 0
                          ? 'Today'
                          : `In ${item.daysDelta}d`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={calUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                      >
                        Google Calendar
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const file = downloadFollowUpIcs(item.job, matchPct);
                          onShowToast?.(`Downloaded reminder: ${file}`, 'success');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3 h-3" />
                        .ics
                      </button>
                      <button
                        type="button"
                        disabled={taskBusyJobId === item.job.id}
                        onClick={() => onAddGoogleTask(item.job)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50"
                      >
                        {taskBusyJobId === item.job.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <CheckSquare className="w-3 h-3" />
                        )}
                        Google Tasks
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Stale Applications Needing Nudge */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Stale Applications — 7+ Days Without Follow-Up ({analytics.staleApplications.length})
          </h3>
          {analytics.staleApplications.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Great pace — no active applications have been sitting idle for 7+ days without a follow-up reminder.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {analytics.staleApplications.slice(0, 8).map((item) => (
                <div
                  key={item.job.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectJob(item.job.id)}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate hover:underline">
                      {item.job.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.job.company} · {item.daysSinceActivity}d since last activity
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetFollowUpDate(item.job.id, addDaysYmd(1))}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950/70 whitespace-nowrap"
                  >
                    Schedule Tomorrow
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
