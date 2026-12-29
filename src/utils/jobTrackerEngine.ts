import {
  JobSource,
  JobStage,
  JobWorkMode,
  TrackedJobItem,
  WorkspaceProfile,
} from '../types';
import { uid } from './workspaceHelpers';

export type TimeBucketId = 'all' | '24h' | '3d' | '7d' | '30d' | 'older';
export type ResumeMatchTier = 'all' | 'strong' | 'good' | 'stretch';

export interface ResumeMatchResult {
  matchPct: number;
  tier: Exclude<ResumeMatchTier, 'all'>;
  tierLabel: string;
  matchedSkills: string[];
  missingSkills: string[];
}

export const JOB_STAGE_META: Record<
  JobStage,
  { label: string; shortLabel: string; order: number; toneClass: string }
> = {
  alert: {
    label: 'Job Alert',
    shortLabel: 'Alert',
    order: 0,
    toneClass: 'text-slate-600 dark:text-slate-300',
  },
  saved: {
    label: 'Saved',
    shortLabel: 'Saved',
    order: 1,
    toneClass: 'text-sky-700 dark:text-sky-400',
  },
  applied: {
    label: 'Applied',
    shortLabel: 'Applied',
    order: 2,
    toneClass: 'text-indigo-700 dark:text-indigo-400',
  },
  viewed: {
    label: 'Viewed / Recruiter',
    shortLabel: 'Recruiter',
    order: 3,
    toneClass: 'text-amber-700 dark:text-amber-400',
  },
  interview: {
    label: 'Interview',
    shortLabel: 'Interview',
    order: 4,
    toneClass: 'text-purple-700 dark:text-purple-400',
  },
  offer: {
    label: 'Offer',
    shortLabel: 'Offer',
    order: 5,
    toneClass: 'text-emerald-700 dark:text-emerald-400',
  },
  rejected: {
    label: 'Rejected',
    shortLabel: 'Rejected',
    order: 6,
    toneClass: 'text-rose-700 dark:text-rose-400',
  },
  archived: {
    label: 'Archived',
    shortLabel: 'Archived',
    order: 7,
    toneClass: 'text-slate-500 dark:text-slate-500',
  },
};

export const JOB_SOURCE_LABELS: Record<JobSource, string> = {
  linkedin: 'LinkedIn',
  naukri: 'Naukri',
  email: 'Email',
  manual: 'Manual',
  other: 'Other',
};

export const TIME_BUCKET_META: { id: TimeBucketId; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: '24h', label: 'Last 24h' },
  { id: '3d', label: 'Last 3d' },
  { id: '7d', label: 'This Week' },
  { id: '30d', label: 'This Month' },
  { id: 'older', label: 'Older (30d+)' },
];

export const STAGE_ORDER: JobStage[] = [
  'alert',
  'saved',
  'applied',
  'viewed',
  'interview',
  'offer',
  'rejected',
  'archived',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'will', 'have', 'are', 'not',
  'you', 'our', 'all', 'can', 'has', 'but', 'job', 'role', 'team', 'work', 'working', 'using',
  'experience', 'years', 'strong', 'skills', 'knowledge', 'good', 'able', 'plus', 'preferred',
  'required', 'senior', 'junior', 'lead', 'engineer', 'developer', 'manager', 'analyst',
  'specialist', 'associate', 'remote', 'hybrid', 'onsite', 'india', 'united', 'states',
]);

