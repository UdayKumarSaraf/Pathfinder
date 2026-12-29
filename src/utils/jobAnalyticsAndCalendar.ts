import { JobSource, JobStage, TrackedJobItem } from '../types';
import {
  JOB_SOURCE_LABELS,
  ResumeMatchResult,
  sanitizeHttpUrl,
} from './jobTrackerEngine';

export interface FunnelStepMetric {
  id: string;
  label: string;
  count: number;
  conversionFromPrevPct: number;
  shareOfTotalPct: number;
}

export interface SourcePerformanceRow {
  source: JobSource;
  label: string;
  total: number;
  applied: number;
  responded: number;
  interviews: number;
  offers: number;
  avgMatchPct: number;
  responseRatePct: number;
}

export interface FollowUpQueueItem {
  job: TrackedJobItem;
  followUpDate: string;
  daysDelta: number; // negative = overdue, 0 = today, positive = upcoming
  isOverdue: boolean;
}

export interface StaleApplicationItem {
  job: TrackedJobItem;
  daysSinceActivity: number;
}

export interface JobFunnelAnalytics {
  total: number;
  funnelSteps: FunnelStepMetric[];
  sourceStats: SourcePerformanceRow[];
  fitBuckets: {
    strong: number;
    good: number;
    stretch: number;
  };
  weeklyMomentum: {
    addedLast7d: number;
    appliedLast7d: number;
    interviewsActive: number;
    offersActive: number;
  };
  dueFollowUps: FollowUpQueueItem[];
  staleApplications: StaleApplicationItem[];
  rejectedCount: number;
  archivedCount: number;
}

const APPLIED_PLUS_STAGES = new Set<JobStage>(['applied', 'viewed', 'interview', 'offer', 'rejected']);
const VIEWED_PLUS_STAGES = new Set<JobStage>(['viewed', 'interview', 'offer']);
const INTERVIEW_PLUS_STAGES = new Set<JobStage>(['interview', 'offer']);
const DAY_MS = 86_400_000;

