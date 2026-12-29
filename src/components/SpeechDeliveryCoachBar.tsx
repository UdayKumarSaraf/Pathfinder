import React, { useMemo } from 'react';
import { CheckCircle2, Circle, Gauge, Mic, Sparkles } from 'lucide-react';
import { SpeechDeliveryMetrics, analyzeSpeechDelivery } from '../utils/speechDeliveryCoach';

interface SpeechDeliveryCoachBarProps {
  text: string;
  elapsedSeconds: number;
  isListening?: boolean;
  compact?: boolean;
}

export function SpeechDeliveryCoachBar({
  text,
  elapsedSeconds,
  isListening = false,
  compact = true,
}: SpeechDeliveryCoachBarProps) {
  const metrics = useMemo(
    () => analyzeSpeechDelivery(text, elapsedSeconds),
    [text, elapsedSeconds]
  );

  if (metrics.wordCount === 0 && !isListening) return null;

  const paceTone =
    metrics.paceLabel === 'Ideal Pace'
      ? 'text-emerald-700 dark:text-emerald-400'
      : metrics.paceLabel === 'Slightly Fast' || metrics.paceLabel === 'Too Slow'
      ? 'text-amber-700 dark:text-amber-400'
      : metrics.paceLabel === 'Too Fast'
      ? 'text-rose-700 dark:text-rose-400'
      : 'text-slate-500 dark:text-slate-400';

  const clarityTone =
    metrics.clarityScore >= 75
      ? 'text-emerald-700 dark:text-emerald-400'
      : metrics.clarityScore >= 55
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-rose-700 dark:text-rose-400';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-3.5 py-2.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
          {isListening ? (
            <Mic className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
          ) : (
            <Gauge className="w-3.5 h-3.5 accent-text" />
          )}
          <span>Speech Delivery Coach</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11px]">
          <span className="text-slate-600 dark:text-slate-400">
            <strong className="text-slate-900 dark:text-slate-100">{metrics.wordCount}</strong> w
          </span>
          <span className={paceTone}>
            {metrics.estimatedWpm > 0 ? `${metrics.estimatedWpm} WPM · ${metrics.paceLabel}` : 'Pace pending'}
          </span>
          <span
            className={
              metrics.fillerTotal >= 3
                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }
          >
            {metrics.fillerTotal} filler{metrics.fillerTotal === 1 ? '' : 's'}
          </span>
          <span className={`font-bold ${clarityTone}`}>
            Clarity {metrics.clarityScore}/100
          </span>
        </div>
      </div>

      {/* STAR Checklist */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        {(
          [
            ['Situation', metrics.star.situation],
            ['Task', metrics.star.task],
            ['Action', metrics.star.action],
            ['Result', metrics.star.result],
            ['Metrics', metrics.hasMetricEvidence],
          ] as [string, boolean][]
        ).map(([label, ok]) => (
          <span
            key={label}
            className={`inline-flex items-center gap-1 ${
              ok
                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {ok ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            ) : (
              <Circle className="w-3 h-3 shrink-0" />
            )}
            {label}
          </span>
        ))}
      </div>

      {!compact && metrics.fillerBreakdown.length > 0 && (
        <div className="text-[11px] text-slate-600 dark:text-slate-400">
          <strong>Top fillers:</strong>{' '}
          {metrics.fillerBreakdown
            .slice(0, 5)
            .map((f) => `"${f.phrase}" (${f.count})`)
            .join(' · ')}
        </div>
      )}

      {metrics.coachingTips.length > 0 && (
        <div className="flex items-start gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
          <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
          <span>{metrics.coachingTips[0]}</span>
        </div>
      )}
    </div>
  );
}

interface SpeechDeliverySummaryCardProps {
  metrics: SpeechDeliveryMetrics;
}

export function SpeechDeliverySummaryCard({ metrics }: SpeechDeliverySummaryCardProps) {
  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
          <Gauge className="w-4 h-4 accent-text" />
          Speech &amp; Delivery Coach Summary
        </h3>
        <span className="font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-400">
          Clarity Score: {metrics.clarityScore}/100
        </span>
      </div>

      <div className="auto-grid-sm gap-2.5">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Speaking Pace</div>
          <div className="font-mono-num text-sm font-bold mt-0.5 text-slate-900 dark:text-slate-100">
            {metrics.estimatedWpm > 0 ? `${metrics.estimatedWpm} WPM` : 'N/A'}
          </div>
          <div className="text-[11px] text-slate-500">{metrics.paceLabel}</div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Filler Words</div>
          <div className="font-mono-num text-sm font-bold mt-0.5 text-slate-900 dark:text-slate-100">
            {metrics.fillerTotal} ({metrics.fillerRatePct}%)
          </div>
          <div className="text-[11px] text-slate-500">
            {metrics.fillerBreakdown.length > 0
              ? metrics.fillerBreakdown.slice(0, 2).map((f) => `"${f.phrase}"`).join(', ')
              : 'Clean delivery'}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">STAR Structure</div>
          <div className="font-mono-num text-sm font-bold mt-0.5 text-slate-900 dark:text-slate-100">
            {metrics.star.score} / 4 Pillars
          </div>
          <div className="text-[11px] text-slate-500">
            {metrics.hasMetricEvidence ? 'Metrics included' : 'Add hard numbers'}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Total Words Spoken</div>
          <div className="font-mono-num text-sm font-bold mt-0.5 text-slate-900 dark:text-slate-100">
            {metrics.wordCount}
          </div>
          <div className="text-[11px] text-slate-500">
            {metrics.hedgeCount} hedging phrase{metrics.hedgeCount === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {metrics.coachingTips.length > 0 && (
        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
          {metrics.coachingTips.map((tip) => (
            <li key={tip} className="flex items-start gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
