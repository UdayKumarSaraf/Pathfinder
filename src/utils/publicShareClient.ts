import { PortfolioSpec, TailoredResumeDraft } from '../types';

export type PublicShareKind = 'portfolio' | 'resume';

export interface PublicShareCaseStudyDto {
  title: string;
  role: string;
  impact: string;
  summary: string;
  stack: string[];
  liveUrl?: string;
  repoUrl?: string;
}

export interface PublicShareSectionDto {
  heading: string;
  bullets: string[];
}

export interface PublicSharePayload {
  slug: string;
  kind: PublicShareKind;
  title: string;
  subtitle: string;
  location: string;
  summary: string;
  skills: string[];
  contactEmail?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  caseStudies: PublicShareCaseStudyDto[];
  sections: PublicShareSectionDto[];
}

export interface PublicShareRecordDto extends PublicSharePayload {
  views: number;
  lastViewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedShareHandle {
  refKey: string;
  slug: string;
  manageToken: string;
  kind: PublicShareKind;
  title: string;
  views: number;
  lastViewedAt: string | null;
  updatedAt: string;
}

const HANDLES_STORAGE_KEY = 'pf_public_shares_v1';

export function slugifyShareBase(input: string, fallback: string = 'candidate-profile'): string {
  const cleaned = (input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 38);
  return cleaned.length >= 3 ? cleaned : fallback;
}

export function loadSavedShareHandles(): Record<string, SavedShareHandle> {
  try {
    const raw = localStorage.getItem(HANDLES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveShareHandle(handle: SavedShareHandle): void {
  try {
    const all = loadSavedShareHandles();
    all[handle.refKey] = handle;
    localStorage.setItem(HANDLES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export function removeShareHandle(refKey: string): void {
  try {
    const all = loadSavedShareHandles();
    delete all[refKey];
    localStorage.setItem(HANDLES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export function buildPortfolioSharePayload(
  portfolio: PortfolioSpec,
  slug: string,
  location: string = ''
): PublicSharePayload {
  return {
    slug,
    kind: 'portfolio',
    title: portfolio.displayName || 'Career Portfolio',
    subtitle: portfolio.heroHeadline || '',
    location,
    summary: portfolio.aboutBio || '',
    skills: (portfolio.coreSkills || []).slice(0, 30),
    contactEmail: portfolio.contactEmail || undefined,
    githubUrl: portfolio.githubUrl || undefined,
    linkedinUrl: portfolio.linkedinUrl || undefined,
    caseStudies: (portfolio.caseStudies || []).slice(0, 12).map((cs) => ({
      title: cs.title,
      role: cs.role || '',
      impact: cs.impactMetrics || '',
      summary: cs.problem || cs.solution || '',
      stack: (cs.stack || []).slice(0, 10),
      liveUrl: cs.liveDemoUrl || undefined,
      repoUrl: cs.repoUrl || undefined,
    })),
    sections: [],
  };
}

export function parseMarkdownIntoSections(markdown: string): PublicShareSectionDto[] {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const sections: PublicShareSectionDto[] = [];
  let current: PublicShareSectionDto | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,3}\s+/.test(line)) {
      const heading = line.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '').trim();
      if (heading) {
        current = { heading, bullets: [] };
        sections.push(current);
      }
      continue;
    }
    const clean = line.replace(/^[-*•]\s+/, '').replace(/\*\*/g, '').trim();
    if (!clean) continue;
    if (!current) {
      current = { heading: 'Profile', bullets: [] };
      sections.push(current);
    }
    current.bullets.push(clean);
  }
  return sections.slice(0, 12);
}

export function buildTailoredResumeSharePayload(
  draft: TailoredResumeDraft,
  slug: string,
  extra?: { location?: string; email?: string; githubUrl?: string; linkedinUrl?: string }
): PublicSharePayload {
  const s = draft.structured;
  const parsedSections: PublicShareSectionDto[] = [];
  if (s?.summary) {
    parsedSections.push({ heading: 'Summary', bullets: [s.summary] });
  }
  if (s?.experience?.length) {
    for (const exp of s.experience.slice(0, 6)) {
      const locPart = exp.location ? ` · ${exp.location}` : '';
      const durPart = exp.duration ? ` (${exp.duration})` : '';
      parsedSections.push({
        heading: `${exp.role} · ${exp.company}${locPart}${durPart}`,
        bullets: (exp.bullets || []).slice(0, 10),
      });
    }
  }
  if (s?.projectsAndCertifications?.length) {
    parsedSections.push({
      heading: 'Projects & Certifications',
      bullets: s.projectsAndCertifications.slice(0, 10),
    });
  }
  if (s?.education?.length) {
    parsedSections.push({
      heading: 'Education',
      bullets: s.education
        .slice(0, 6)
        .map((ed) => `${ed.degree} — ${ed.institution}${ed.year ? ` (${ed.year})` : ''}${ed.details ? `: ${ed.details}` : ''}`),
    });
  }
  const finalSections =
    parsedSections.length > 0 ? parsedSections : parseMarkdownIntoSections(draft.markdownContent);

  return {
    slug,
    kind: 'resume',
    title: s?.fullName || draft.title || 'Resume',
    subtitle: s?.headline || draft.targetRole || '',
    location: extra?.location || '',
    summary: s?.summary || '',
    skills: (s?.coreSkills || []).slice(0, 35),
    contactEmail: extra?.email || undefined,
    githubUrl: extra?.githubUrl || undefined,
    linkedinUrl: extra?.linkedinUrl || undefined,
    caseStudies: [],
    sections: finalSections.slice(0, 12),
  };
}

export async function publishPublicShare(
  payload: PublicSharePayload,
  manageToken?: string
): Promise<{
  slug: string;
  shareUrl: string;
  views: number;
  lastViewedAt: string | null;
  updatedAt: string;
  manageToken: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (manageToken) headers['x-share-manage-token'] = manageToken;
  const res = await fetch('/api/public-shares', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not publish share link.');
  }
  return data;
}

export async function fetchPublicShare(
  slug: string,
  previewOnly: boolean = false
): Promise<PublicShareRecordDto> {
  const qs = previewOnly ? '?preview=1' : '';
  const res = await fetch(`/api/public-shares/${encodeURIComponent(slug)}${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Shared page not found.');
  }
  return data;
}

export async function fetchPublicShareStats(slug: string): Promise<{
  slug: string;
  kind: PublicShareKind;
  title: string;
  views: number;
  lastViewedAt: string | null;
  updatedAt: string;
}> {
  const res = await fetch(`/api/public-shares/${encodeURIComponent(slug)}/stats`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not load view count.');
  }
  return data;
}

export async function deletePublicShare(slug: string, manageToken: string): Promise<void> {
  const res = await fetch(`/api/public-shares/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: { 'x-share-manage-token': manageToken },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not unpublish share link.');
  }
}

export function sanitizePublicHref(raw?: string): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}