export function sanitizeHttpUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function getResumeTextAndSkills(
  profile: WorkspaceProfile,
  selectedResumeId?: string
): { label: string; text: string; skills: string[] } {
  const hub = profile.careerProfileHub;
  const docs = (hub?.documents || []).filter((d) => d.kind === 'resume');
  const chosenDoc = selectedResumeId
    ? docs.find((d) => d.id === selectedResumeId)
    : docs.find((d) => d.isPrimary) || docs[0];

  const profileSkills = hub?.details?.skills || [];
  const expText = (hub?.details?.experiences || [])
    .map((e) => `${e.role} ${e.company} ${e.highlights}`)
    .join(' ');
  const combinedText = [
    chosenDoc?.content || profile.savedResumeText || '',
    hub?.details?.headline || '',
    hub?.details?.summary || '',
    profileSkills.join(' '),
    expText,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    label: chosenDoc
      ? `${chosenDoc.title}${chosenDoc.isPrimary ? ' (Primary)' : ''}`
      : profile.savedResumeText
        ? 'Saved Resume Text'
        : 'Career Profile',
    text: combinedText,
    skills: profileSkills,
  };
}

function tokenize(input: string): string[] {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#./-]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[./-]+|[./-]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function hasTerm(haystackLower: string, term: string): boolean {
  const clean = term.toLowerCase().trim();
  if (!clean) return false;
  if (clean.length <= 3) {
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(haystackLower);
  }
  return haystackLower.includes(clean);
}