function parseDateMs(raw?: string): number {
  if (!raw) return 0;
  const t = Date.parse(raw);
  return Number.isFinite(t) ? t : 0;
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysYmd(days: number, baseMs: number = Date.now()): string {
  return toYmd(new Date(baseMs + days * DAY_MS));
}

function pct(part: number, whole: number): number {
  if (!whole || whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

export function computeJobFunnelAnalytics(
  jobs: TrackedJobItem[],
  matchMap: Map<string, ResumeMatchResult>,
  nowMs: number = Date.now()
): JobFunnelAnalytics {
  const total = jobs.length;
  const todayStart = new Date(nowMs);
  todayStart.setHours(0, 0, 0, 0);
  const todayMs = todayStart.getTime();
  const weekAgoMs = nowMs - 7 * DAY_MS;

  const appliedCount = jobs.filter((j) => APPLIED_PLUS_STAGES.has(j.stage)).length;
  const viewedCount = jobs.filter((j) => VIEWED_PLUS_STAGES.has(j.stage)).length;
  const interviewCount = jobs.filter((j) => INTERVIEW_PLUS_STAGES.has(j.stage)).length;
  const offerCount = jobs.filter((j) => j.stage === 'offer').length;
  const rejectedCount = jobs.filter((j) => j.stage === 'rejected').length;
  const archivedCount = jobs.filter((j) => j.stage === 'archived').length;

  const funnelSteps: FunnelStepMetric[] = [
    {
      id: 'tracked',
      label: 'Tracked & Saved',
      count: total,
      conversionFromPrevPct: total > 0 ? 100 : 0,
      shareOfTotalPct: total > 0 ? 100 : 0,
    },
    {
      id: 'applied',
      label: 'Applied',
      count: appliedCount,
      conversionFromPrevPct: pct(appliedCount, total),
      shareOfTotalPct: pct(appliedCount, total),
    },
    {
      id: 'viewed',
      label: 'Viewed / Response',
      count: viewedCount,
      conversionFromPrevPct: pct(viewedCount, appliedCount),
      shareOfTotalPct: pct(viewedCount, total),
    },
    {
      id: 'interview',
      label: 'Interview',
      count: interviewCount,
      conversionFromPrevPct: pct(interviewCount, Math.max(viewedCount, appliedCount)),
      shareOfTotalPct: pct(interviewCount, total),
    },
    {
      id: 'offer',
      label: 'Offer',
      count: offerCount,
      conversionFromPrevPct: pct(offerCount, interviewCount),
      shareOfTotalPct: pct(offerCount, total),
    },
  ];

  const sources: JobSource[] = ['linkedin', 'naukri', 'email', 'manual'];
  const sourceStats: SourcePerformanceRow[] = sources
    .map((source) => {
      const bucket = jobs.filter((j) => j.source === source);
      const applied = bucket.filter((j) => APPLIED_PLUS_STAGES.has(j.stage)).length;
      const responded = bucket.filter((j) => VIEWED_PLUS_STAGES.has(j.stage)).length;
      const interviews = bucket.filter((j) => INTERVIEW_PLUS_STAGES.has(j.stage)).length;
      const offers = bucket.filter((j) => j.stage === 'offer').length;
      const matchSum = bucket.reduce((acc, j) => acc + (matchMap.get(j.id)?.matchPct ?? 0), 0);
      return {
        source,
        label: JOB_SOURCE_LABELS[source],
        total: bucket.length,
        applied,
        responded,
        interviews,
        offers,
        avgMatchPct: bucket.length > 0 ? Math.round(matchSum / bucket.length) : 0,
        responseRatePct: pct(responded, applied),
      };
    })
    .filter((row) => row.total > 0 || row.source === 'linkedin' || row.source === 'naukri');

  const fitBuckets = { strong: 0, good: 0, stretch: 0 };
  let addedLast7d = 0;
  let appliedLast7d = 0;
  const dueFollowUps: FollowUpQueueItem[] = [];
  const staleApplications: StaleApplicationItem[] = [];

  for (const job of jobs) {
    const tier = matchMap.get(job.id)?.tier;
    if (tier === 'strong') fitBuckets.strong += 1;
    else if (tier === 'good') fitBuckets.good += 1;
    else fitBuckets.stretch += 1;

    const createdMs = parseDateMs(job.createdAt || job.postedAt);
    if (createdMs >= weekAgoMs) addedLast7d += 1;

    if (APPLIED_PLUS_STAGES.has(job.stage)) {
      const appliedMs = parseDateMs(job.appliedAt || job.updatedAt || job.postedAt);
      if (appliedMs >= weekAgoMs) appliedLast7d += 1;
    }

    if (job.followUpDate && job.stage !== 'archived' && job.stage !== 'rejected') {
      const fMs = parseDateMs(`${job.followUpDate}T00:00:00`);
      if (fMs > 0) {
        const delta = Math.round((fMs - todayMs) / DAY_MS);
        if (delta <= 7) {
          dueFollowUps.push({
            job,
            followUpDate: job.followUpDate,
            daysDelta: delta,
            isOverdue: delta < 0,
          });
        }
      }
    }

    if (job.stage === 'applied' || job.stage === 'viewed') {
      const refMs = parseDateMs(job.appliedAt || job.updatedAt || job.postedAt || job.createdAt);
      if (refMs > 0) {
        const ageDays = Math.floor((nowMs - refMs) / DAY_MS);
        const hasUpcomingFollowUp = Boolean(
          job.followUpDate && parseDateMs(`${job.followUpDate}T00:00:00`) >= todayMs
        );
        if (ageDays >= 7 && !hasUpcomingFollowUp) {
          staleApplications.push({ job, daysSinceActivity: ageDays });
        }
      }
    }
  }

  dueFollowUps.sort((a, b) => a.daysDelta - b.daysDelta);
  staleApplications.sort((a, b) => b.daysSinceActivity - a.daysSinceActivity);

  return {
    total,
    funnelSteps,
    sourceStats,
    fitBuckets,
    weeklyMomentum: {
      addedLast7d,
      appliedLast7d,
      interviewsActive: jobs.filter((j) => j.stage === 'interview').length,
      offersActive: offerCount,
    },
    dueFollowUps,
    staleApplications,
    rejectedCount,
    archivedCount,
  };
}

function normalizeCompactDate(ymd?: string): string {
  const valid = ymd && /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : addDaysYmd(5);
  return valid.replace(/-/g, '');
}

function nextDayCompact(ymd?: string): string {
  const base = ymd && /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : addDaysYmd(5);
  const dt = new Date(`${base}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10).replace(/-/g, '');
}

function buildFollowUpSummaryText(job: TrackedJobItem, matchPct?: number): string {
  const safeUrl = sanitizeHttpUrl(job.url);
  return [
    `Follow up on application for ${job.title} at ${job.company}.`,
    `Source: ${JOB_SOURCE_LABELS[job.source]}`,
    matchPct !== undefined ? `Resume Match: ${matchPct}%` : '',
    job.recruiterName ? `Recruiter: ${job.recruiterName}` : '',
    safeUrl ? `Job Link: ${safeUrl}` : '',
    job.notes ? `Notes: ${job.notes}` : '',
    '',
    'Checklist: 1) Check portal status  2) Send concise follow-up note  3) Update stage in PathFinder Jobs Hub.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildGoogleCalendarFollowUpUrl(
  job: TrackedJobItem,
  matchPct?: number
): string {
  const start = normalizeCompactDate(job.followUpDate);
  const end = nextDayCompact(job.followUpDate);
  const title = `Follow Up: ${job.title} — ${job.company}`;
  const details = buildFollowUpSummaryText(job, matchPct);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(raw: string): string {
  return String(raw || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function buildFollowUpIcsContent(job: TrackedJobItem, matchPct?: number): string {
  const start = normalizeCompactDate(job.followUpDate);
  const end = nextDayCompact(job.followUpDate);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const safeId = job.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const summary = `Follow Up: ${job.title} - ${job.company}`;
  const description = buildFollowUpSummaryText(job, matchPct);
  const safeUrl = sanitizeHttpUrl(job.url);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PathFinder Studio//Job Follow-Up Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:pf-followup-${safeId}-${start}@pathfinder-studio`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    ...(safeUrl ? [`URL:${safeUrl}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:PT9H30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(summary)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function downloadFollowUpIcs(job: TrackedJobItem, matchPct?: number): string {
  const ics = buildFollowUpIcsContent(job, matchPct);
  const slug = `${job.company}-${job.title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52);
  const fileName = `follow-up-${slug || 'job'}.ics`;
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}
