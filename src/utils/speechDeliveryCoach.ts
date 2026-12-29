export interface FillerMatch {
  phrase: string;
  count: number;
}

export interface StarChecklist {
  situation: boolean;
  task: boolean;
  action: boolean;
  result: boolean;
  score: number; // 0..4
}

export interface SpeechDeliveryMetrics {
  wordCount: number;
  estimatedWpm: number;
  paceLabel: 'Too Slow' | 'Ideal Pace' | 'Slightly Fast' | 'Too Fast' | 'Need More Speech';
  fillerTotal: number;
  fillerRatePct: number;
  fillerBreakdown: FillerMatch[];
  hedgeCount: number;
  hedgePhrases: string[];
  hasMetricEvidence: boolean;
  star: StarChecklist;
  clarityScore: number; // 0..100
  coachingTips: string[];
}

const FILLER_PATTERNS: { phrase: string; regex: RegExp }[] = [
  { phrase: 'um', regex: /\bum+\b/gi },
  { phrase: 'uh', regex: /\buh+\b/gi },
  { phrase: 'er', regex: /\ber+\b/gi },
  { phrase: 'like', regex: /\blike\b/gi },
  { phrase: 'you know', regex: /\byou know\b/gi },
  { phrase: 'basically', regex: /\bbasically\b/gi },
  { phrase: 'actually', regex: /\bactually\b/gi },
  { phrase: 'literally', regex: /\bliterally\b/gi },
  { phrase: 'sort of', regex: /\bsort of\b/gi },
  { phrase: 'kind of', regex: /\bkind of\b/gi },
  { phrase: 'i mean', regex: /\bi mean\b/gi },
];

const HEDGE_PATTERNS: { phrase: string; regex: RegExp }[] = [
  { phrase: 'i guess', regex: /\bi guess\b/gi },
  { phrase: 'maybe', regex: /\bmaybe\b/gi },
  { phrase: 'just', regex: /\bjust\b/gi },
  { phrase: 'hopefully', regex: /\bhopefully\b/gi },
  { phrase: 'probably', regex: /\bprobably\b/gi },
  { phrase: 'try to', regex: /\btry to\b/gi },
  { phrase: 'a little bit', regex: /\ba little bit\b/gi },
];

const SITUATION_RE =
  /\b(when|while|during|at my previous|in my last|we faced|there was|context|background|incident|outage|project|quarter|sprint|team was)\b/i;
const TASK_RE =
  /\b(goal|objective|responsible|needed to|tasked|challenge|problem was|requirement|target|expected|my role was|assigned)\b/i;
const ACTION_RE =
  /\b(i built|i led|i designed|i implemented|i analyzed|i negotiated|i coordinated|i automated|i refactored|i escalated|i ran|i created|i fixed|i investigated|i aligned|i proposed|i reduced|i migrated|i set up|my approach)\b/i;
const RESULT_RE =
  /(\b(result|outcome|impact|achieved|reduced|increased|improved|saved|delivered|launched|resolved|cut|boosted|revenue|latency|uptime|sla|roi|kpi)\b|\d+\s*(%|x|ms|s|sec|min|hr|hrs|hours|days|k|m|lpa|usd|\$))/i;
const METRIC_RE =
  /(\d+(\.\d+)?\s*(%|x|ms|sec|seconds|min|minutes|hr|hrs|hours|days|weeks|months|k|m|b|lpa|cr|crore|users|requests|tickets|bugs|pts|points)|[$₹€£]\s*\d+)/i;

