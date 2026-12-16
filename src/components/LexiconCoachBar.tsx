import React, { useMemo, useState } from 'react';
import { Sparkles, AlertTriangle, CheckCircle2, Copy, Check, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { analyzeCareerTextWithLexicon } from '../data/careerLexiconData';

interface LexiconCoachBarProps {
  text: string;
  targetRole?: string;
  onInsertToken?: (token: string) => void;
  contextLabel?: string;
  compact?: boolean;
  defaultOpen?: boolean;
}

export function LexiconCoachBar({
  text,
  targetRole,
  onInsertToken,
  contextLabel = 'Draft Audit',
  compact = false,
  defaultOpen = false,
}: LexiconCoachBarProps) {
  const [expanded, setExpanded] = useState(defaultOpen);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const audit = useMemo(
    () => analyzeCareerTextWithLexicon(text, targetRole),
    [text, targetRole]
  );

  const handleTokenClick = async (token: string) => {
    if (onInsertToken) {
      onInsertToken(token);
      setCopiedToken(token);
      window.setTimeout(() => setCopiedToken((curr) => (curr === token ? null : curr)), 1200);
      return;
    }
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(token);
      window.setTimeout(() => setCopiedToken((curr) => (curr === token ? null : curr)), 1200);
    } catch {
      // clipboard unavailable
    }
  };

  const hasText = audit.wordCount > 0;
  const issueCount = audit.weakOpenersFound.length + audit.clichesFound.length;

  return (
    <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
            <Sparkles className="w-3.5 h-3.5 accent-text shrink-0" />
            <span>{contextLabel}</span>
          </span>
          {hasText ? (
            <>
              <span
                className={`font-mono-num font-semibold ${
                  audit.communicationScore >= 75
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : audit.communicationScore >= 50
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {audit.communicationScore}/100
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
              <span className="font-mono-num text-slate-600 dark:text-slate-400">
                {audit.strongVerbsFound.length} action verbs
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
              <span className="font-mono-num text-slate-600 dark:text-slate-400">
                {audit.metricRatioPct}% quantified
              </span>
              {issueCount > 0 && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium font-mono-num">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    {issueCount} weak/cliché
                  </span>
                </>
              )}
            </>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {audit.matchedRolePackTitle} verbs & keywords ready
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] font-medium accent-text hover:underline whitespace-nowrap shrink-0"
        >
          <span>{expanded ? 'Hide Coach' : 'Verbs & Keywords'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Compact actionable alert when weak phrase or cliche spotted while collapsed */}
      {!expanded && hasText && issueCount > 0 && (
        <div className="mt-1.5 text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
          {audit.weakOpenersFound[0] ? (
            <span>
              Swap passive <strong>“{audit.weakOpenersFound[0].weakPhrase.trim()}”</strong> with{' '}
              {audit.weakOpenersFound[0].strongAlternatives.slice(0, 3).join(', ')}.
            </span>
          ) : audit.clichesFound[0] ? (
            <span>
              Replace cliché <strong>“{audit.clichesFound[0].phrase}”</strong>:{' '}
              {audit.clichesFound[0].groundedReplacementHint}
            </span>
          ) : null}
        </div>
      )}

      {expanded && (
        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
          {/* Quick clickable Power Verbs */}
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Recommended Harvard OCS Action Verbs ({audit.matchedRolePackTitle}) — click to{' '}
              {onInsertToken ? 'insert' : 'copy'}:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {audit.recommendedPowerVerbs.slice(0, compact ? 6 : 8).map((verb) => (
                <button
                  key={verb}
                  type="button"
                  onClick={() => handleTokenClick(verb)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
                >
                  {copiedToken === verb ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : onInsertToken ? (
                    <Plus className="w-3 h-3 accent-text" />
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                  <span>{verb}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Missing high-signal keywords for target role */}
          {audit.missingRoleKeywords.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Missing Role Keywords (weaves into your stack if real) — click to{' '}
                {onInsertToken ? 'insert' : 'copy'}:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {audit.missingRoleKeywords.slice(0, compact ? 4 : 6).map((kw) => (
                  <button
                    key={kw.term}
                    type="button"
                    title={`${kw.institution}: ${kw.whyItMatters}`}
                    onClick={() => handleTokenClick(kw.term)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400 transition-colors"
                  >
                    {copiedToken === kw.term ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Plus className="w-3 h-3 text-slate-400" />
                    )}
                    <span>{kw.term}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Flagged Weak Openers & Clichés with concrete fixes */}
          {audit.weakOpenersFound.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                Passive Phrases to Upgrade ({audit.weakOpenersFound.length}):
              </div>
              <div className="space-y-1">
                {audit.weakOpenersFound.slice(0, 3).map((w) => (
                  <div key={w.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    <strong>“{w.weakPhrase.trim()}”</strong> →{' '}
                    {w.strongAlternatives.slice(0, 4).join(', ')}
                  </div>
                ))}
              </div>
            </div>
          )}

          {audit.clichesFound.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                Clichés Flagged ({audit.clichesFound.length}):
              </div>
              <div className="space-y-1">
                {audit.clichesFound.slice(0, 3).map((c) => (
                  <div key={c.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    <strong>“{c.phrase}”</strong> — {c.groundedReplacementHint}
                  </div>
                ))}
              </div>
            </div>
          )}

          {hasText && audit.weakOpenersFound.length === 0 && audit.clichesFound.length === 0 && (
            <div className="flex items-start gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{audit.topFixes[0]}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