export function computeResumeJobMatch(
  job: Pick<TrackedJobItem, 'title' | 'requiredSkills' | 'descriptionSnippet' | 'roleBucket'>,
  resumeText: string,
  resumeSkills: string[]
): ResumeMatchResult {
  const resumeLower = resumeText.toLowerCase();
  if (!resumeLower.trim() && resumeSkills.length === 0) {
    return {
      matchPct: 0,
      tier: 'stretch',
      tierLabel: 'Add Resume',
      matchedSkills: [],
      missingSkills: job.requiredSkills.slice(0, 6),
    };
  }

  const normalizedResumeSkills = new Set(resumeSkills.map((s) => s.toLowerCase().trim()));
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  const uniqueJobSkills: string[] = [];
  const seenSkill = new Set<string>();
  for (const sk of job.requiredSkills || []) {
    const clean = sk.trim();
    const key = clean.toLowerCase();
    if (clean && !seenSkill.has(key)) {
      seenSkill.add(key);
      uniqueJobSkills.push(clean);
    }
  }

  for (const skill of uniqueJobSkills) {
    const low = skill.toLowerCase();
    if (normalizedResumeSkills.has(low) || hasTerm(resumeLower, low)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  let skillScore = 0;
  if (uniqueJobSkills.length > 0) {
    skillScore = (matchedSkills.length / uniqueJobSkills.length) * 100;
  }

  // Title & description token overlap
  const titleTokens = Array.from(new Set(tokenize(job.title)));
  const titleHits = titleTokens.filter((t) => hasTerm(resumeLower, t)).length;
  const titleScore = titleTokens.length > 0 ? (titleHits / titleTokens.length) * 100 : 50;

  const descTokens = Array.from(new Set(tokenize(job.descriptionSnippet || ''))).slice(0, 40);
  const descHits = descTokens.filter((t) => hasTerm(resumeLower, t)).length;
  const descScore = descTokens.length > 0 ? (descHits / descTokens.length) * 100 : titleScore;

  const rawPct =
    uniqueJobSkills.length > 0
      ? skillScore * 0.65 + titleScore * 0.2 + descScore * 0.15
      : titleScore * 0.55 + descScore * 0.45;

  const matchPct = Math.max(0, Math.min(100, Math.round(rawPct)));
  const tier: Exclude<ResumeMatchTier, 'all'> =
    matchPct >= 75 ? 'strong' : matchPct >= 50 ? 'good' : 'stretch';
  const tierLabel =
    tier === 'strong' ? 'Strong Match' : tier === 'good' ? 'Good Match' : 'Stretch / Gap';

  return {
    matchPct,
    tier,
    tierLabel,
    matchedSkills,
    missingSkills,
  };
}

export function classifyTimeBucket(isoDate?: string): Exclude<TimeBucketId, 'all'> {
  if (!isoDate) return 'older';
  const parsed = Date.parse(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(parsed)) return 'older';
  const diffDays = (Date.now() - parsed) / (1000 * 60 * 60 * 24);
  if (diffDays <= 1.2) return '24h';
  if (diffDays <= 3.2) return '3d';
  if (diffDays <= 7.2) return '7d';
  if (diffDays <= 30.5) return '30d';
  return 'older';
}

export function formatRelativeJobDate(isoDate?: string): string {
  if (!isoDate) return 'Unknown date';
  const parsed = Date.parse(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(parsed)) return isoDate;
  const diffDays = Math.floor((Date.now() - parsed) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return isoDate.slice(0, 10);
}

export function assignTargetRoleBucket(
  job: Pick<TrackedJobItem, 'title' | 'descriptionSnippet' | 'requiredSkills' | 'roleBucket'>,
  targetRoles: string[]
): string {
  if (job.roleBucket && targetRoles.some((r) => r.toLowerCase() === job.roleBucket!.toLowerCase())) {
    return targetRoles.find((r) => r.toLowerCase() === job.roleBucket!.toLowerCase())!;
  }
  if (targetRoles.length === 0) return 'General';

  const haystack = `${job.title} ${(job.requiredSkills || []).join(' ')} ${job.descriptionSnippet || ''}`.toLowerCase();
  const titleLow = job.title.toLowerCase();

  let bestRole = '';
  let bestScore = 0;

  for (const role of targetRoles) {
    const cleanRole = role.trim();
    if (!cleanRole) continue;
    const roleLow = cleanRole.toLowerCase();
    let score = 0;
    if (titleLow.includes(roleLow)) score += 10;
    const tokens = tokenize(cleanRole);
    for (const tok of tokens) {
      if (hasTerm(titleLow, tok)) score += 4;
      else if (hasTerm(haystack, tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestRole = cleanRole;
    }
  }

  return bestScore >= 2 ? bestRole : 'Other Roles';
}

export function buildJobDedupeKey(job: Pick<TrackedJobItem, 'url' | 'source' | 'company' | 'title'>): string {
  const safe = sanitizeHttpUrl(job.url);
  if (safe) {
    try {
      const u = new URL(safe);
      return `url:${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
    } catch {
      // fall through
    }
  }
  const c = (job.company || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const t = (job.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  return `txt:${job.source}:${c}:${t}`;
}

export function deriveDefaultTargetRoles(profile: WorkspaceProfile): string[] {
  const raw = [
    profile.careerProfileHub?.details?.desiredRole,
    profile.targetRole,
    profile.careerProfileHub?.details?.currentRole,
  ]
    .map((s) => String(s || '').trim())
    .filter(Boolean);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const parts = r.split(/[/|]/).map((p) => p.trim()).filter((p) => p.length >= 2);
    for (const p of parts) {
      const k = p.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(p);
      }
    }
  }
  return unique.slice(0, 6);
}

export type GmailSyncPlatform = 'all' | 'both' | 'linkedin' | 'naukri' | 'india-tech' | 'indeed';

export const GMAIL_SYNC_PLATFORM_META: Record<
  GmailSyncPlatform,
  { label: string; shortLabel: string; description: string }
> = {
  all: {
    label: 'All Boards (LinkedIn, Naukri, India Tech, Indeed)',
    shortLabel: 'all job board',
    description: 'LinkedIn, Naukri, Instahyre, Cutshort, Wellfound, Foundit, and Indeed',
  },
  both: {
    label: 'LinkedIn + Naukri Only',
    shortLabel: 'LinkedIn or Naukri',
    description: 'linkedin.com and naukri.com',
  },
  linkedin: {
    label: 'LinkedIn Only',
    shortLabel: 'LinkedIn',
    description: 'linkedin.com',
  },
  naukri: {
    label: 'Naukri Only',
    shortLabel: 'Naukri',
    description: 'naukri.com',
  },
  'india-tech': {
    label: 'India Tech (Instahyre, Cutshort, Wellfound, Foundit)',
    shortLabel: 'India tech board',
    description: 'instahyre.com, cutshort.io, wellfound.com, and foundit.in',
  },
  indeed: {
    label: 'Indeed Only',
    shortLabel: 'Indeed',
    description: 'indeed.com and indeedemail.com',
  },
};

export interface JobBoardLauncher {
  id: 'linkedin' | 'naukri' | 'instahyre' | 'cutshort' | 'wellfound' | 'foundit' | 'indeed';
  label: string;
  bestFor: string;
  url: string;
}

function slugifyBoardSegment(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const INDIA_LOCATION_RE =
  /\b(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|ncr|noida|gurgaon|gurugram|chennai|kolkata|ahmedabad|kochi|jaipur|indore|chandigarh|coimbatore|trivandrum|thiruvananthapuram)\b/i;

export function buildLinkedInJobSearchUrl(role: string, location?: string, timeRange?: '24h' | '7d' | '30d'): string {
  const params = new URLSearchParams();
  if (role.trim()) params.set('keywords', role.trim());
  if (location?.trim()) params.set('location', location.trim());
  if (timeRange === '24h') params.set('f_TPR', 'r86400');
  else if (timeRange === '7d') params.set('f_TPR', 'r604800');
  else if (timeRange === '30d') params.set('f_TPR', 'r2592000');
  params.set('sortBy', 'DD');
  return `https://www.linkedin.com/jobs/search/?${params.toString()}`;
}

export function buildNaukriJobSearchUrl(role: string, location?: string, freshnessDays?: 1 | 3 | 7 | 15 | 30): string {
  const roleSlug = slugifyBoardSegment(role || 'software-engineer');
  const locSlug = location?.trim() ? slugifyBoardSegment(location) : '';
  const path = locSlug ? `${roleSlug}-jobs-in-${locSlug}` : `${roleSlug}-jobs`;
  const params = new URLSearchParams();
  if (freshnessDays) params.set('jobAge', String(freshnessDays));
  const qs = params.toString();
  return `https://www.naukri.com/${path}${qs ? `?${qs}` : ''}`;
}

export function buildInstahyreJobSearchUrl(role: string, location?: string): string {
  const params = new URLSearchParams();
  const trimmedRole = role.trim();
  const trimmedLoc = location?.trim() || '';
  if (trimmedRole) params.set('search', trimmedRole);
  if (trimmedLoc) params.set('locations', trimmedLoc);
  const qs = params.toString();
  return `https://www.instahyre.com/search-jobs/${qs ? `?${qs}` : ''}`;
}

export function buildCutshortJobSearchUrl(role: string): string {
  const roleSlug = slugifyBoardSegment(role || '');
  return roleSlug ? `https://cutshort.io/jobs/${roleSlug}-jobs` : 'https://cutshort.io/jobs';
}

export function buildWellfoundJobSearchUrl(role: string): string {
  const roleSlug = slugifyBoardSegment(role || '');
  return roleSlug ? `https://wellfound.com/role/${roleSlug}` : 'https://wellfound.com/jobs';
}

export function buildFounditJobSearchUrl(role: string, location?: string): string {
  const params = new URLSearchParams();
  const trimmedRole = role.trim();
  const trimmedLoc = location?.trim() || '';
  if (trimmedRole) params.set('query', trimmedRole);
  if (trimmedLoc) params.set('locations', trimmedLoc);
  const qs = params.toString();
  return `https://www.foundit.in/srp/results${qs ? `?${qs}` : ''}`;
}

export function buildIndeedJobSearchUrl(role: string, location?: string): string {
  const trimmedRole = role.trim();
  const trimmedLoc = location?.trim() || '';
  const useIndiaHost = !trimmedLoc || INDIA_LOCATION_RE.test(trimmedLoc);
  const host = useIndiaHost ? 'https://in.indeed.com' : 'https://www.indeed.com';
  const params = new URLSearchParams();
  if (trimmedRole) params.set('q', trimmedRole);
  if (trimmedLoc) params.set('l', trimmedLoc);
  params.set('sort', 'date');
  return `${host}/jobs?${params.toString()}`;
}

export function buildAllJobBoardLaunchers(role: string, location?: string): JobBoardLauncher[] {
  return [
    {
      id: 'linkedin',
      label: 'LinkedIn',
      bestFor: 'Global & Referral',
      url: buildLinkedInJobSearchUrl(role, location, '7d'),
    },
    {
      id: 'naukri',
      label: 'Naukri',
      bestFor: 'India Enterprise',
      url: buildNaukriJobSearchUrl(role, location, 7),
    },
    {
      id: 'instahyre',
      label: 'Instahyre',
      bestFor: 'Curated Product',
      url: buildInstahyreJobSearchUrl(role, location),
    },
    {
      id: 'cutshort',
      label: 'Cutshort',
      bestFor: 'Tech Startups',
      url: buildCutshortJobSearchUrl(role),
    },
    {
      id: 'wellfound',
      label: 'Wellfound',
      bestFor: 'Seed–Series C',
      url: buildWellfoundJobSearchUrl(role),
    },
    {
      id: 'foundit',
      label: 'Foundit',
      bestFor: 'India & APAC',
      url: buildFounditJobSearchUrl(role, location),
    },
    {
      id: 'indeed',
      label: 'Indeed',
      bestFor: 'Broad Listings',
      url: buildIndeedJobSearchUrl(role, location),
    },
  ];
}

export function buildGmailSyncQuery(
  platform: GmailSyncPlatform,
  windowDays: 7 | 30 | 90
): string {
  const newerClause = `newer_than:${windowDays}d`;
  const linkedinClauses = [
    'from:linkedin.com',
    'from:jobalerts-noreply@linkedin.com',
    'from:jobs-noreply@linkedin.com',
  ];
  const naukriClauses = ['from:naukri.com', 'from:naukrialerts.com', 'from:infoedge.com'];
  const indiaTechClauses = [
    'from:instahyre.com',
    'from:cutshort.io',
    'from:wellfound.com',
    'from:angel.co',
    'from:foundit.in',
    'from:monsterindia.com',
  ];
  const indeedClauses = ['from:indeed.com', 'from:indeedemail.com'];

  if (platform === 'linkedin') {
    return `(${linkedinClauses.join(' OR ')}) ${newerClause}`;
  }
  if (platform === 'naukri') {
    return `(${naukriClauses.join(' OR ')}) ${newerClause}`;
  }
  if (platform === 'both') {
    return `(from:linkedin.com OR from:jobalerts-noreply@linkedin.com OR from:jobs-noreply@linkedin.com OR from:naukri.com OR from:naukrialerts.com) ${newerClause}`;
  }
  if (platform === 'india-tech') {
    return `(${indiaTechClauses.join(' OR ')}) ${newerClause}`;
  }
  if (platform === 'indeed') {
    return `(${indeedClauses.join(' OR ')}) ${newerClause}`;
  }
  return `(${[
    ...linkedinClauses,
    'from:naukri.com',
    'from:naukrialerts.com',
    ...indiaTechClauses,
    ...indeedClauses,
  ].join(' OR ')}) ${newerClause}`;
}

function escapeCsvCell(raw: string): string {
  const str = String(raw ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function exportJobsToCsv(
  jobs: TrackedJobItem[],
  matchMap: Map<string, ResumeMatchResult>,
  roleBucketMap: Map<string, string>
): string {
  const headers = [
    'Title',
    'Company',
    'Source',
    'Stage',
    'Target Role Bucket',
    'Resume Match %',
    'Location',
    'Work Mode',
    'Salary',
    'Posted Date',
    'Matched Skills',
    'Missing Skills',
    'URL',
    'Notes',
  ];
  const rows = jobs.map((j) => {
    const m = matchMap.get(j.id);
    return [
      j.title,
      j.company,
      JOB_SOURCE_LABELS[j.source] || j.source,
      JOB_STAGE_META[j.stage]?.label || j.stage,
      roleBucketMap.get(j.id) || j.roleBucket || '',
      String(m?.matchPct ?? 0),
      j.location,
      j.workMode,
      j.salary || '',
      j.postedAt,
      (m?.matchedSkills || []).join('; '),
      (m?.missingSkills || []).join('; '),
      sanitizeHttpUrl(j.url),
      j.notes || '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseJobsCsv(csvText: string): TrackedJobItem[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headerCells = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (aliases: string[]) =>
    headerCells.findIndex((h) => aliases.some((a) => h.includes(a)));

  const titleIdx = findCol(['title', 'role', 'position', 'job']);
  const companyIdx = findCol(['company', 'employer', 'org']);
  const sourceIdx = findCol(['source', 'platform', 'portal']);
  const stageIdx = findCol(['stage', 'status']);
  const locIdx = findCol(['location', 'city']);
  const urlIdx = findCol(['url', 'link']);
  const dateIdx = findCol(['date', 'posted', 'applied']);
  const skillsIdx = findCol(['skill', 'keyword']);
  const salaryIdx = findCol(['salary', 'ctc', 'compensation']);
  const notesIdx = findCol(['note', 'comment']);

  if (titleIdx === -1 && companyIdx === -1) return [];

  const now = new Date().toISOString();
  const parsed: TrackedJobItem[] = [];
  for (let i = 1; i < lines.length && parsed.length < 150; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const title = (titleIdx >= 0 ? cols[titleIdx] : '')?.trim();
    const company = (companyIdx >= 0 ? cols[companyIdx] : '')?.trim() || 'Unknown Company';
    if (!title) continue;

    const rawSrc = (sourceIdx >= 0 ? cols[sourceIdx] : '').toLowerCase();
    const source: JobSource = rawSrc.includes('linkedin')
      ? 'linkedin'
      : rawSrc.includes('naukri')
        ? 'naukri'
        : rawSrc.includes('email')
          ? 'email'
          : 'manual';

    const rawStage = (stageIdx >= 0 ? cols[stageIdx] : '').toLowerCase();
    const stage: JobStage = rawStage.includes('interview')
      ? 'interview'
      : rawStage.includes('offer')
        ? 'offer'
        : rawStage.includes('reject')
          ? 'rejected'
          : rawStage.includes('view') || rawStage.includes('shortlist')
            ? 'viewed'
            : rawStage.includes('appl')
              ? 'applied'
              : rawStage.includes('alert')
                ? 'alert'
                : 'saved';

    const rawDate = dateIdx >= 0 ? cols[dateIdx] : '';
    const postedAt = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 10)
      : now.slice(0, 10);

    const skills =
      skillsIdx >= 0 && cols[skillsIdx]
        ? cols[skillsIdx]
            .split(/[;|,]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 14)
        : [];

    const workMode: JobWorkMode = /remote/i.test(cols.join(' '))
      ? 'remote'
      : /hybrid/i.test(cols.join(' '))
        ? 'hybrid'
        : 'unknown';

    parsed.push({
      id: uid('job'),
      title: title.slice(0, 160),
      company: company.slice(0, 140),
      source,
      stage,
      location: (locIdx >= 0 ? cols[locIdx] : '').slice(0, 120),
      workMode,
      salary: (salaryIdx >= 0 ? cols[salaryIdx] : '').slice(0, 100),
      url: sanitizeHttpUrl(urlIdx >= 0 ? cols[urlIdx] : ''),
      postedAt,
      requiredSkills: skills,
      notes: (notesIdx >= 0 ? cols[notesIdx] : '').slice(0, 600),
      createdAt: now,
      updatedAt: now,
    });
  }
  return parsed;
}