function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function analyzeSpeechDelivery(
  rawText: string,
  elapsedSeconds: number
): SpeechDeliveryMetrics {
  const text = String(rawText || '').trim();
  const wordCount = countWords(text);
  const safeSeconds = Math.max(1, elapsedSeconds);
  const estimatedWpm =
    wordCount >= 10 && elapsedSeconds >= 4
      ? Math.round((wordCount / safeSeconds) * 60)
      : 0;

  let paceLabel: SpeechDeliveryMetrics['paceLabel'] = 'Need More Speech';
  if (estimatedWpm > 0) {
    if (estimatedWpm < 105) paceLabel = 'Too Slow';
    else if (estimatedWpm <= 165) paceLabel = 'Ideal Pace';
    else if (estimatedWpm <= 190) paceLabel = 'Slightly Fast';
    else paceLabel = 'Too Fast';
  }

  const fillerBreakdown: FillerMatch[] = [];
  let fillerTotal = 0;
  for (const entry of FILLER_PATTERNS) {
    const matches = text.match(entry.regex);
    if (matches && matches.length > 0) {
      fillerTotal += matches.length;
      fillerBreakdown.push({ phrase: entry.phrase, count: matches.length });
    }
  }
  fillerBreakdown.sort((a, b) => b.count - a.count);

  const fillerRatePct =
    wordCount > 0 ? Math.round((fillerTotal / wordCount) * 1000) / 10 : 0;

  const hedgePhrases: string[] = [];
  let hedgeCount = 0;
  for (const entry of HEDGE_PATTERNS) {
    const matches = text.match(entry.regex);
    if (matches && matches.length > 0) {
      hedgeCount += matches.length;
      hedgePhrases.push(`${entry.phrase} (${matches.length})`);
    }
  }

  const hasMetricEvidence = METRIC_RE.test(text);
  const situation = SITUATION_RE.test(text);
  const task = TASK_RE.test(text);
  const action = ACTION_RE.test(text);
  const result = RESULT_RE.test(text);
  const starScore =
    Number(situation) + Number(task) + Number(action) + Number(result);

  // Composite clarity score (0..100)
  let clarityScore = 50;
  if (wordCount >= 35 && wordCount <= 260) clarityScore += 18;
  else if (wordCount >= 18) clarityScore += 8;
  else if (wordCount < 10) clarityScore -= 15;

  if (estimatedWpm >= 105 && estimatedWpm <= 165) clarityScore += 12;
  else if (estimatedWpm > 190 || (estimatedWpm > 0 && estimatedWpm < 85)) clarityScore -= 8;

  clarityScore += starScore * 5;
  if (hasMetricEvidence) clarityScore += 8;
  clarityScore -= Math.min(28, fillerTotal * 4);
  clarityScore -= Math.min(12, Math.max(0, hedgeCount - 1) * 3);
  clarityScore = Math.max(0, Math.min(100, Math.round(clarityScore)));

  const coachingTips: string[] = [];
  if (wordCount > 0 && wordCount < 35) {
    coachingTips.push('Add one concrete example — aim for 60–160 words per answer.');
  } else if (wordCount > 260) {
    coachingTips.push('Trim filler background so your answer stays crisp under 90 seconds.');
  }
  if (fillerTotal >= 3) {
    const top = fillerBreakdown.slice(0, 2).map((f) => `"${f.phrase}"`).join(', ');
    coachingTips.push(`Pause silently for 1 second instead of saying ${top}.`);
  }
  if (!hasMetricEvidence && wordCount >= 15) {
    coachingTips.push('Include a quantified result (%, $, ms, hours saved, or users).');
  }
  if (starScore < 4 && wordCount >= 20) {
    const missing: string[] = [];
    if (!situation) missing.push('Situation');
    if (!task) missing.push('Task');
    if (!action) missing.push('Action ("I built/led...")');
    if (!result) missing.push('Result');
    if (missing.length > 0) {
      coachingTips.push(`Strengthen STAR structure — add: ${missing.slice(0, 2).join(' & ')}.`);
    }
  }
  if (estimatedWpm > 180) {
    coachingTips.push('Slow your pace slightly — breathe between key points.');
  } else if (estimatedWpm > 0 && estimatedWpm < 100) {
    coachingTips.push('Increase momentum slightly by leading with your headline takeaway.');
  }
  if (hedgeCount >= 3) {
    coachingTips.push('Replace hedging phrases ("maybe", "just", "I guess") with decisive ownership verbs.');
  }
  if (coachingTips.length === 0 && wordCount >= 25) {
    coachingTips.push('Strong executive delivery — crisp pace, minimal fillers, and clear impact.');
  }

  return {
    wordCount,
    estimatedWpm,
    paceLabel,
    fillerTotal,
    fillerRatePct,
    fillerBreakdown,
    hedgeCount,
    hedgePhrases,
    hasMetricEvidence,
    star: {
      situation,
      task,
      action,
      result,
      score: starScore,
    },
    clarityScore,
    coachingTips,
  };
}

export function summarizeSessionDelivery(
  items: { text: string; elapsedSec: number }[]
): SpeechDeliveryMetrics | null {
  if (items.length === 0) return null;
  const combinedText = items.map((i) => i.text).join(' ');
  const totalSec = items.reduce((acc, i) => acc + Math.max(1, i.elapsedSec), 0);
  return analyzeSpeechDelivery(combinedText, totalSec);
}
