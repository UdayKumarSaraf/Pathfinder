import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  UserCircle2,
  FileText,
  Sparkles,
  Wand2,
  Upload,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  Copy,
  Download,
  Loader2,
  AlertCircle,
  Star,
  ShieldCheck,
  Briefcase,
  GraduationCap,
  CheckCircle2,
  BookOpen,
  Building2,
  ArrowRight,
  Layers,
  Save,
  RotateCcw,
  Globe,
  Compass,
  Award,
  Camera,
  Heart,
  Link2,
  MapPin,
  Clock,
  Quote,
  User,
} from 'lucide-react';
import {
  CareerDocumentItem,
  CareerDocumentKind,
  CareerEducationItem,
  CareerExperienceItem,
  CareerProfileDetails,
  CareerProfileHubState,
  CareerWorkMode,
  JobHandoffPayload,
  ProfileOptimizationReport,
  TailoredResumeDraft,
  WorkspaceProfile,
} from '../types';
import {
  buildTailoredResumeWithAI,
  extractDocumentTextWithAI,
  optimizeProfileResumeWithAI,
} from '../services/aiClient';
import { createEmptyCareerProfileHub } from '../store/storage';
import { downloadTextFile, uid } from '../utils/workspaceHelpers';
import {
  exportMarkdownDocumentAsDocx,
  exportMarkdownDocumentAsPdf,
  exportTailoredResumeAsDocx,
  exportTailoredResumeAsPdf,
} from '../utils/resumeDocumentExport';
import { PublicShareModal } from './PublicShareModal';
import {
  buildTailoredResumeSharePayload,
  slugifyShareBase,
} from '../utils/publicShareClient';
import {
  applyAllMindMapBranchesToProfile,
  applyAllMilestonesToProfile,
  applyAllTaskSuggestionsToProfile,
  applyResumeDataUpdateToWorkspace,
  applyTrackerRowSuggestionToProfile,
  buildResumeInterlinkBundle,
  ParsedResumeProfilePayload,
  resetWorkspaceDataOnResumeRemoval,
  updateInterlinkSettings,
} from '../utils/resumeInterlink';
import { CareerAtsPlaybookPanel } from './CareerAtsPlaybookPanel';
import { LinkedInAuditStudioPanel } from './LinkedInAuditStudioPanel';
import { FutureSkillsAdvisorPanel } from './FutureSkillsAdvisorPanel';
import { CareerLexiconHubPanel } from './CareerLexiconHubPanel';
import { LexiconCoachBar } from './LexiconCoachBar';
import { CountryResumeFormatPicker } from './CountryResumeFormatPicker';
import {
  buildCountryFormatSummaryForPrompt,
  CountryResumeFormat,
  CountryResumeProfile,
  getCountryResumeFormat,
  getCountryResumeProfile,
  PHOTO_NORM_LABELS,
} from '../data/countryResumeFormats';

interface CareerProfileStudioViewProps {
  profile: WorkspaceProfile;
  accountDisplayName?: string;
  accountEmail?: string;
  accountPhotoUrl?: string;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
  jobHandoff?: JobHandoffPayload | null;
  onConsumeJobHandoff?: () => void;
}

type StudioTab =
  | 'profile'
  | 'documents'
  | 'optimizer'
  | 'builder'
  | 'ats-playbook'
  | 'linkedin-audit'
  | 'future-skills'
  | 'lexicon';

const INSTITUTIONAL_FRAMEWORKS: {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'Harvard Office of Career Services (OCS)',
    label: 'Harvard Office of Career Services (OCS)',
    shortLabel: 'Harvard OCS',
    description: 'Action-verb bullet structure, quantified impact, single-column ATS scannability.',
  },
  {
    id: 'O*NET Occupational Taxonomy (U.S. Dept. of Labor)',
    label: 'O*NET Occupational Taxonomy',
    shortLabel: 'O*NET (DOL)',
    description: 'Verified occupational tasks, core competencies, and standardized role terminology.',
  },
  {
    id: 'World Economic Forum (WEF) Skills Taxonomy',
    label: 'World Economic Forum (WEF) Skills',
    shortLabel: 'WEF Skills',
    description: 'Global future-of-work analytical, AI fluency, systems thinking, and leadership skills.',
  },
  {
    id: 'IEEE / ACM / ISO Industry Standards',
    label: 'IEEE / ACM / ISO Standards',
    shortLabel: 'IEEE / ACM / ISO',
    description: 'Authoritative engineering, software architecture, reliability, and quality terminology.',
  },
  {
    id: 'SHRM / PMI Global Competency Frameworks',
    label: 'SHRM / PMI Competency Models',
    shortLabel: 'SHRM / PMI',
    description: 'Recruiter-recognized governance, stakeholder alignment, and program delivery keywords.',
  },
];

const MAX_SHORT_BIO_CHARS = 160;
const MAX_TRAIT_COUNT = 4;
const MAX_TRAIT_CHARS = 22;

const CURATED_CHARACTERIZATION_TRAITS = [
  'Systems Builder',
  'First-Principles',
  '0→1 Sprinter',
  'Player-Coach',
  'Calm Under Fire',
  'Craft Obsessed',
  'Data-Driven',
  'Customer-First',
  'Bridge Builder',
  'Relentless Finisher',
];

const SENIORITY_LEVELS = [
  '',
  'Entry / Junior',
  'Mid-Level',
  'Senior',
  'Staff / Principal',
  'Lead / Manager',
  'Director / Executive',
];

function getInitials(name?: string): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'PF';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function clipAtWordBoundary(text: string, maxLen: number): string {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (trimmed.length <= maxLen) return trimmed;
  const sliced = trimmed.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

async function compressProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WEBP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Please select an image smaller than 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode the selected image.'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processing is unavailable in this browser.');

    const srcMin = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - srcMin) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - srcMin) / 2));

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.84);
    if (webp.startsWith('data:image/webp') && webp.length < 75000) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintableResumeHtml(draft: TailoredResumeDraft): string {
  const s = draft.structured;
  const fmt = getCountryResumeFormat(draft.countryFormatId || draft.templateStyle);
  const country = draft.targetCountry ? getCountryResumeProfile(draft.targetCountry) : null;
  const isSerif = fmt.fontStyle === 'serif';
  const isCentered = fmt.headerAlign === 'center';
  const pageSizeCss = fmt.paperSize === 'A4' ? 'A4' : 'letter';
  const fontFamily = isSerif
    ? `'Georgia', 'Times New Roman', serif`
    : `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  const headingBorder = isSerif ? '1.5px solid #111827' : '1px solid #cbd5e1';
  const accentColor =
    fmt.baseTemplateStyle === 'technical-impact'
      ? '#1d4ed8'
      : fmt.baseTemplateStyle === 'modern-executive'
        ? '#0f172a'
        : '#111827';
  const showPhotoSlot = fmt.photoDefault === 'traditional' || fmt.photoDefault === 'required';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(s.fullName || draft.title)} — ${escapeHtml(country?.documentTerm || 'Resume')}</title>
<style>
  @page { size: ${pageSizeCss}; margin: 0.55in; }
  body {
    font-family: ${fontFamily};
    color: #111827;
    max-width: ${fmt.paperSize === 'A4' ? '794px' : '816px'};
    margin: 0 auto;
    padding: 32px 28px;
    line-height: 1.45;
    font-size: 13.5px;
    background: #ffffff;
  }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 18px;
    font-family: sans-serif;
  }
  .format-meta {
    font-size: 11px;
    color: #64748b;
  }
  .print-btn {
    background: #111827;
    color: #ffffff;
    border: none;
    padding: 8px 14px;
    border-radius: 6px;
    font-size: 12px;
    font-family: sans-serif;
    cursor: pointer;
  }
  @media print {
    .toolbar { display: none; }
    body { padding: 0; }
  }
  header {
    text-align: ${isCentered ? 'center' : 'left'};
    margin-bottom: 16px;
    display: ${showPhotoSlot ? 'flex' : 'block'};
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
  }
  .photo-slot {
    width: 82px;
    height: 102px;
    border: 1px dashed #94a3b8;
    border-radius: 4px;
    font-size: 9px;
    font-family: sans-serif;
    color: #64748b;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 4px;
    flex-shrink: 0;
  }
  h1 { margin: 0; font-size: 24px; letter-spacing: 0.02em; color: ${accentColor}; }
  .headline { margin: 4px 0 6px; font-size: 13.5px; color: #374151; font-weight: 600; }
  .contact { font-size: 12px; color: #4b5563; }
  section { margin-top: 16px; }
  h2 {
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    border-bottom: ${headingBorder};
    padding-bottom: 3px;
    margin: 0 0 8px;
    color: ${accentColor};
  }
  .exp-item, .edu-item { margin-bottom: 11px; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
  .role { font-weight: 700; color: #111827; }
  .meta { font-size: 12px; color: #4b5563; }
  ul { margin: 5px 0 0 18px; padding: 0; }
  li { margin-bottom: 4px; }
  .skills { line-height: 1.55; }
</style>
</head>
<body>
  <div class="toolbar">
    <span class="format-meta">${escapeHtml([country?.name || draft.targetCountry || 'Global', fmt.name, fmt.paperSize, country ? PHOTO_NORM_LABELS[country.photoNorm] : ''].filter(Boolean).join(' · '))}</span>
    <button class="print-btn" onclick="window.print()">Print / Save as PDF (${escapeHtml(fmt.paperSize)})</button>
  </div>
  <header>
    <div>
      <h1>${escapeHtml(s.fullName || 'Candidate Name')}</h1>
      ${s.headline ? `<div class="headline">${escapeHtml(s.headline)}</div>` : ''}
      ${s.contactLine ? `<div class="contact">${escapeHtml(s.contactLine)}</div>` : ''}
    </div>
    ${showPhotoSlot ? `<div class="photo-slot">Optional<br/>Photo<br/>(if required)</div>` : ''}
  </header>
  ${
    s.summary
      ? `<section><h2>${escapeHtml(fmt.summaryHeading)}</h2><p style="margin:0;">${escapeHtml(s.summary)}</p></section>`
      : ''
  }
  ${
    s.coreSkills.length > 0
      ? `<section><h2>${escapeHtml(fmt.skillsHeading)}</h2><div class="skills">${escapeHtml(s.coreSkills.join(' · '))}</div></section>`
      : ''
  }
  ${
    s.experience.length > 0
      ? `<section><h2>${escapeHtml(fmt.experienceHeading)}</h2>${s.experience
          .map(
            (exp) => `<div class="exp-item">
          <div class="row">
            <span class="role">${escapeHtml(exp.role)}${exp.company ? ` — ${escapeHtml(exp.company)}` : ''}</span>
            <span class="meta">${escapeHtml([exp.location, exp.duration].filter(Boolean).join(' · '))}</span>
          </div>
          ${
            exp.bullets.length > 0
              ? `<ul>${exp.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
              : ''
          }
        </div>`
          )
          .join('')}</section>`
      : ''
  }
  ${
    s.education.length > 0
      ? `<section><h2>${escapeHtml(fmt.educationHeading)}</h2>${s.education
          .map(
            (edu) => `<div class="edu-item">
          <div class="row">
            <span class="role">${escapeHtml(edu.degree)}${edu.institution ? ` — ${escapeHtml(edu.institution)}` : ''}</span>
            <span class="meta">${escapeHtml(edu.year)}</span>
          </div>
          ${edu.details ? `<div class="meta" style="margin-top:2px;">${escapeHtml(edu.details)}</div>` : ''}
        </div>`
          )
          .join('')}</section>`
      : ''
  }
  ${
    s.projectsAndCertifications.length > 0
      ? `<section><h2>${escapeHtml(fmt.projectsHeading)}</h2><ul>${s.projectsAndCertifications
          .map((item) => `<li>${escapeHtml(item)}</li>`)
          .join('')}</ul></section>`
      : ''
  }
</body>
</html>`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function computeProfileCompleteness(
  details: CareerProfileDetails,
  documents: CareerDocumentItem[]
): number {
  let score = 0;
  if (details.profilePhotoUrl?.trim()) score += 8;
  if (details.fullName.trim()) score += 8;
  if (details.email.trim() || details.phone.trim() || details.location.trim()) score += 8;
  if ((details.shortBio || '').trim().length >= 25) score += 10;
  if ((details.characterizationTraits || []).length > 0 || details.headline.trim()) score += 8;
  if (details.desiredRole.trim()) score += 8;
  if (details.summary.trim().length >= 20) score += 10;
  if (details.skills.length >= 3) score += 12;
  if (details.experiences.length > 0) score += 12;
  if (details.education.length > 0) score += 6;
  if (documents.some((d) => d.kind === 'resume')) score += 8;
  if (documents.some((d) => d.kind === 'cover-letter')) score += 2;
  return Math.min(100, score);
}

export function CareerProfileStudioView({
  profile,
  accountDisplayName,
  accountEmail,
  accountPhotoUrl,
  onUpdateProfile,
  onShowToast,
  jobHandoff,
  onConsumeJobHandoff,
}: CareerProfileStudioViewProps) {
  const hub: CareerProfileHubState = useMemo(() => {
    const hasHub = Boolean(profile.careerProfileHub);
    const base = profile.careerProfileHub || createEmptyCareerProfileHub();
    return {
      ...base,
      details: {
        ...base.details,
        profilePhotoUrl: base.details.profilePhotoUrl || (!hasHub ? accountPhotoUrl || '' : ''),
        fullName: hasHub ? base.details.fullName : accountDisplayName || '',
        email: hasHub ? base.details.email : accountEmail || '',
        currentRole: base.details.currentRole || profile.currentRole || '',
        desiredRole: base.details.desiredRole || profile.targetRole || '',
        yearsExperience: base.details.yearsExperience || profile.yearsExperience || '',
        skills: base.details.skills.length > 0 ? base.details.skills : profile.skills || [],
        personalInterests: base.details.personalInterests || [],
        characterizationTraits: base.details.characterizationTraits || [],
      },
      documents: base.documents || [],
      optimizationHistory: base.optimizationHistory || [],
      tailoredResumes: base.tailoredResumes || [],
    };
  }, [profile, accountDisplayName, accountEmail, accountPhotoUrl]);

  const [activeTab, setActiveTab] = useState<StudioTab>('profile');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [shareDraftTarget, setShareDraftTarget] = useState<TailoredResumeDraft | null>(null);

  // ---- TAB 1: User Profile Editable Form State ----
  const [draftDetails, setDraftDetails] = useState<CareerProfileDetails>(hub.details);
  const [skillsInput, setSkillsInput] = useState(hub.details.skills.join(', '));
  const [certsInput, setCertsInput] = useState(hub.details.certifications.join(', '));
  const [langsInput, setLangsInput] = useState(hub.details.languages.join(', '));
  const [interestsInput, setInterestsInput] = useState(
    (hub.details.personalInterests || []).join(', ')
  );
  const [customTraitInput, setCustomTraitInput] = useState('');
  const [photoUrlOpen, setPhotoUrlOpen] = useState(false);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoLoadFailed, setPhotoLoadFailed] = useState(false);
  const photoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [syncToWorkspace, setSyncToWorkspace] = useState(true);
  const [profileSavedFlash, setProfileSavedFlash] = useState(false);
  const [confirmClearProfile, setConfirmClearProfile] = useState(false);
  const [interlinkPanelOpen, setInterlinkPanelOpen] = useState(false);
  const [syncTargets, setSyncTargets] = useState({
    matrix: true,
    roadmap: true,
    tracker: true,
    mindMap: true,
  });

  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  const handlePushSelectedSuggestions = () => {
    let addedCount = 0;
    onUpdateProfile((prev) => {
      let next = prev;
      if (syncTargets.matrix) {
        const before = next.tasks.length;
        next = applyAllTaskSuggestionsToProfile(next, interlinkBundle.suggestedTasks);
        addedCount += next.tasks.length - before;
      }
      if (syncTargets.roadmap) {
        const before = next.roadmapPhases.reduce((s, p) => s + p.milestones.length, 0);
        next = applyAllMilestonesToProfile(next, interlinkBundle.suggestedMilestones);
        addedCount += next.roadmapPhases.reduce((s, p) => s + p.milestones.length, 0) - before;
      }
      if (syncTargets.tracker) {
        const before = next.tracker.rows.length;
        for (const row of interlinkBundle.suggestedTrackerRows) {
          if (!row.alreadyAdded) {
            next = applyTrackerRowSuggestionToProfile(next, row);
          }
        }
        addedCount += next.tracker.rows.length - before;
      }
      if (syncTargets.mindMap) {
        const before = next.mindMapNodes.length;
        next = applyAllMindMapBranchesToProfile(next, interlinkBundle.suggestedMindMapBranches);
        if (next.mindMapNodes.length > before) addedCount += 1;
      }
      return updateInterlinkSettings(next, { lastSyncedAt: new Date().toISOString() });
    });

    onShowToast?.(
      addedCount > 0
        ? `Synced ${addedCount} resume-linked suggestion(s) without overwriting your custom items`
        : 'Selected features are already up to date with your resume suggestions'
    );
  };

  const lastSyncedDetailsJsonRef = useRef(JSON.stringify(hub.details));
  const lastSyncedSkillsRef = useRef(hub.details.skills.join(', '));
  const lastSyncedCertsRef = useRef(hub.details.certifications.join(', '));
  const lastSyncedLangsRef = useRef(hub.details.languages.join(', '));
  const lastSyncedInterestsRef = useRef((hub.details.personalInterests || []).join(', '));

  // Sync draft when switching workspaces or when external updates happen without active unsaved edits
  useEffect(() => {
    setDraftDetails(hub.details);
    const nextSkills = hub.details.skills.join(', ');
    const nextCerts = hub.details.certifications.join(', ');
    const nextLangs = hub.details.languages.join(', ');
    const nextInterests = (hub.details.personalInterests || []).join(', ');
    setSkillsInput(nextSkills);
    setCertsInput(nextCerts);
    setLangsInput(nextLangs);
    setInterestsInput(nextInterests);
    setPhotoLoadFailed(false);
    setPhotoError(null);
    lastSyncedDetailsJsonRef.current = JSON.stringify(hub.details);
    lastSyncedSkillsRef.current = nextSkills;
    lastSyncedCertsRef.current = nextCerts;
    lastSyncedLangsRef.current = nextLangs;
    lastSyncedInterestsRef.current = nextInterests;
    setConfirmClearProfile(false);
  }, [profile.id]);

  useEffect(() => {
    setPhotoLoadFailed(false);
  }, [draftDetails.profilePhotoUrl]);

  useEffect(() => {
    const incomingJson = JSON.stringify(hub.details);
    if (incomingJson === lastSyncedDetailsJsonRef.current) return;
    const isDraftClean =
      JSON.stringify(draftDetails) === lastSyncedDetailsJsonRef.current &&
      skillsInput === lastSyncedSkillsRef.current &&
      certsInput === lastSyncedCertsRef.current &&
      langsInput === lastSyncedLangsRef.current &&
      interestsInput === lastSyncedInterestsRef.current;
    if (isDraftClean) {
      const nextSkills = hub.details.skills.join(', ');
      const nextCerts = hub.details.certifications.join(', ');
      const nextLangs = hub.details.languages.join(', ');
      const nextInterests = (hub.details.personalInterests || []).join(', ');
      setDraftDetails(hub.details);
      setSkillsInput(nextSkills);
      setCertsInput(nextCerts);
      setLangsInput(nextLangs);
      setInterestsInput(nextInterests);
      lastSyncedDetailsJsonRef.current = incomingJson;
      lastSyncedSkillsRef.current = nextSkills;
      lastSyncedCertsRef.current = nextCerts;
      lastSyncedLangsRef.current = nextLangs;
      lastSyncedInterestsRef.current = nextInterests;
    }
  }, [hub.details, draftDetails, skillsInput, certsInput, langsInput, interestsInput]);

  // ---- TAB 2: Resumes & Cover Letters Vault State ----
  const [docFilter, setDocFilter] = useState<'all' | CareerDocumentKind>('all');
  const [docFormOpen, setDocFormOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [docKind, setDocKind] = useState<CareerDocumentKind>('resume');
  const [docTitle, setDocTitle] = useState('');
  const [docTargetRole, setDocTargetRole] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docMakePrimary, setDocMakePrimary] = useState(true);
  const [autoFillProfileOnUpload, setAutoFillProfileOnUpload] = useState(true);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [confirmRemoveActiveResume, setConfirmRemoveActiveResume] = useState(false);
  const [confirmResetAllResumes, setConfirmResetAllResumes] = useState(false);
  const [pendingParsedProfile, setPendingParsedProfile] =
    useState<ParsedResumeProfilePayload | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileImportInputRef = useRef<HTMLInputElement | null>(null);
  const quickResumeUploadInputRef = useRef<HTMLInputElement | null>(null);

  // ---- TAB 3: AI Profile & Resume Optimizer State ----
  const [optDesiredRole, setOptDesiredRole] = useState(
    hub.details.desiredRole || profile.targetRole || ''
  );
  const [optResumeId, setOptResumeId] = useState<string>('');
  const [optCoverLetterId, setOptCoverLetterId] = useState<string>('');
  const [optCustomResume, setOptCustomResume] = useState('');
  const [optLoading, setOptLoading] = useState(false);
  const [optError, setOptError] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<ProfileOptimizationReport | null>(
    hub.lastOptimization || hub.optimizationHistory[0] || null
  );

  // ---- TAB 4: AI Resume Builder State ----
  const [builderTargetRole, setBuilderTargetRole] = useState(
    hub.details.desiredRole || profile.targetRole || ''
  );
  const [builderCompany, setBuilderCompany] = useState('');
  const [builderJd, setBuilderJd] = useState('');
  const [builderBaseResumeId, setBuilderBaseResumeId] = useState<string>('');
  const [builderCustomKeywords, setBuilderCustomKeywords] = useState('');
  const [builderInstitutions, setBuilderInstitutions] = useState<string[]>([
    INSTITUTIONAL_FRAMEWORKS[0].id,
    INSTITUTIONAL_FRAMEWORKS[1].id,
    INSTITUTIONAL_FRAMEWORKS[2].id,
  ]);
  const [builderCountryCode, setBuilderCountryCode] = useState<string>(() =>
    getCountryResumeProfile(hub.details.targetLocations || hub.details.location || 'global').code
  );
  const [builderFormatId, setBuilderFormatId] = useState<string>(() => {
    const initialCountry = getCountryResumeProfile(
      hub.details.targetLocations || hub.details.location || 'global'
    );
    return initialCountry.defaultFormatId;
  });
  const [activeHandoffBanner, setActiveHandoffBanner] = useState<JobHandoffPayload | null>(null);

  useEffect(() => {
    if (!jobHandoff || jobHandoff.target !== 'tailor-resume') return;
    setActiveTab('builder');
    if (jobHandoff.title) setBuilderTargetRole(jobHandoff.title);
    if (jobHandoff.company) setBuilderCompany(jobHandoff.company);
    if (jobHandoff.descriptionText) setBuilderJd(jobHandoff.descriptionText);
    if (jobHandoff.requiredSkills.length > 0) {
      setBuilderCustomKeywords(jobHandoff.requiredSkills.join(', '));
    }
    if (jobHandoff.location) {
      const inferred = getCountryResumeProfile(jobHandoff.location);
      if (inferred && inferred.code !== 'global') {
        setBuilderCountryCode(inferred.code);
        setBuilderFormatId(inferred.defaultFormatId);
      }
    }
    setActiveHandoffBanner(jobHandoff);
    onConsumeJobHandoff?.();
  }, [jobHandoff?.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const [builderLoading, setBuilderLoading] = useState(false);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<TailoredResumeDraft | null>(
    hub.tailoredResumes[0] || null
  );
  const [previewMode, setPreviewMode] = useState<'formatted' | 'markdown'>('formatted');
  const [builderMobilePane, setBuilderMobilePane] = useState<'configure' | 'preview'>('configure');

  const resumes = useMemo(
    () => hub.documents.filter((d) => d.kind === 'resume'),
    [hub.documents]
  );
  const coverLetters = useMemo(
    () => hub.documents.filter((d) => d.kind === 'cover-letter'),
    [hub.documents]
  );
  const primaryResume = useMemo(
    () => resumes.find((r) => r.isPrimary) || resumes[0] || null,
    [resumes]
  );

  // Auto-select primary resume in optimizer & builder when available
  useEffect(() => {
    if (!optResumeId && primaryResume) {
      setOptResumeId(primaryResume.id);
    }
    if (!builderBaseResumeId && primaryResume) {
      setBuilderBaseResumeId(primaryResume.id);
    }
  }, [primaryResume, optResumeId, builderBaseResumeId]);

  const completenessPct = useMemo(
    () => computeProfileCompleteness(draftDetails, hub.documents),
    [draftDetails, hub.documents]
  );

  const commitHubUpdate = (
    updater: (prevHub: CareerProfileHubState) => CareerProfileHubState,
    extraProfilePatch?: Partial<WorkspaceProfile>
  ) => {
    onUpdateProfile((prev) => {
      const currentHub = prev.careerProfileHub || createEmptyCareerProfileHub();
      const nextHub = updater(currentHub);
      return {
        ...prev,
        ...(extraProfilePatch || {}),
        careerProfileHub: nextHub,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      onShowToast?.('Clipboard copy failed.', 'error');
    }
  };

  // ==================== TAB 1 HANDLERS: PROFILE ====================
  const handleSaveProfile = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsedSkills = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedCerts = certsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedLangs = langsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedInterests = interestsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const nextDetails: CareerProfileDetails = {
      ...draftDetails,
      shortBio: (draftDetails.shortBio || '').slice(0, MAX_SHORT_BIO_CHARS),
      characterizationTraits: (draftDetails.characterizationTraits || [])
        .map((t) => t.trim().slice(0, MAX_TRAIT_CHARS))
        .filter(Boolean)
        .slice(0, MAX_TRAIT_COUNT),
      personalInterests: parsedInterests,
      skills: parsedSkills,
      certifications: parsedCerts,
      languages: parsedLangs,
    };

    setDraftDetails(nextDetails);
    lastSyncedDetailsJsonRef.current = JSON.stringify(nextDetails);
    lastSyncedSkillsRef.current = parsedSkills.join(', ');
    lastSyncedCertsRef.current = parsedCerts.join(', ');
    lastSyncedLangsRef.current = parsedLangs.join(', ');
    lastSyncedInterestsRef.current = parsedInterests.join(', ');
    if (nextDetails.desiredRole.trim()) {
      setOptDesiredRole(nextDetails.desiredRole.trim());
      setBuilderTargetRole(nextDetails.desiredRole.trim());
    }

    const extraPatch: Partial<WorkspaceProfile> = syncToWorkspace
      ? {
          currentRole: nextDetails.currentRole.trim(),
          targetRole: nextDetails.desiredRole.trim(),
          yearsExperience: nextDetails.yearsExperience.trim(),
          skills: parsedSkills,
          constraints:
            [
              nextDetails.noticePeriod ? `Notice: ${nextDetails.noticePeriod}` : '',
              nextDetails.workAuthorization ? `Work Auth: ${nextDetails.workAuthorization}` : '',
              nextDetails.targetLocations ? `Locations: ${nextDetails.targetLocations}` : '',
            ]
              .filter(Boolean)
              .join(' · ') || profile.constraints,
        }
      : {};

    commitHubUpdate((prev) => ({ ...prev, details: nextDetails }), extraPatch);
    setProfileSavedFlash(true);
    window.setTimeout(() => setProfileSavedFlash(false), 2200);
    onShowToast?.('User profile saved');
  };

  const handleApplyProfilePhoto = (photoUrl: string, successMessage?: string) => {
    setPhotoError(null);
    setPhotoLoadFailed(false);
    const nextDetails: CareerProfileDetails = {
      ...draftDetails,
      profilePhotoUrl: photoUrl,
    };
    setDraftDetails(nextDetails);
    lastSyncedDetailsJsonRef.current = JSON.stringify(nextDetails);
    commitHubUpdate((prev) => ({
      ...prev,
      details: {
        ...prev.details,
        profilePhotoUrl: photoUrl,
      },
    }));
    if (successMessage) {
      onShowToast?.(successMessage);
    }
  };

  const handlePhotoFileSelected = async (file?: File) => {
    if (!file) return;
    setPhotoProcessing(true);
    setPhotoError(null);
    try {
      const dataUrl = await compressProfilePhoto(file);
      handleApplyProfilePhoto(dataUrl, 'Profile photo updated');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process profile photo.';
      setPhotoError(msg);
      onShowToast?.(msg, 'error');
    } finally {
      setPhotoProcessing(false);
    }
  };

  const handleToggleTrait = (trait: string) => {
    const clean = trait.trim().slice(0, MAX_TRAIT_CHARS);
    if (!clean) return;
    setDraftDetails((prev) => {
      const current = prev.characterizationTraits || [];
      const exists = current.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return {
          ...prev,
          characterizationTraits: current.filter((t) => t.toLowerCase() !== clean.toLowerCase()),
        };
      }
      if (current.length >= MAX_TRAIT_COUNT) {
        onShowToast?.(`Keep it crisp: up to ${MAX_TRAIT_COUNT} characterization traits.`, 'error');
        return prev;
      }
      return {
        ...prev,
        characterizationTraits: [...current, clean],
      };
    });
  };

  const handleAddCustomTrait = () => {
    const clean = customTraitInput.trim().slice(0, MAX_TRAIT_CHARS);
    if (!clean) return;
    const current = draftDetails.characterizationTraits || [];
    if (current.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setCustomTraitInput('');
      return;
    }
    if (current.length >= MAX_TRAIT_COUNT) {
      onShowToast?.(`Keep it crisp: maximum ${MAX_TRAIT_COUNT} traits allowed.`, 'error');
      return;
    }
    setDraftDetails((prev) => ({
      ...prev,
      characterizationTraits: [...(prev.characterizationTraits || []), clean],
    }));
    setCustomTraitInput('');
  };

  const handleApplyBioStarter = (kind: 'builder' | 'impact' | 'pivot') => {
    const role =
      draftDetails.desiredRole.trim() ||
      draftDetails.currentRole.trim() ||
      profile.targetRole ||
      'Builder & Engineer';
    const current = draftDetails.currentRole.trim() || 'hands-on tech';
    const exp = draftDetails.yearsExperience.trim();
    const skillList = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2);
    const interestList = interestsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const traits = draftDetails.characterizationTraits || [];
    const trait1 = traits[0] || 'First-principles';
    const trait2 = traits[1] || 'calm under fire';

    let composed = '';
    if (kind === 'builder') {
      const stackText = skillList.length > 0 ? skillList.join(' & ') : 'modern systems';
      composed = `${role} crafting reliable ${stackText}. ${trait1} mindset — turning messy problems into clean, shipped products.`;
    } else if (kind === 'impact') {
      const expLead = exp ? `${exp} ` : '';
      const stackText = skillList.length > 0 ? skillList.join(', ') : 'architecture & execution';
      composed = `${expLead}${role} (${trait1}, ${trait2.toLowerCase()}). Obsessed with ${stackText}, clear thinking & measurable outcomes.`;
    } else {
      const interestHook = interestList[0] ? ` Off-screen: ${interestList[0].toLowerCase()}.` : '';
      const stackText = skillList[0] || 'AI & automation';
      composed = `Channeling ${current} rigor into ${role}. ${trait1} builder powered by ${stackText}.${interestHook}`;
    }

    const clipped = clipAtWordBoundary(composed, MAX_SHORT_BIO_CHARS);
    setDraftDetails((prev) => ({ ...prev, shortBio: clipped }));
  };

  const syncLocalFormFromProfile = (nextProfile: WorkspaceProfile) => {
    const nextHub = nextProfile.careerProfileHub || createEmptyCareerProfileHub('');
    const nextDetails = nextHub.details;
    const nextResumes = nextHub.documents.filter((d) => d.kind === 'resume');
    const nextPrimary = nextResumes.find((r) => r.isPrimary) || nextResumes[0] || null;

    const nextSkills = nextDetails.skills.join(', ');
    const nextCerts = nextDetails.certifications.join(', ');
    const nextLangs = nextDetails.languages.join(', ');
    const nextInterests = (nextDetails.personalInterests || []).join(', ');
    setDraftDetails(nextDetails);
    setSkillsInput(nextSkills);
    setCertsInput(nextCerts);
    setLangsInput(nextLangs);
    setInterestsInput(nextInterests);
    lastSyncedDetailsJsonRef.current = JSON.stringify(nextDetails);
    lastSyncedSkillsRef.current = nextSkills;
    lastSyncedCertsRef.current = nextCerts;
    lastSyncedLangsRef.current = nextLangs;
    lastSyncedInterestsRef.current = nextInterests;
    setOptDesiredRole(nextDetails.desiredRole || nextProfile.targetRole || '');
    setBuilderTargetRole(nextDetails.desiredRole || nextProfile.targetRole || '');
    setOptResumeId(nextPrimary?.id || '');
    setBuilderBaseResumeId(nextPrimary?.id || '');
    setActiveReport(nextHub.lastOptimization || nextHub.optimizationHistory[0] || null);
    setActiveDraft(nextHub.tailoredResumes[0] || null);
  };

  const handleRemoveResumeAndResetAll = (keepCoverLetters = false) => {
    const resetProfile = resetWorkspaceDataOnResumeRemoval(profile, { keepCoverLetters });
    onUpdateProfile((prev) => resetWorkspaceDataOnResumeRemoval(prev, { keepCoverLetters }));
    syncLocalFormFromProfile(resetProfile);
    setOptCustomResume('');
    setDocFormOpen(false);
    setEditingDocId(null);
    setDocTitle('');
    setDocTargetRole('');
    setDocContent('');
    setDocFileName('');
    setPendingParsedProfile(null);
    setConfirmClearProfile(false);
    setConfirmRemoveActiveResume(false);
    setConfirmResetAllResumes(false);
    setConfirmDeleteDocId(null);
    setUploadError(null);
    onShowToast?.('Added resume removed & all profile and workspace data reset');
  };

  const handleResetProfile = () => {
    handleRemoveResumeAndResetAll(false);
  };

  const handleAddExperience = () => {
    const nextItem: CareerExperienceItem = {
      id: uid('exp'),
      role: '',
      company: '',
      location: '',
      duration: '',
      highlights: '',
    };
    setDraftDetails((prev) => ({ ...prev, experiences: [nextItem, ...prev.experiences] }));
  };

  const handleUpdateExperience = (
    id: string,
    field: keyof CareerExperienceItem,
    value: string
  ) => {
    setDraftDetails((prev) => ({
      ...prev,
      experiences: prev.experiences.map((exp) =>
        exp.id === id ? { ...exp, [field]: value } : exp
      ),
    }));
  };

  const handleRemoveExperience = (id: string) => {
    setDraftDetails((prev) => ({
      ...prev,
      experiences: prev.experiences.filter((exp) => exp.id !== id),
    }));
  };

  const handleAddEducation = () => {
    const nextEdu: CareerEducationItem = {
      id: uid('edu'),
      degree: '',
      institution: '',
      year: '',
      details: '',
    };
    setDraftDetails((prev) => ({ ...prev, education: [nextEdu, ...prev.education] }));
  };

  const handleUpdateEducation = (
    id: string,
    field: keyof CareerEducationItem,
    value: string
  ) => {
    setDraftDetails((prev) => ({
      ...prev,
      education: prev.education.map((edu) => (edu.id === id ? { ...edu, [field]: value } : edu)),
    }));
  };

  const handleRemoveEducation = (id: string) => {
    setDraftDetails((prev) => ({
      ...prev,
      education: prev.education.filter((edu) => edu.id !== id),
    }));
  };

  const mergeParsedProfileIntoDraft = (
    parsed?: {
      fullName?: string;
      headline?: string;
      email?: string;
      phone?: string;
      location?: string;
      linkedinUrl?: string;
      githubUrl?: string;
      portfolioUrl?: string;
      currentRole?: string;
      yearsExperience?: string;
      summary?: string;
      skills?: string[];
      certifications?: string[];
      experiences?: {
        role: string;
        company: string;
        location: string;
        duration: string;
        highlights: string;
      }[];
      education?: {
        degree: string;
        institution: string;
        year: string;
        details: string;
      }[];
    }
  ) => {
    if (!parsed) return;
    const mergedSkills = Array.from(
      new Set([...(draftDetails.skills || []), ...(parsed.skills || [])].filter(Boolean))
    );
    const mergedCerts = Array.from(
      new Set([...(draftDetails.certifications || []), ...(parsed.certifications || [])].filter(Boolean))
    );
    const mergedExperiences: CareerExperienceItem[] =
      parsed.experiences && parsed.experiences.length > 0 && draftDetails.experiences.length === 0
        ? parsed.experiences.map((e) => ({ id: uid('exp'), ...e }))
        : draftDetails.experiences;
    const mergedEducation: CareerEducationItem[] =
      parsed.education && parsed.education.length > 0 && draftDetails.education.length === 0
        ? parsed.education.map((e) => ({ id: uid('edu'), ...e }))
        : draftDetails.education;

    const nextDetails: CareerProfileDetails = {
      ...draftDetails,
      fullName: draftDetails.fullName || parsed.fullName || '',
      headline: draftDetails.headline || parsed.headline || '',
      email: draftDetails.email || parsed.email || '',
      phone: draftDetails.phone || parsed.phone || '',
      location: draftDetails.location || parsed.location || '',
      linkedinUrl: draftDetails.linkedinUrl || parsed.linkedinUrl || '',
      githubUrl: draftDetails.githubUrl || parsed.githubUrl || '',
      portfolioUrl: draftDetails.portfolioUrl || parsed.portfolioUrl || '',
      currentRole: draftDetails.currentRole || parsed.currentRole || '',
      yearsExperience: draftDetails.yearsExperience || parsed.yearsExperience || '',
      summary: draftDetails.summary || parsed.summary || '',
      skills: mergedSkills,
      certifications: mergedCerts,
      experiences: mergedExperiences,
      education: mergedEducation,
    };

    setDraftDetails(nextDetails);
    setSkillsInput(mergedSkills.join(', '));
    setCertsInput(mergedCerts.join(', '));
    commitHubUpdate((prev) => ({ ...prev, details: nextDetails }), {
      currentRole: nextDetails.currentRole || profile.currentRole,
      yearsExperience: nextDetails.yearsExperience || profile.yearsExperience,
      skills: mergedSkills.length > 0 ? mergedSkills : profile.skills,
    });
  };

  // ==================== TAB 2 HANDLERS: RESUME & COVER LETTER VAULT ====================
  const openNewDocForm = (kind: CareerDocumentKind) => {
    setEditingDocId(null);
    setDocKind(kind);
    setDocTitle('');
    setDocTargetRole(draftDetails.desiredRole || profile.targetRole || '');
    setDocContent('');
    setDocFileName('');
    setDocMakePrimary(kind === 'resume');
    setPendingParsedProfile(null);
    setUploadError(null);
    setDocFormOpen(true);
  };

  const openEditDocForm = (docItem: CareerDocumentItem) => {
    setEditingDocId(docItem.id);
    setDocKind(docItem.kind);
    setDocTitle(docItem.title);
    setDocTargetRole(docItem.targetRole);
    setDocContent(docItem.content);
    setDocFileName(docItem.fileName || '');
    setDocMakePrimary(Boolean(docItem.isPrimary));
    setPendingParsedProfile(null);
    setUploadError(null);
    setDocFormOpen(true);
  };

  const handleUploadFile = async (
    file: File | undefined,
    mode: 'vault-form' | 'profile-import'
  ) => {
    if (!file) return;
    setUploadError(null);
    if (file.size > 4 * 1024 * 1024) {
      setUploadError('Please upload a file smaller than 4 MB.');
      return;
    }

    setUploadingFile(true);
    try {
      const lowerName = file.name.toLowerCase();
      const isPlainText =
        file.type.startsWith('text/') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.markdown');
      const isDocx =
        lowerName.endsWith('.docx') ||
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

      const base64Data = await fileToBase64(file);
      const safeMime = isDocx
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : file.type ||
          (lowerName.endsWith('.pdf')
            ? 'application/pdf'
            : lowerName.endsWith('.png')
              ? 'image/png'
              : lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')
                ? 'image/jpeg'
                : 'text/plain');

      let extractedText = '';
      let suggestedTitle = file.name.replace(/\.[^.]+$/, '');
      let parsedProfile: ParsedResumeProfilePayload | undefined;

      try {
        const extracted = await extractDocumentTextWithAI({
          fileName: file.name,
          mimeType: safeMime,
          base64Data,
          extractProfileFields: mode === 'profile-import' || (docKind === 'resume' && autoFillProfileOnUpload),
        });
        extractedText = (extracted.extractedText || '').trim();
        if (extracted.suggestedTitle) suggestedTitle = extracted.suggestedTitle;
        parsedProfile = extracted.parsedProfile;
      } catch (aiErr) {
        if (isPlainText) {
          extractedText = (await file.text()).trim();
        } else {
          throw aiErr;
        }
      }

      if (!extractedText) {
        throw new Error('Could not extract readable text from that file. Please try another PDF, DOCX, TXT, or MD file.');
      }

      if (mode === 'profile-import') {
        const now = new Date().toISOString();
        const newDoc: CareerDocumentItem = {
          id: uid('doc'),
          kind: 'resume',
          title: suggestedTitle || file.name.replace(/\.[^.]+$/, ''),
          targetRole: (parsedProfile?.desiredRole || parsedProfile?.currentRole || '').trim(),
          content: extractedText,
          fileName: file.name,
          isPrimary: true,
          source: 'uploaded',
          createdAt: now,
          updatedAt: now,
        };

        const previewNext = applyResumeDataUpdateToWorkspace(profile, {
          doc: newDoc,
          parsedProfile: parsedProfile || null,
        });
        onUpdateProfile((prev) =>
          applyResumeDataUpdateToWorkspace(prev, {
            doc: newDoc,
            parsedProfile: parsedProfile || null,
          })
        );
        syncLocalFormFromProfile(previewNext);
        setConfirmRemoveActiveResume(false);
        setConfirmResetAllResumes(false);
        onShowToast?.(`Uploaded "${file.name}" — profile & all workspace data updated`);
      } else {
        setDocContent(extractedText);
        setDocFileName(file.name);
        if (!docTitle.trim()) {
          setDocTitle(suggestedTitle);
        }
        if (docKind === 'resume' && autoFillProfileOnUpload && parsedProfile) {
          setPendingParsedProfile(parsedProfile);
        }
        onShowToast?.(`Extracted text from ${file.name} — click Save to Vault to update all data`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to extract text from that file.';
      setUploadError(msg);
      onShowToast?.(msg, 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSaveDocument = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = docTitle.trim() || (docKind === 'resume' ? 'My Resume' : 'My Cover Letter');
    const cleanContent = docContent.trim();
    if (!cleanContent) {
      setUploadError('Please paste or upload the document content before saving.');
      return;
    }

    const now = new Date().toISOString();
    const existingDoc = editingDocId ? hub.documents.find((d) => d.id === editingDocId) : null;
    const shouldBePrimary =
      docKind === 'resume' &&
      (docMakePrimary || resumes.length === 0 || Boolean(existingDoc?.isPrimary));

    if (docKind === 'resume' && shouldBePrimary) {
      const targetDoc: CareerDocumentItem = existingDoc
        ? {
            ...existingDoc,
            kind: 'resume',
            title: cleanTitle,
            targetRole: docTargetRole.trim(),
            content: cleanContent,
            fileName: docFileName || existingDoc.fileName,
            isPrimary: true,
            updatedAt: now,
          }
        : {
            id: uid('doc'),
            kind: 'resume',
            title: cleanTitle,
            targetRole: docTargetRole.trim(),
            content: cleanContent,
            fileName: docFileName || undefined,
            isPrimary: true,
            source: docFileName ? 'uploaded' : 'manual',
            createdAt: now,
            updatedAt: now,
          };

      const previewNext = applyResumeDataUpdateToWorkspace(profile, {
        doc: targetDoc,
        parsedProfile: pendingParsedProfile,
      });
      onUpdateProfile((prev) =>
        applyResumeDataUpdateToWorkspace(prev, {
          doc: targetDoc,
          parsedProfile: pendingParsedProfile,
        })
      );
      syncLocalFormFromProfile(previewNext);
    } else {
      commitHubUpdate((prev) => {
        let nextDocs = [...prev.documents];
        if (editingDocId) {
          nextDocs = nextDocs.map((d) =>
            d.id === editingDocId
              ? {
                  ...d,
                  kind: docKind,
                  title: cleanTitle,
                  targetRole: docTargetRole.trim(),
                  content: cleanContent,
                  fileName: docFileName || d.fileName,
                  isPrimary: false,
                  updatedAt: now,
                }
              : d
          );
        } else {
          const newDoc: CareerDocumentItem = {
            id: uid('doc'),
            kind: docKind,
            title: cleanTitle,
            targetRole: docTargetRole.trim(),
            content: cleanContent,
            fileName: docFileName || undefined,
            isPrimary: false,
            source: docFileName ? 'uploaded' : 'manual',
            createdAt: now,
            updatedAt: now,
          };
          nextDocs = [newDoc, ...nextDocs];
        }
        return { ...prev, documents: nextDocs };
      });
    }

    setDocFormOpen(false);
    setEditingDocId(null);
    setPendingParsedProfile(null);
    setUploadError(null);
    onShowToast?.(
      docKind === 'resume' && shouldBePrimary
        ? editingDocId
          ? 'Resume updated — profile & all workspace data refreshed'
          : 'Resume added — profile & all workspace data updated'
        : editingDocId
          ? `${docKind === 'resume' ? 'Resume' : 'Cover letter'} updated`
          : `${docKind === 'resume' ? 'Resume' : 'Cover letter'} added to vault`
    );
  };

  const handleSetPrimaryResume = (docItem: CareerDocumentItem) => {
    if (docItem.kind !== 'resume') return;
    const previewNext = applyResumeDataUpdateToWorkspace(profile, {
      doc: { ...docItem, isPrimary: true },
    });
    onUpdateProfile((prev) =>
      applyResumeDataUpdateToWorkspace(prev, {
        doc: { ...docItem, isPrimary: true },
      })
    );
    syncLocalFormFromProfile(previewNext);
    onShowToast?.(`"${docItem.title}" set as Primary Resume — profile & all workspace data updated`);
  };

  const handleDeleteDocument = (id: string) => {
    const target = hub.documents.find((d) => d.id === id);
    const remaining = hub.documents.filter((d) => d.id !== id);
    const remainingResumes = remaining.filter((d) => d.kind === 'resume');

    if (target?.kind === 'resume') {
      if (remainingResumes.length === 0) {
        // Last / only resume removed -> reset EVERY profile & workspace data cleanly
        handleRemoveResumeAndResetAll(true);
        return;
      }

      if (target.isPrimary) {
        const promoted = { ...remainingResumes[0], isPrimary: true };
        const previewNext = applyResumeDataUpdateToWorkspace(profile, {
          doc: promoted,
          nextDocuments: remaining,
        });
        onUpdateProfile((prev) => {
          const prevRemaining = (prev.careerProfileHub?.documents || []).filter((d) => d.id !== id);
          const nextFirst = prevRemaining.find((d) => d.kind === 'resume');
          if (!nextFirst) {
            return resetWorkspaceDataOnResumeRemoval(prev, { keepCoverLetters: true });
          }
          return applyResumeDataUpdateToWorkspace(prev, {
            doc: { ...nextFirst, isPrimary: true },
            nextDocuments: prevRemaining,
          });
        });
        syncLocalFormFromProfile(previewNext);
        setConfirmDeleteDocId(null);
        onShowToast?.(
          `Resume removed — switched to "${promoted.title}" and refreshed all workspace data`
        );
        return;
      }
    }

    commitHubUpdate((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
    }));

    if (optResumeId === id) setOptResumeId('');
    if (optCoverLetterId === id) setOptCoverLetterId('');
    if (builderBaseResumeId === id) setBuilderBaseResumeId('');
    setConfirmDeleteDocId(null);
    onShowToast?.('Document removed');
  };

  // ==================== TAB 3 HANDLERS: AI OPTIMIZER ====================
  const handleRunOptimization = async () => {
    const targetRoleVal = optDesiredRole.trim() || draftDetails.desiredRole.trim();
    if (!targetRoleVal) {
      setOptError('Please enter your Desired Role to get tailored suggestions.');
      return;
    }

    const chosenResume = resumes.find((r) => r.id === optResumeId);
    const chosenCover = coverLetters.find((c) => c.id === optCoverLetterId);
    const resumeTextToUse = optCustomResume.trim() || chosenResume?.content || '';

    setOptLoading(true);
    setOptError(null);
    try {
      const result = await optimizeProfileResumeWithAI({
        desiredRole: targetRoleVal,
        resumeText: resumeTextToUse,
        coverLetterText: chosenCover?.content || '',
        profileDetails: draftDetails,
        coachTone: profile.preferences.coachTone,
      });

      const report: ProfileOptimizationReport = {
        id: uid('opt'),
        createdAt: new Date().toISOString(),
        desiredRole: targetRoleVal,
        resumeTitle: chosenResume?.title || (optCustomResume.trim() ? 'Pasted Resume' : 'Profile Only'),
        coverLetterTitle: chosenCover?.title,
        ...result,
      };

      setActiveReport(report);
      commitHubUpdate((prev) => ({
        ...prev,
        lastOptimization: report,
        optimizationHistory: [report, ...(prev.optimizationHistory || [])].slice(0, 10),
      }));
      onShowToast?.('Profile & resume optimization ready');
    } catch (err) {
      setOptError(err instanceof Error ? err.message : 'Unable to run AI optimization right now.');
    } finally {
      setOptLoading(false);
    }
  };

  const handleApplySuggestionToProfile = (patch: Partial<CareerProfileDetails>, label: string) => {
    const merged: CareerProfileDetails = {
      ...draftDetails,
      ...patch,
      skills: patch.skills
        ? Array.from(new Set([...draftDetails.skills, ...patch.skills]))
        : draftDetails.skills,
    };
    setDraftDetails(merged);
    if (patch.skills) setSkillsInput(merged.skills.join(', '));
    commitHubUpdate((prev) => ({ ...prev, details: merged }), {
      skills: merged.skills,
      targetRole: merged.desiredRole || profile.targetRole,
    });
    onShowToast?.(`Applied ${label} to your Career Profile`);
  };

  // ==================== TAB 4 HANDLERS: AI RESUME BUILDER ====================
  const toggleInstitution = (instId: string) => {
    setBuilderInstitutions((prev) => {
      if (prev.includes(instId)) {
        return prev.length > 1 ? prev.filter((i) => i !== instId) : prev;
      }
      return [...prev, instId];
    });
  };

  const handleSelectBuilderCountry = (country: CountryResumeProfile) => {
    setBuilderCountryCode(country.code);
    setBuilderFormatId(country.defaultFormatId);
  };

  const handleSelectBuilderFormat = (fmt: CountryResumeFormat) => {
    setBuilderFormatId(fmt.id);
  };

  const handleBuildTailoredResume = async (e: React.FormEvent) => {
    e.preventDefault();
    const role = builderTargetRole.trim() || draftDetails.desiredRole.trim();
    if (!builderJd.trim() && !role) {
      setBuilderError('Paste a Job Description or enter a Target Role first.');
      return;
    }

    const baseDoc = resumes.find((r) => r.id === builderBaseResumeId);
    const selectedCountry = getCountryResumeProfile(builderCountryCode);
    const selectedFormat = getCountryResumeFormat(builderFormatId);
    setBuilderLoading(true);
    setBuilderError(null);
    try {
      const result = await buildTailoredResumeWithAI({
        targetRole: role,
        companyName: builderCompany.trim(),
        jobDescription: builderJd.trim(),
        baseResumeText: baseDoc?.content || profile.savedResumeText || '',
        profileDetails: draftDetails,
        institutions: builderInstitutions,
        templateStyle: selectedFormat.baseTemplateStyle,
        targetCountry: selectedCountry.name,
        countryFormatId: selectedFormat.id,
        countryFormatName: selectedFormat.name,
        countryFormatGuidelines: buildCountryFormatSummaryForPrompt(selectedCountry, selectedFormat),
        customKeywords: builderCustomKeywords
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
      });

      const draft: TailoredResumeDraft = {
        id: uid('tailor'),
        createdAt: new Date().toISOString(),
        title: result.title || `${role || 'Tailored'} ${selectedCountry.documentTerm}`,
        targetRole: role,
        companyName: builderCompany.trim(),
        targetCountry: selectedCountry.name,
        countryFormatId: selectedFormat.id,
        countryFormatName: selectedFormat.name,
        templateStyle: selectedFormat.baseTemplateStyle,
        selectedInstitutions: [...builderInstitutions],
        atsMatchBefore: result.atsMatchBefore,
        atsMatchAfter: result.atsMatchAfter,
        summaryOfChanges: result.summaryOfChanges || [],
        appliedKeywords: result.appliedKeywords || [],
        missingJdKeywords: result.missingJdKeywords || [],
        structured: result.structured,
        markdownContent: result.markdownContent,
      };

      setActiveDraft(draft);
      setPreviewMode('formatted');
      setBuilderMobilePane('preview');
      commitHubUpdate((prev) => ({
        ...prev,
        tailoredResumes: [draft, ...(prev.tailoredResumes || [])].slice(0, 12),
      }));
      onShowToast?.(`Tailored ${selectedCountry.name} (${selectedFormat.shortName}) draft ready`);
    } catch (err) {
      setBuilderError(
        err instanceof Error ? err.message : 'Unable to generate tailored resume right now.'
      );
    } finally {
      setBuilderLoading(false);
    }
  };

  const handleSaveTailoredToVault = (draft: TailoredResumeDraft) => {
    const now = new Date().toISOString();
    const newDoc: CareerDocumentItem = {
      id: uid('doc'),
      kind: 'resume',
      title: draft.companyName ? `${draft.targetRole} — ${draft.companyName}` : draft.title,
      targetRole: draft.targetRole,
      content: draft.markdownContent,
      isPrimary: resumes.length === 0,
      source: 'ai-tailored',
      templateStyle: draft.templateStyle,
      targetCountry: draft.targetCountry,
      countryFormatId: draft.countryFormatId,
      countryFormatName: draft.countryFormatName,
      createdAt: now,
      updatedAt: now,
    };
    commitHubUpdate(
      (prev) => ({ ...prev, documents: [newDoc, ...prev.documents] }),
      resumes.length === 0 ? { savedResumeText: newDoc.content } : undefined
    );
    onShowToast?.('Saved tailored resume to your Resumes & Cover Letters vault');
  };

  const handleDeleteTailoredDraft = (draftId: string) => {
    const remaining = (hub.tailoredResumes || []).filter((d) => d.id !== draftId);
    commitHubUpdate((prev) => ({
      ...prev,
      tailoredResumes: remaining,
    }));
    if (activeDraft?.id === draftId) {
      setActiveDraft(remaining[0] || null);
    }
    onShowToast?.('Tailored resume draft removed');
  };

  const filteredDocuments = useMemo(
    () =>
      docFilter === 'all'
        ? hub.documents
        : hub.documents.filter((d) => d.kind === docFilter),
    [hub.documents, docFilter]
  );

  return (
    <div className="space-y-6 cq-panel">
      {/* ==================== TOP HEADER & TAB BAR ==================== */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-center justify-center shrink-0 shadow-xs">
              {draftDetails.profilePhotoUrl && !photoLoadFailed ? (
                <img
                  src={draftDetails.profilePhotoUrl}
                  alt={draftDetails.fullName || 'User profile photo'}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoLoadFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-lg font-bold accent-text">
                  {getInitials(draftDetails.preferredName || draftDetails.fullName || accountDisplayName)}
                </span>
              )}
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold accent-text uppercase tracking-wide">
                  User Profile, Identity &amp; AI Resume Studio
                </span>
                {draftDetails.pronouns?.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{draftDetails.pronouns.trim()}</span>
                  </>
                )}
                {draftDetails.location?.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{draftDetails.location.trim()}</span>
                  </>
                )}
              </div>
              <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
                {draftDetails.fullName
                  ? `${draftDetails.fullName}'s Profile & Career Studio`
                  : 'Your Profile, Resumes & AI Builder'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                {draftDetails.shortBio?.trim()
                  ? draftDetails.shortBio.trim()
                  : 'Add your profile photo, crisp 160-character bio, personal & professional details, and ATS-ready resumes grounded in institutional standards.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Profile Strength
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100">
                  {completenessPct}%
                </span>
                <div className="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full accent-bg rounded-full transition-all duration-300"
                    style={{ width: `${completenessPct}%` }}
                  />
                </div>
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Document Vault
              </div>
              <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {resumes.length} resume{resumes.length === 1 ? '' : 's'} · {coverLetters.length} cover
                letter{coverLetters.length === 1 ? '' : 's'}
              </div>
            </div>
          </div>
        </div>

        {/* Studio Tabs (responsive horizontal scroll on mobile, clean wrap on wide screens) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(
            [
              {
                id: 'profile',
                label: 'User Profile',
                icon: <UserCircle2 className="w-3.5 h-3.5" />,
              },
              {
                id: 'documents',
                label: `Vault (${hub.documents.length})`,
                icon: <FileText className="w-3.5 h-3.5" />,
              },
              {
                id: 'optimizer',
                label: 'AI Optimizer',
                icon: <Sparkles className="w-3.5 h-3.5" />,
              },
              {
                id: 'builder',
                label: 'JD Resume Builder',
                icon: <Wand2 className="w-3.5 h-3.5" />,
              },
              {
                id: 'ats-playbook',
                label: 'Dynamic/Static CV & XYZ Cover Letter',
                icon: <Globe className="w-3.5 h-3.5" />,
              },
              {
                id: 'linkedin-audit',
                label: 'LinkedIn 12-Step Audit',
                icon: <Award className="w-3.5 h-3.5" />,
              },
              {
                id: 'future-skills',
                label: 'Future Skills Advisor',
                icon: <Compass className="w-3.5 h-3.5" />,
              },
              {
                id: 'lexicon',
                label: 'Verbs & Keywords',
                icon: <BookOpen className="w-3.5 h-3.5" />,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
                activeTab === tab.id
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ==================== DIRECT RESUME UPLOAD, REPLACE & FULL RESET BAR ==================== */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
        <input
          ref={quickResumeUploadInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void handleUploadFile(file, 'profile-import');
          }}
        />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg accent-soft-bg flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="w-4 h-4 accent-text" />
            </div>
            <div className="min-w-0">
              {primaryResume ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      Active Resume: {primaryResume.title}
                    </span>
                    {primaryResume.fileName && (
                      <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                        ({primaryResume.fileName})
                      </span>
                    )}
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-mono-num text-emerald-600 dark:text-emerald-400 font-medium">
                      {primaryResume.content.split(/\s+/).filter(Boolean).length} words
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Uploading a new resume automatically updates your Profile, Skills, Matrix, Roadmap, Tracker &amp; Mind Map. Removing it resets all data cleanly.
                  </p>
                </>
              ) : (
                <>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Upload Your Resume to Auto-Populate Everything
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Supports PDF, DOCX, TXT, MD, PNG &amp; JPG (up to 4 MB). Every section of your profile and workspace updates automatically when a resume is added.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => quickResumeUploadInputRef.current?.click()}
              disabled={uploadingFile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg accent-bg text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
            >
              {uploadingFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {uploadingFile
                  ? 'Extracting & Updating...'
                  : primaryResume
                    ? 'Upload New / Replace Resume'
                    : 'Upload Resume'}
              </span>
            </button>

            {!primaryResume && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('documents');
                  openNewDocForm('resume');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Paste Text
              </button>
            )}

            {primaryResume &&
              (confirmRemoveActiveResume ? (
                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60">
                  <span className="text-[11px] font-medium text-red-700 dark:text-red-300 px-1.5">
                    Reset all data?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveActiveResume(false)}
                    className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveResumeAndResetAll(false)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md whitespace-nowrap"
                  >
                    Confirm Remove &amp; Reset
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRemoveActiveResume(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Resume &amp; Reset All Data
                </button>
              ))}
          </div>
        </div>

        {uploadError && (
          <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </div>
        )}
      </section>

      {/* ==================== WORKSPACE INTERLINK & USER CHOICE BAR ==================== */}
      {interlinkBundle.hasContext && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 accent-text shrink-0" />
                  Workspace Interlink Hub
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-num text-slate-600 dark:text-slate-300">
                  {interlinkBundle.primaryResume
                    ? `Active Resume: ${interlinkBundle.primaryResume.title}`
                    : 'Career Profile Linked'}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="font-mono-num text-emerald-600 dark:text-emerald-400 font-medium">
                  {interlinkBundle.effectiveSkills.length} skills · {interlinkBundle.gapSkills.length} gaps detected
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Auto-suggestions populate across Priority Matrix, Execution Roadmap, Daily Focus Tracker,
                Mind Map, Courses, Projects, Portfolio, ATS Scanner, Mock Interviews &amp; Brain Dump —
                while always keeping room for your own custom choices.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={interlinkBundle.settings.autoSyncEnabled}
                onClick={() =>
                  onUpdateProfile((prev) =>
                    updateInterlinkSettings(prev, {
                      autoSyncEnabled: !interlinkBundle.settings.autoSyncEnabled,
                    })
                  )
                }
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                  interlinkBundle.settings.autoSyncEnabled
                    ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>
                  Auto-Suggestions: {interlinkBundle.settings.autoSyncEnabled ? 'On' : 'Paused'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setInterlinkPanelOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold whitespace-nowrap hover:opacity-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {interlinkBundle.pendingCounts.total > 0
                  ? `Sync Suggestions (${interlinkBundle.pendingCounts.total})`
                  : 'Sync Options'}
              </button>
            </div>
          </div>

          {interlinkPanelOpen && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Choose which features to populate right now (existing custom items are never overwritten):
                </span>
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={interlinkBundle.settings.syncProfileFields}
                    onChange={(e) =>
                      onUpdateProfile((prev) =>
                        updateInterlinkSettings(prev, { syncProfileFields: e.target.checked })
                      )
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Keep workspace role &amp; skills synced with primary resume</span>
                </label>
              </div>

              <div className="auto-grid-sm gap-2.5">
                {(
                  [
                    {
                      key: 'matrix' as const,
                      label: 'Priority Matrix',
                      pending: interlinkBundle.pendingCounts.matrix,
                      total: interlinkBundle.suggestedTasks.length,
                      detail: 'Scored gap & ATS tasks',
                    },
                    {
                      key: 'roadmap' as const,
                      label: 'Execution Roadmap',
                      pending: interlinkBundle.pendingCounts.roadmap,
                      total: interlinkBundle.suggestedMilestones.length,
                      detail: 'Phased role milestones',
                    },
                    {
                      key: 'tracker' as const,
                      label: 'Daily Focus Tracker',
                      pending: interlinkBundle.pendingCounts.tracker,
                      total: interlinkBundle.suggestedTrackerRows.length,
                      detail: 'Pipeline tracker rows',
                    },
                    {
                      key: 'mindMap' as const,
                      label: 'Mind Map',
                      pending: interlinkBundle.pendingCounts.mindMap,
                      total: interlinkBundle.suggestedMindMapBranches.length,
                      detail: 'Strengths & gap branches',
                    },
                  ] as const
                ).map((target) => (
                  <label
                    key={target.key}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors flex items-start gap-2.5 ${
                      syncTargets[target.key]
                        ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={syncTargets[target.key]}
                      onChange={(e) =>
                        setSyncTargets((prev) => ({ ...prev, [target.key]: e.target.checked }))
                      }
                      className="mt-0.5 rounded border-slate-300 text-indigo-600"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {target.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {target.detail} ·{' '}
                        <span className="font-mono-num">
                          {target.pending > 0 ? `${target.pending} new` : 'Synced'}
                        </span>
                      </div>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Courses, Projects, Portfolio, ATS Scanner, Mock Interviews, Brain Dump &amp; Mindset Studio also read your primary resume automatically with custom override controls.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInterlinkPanelOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handlePushSelectedSuggestions}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Push Selected to Workspace
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 1: FULL USER PROFILE ==================== */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="space-y-6">
          {/* Quick Actions Banner */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Complete Career Profile
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saved locally for guests &amp; synced to cloud when signed in. Powers your AI Optimizer
                and AI Resume Builder.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={profileImportInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleUploadFile(file, 'profile-import');
                }}
              />
              <button
                type="button"
                onClick={() => profileImportInputRef.current?.click()}
                disabled={uploadingFile}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {uploadingFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploadingFile ? 'Extracting...' : 'Upload Resume & Auto-Fill'}</span>
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
              >
                {profileSavedFlash ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{profileSavedFlash ? 'Saved' : 'Save Profile'}</span>
              </button>
            </div>
          </div>

          {uploadError && (
            <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Identity Hero: Profile Photo, Live Preview & Crisp Short Bio (160 chars) */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Camera className="w-4 h-4 accent-text" />
                  Profile Photo &amp; Short, Crisp Bio
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Craft a memorable first impression with a portrait, a tight {MAX_SHORT_BIO_CHARS}-character bio, and up to {MAX_TRAIT_COUNT} crisp characterization traits.
                </p>
              </div>
              <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                Max {MAX_SHORT_BIO_CHARS} chars · Max {MAX_TRAIT_COUNT} traits
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Photo Uploader + Compact Identity Card */}
              <div className="lg:col-span-5 space-y-4 min-w-0">
                <input
                  ref={photoUploadInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/jpg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handlePhotoFileSelected(file);
                  }}
                />

                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={() => photoUploadInputRef.current?.click()}
                    aria-label="Upload profile photo"
                    className="group relative w-22 h-22 sm:w-24 sm:h-24 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-center justify-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    {draftDetails.profilePhotoUrl && !photoLoadFailed ? (
                      <img
                        src={draftDetails.profilePhotoUrl}
                        alt={draftDetails.fullName || 'Profile photo'}
                        referrerPolicy="no-referrer"
                        onError={() => setPhotoLoadFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-2xl font-bold accent-text">
                        {getInitials(
                          draftDetails.preferredName || draftDetails.fullName || accountDisplayName
                        )}
                      </span>
                    )}
                    <span className="absolute inset-0 bg-slate-950/50 text-white opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-[11px] font-semibold">
                      {photoProcessing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Camera className="w-4 h-4" />
                      )}
                      <span>{draftDetails.profilePhotoUrl ? 'Change' : 'Upload'}</span>
                    </span>
                  </button>

                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => photoUploadInputRef.current?.click()}
                        disabled={photoProcessing}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                      >
                        {photoProcessing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{draftDetails.profilePhotoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                      </button>

                      {accountPhotoUrl && draftDetails.profilePhotoUrl !== accountPhotoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyProfilePhoto(accountPhotoUrl, 'Imported Google account photo')
                          }
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <span>Use Google Photo</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setPhotoUrlOpen((v) => !v);
                          setPhotoUrlInput(
                            draftDetails.profilePhotoUrl?.startsWith('http')
                              ? draftDetails.profilePhotoUrl
                              : ''
                          );
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>URL</span>
                      </button>

                      {draftDetails.profilePhotoUrl && (
                        <button
                          type="button"
                          onClick={() => handleApplyProfilePhoto('', 'Profile photo removed')}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      PNG, JPG, or WEBP — auto-cropped square &amp; optimized for cloud sync.
                    </p>

                    {photoUrlOpen && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="url"
                          value={photoUrlInput}
                          onChange={(e) => setPhotoUrlInput(e.target.value)}
                          placeholder="https://example.com/avatar.jpg"
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = photoUrlInput.trim();
                            if (!cleaned) return;
                            handleApplyProfilePhoto(cleaned, 'Profile photo URL applied');
                            setPhotoUrlOpen(false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold shrink-0"
                        >
                          Apply
                        </button>
                      </div>
                    )}

                    {photoError && (
                      <p className="text-[11px] text-red-600 dark:text-red-400">{photoError}</p>
                    )}
                  </div>
                </div>

                {/* Clean Live Card Snapshot */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Live Profile Snapshot
                    </span>
                    <span className="font-mono-num">
                      {draftDetails.workMode
                        ? `${draftDetails.workMode.charAt(0).toUpperCase()}${draftDetails.workMode.slice(1)}`
                        : 'Flexible'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        {draftDetails.fullName || accountDisplayName || 'Your Name'}
                      </span>
                      {draftDetails.preferredName?.trim() &&
                        draftDetails.preferredName.trim() !== draftDetails.fullName.trim() && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            (“{draftDetails.preferredName.trim()}”)
                          </span>
                        )}
                      {draftDetails.pronouns?.trim() && (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          {draftDetails.pronouns.trim()}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-medium accent-text">
                      {draftDetails.headline.trim() ||
                        draftDetails.desiredRole.trim() ||
                        draftDetails.currentRole.trim() ||
                        'Add a crisp professional headline'}
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed italic">
                    {draftDetails.shortBio?.trim()
                      ? `“${draftDetails.shortBio.trim()}”`
                      : '“Write a short 160-character bio on the right to capture who you are and what you build.”'}
                  </p>

                  {(draftDetails.characterizationTraits || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {(draftDetails.characterizationTraits || []).map((trait, idx) => (
                        <React.Fragment key={trait}>
                          {idx > 0 && (
                            <span className="text-slate-400 font-normal" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span>{trait}</span>
                        </React.Fragment>
                      ))}
                    </div>
                  )}

                  {(draftDetails.location.trim() ||
                    interestsInput.trim() ||
                    langsInput.trim()) && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {draftDetails.location.trim() && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {draftDetails.location.trim()}
                        </span>
                      )}
                      {draftDetails.timezone?.trim() && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          {draftDetails.timezone.trim()}
                        </span>
                      )}
                      {interestsInput.trim() && (
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3 h-3 shrink-0" />
                          {interestsInput
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 3)
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Short & Crisp Bio Editor + Characterization Traits */}
              <div className="lg:col-span-7 space-y-4 min-w-0">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="short-crisp-bio"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <Quote className="w-3.5 h-3.5 accent-text" />
                      Interesting Short Bio (Limited to {MAX_SHORT_BIO_CHARS} characters)
                    </label>
                    {(() => {
                      const len = (draftDetails.shortBio || '').length;
                      const words = (draftDetails.shortBio || '').trim().split(/\s+/).filter(Boolean)
                        .length;
                      const tone =
                        len >= MAX_SHORT_BIO_CHARS
                          ? 'text-amber-600 dark:text-amber-400'
                          : len >= 60
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400';
                      return (
                        <span className={`font-mono-num text-[11px] font-semibold ${tone}`}>
                          {len} / {MAX_SHORT_BIO_CHARS} chars · {words} word{words === 1 ? '' : 's'}
                        </span>
                      );
                    })()}
                  </div>

                  <textarea
                    id="short-crisp-bio"
                    rows={3}
                    maxLength={MAX_SHORT_BIO_CHARS}
                    value={draftDetails.shortBio || ''}
                    onChange={(e) =>
                      setDraftDetails((p) => ({
                        ...p,
                        shortBio: e.target.value.slice(0, MAX_SHORT_BIO_CHARS),
                      }))
                    }
                    placeholder="e.g., Systems engineer turning messy RPA workflows into reliable LLM agents. Calm under pressure, marathon runner, fluent in TypeScript & Python."
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-0.5">
                        Crisp Starters:
                      </span>
                      <button
                        type="button"
                        onClick={() => handleApplyBioStarter('builder')}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Builder Hook
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyBioStarter('impact')}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Impact Punch
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyBioStarter('pivot')}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Career Pivot
                      </button>
                    </div>

                    {(draftDetails.shortBio || '').length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDraftDetails((p) => ({ ...p, shortBio: '' }))}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        Clear Bio
                      </button>
                    )}
                  </div>
                </div>

                {/* Crisp Characterization Traits (Capped at 4) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Crisp Characterization Traits
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {(draftDetails.characterizationTraits || []).length} / {MAX_TRAIT_COUNT} selected
                    </span>
                  </div>

                  {/* Selected Traits */}
                  {(draftDetails.characterizationTraits || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(draftDetails.characterizationTraits || []).map((trait) => (
                        <button
                          key={trait}
                          type="button"
                          onClick={() => handleToggleTrait(trait)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg accent-soft-bg accent-text border accent-border text-xs font-semibold"
                        >
                          <span>{trait}</span>
                          <X className="w-3 h-3 opacity-80" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Quick Add Custom Trait + Curated Trait Presets */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={MAX_TRAIT_CHARS}
                      value={customTraitInput}
                      onChange={(e) => setCustomTraitInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomTrait();
                        }
                      }}
                      placeholder={`Add custom crisp trait (max ${MAX_TRAIT_CHARS} chars)…`}
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomTrait}
                      disabled={
                        !customTraitInput.trim() ||
                        (draftDetails.characterizationTraits || []).length >= MAX_TRAIT_COUNT
                      }
                      className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {CURATED_CHARACTERIZATION_TRAITS.map((trait) => {
                      const active = (draftDetails.characterizationTraits || []).some(
                        (t) => t.toLowerCase() === trait.toLowerCase()
                      );
                      const atCap =
                        !active &&
                        (draftDetails.characterizationTraits || []).length >= MAX_TRAIT_COUNT;
                      return (
                        <button
                          key={trait}
                          type="button"
                          disabled={atCap}
                          onClick={() => handleToggleTrait(trait)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                            active
                              ? 'accent-soft-bg accent-text accent-border font-semibold'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-40'
                          }`}
                        >
                          {active ? `✓ ${trait}` : `+ ${trait}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Personal Details */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <User className="w-4 h-4 accent-text" />
                Personal Details
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Private personal background — stays inside your workspace unless included
              </span>
            </div>

            <div className="auto-grid-sm gap-3.5">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={draftDetails.fullName}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="e.g., Alex Morgan"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Preferred / Display Name
                </label>
                <input
                  type="text"
                  value={draftDetails.preferredName || ''}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, preferredName: e.target.value }))}
                  placeholder="e.g., Alex"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Pronouns (optional)
                </label>
                <input
                  type="text"
                  value={draftDetails.pronouns || ''}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, pronouns: e.target.value }))}
                  placeholder="e.g., he/him, she/her, they/them"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Personal Email
                </label>
                <input
                  type="email"
                  value={draftDetails.email}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={draftDetails.phone}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+1 / +91 ..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  City &amp; Country
                </label>
                <input
                  type="text"
                  value={draftDetails.location}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, location: e.target.value }))}
                  placeholder="e.g., Bengaluru, India"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Time Zone
                </label>
                <input
                  type="text"
                  value={draftDetails.timezone || ''}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, timezone: e.target.value }))}
                  placeholder="e.g., IST (UTC+5:30) / CET"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nationality / Home Region
                </label>
                <input
                  type="text"
                  value={draftDetails.nationality || ''}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, nationality: e.target.value }))}
                  placeholder="e.g., India, Germany, US"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Date of Birth / Birth Year (optional)
                </label>
                <input
                  type="text"
                  value={draftDetails.dateOfBirth || ''}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, dateOfBirth: e.target.value }))}
                  placeholder="e.g., 1998 or YYYY-MM-DD"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Languages Spoken (comma-separated)
                </label>
                <input
                  type="text"
                  value={langsInput}
                  onChange={(e) => setLangsInput(e.target.value)}
                  placeholder="English (Fluent), German (A2)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Personal Interests &amp; Hobbies (comma-separated)
                </label>
                <input
                  type="text"
                  value={interestsInput}
                  onChange={(e) => setInterestsInput(e.target.value)}
                  placeholder="Chess, Trail Running, Open Source, Coffee"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
            </div>
          </section>

          {/* Professional Details & Online Links */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Briefcase className="w-4 h-4 accent-text" />
              Professional Details &amp; Online Links
            </h2>
            <div className="auto-grid-sm gap-3.5">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Professional Headline
                </label>
                <input
                  type="text"
                  value={draftDetails.headline}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, headline: e.target.value }))}
                  placeholder="e.g., Senior Software & Applied AI Engineer | Distributed Systems"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Current Role
                </label>
                <input
                  type="text"
                  value={draftDetails.currentRole}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, currentRole: e.target.value }))}
                  placeholder="e.g., Software Engineer"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Desired / Target Role
                </label>
                <input
                  type="text"
                  value={draftDetails.desiredRole}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, desiredRole: e.target.value }))}
                  placeholder="e.g., Applied AI Engineer"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Industry / Domain
                </label>
                <input
                  type="text"
                  value={draftDetails.industry || ''}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, industry: e.target.value }))}
                  placeholder="e.g., Applied AI, SaaS, FinTech"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Seniority Level
                </label>
                <select
                  value={draftDetails.seniorityLevel || ''}
                  onChange={(e) =>
                    setDraftDetails((p) => ({ ...p, seniorityLevel: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  {SENIORITY_LEVELS.map((lvl) => (
                    <option key={lvl || 'unset'} value={lvl}>
                      {lvl || 'Select seniority level…'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Years of Experience
                </label>
                <input
                  type="text"
                  value={draftDetails.yearsExperience}
                  onChange={(e) =>
                    setDraftDetails((p) => ({ ...p, yearsExperience: e.target.value }))
                  }
                  placeholder="e.g., 5 years"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Preferred Work Mode
                </label>
                <select
                  value={draftDetails.workMode}
                  onChange={(e) =>
                    setDraftDetails((p) => ({ ...p, workMode: e.target.value as CareerWorkMode }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="flexible">Flexible</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Locations
                </label>
                <input
                  type="text"
                  value={draftDetails.targetLocations}
                  onChange={(e) =>
                    setDraftDetails((p) => ({ ...p, targetLocations: e.target.value }))
                  }
                  placeholder="e.g., Bengaluru, Germany, Remote"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Work Auth / Visa Status
                </label>
                <input
                  type="text"
                  value={draftDetails.workAuthorization}
                  onChange={(e) =>
                    setDraftDetails((p) => ({ ...p, workAuthorization: e.target.value }))
                  }
                  placeholder="e.g., Authorized / Visa Sponsorship"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notice Period / Availability
                </label>
                <input
                  type="text"
                  value={draftDetails.noticePeriod}
                  onChange={(e) =>
                    setDraftDetails((p) => ({ ...p, noticePeriod: e.target.value }))
                  }
                  placeholder="e.g., Immediate / 30 days"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Compensation (optional)
                </label>
                <input
                  type="text"
                  value={draftDetails.expectedCompensation}
                  onChange={(e) =>
                    setDraftDetails((p) => ({ ...p, expectedCompensation: e.target.value }))
                  }
                  placeholder="e.g., $130k–$155k / 28 LPA"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  LinkedIn URL
                </label>
                <input
                  type="text"
                  value={draftDetails.linkedinUrl}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, linkedinUrl: e.target.value }))}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  GitHub URL
                </label>
                <input
                  type="text"
                  value={draftDetails.githubUrl}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, githubUrl: e.target.value }))}
                  placeholder="https://github.com/..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Portfolio / Website
                </label>
                <input
                  type="text"
                  value={draftDetails.portfolioUrl}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, portfolioUrl: e.target.value }))}
                  placeholder="https://yourportfolio.dev"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  X / Other Social URL
                </label>
                <input
                  type="text"
                  value={draftDetails.socialUrl || ''}
                  onChange={(e) => setDraftDetails((p) => ({ ...p, socialUrl: e.target.value }))}
                  placeholder="https://x.com/..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Detailed Professional Summary (for Resumes &amp; AI Optimizer)
              </label>
              <textarea
                rows={3}
                value={draftDetails.summary}
                onChange={(e) => setDraftDetails((p) => ({ ...p, summary: e.target.value }))}
                placeholder="Write a 2–4 sentence career summary highlighting domain experience, measurable outcomes, and what you're targeting next..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
              <LexiconCoachBar
                text={draftDetails.summary}
                targetRole={draftDetails.desiredRole || draftDetails.currentRole || profile.targetRole}
                contextLabel="Summary Check"
                compact
                onInsertToken={(tok) =>
                  setDraftDetails((p) => ({
                    ...p,
                    summary: p.summary.trim() ? `${p.summary.trim()} ${tok}` : tok,
                  }))
                }
              />
            </div>

            <div className="auto-grid-sm gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Core Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="Python, TypeScript, SQL, FastAPI, RAG, Docker"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Certifications (comma-separated)
                </label>
                <input
                  type="text"
                  value={certsInput}
                  onChange={(e) => setCertsInput(e.target.value)}
                  placeholder="AWS SAA, PMP, UiPath Advanced"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
            </div>
          </section>

          {/* Experience & Education */}
          <div className="auto-grid-lg gap-6">
            <section className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Building2 className="w-4 h-4 accent-text" />
                  Work Experience ({draftDetails.experiences.length})
                </h2>
                <button
                  type="button"
                  onClick={handleAddExperience}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold accent-soft-bg accent-text rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Role
                </button>
              </div>
              {draftDetails.experiences.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  No work experience entries yet. Add your roles manually or use Auto-Fill from a resume file.
                </p>
              ) : (
                <div className="space-y-3">
                  {draftDetails.experiences.map((exp) => (
                    <div
                      key={exp.id}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="auto-grid-sm gap-2">
                        <input
                          type="text"
                          value={exp.role}
                          onChange={(e) => handleUpdateExperience(exp.id, 'role', e.target.value)}
                          placeholder="Job Title"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={exp.company}
                          onChange={(e) => handleUpdateExperience(exp.id, 'company', e.target.value)}
                          placeholder="Company"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={exp.duration}
                          onChange={(e) =>
                            handleUpdateExperience(exp.id, 'duration', e.target.value)
                          }
                          placeholder="Duration (e.g. Jan 2022 – Present)"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={exp.location}
                          onChange={(e) =>
                            handleUpdateExperience(exp.id, 'location', e.target.value)
                          }
                          placeholder="Location"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={exp.highlights}
                        onChange={(e) =>
                          handleUpdateExperience(exp.id, 'highlights', e.target.value)
                        }
                        placeholder="Key achievements & measurable outcomes (one bullet per line)..."
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                      <LexiconCoachBar
                        text={exp.highlights}
                        targetRole={exp.role || draftDetails.desiredRole || profile.targetRole}
                        contextLabel="Bullets Check"
                        compact
                        onInsertToken={(tok) =>
                          handleUpdateExperience(
                            exp.id,
                            'highlights',
                            exp.highlights.trim() ? `${exp.highlights.trim()}\n• ${tok} ` : `• ${tok} `
                          )
                        }
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveExperience(exp.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 hover:underline"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove Role
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 accent-text" />
                  Education ({draftDetails.education.length})
                </h2>
                <button
                  type="button"
                  onClick={handleAddEducation}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold accent-soft-bg accent-text rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Education
                </button>
              </div>
              {draftDetails.education.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  No education entries yet. Add degrees, bootcamps, or academic credentials.
                </p>
              ) : (
                <div className="space-y-3">
                  {draftDetails.education.map((edu) => (
                    <div
                      key={edu.id}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="auto-grid-sm gap-2">
                        <input
                          type="text"
                          value={edu.degree}
                          onChange={(e) => handleUpdateEducation(edu.id, 'degree', e.target.value)}
                          placeholder="Degree / Program"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={edu.institution}
                          onChange={(e) =>
                            handleUpdateEducation(edu.id, 'institution', e.target.value)
                          }
                          placeholder="University / Institution"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={edu.year}
                          onChange={(e) => handleUpdateEducation(edu.id, 'year', e.target.value)}
                          placeholder="Graduation Year"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={edu.details}
                          onChange={(e) => handleUpdateEducation(edu.id, 'details', e.target.value)}
                          placeholder="Honors, GPA, Relevant Coursework"
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveEducation(edu.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 hover:underline"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove Education
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Save & Sync Footer */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={syncToWorkspace}
                onChange={(e) => setSyncToWorkspace(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Also sync Current Role, Desired Role &amp; Skills with active Workspace</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {confirmClearProfile ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmClearProfile(false)}
                    className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProfile}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                  >
                    Confirm Reset All Data
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearProfile(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset All Data
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
              >
                <Save className="w-3.5 h-3.5" />
                Save Career Profile
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ==================== TAB 2: RESUMES & COVER LETTERS VAULT ==================== */}
      {activeTab === 'documents' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${hub.documents.length})` },
                  { id: 'resume', label: `Resumes (${resumes.length})` },
                  { id: 'cover-letter', label: `Cover Letters (${coverLetters.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDocFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    docFilter === f.id
                      ? 'accent-soft-bg accent-text'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {resumes.length > 0 &&
                (confirmResetAllResumes ? (
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60">
                    <button
                      type="button"
                      onClick={() => setConfirmResetAllResumes(false)}
                      className="px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveResumeAndResetAll(false)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded"
                    >
                      Confirm Reset All
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAllResumes(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Resumes &amp; Reset
                  </button>
                ))}
              <button
                type="button"
                onClick={() => openNewDocForm('resume')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Resume
              </button>
              <button
                type="button"
                onClick={() => openNewDocForm('cover-letter')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Cover Letter
              </button>
            </div>
          </div>

          {/* Add / Edit Document Form */}
          {docFormOpen && (
            <form
              onSubmit={handleSaveDocument}
              className="bg-white dark:bg-[#111827] border-2 accent-solid-border rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {editingDocId ? 'Update Document' : 'Add Resume or Cover Letter'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload a PDF / TXT / MD / image file or paste your text directly to edit and save.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDocFormOpen(false);
                    setEditingDocId(null);
                  }}
                  aria-label="Close document editor"
                  className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="auto-grid-sm gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Document Type
                  </label>
                  <select
                    value={docKind}
                    onChange={(e) => setDocKind(e.target.value as CareerDocumentKind)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="resume">Resume / CV</option>
                    <option value="cover-letter">Cover Letter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Document Title
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder={
                      docKind === 'resume'
                        ? 'e.g., Master Applied AI Resume'
                        : 'e.g., SaaS Engineering Cover Letter'
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Role (optional)
                  </label>
                  <input
                    type="text"
                    value={docTargetRole}
                    onChange={(e) => setDocTargetRole(e.target.value)}
                    placeholder="e.g., Senior AI Engineer"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
              </div>

              {/* File Upload Strip */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Upload File (.pdf, .docx, .txt, .md, .png, .jpg — max 4 MB)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {docFileName
                      ? `Attached: ${docFileName}`
                      : 'PDF, DOCX, text, and images are extracted into editable text and synced automatically.'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {docKind === 'resume' && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoFillProfileOnUpload}
                        onChange={(e) => setAutoFillProfileOnUpload(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Update Profile &amp; Workspace data on save</span>
                    </label>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.markdown,.png,.jpg,.jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadFile(file, 'vault-form');
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
                  >
                    {uploadingFile ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploadingFile ? 'Extracting...' : 'Choose File'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Document Text Content <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={10}
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder={
                    docKind === 'resume'
                      ? 'Paste your full resume text here, or upload a file above...'
                      : 'Paste or write your cover letter here...'
                  }
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
                <LexiconCoachBar
                  text={docContent}
                  targetRole={docTargetRole || draftDetails.desiredRole || profile.targetRole}
                  contextLabel={docKind === 'resume' ? 'Resume Verb & Keyword Scan' : 'Cover Letter Check'}
                  onInsertToken={(tok) =>
                    setDocContent((prev) => (prev.trim() ? `${prev.trim()} ${tok}` : tok))
                  }
                />
              </div>

              {uploadError && (
                <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                  {uploadError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                {docKind === 'resume' ? (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={docMakePrimary}
                      onChange={(e) => setDocMakePrimary(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Set as Primary Active Resume (syncs with ATS Scanner)</span>
                  </label>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDocFormOpen(false);
                      setEditingDocId(null);
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {editingDocId ? 'Save Changes' : 'Save to Vault'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Document Cards Grid */}
          {filteredDocuments.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No resumes or cover letters saved yet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Upload or paste your resume and cover letters to organize multiple role-specific
                  versions, run AI profile optimization, and tailor to any Job Description.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openNewDocForm('resume')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Your First Resume
                </button>
                <button
                  type="button"
                  onClick={() => openNewDocForm('cover-letter')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Cover Letter
                </button>
              </div>
            </div>
          ) : (
            <div className="auto-grid gap-4">
              {filteredDocuments.map((docItem) => (
                <div
                  key={docItem.id}
                  className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded ${
                              docItem.kind === 'resume'
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {docItem.kind === 'resume' ? 'Resume' : 'Cover Letter'}
                          </span>
                          {docItem.isPrimary && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                              <Star className="w-2.5 h-2.5" />
                              Primary Active
                            </span>
                          )}
                          {docItem.source === 'ai-tailored' && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded accent-soft-bg accent-text">
                              AI Tailored
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 mt-1.5 truncate">
                          {docItem.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {docItem.targetRole ? `Target: ${docItem.targetRole} · ` : ''}
                          Updated {new Date(docItem.updatedAt).toLocaleDateString()} ·{' '}
                          {docItem.content.split(/\s+/).filter(Boolean).length} words
                        </p>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-5 font-mono leading-relaxed">
                      {docItem.content}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {docItem.kind === 'resume' && !docItem.isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryResume(docItem)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Star className="w-3 h-3 text-amber-500" />
                          Set Primary
                        </button>
                      )}
                      {docItem.kind === 'resume' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setOptResumeId(docItem.id);
                              if (docItem.targetRole) setOptDesiredRole(docItem.targetRole);
                              setActiveTab('optimizer');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md accent-soft-bg accent-text"
                          >
                            <Sparkles className="w-3 h-3" />
                            Optimize
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBuilderBaseResumeId(docItem.id);
                              if (docItem.targetRole) setBuilderTargetRole(docItem.targetRole);
                              setActiveTab('builder');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <Wand2 className="w-3 h-3" />
                            Tailor to JD
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditDocForm(docItem)}
                        title="Edit document"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(docItem.id, docItem.content)}
                        title="Copy content"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {copiedId === docItem.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const { fileName, paperSize } = exportMarkdownDocumentAsPdf(docItem);
                            onShowToast?.(
                              `Downloaded ATS PDF: ${fileName} (${paperSize.toUpperCase()})`,
                              'success'
                            );
                          } catch {
                            onShowToast?.('Could not generate PDF file.', 'error');
                          }
                        }}
                        title="Download ATS PDF (Selectable Text)"
                        className="px-1.5 py-1 rounded-md text-[10px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70"
                      >
                        PDF
                      </button>
                      <button
                        type="button"
                        disabled={exportingKey === `doc-docx-${docItem.id}`}
                        onClick={async () => {
                          const key = `doc-docx-${docItem.id}`;
                          setExportingKey(key);
                          try {
                            const { fileName, paperSize } =
                              await exportMarkdownDocumentAsDocx(docItem);
                            onShowToast?.(
                              `Downloaded Word file: ${fileName} (${paperSize.toUpperCase()})`,
                              'success'
                            );
                          } catch {
                            onShowToast?.('Could not generate DOCX file.', 'error');
                          } finally {
                            setExportingKey((prev) => (prev === key ? null : prev));
                          }
                        }}
                        title="Download Microsoft Word (.docx)"
                        className="px-1.5 py-1 rounded-md text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 disabled:opacity-50"
                      >
                        DOCX
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `${docItem.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                            docItem.content,
                            'text/markdown;charset=utf-8'
                          )
                        }
                        title="Download Markdown"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteDocId === docItem.id ? (
                        <div className="flex items-center gap-1 ml-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDocId(null)}
                            className="px-2 py-1 text-[11px] text-slate-500"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDocument(docItem.id)}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded whitespace-nowrap"
                          >
                            {docItem.kind === 'resume' && resumes.length === 1
                              ? 'Remove & Reset All'
                              : 'Remove'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDocId(docItem.id)}
                          title="Remove document"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: AI PROFILE & RESUME OPTIMIZER ==================== */}
      {activeTab === 'optimizer' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 accent-text" />
                Optimize Your Profile, Resume &amp; Cover Letter for Your Desired Role
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Benchmarks your profile and documents against Harvard OCS, O*NET, WEF, IEEE/ACM, and
                SHRM competency standards—with 1-click updates back to your profile.
              </p>
            </div>

            <div className="auto-grid-sm gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Desired Role <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={optDesiredRole}
                  onChange={(e) => setOptDesiredRole(e.target.value)}
                  placeholder="e.g., Senior Applied AI Engineer"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Select Resume from Vault
                </label>
                <select
                  value={optResumeId}
                  onChange={(e) => setOptResumeId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Use Career Profile / Pasted Resume</option>
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} {r.isPrimary ? '(Primary)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Select Cover Letter (optional)
                </label>
                <select
                  value={optCoverLetterId}
                  onChange={(e) => setOptCoverLetterId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">None (Generate Cover Letter Blueprint)</option>
                  {coverLetters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!optResumeId && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Optional: Paste Resume Text Directly
                </label>
                <textarea
                  rows={4}
                  value={optCustomResume}
                  onChange={(e) => setOptCustomResume(e.target.value)}
                  placeholder="Paste your resume text here if you haven't saved one in the vault yet..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
            )}

            {optError && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                {optError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Grounded strictly in your real background — zero fabricated metrics.</span>
              </div>
              <button
                type="button"
                onClick={handleRunOptimization}
                disabled={optLoading}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50"
              >
                {optLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Analyzing against Global Standards...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Analyze &amp; Optimize Profile
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Active Optimization Report */}
          {activeReport && (
            <div className="space-y-5">
              {/* Score + Executive Verdict */}
              <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono-num uppercase tracking-wider text-slate-400">
                    Role Benchmark: {activeReport.desiredRole} · {activeReport.resumeTitle}
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {activeReport.executiveVerdict}
                  </p>
                </div>
                <div className="shrink-0 px-5 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Role Match
                  </div>
                  <div
                    className={`font-mono-num text-2xl font-bold mt-0.5 ${
                      activeReport.overallMatchScore >= 75
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : activeReport.overallMatchScore >= 50
                          ? 'accent-text'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {activeReport.overallMatchScore}%
                  </div>
                </div>
              </section>

              {/* 1-Click Apply Upgrades to Career Profile */}
              <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  1-Click Profile Upgrades
                </h3>
                <div className="auto-grid gap-4">
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Optimized Headline
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplySuggestionToProfile(
                            { headline: activeReport.suggestedHeadline },
                            'headline'
                          )
                        }
                        className="text-[11px] font-semibold accent-text hover:underline"
                      >
                        Apply to Profile →
                      </button>
                    </div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {activeReport.suggestedHeadline}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Optimized Professional Summary
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplySuggestionToProfile(
                            { summary: activeReport.suggestedSummary },
                            'summary'
                          )
                        }
                        className="text-[11px] font-semibold accent-text hover:underline"
                      >
                        Apply to Profile →
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeReport.suggestedSummary}
                    </p>
                  </div>
                </div>

                {activeReport.suggestedSkillsToAdd.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Recommended Role Skills to Verify &amp; Highlight
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplySuggestionToProfile(
                            { skills: activeReport.suggestedSkillsToAdd },
                            'recommended skills'
                          )
                        }
                        className="text-xs font-semibold accent-text hover:underline"
                      >
                        + Add All to Profile Skills
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeReport.suggestedSkillsToAdd.map((sk) => (
                        <button
                          key={sk}
                          type="button"
                          onClick={() => handleApplySuggestionToProfile({ skills: [sk] }, sk)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                        >
                          <Plus className="w-3 h-3 accent-text" />
                          {sk}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Strengths & Gaps */}
              <div className="auto-grid gap-4">
                <section className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Role Alignment Strengths
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    {activeReport.roleAlignmentStrengths.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Critical Gaps to Fix
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    {activeReport.criticalGaps.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              {/* Harvard OCS Bullet Rewrites */}
              {activeReport.resumeBulletRewrites.length > 0 && (
                <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Harvard OCS Resume Bullet Upgrades
                  </h3>
                  <div className="space-y-3">
                    {activeReport.resumeBulletRewrites.map((rw, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider accent-text">
                            {rw.principle}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(`rw-${idx}`, rw.improved)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                          >
                            {copiedId === `rw-${idx}` ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            Copy Upgrade
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 line-through">{rw.original}</p>
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {rw.improved}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Cover Letter Suggestions + Institutional Keywords */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Cover Letter Guidance
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeReport.coverLetterFeedback.map((fb, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <ArrowRight className="w-3.5 h-3.5 accent-text shrink-0 mt-0.5" />
                        <span>{fb}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="lg:col-span-7 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 accent-text" />
                      Authoritative Institutional Keywords
                    </h3>
                    <span className="text-[11px] font-mono-num text-slate-400">
                      {activeReport.institutionalKeywords.filter((k) => k.alreadyPresent).length}/
                      {activeReport.institutionalKeywords.length} present
                    </span>
                  </div>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {activeReport.institutionalKeywords.map((kw, idx) => (
                      <div
                        key={`${kw.keyword}-${idx}`}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {kw.keyword}{' '}
                            <span className="font-normal text-[11px] text-slate-400">
                              · {kw.category}
                            </span>
                          </div>
                          <div className="text-[11px] accent-text font-medium">{kw.source}</div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            {kw.whyItMatters}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                            kw.alreadyPresent
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {kw.alreadyPresent ? 'Present' : 'Add'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: AI RESUME BUILDER (JD + GLOBAL INSTITUTIONS) ==================== */}
      {activeTab === 'builder' && (
        <div className="space-y-4">
          {activeHandoffBanner && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/80 dark:bg-indigo-950/30 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-indigo-900 dark:text-indigo-200">
                <Briefcase className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span className="truncate">
                  Loaded from Jobs Hub: <strong>{activeHandoffBanner.title}</strong>
                  {activeHandoffBanner.company ? ` at ${activeHandoffBanner.company}` : ''} — role, company, target keywords, country format &amp; JD are pre-filled.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveHandoffBanner(null)}
                aria-label="Dismiss loaded job banner"
                className="p-1 rounded-md text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {/* Mobile / Tablet Pane Switcher (< 1024px) */}
          <div
            role="tablist"
            aria-label="Resume Builder workspace view"
            className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={builderMobilePane === 'configure'}
              onClick={() => setBuilderMobilePane('configure')}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                builderMobilePane === 'configure'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Configure &amp; JD
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={builderMobilePane === 'preview'}
              onClick={() => setBuilderMobilePane('preview')}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                builderMobilePane === 'preview'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Tailored Preview {activeDraft ? '•' : ''}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 5 COLS: Tailoring Configuration Form */}
          <form
            onSubmit={handleBuildTailoredResume}
            className={`${builderMobilePane === 'configure' ? 'block' : 'hidden lg:block'} lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4`}
          >
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Wand2 className="w-4 h-4 accent-text" />
                AI Tailored Resume Builder
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tailor your resume to any Job Description using keywords and structures from Harvard
                &amp; global institutions—without fabricating experience.
              </p>
            </div>

            <div className="auto-grid-sm gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Role <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={builderTargetRole}
                  onChange={(e) => setBuilderTargetRole(e.target.value)}
                  placeholder="e.g., Senior AI Platform Engineer"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Company (optional)
                </label>
                <input
                  type="text"
                  value={builderCompany}
                  onChange={(e) => setBuilderCompany(e.target.value)}
                  placeholder="e.g., Stripe, SAP, Siemens"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
            </div>

            <CountryResumeFormatPicker
              selectedCountryCode={builderCountryCode}
              selectedFormatId={builderFormatId}
              onSelectCountry={handleSelectBuilderCountry}
              onSelectFormat={handleSelectBuilderFormat}
            />

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Base Resume Source
              </label>
              <select
                value={builderBaseResumeId}
                onChange={(e) => setBuilderBaseResumeId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Build from My Career Profile</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} {r.isPrimary ? '(Primary)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Job Description (paste JD)
              </label>
              <textarea
                rows={5}
                value={builderJd}
                onChange={(e) => setBuilderJd(e.target.value)}
                placeholder="Paste the job responsibilities, qualifications, and preferred skills here..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Extra Keywords to Prioritize (optional, comma-separated)
              </label>
              <input
                type="text"
                value={builderCustomKeywords}
                onChange={(e) => setBuilderCustomKeywords(e.target.value)}
                placeholder="e.g., HIPAA, Multi-Agent Orchestration, Terraform"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            {/* Institutional Keyword Standards Selector */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Global Institutional Keyword Taxonomies
              </div>
              <div className="space-y-1.5">
                {INSTITUTIONAL_FRAMEWORKS.map((fw) => {
                  const active = builderInstitutions.includes(fw.id);
                  return (
                    <button
                      key={fw.id}
                      type="button"
                      onClick={() => toggleInstitution(fw.id)}
                      className={`w-full p-2.5 rounded-lg border text-left transition-colors flex items-start gap-2.5 ${
                        active
                          ? 'accent-solid-border accent-soft-bg'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          active
                            ? 'accent-bg border-transparent text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {fw.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {fw.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {builderError && (
              <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                {builderError}
              </div>
            )}

            <button
              type="submit"
              disabled={builderLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50"
            >
              {builderLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building ATS-Optimized Resume...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Build Tailored Resume
                </>
              )}
            </button>
          </form>

          {/* RIGHT 7 COLS: Live Preview, Keyword Attribution & Draft History */}
          <div className={`${builderMobilePane === 'preview' ? 'block' : 'hidden lg:block'} lg:col-span-7 min-w-0 space-y-5`}>
            {hub.tailoredResumes.length > 1 && (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-center gap-2 overflow-x-auto">
                <Layers className="w-4 h-4 text-slate-400 shrink-0" />
                {hub.tailoredResumes.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setActiveDraft(d)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border ${
                      activeDraft?.id === d.id
                        ? 'accent-solid-border accent-soft-bg accent-text'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {d.companyName ? `${d.targetRole} @ ${d.companyName}` : d.title}
                  </button>
                ))}
              </div>
            )}

            {!activeDraft ? (
              <div className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-2.5">
                <Wand2 className="w-8 h-8 text-slate-400 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Ready to Build Your Tailored Resume
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Choose the country you are applying to, pick an authentic institutional format
                  (Harvard MCS, Cambridge UK CV, Oxford, Stanford, Europass, German Lebenslauf,
                  SEEK Australia, Singapore TAFEP, or LinkedIn Executive), and paste a Job
                  Description to build a localized ATS-safe resume.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Tailoring Metrics & Action Toolbar */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-mono-num text-slate-400">
                        ATS Alignment Lift: {activeDraft.atsMatchBefore}% →{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {activeDraft.atsMatchAfter}%
                        </strong>
                      </div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        {activeDraft.title}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveTailoredToVault(activeDraft)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save to Vault
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeDraft.id, activeDraft.markdownContent)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        {copiedId === activeDraft.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const { fileName, paperSize } = exportTailoredResumeAsPdf(activeDraft);
                            onShowToast?.(
                              `Downloaded ATS PDF: ${fileName} (${paperSize.toUpperCase()})`,
                              'success'
                            );
                          } catch {
                            onShowToast?.('Could not generate ATS PDF.', 'error');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                        ATS PDF
                      </button>
                      <button
                        type="button"
                        disabled={exportingKey === `draft-docx-${activeDraft.id}`}
                        onClick={async () => {
                          const key = `draft-docx-${activeDraft.id}`;
                          setExportingKey(key);
                          try {
                            const { fileName, paperSize } =
                              await exportTailoredResumeAsDocx(activeDraft);
                            onShowToast?.(
                              `Downloaded Word resume: ${fileName} (${paperSize.toUpperCase()})`,
                              'success'
                            );
                          } catch {
                            onShowToast?.('Could not generate Word (.docx) resume.', 'error');
                          } finally {
                            setExportingKey((prev) => (prev === key ? null : prev));
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
                      >
                        {exportingKey === `draft-docx-${activeDraft.id}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        .docx
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareDraftTarget(activeDraft)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        Share &amp; QR
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `${activeDraft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                            activeDraft.markdownContent,
                            'text/markdown;charset=utf-8'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        <Download className="w-3.5 h-3.5" />
                        .md
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `${activeDraft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-printable.html`,
                            buildPrintableResumeHtml(activeDraft),
                            'text/html;charset=utf-8'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      >
                        <Download className="w-3.5 h-3.5" />
                        HTML
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTailoredDraft(activeDraft.id)}
                        title="Remove draft"
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Preview Mode Switcher */}
                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('formatted')}
                      className={`px-2.5 py-1 rounded text-xs font-semibold ${
                        previewMode === 'formatted'
                          ? 'accent-soft-bg accent-text'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Formatted ATS Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('markdown')}
                      className={`px-2.5 py-1 rounded text-xs font-semibold ${
                        previewMode === 'markdown'
                          ? 'accent-soft-bg accent-text'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Markdown Source
                    </button>
                  </div>
                </div>

                {/* Resume Document Preview Card */}
                {previewMode === 'formatted' ? (() => {
                  const activeFmt = getCountryResumeFormat(
                    activeDraft.countryFormatId || activeDraft.templateStyle
                  );
                  const activeCountryProfile = activeDraft.targetCountry
                    ? getCountryResumeProfile(activeDraft.targetCountry)
                    : null;
                  const showPhotoCue =
                    activeFmt.photoDefault === 'traditional' ||
                    activeFmt.photoDefault === 'required';
                  return (
                  <article
                    className={`bg-white text-slate-900 border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-4 ${
                      activeFmt.fontStyle === 'serif' ? 'font-serif' : 'font-sans'
                    }`}
                  >
                    <div className="pb-2 border-b border-slate-100 text-[11px] font-sans text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="font-semibold text-slate-700">
                        {activeCountryProfile?.name || activeDraft.targetCountry || 'Global'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeFmt.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeFmt.paperSize}</span>
                      {activeCountryProfile && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{PHOTO_NORM_LABELS[activeCountryProfile.photoNorm]}</span>
                        </>
                      )}
                    </div>

                    <header
                      className={
                        showPhotoCue
                          ? 'flex items-start justify-between gap-4 text-left'
                          : activeFmt.headerAlign === 'center'
                            ? 'text-center'
                            : 'text-left'
                      }
                    >
                      <div className="min-w-0 flex-1">
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 break-words">
                          {activeDraft.structured.fullName}
                        </h2>
                        {activeDraft.structured.headline && (
                          <p className="text-xs sm:text-sm font-semibold text-slate-700 mt-0.5 break-words">
                            {activeDraft.structured.headline}
                          </p>
                        )}
                        {activeDraft.structured.contactLine && (
                          <p className="text-[11px] text-slate-500 mt-1 break-words">
                            {activeDraft.structured.contactLine}
                          </p>
                        )}
                      </div>
                      {showPhotoCue && (
                        <div className="w-16 h-20 rounded border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-center text-[9px] font-sans text-slate-500 px-1 shrink-0">
                          Optional Photo
                        </div>
                      )}
                    </header>

                    {activeDraft.structured.summary && (
                      <div className="space-y-1">
                        <h3 className="text-[11px] font-bold uppercase tracking-widest border-b border-slate-900 pb-0.5 text-slate-900">
                          {activeFmt.summaryHeading}
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-800">
                          {activeDraft.structured.summary}
                        </p>
                      </div>
                    )}

                    {activeDraft.structured.coreSkills.length > 0 && (
                      <div className="space-y-1">
                        <h3 className="text-[11px] font-bold uppercase tracking-widest border-b border-slate-900 pb-0.5 text-slate-900">
                          {activeFmt.skillsHeading}
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-800">
                          {activeDraft.structured.coreSkills.join(' · ')}
                        </p>
                      </div>
                    )}

                    {activeDraft.structured.experience.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-[11px] font-bold uppercase tracking-widest border-b border-slate-900 pb-0.5 text-slate-900">
                          {activeFmt.experienceHeading}
                        </h3>
                        {activeDraft.structured.experience.map((exp, idx) => (
                          <div key={idx} className="space-y-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-950">
                                {exp.role}
                                {exp.company ? ` — ${exp.company}` : ''}
                              </span>
                              <span className="text-[11px] text-slate-600">
                                {[exp.location, exp.duration].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                            <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800 leading-relaxed">
                              {exp.bullets.map((b, bIdx) => (
                                <li key={bIdx}>{b}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeDraft.structured.education.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-[11px] font-bold uppercase tracking-widest border-b border-slate-900 pb-0.5 text-slate-900">
                          {activeFmt.educationHeading}
                        </h3>
                        {activeDraft.structured.education.map((edu, idx) => (
                          <div key={idx} className="text-xs">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="font-bold text-slate-950">
                                {edu.degree}
                                {edu.institution ? ` — ${edu.institution}` : ''}
                              </span>
                              <span className="text-[11px] text-slate-600">{edu.year}</span>
                            </div>
                            {edu.details && (
                              <p className="text-[11px] text-slate-600 mt-0.5">{edu.details}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {activeDraft.structured.projectsAndCertifications.length > 0 && (
                      <div className="space-y-1">
                        <h3 className="text-[11px] font-bold uppercase tracking-widest border-b border-slate-900 pb-0.5 text-slate-900">
                          {activeFmt.projectsHeading}
                        </h3>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-slate-800">
                          {activeDraft.structured.projectsAndCertifications.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                  );
                })() : (
                  <pre className="bg-slate-950 text-slate-100 rounded-xl p-4 text-xs font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed">
                    {activeDraft.markdownContent}
                  </pre>
                )}

                {/* Applied Institutional Keywords vs Honest JD Gaps */}
                <div className="auto-grid gap-4">
                  <div className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      Applied Keywords &amp; Sources ({activeDraft.appliedKeywords.length})
                    </h4>
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                      {activeDraft.appliedKeywords.map((kw, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {kw.keyword}
                          </div>
                          <div className="accent-text text-[10px] font-medium">{kw.source}</div>
                          <div className="text-slate-500 text-[10px]">{kw.whereUsed}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                      Unverified JD Gaps (Not Fabricated) ({activeDraft.missingJdKeywords.length})
                    </h4>
                    {activeDraft.missingJdKeywords.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        All core JD requirements were backed by your profile!
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {activeDraft.missingJdKeywords.map((gap, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 text-[11px]"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {gap.keyword}{' '}
                              <span className="font-normal text-[10px] text-slate-500">
                                ({gap.source})
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 text-[10px] mt-0.5">
                              {gap.guidance}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: ATS PLAYBOOK, DYNAMIC/STATIC RESUME & XYZ COVER LETTER ==================== */}
      {activeTab === 'ats-playbook' && (
        <CareerAtsPlaybookPanel
          details={draftDetails}
          documents={hub.documents}
          onSaveDocumentToVault={({ kind, title, targetRole, content }) => {
            const now = new Date().toISOString();
            const newDoc: CareerDocumentItem = {
              id: uid('cdoc'),
              kind,
              title,
              targetRole,
              content,
              source: 'ai-tailored',
              isPrimary: kind === 'resume' && resumes.length === 0,
              createdAt: now,
              updatedAt: now,
            };
            commitHubUpdate((prevHub) => ({
              ...prevHub,
              documents: [newDoc, ...prevHub.documents],
            }));
            onShowToast?.(`Saved "${title}" to your Document Vault.`, 'success');
          }}
        />
      )}

      {/* ==================== TAB 6: LINKEDIN 12-STEP SELF-AUDIT & AI STUDIO ==================== */}
      {activeTab === 'linkedin-audit' && (
        <LinkedInAuditStudioPanel
          details={draftDetails}
          documents={hub.documents}
          checklist={hub.linkedInChecklist || {}}
          assets={hub.linkedInAssets || { posts: [] }}
          onToggleStep={(stepId) => {
            commitHubUpdate((prevHub) => ({
              ...prevHub,
              linkedInChecklist: {
                ...(prevHub.linkedInChecklist || {}),
                [stepId]: !prevHub.linkedInChecklist?.[stepId],
              },
            }));
          }}
          onUpdateAssets={(updater) => {
            commitHubUpdate((prevHub) => ({
              ...prevHub,
              linkedInAssets: updater(prevHub.linkedInAssets || { posts: [] }),
            }));
          }}
        />
      )}

      {/* ==================== TAB 7: GLOBAL CAREER & FUTURE SKILLS ADVISOR ==================== */}
      {activeTab === 'future-skills' && (
        <FutureSkillsAdvisorPanel
          details={draftDetails}
          savedReport={hub.futureSkillsReport || null}
          onSaveReport={(report) => {
            commitHubUpdate((prevHub) => ({
              ...prevHub,
              futureSkillsReport: report,
            }));
            if (report) {
              onShowToast?.('Future Skills strategy saved to your workspace.', 'success');
            }
          }}
        />
      )}

      {/* ==================== TAB 8: HARVARD OCS ACTION VERBS, KEYWORDS & WRITING PLAYBOOKS ==================== */}
      {activeTab === 'lexicon' && (
        <CareerLexiconHubPanel
          targetRole={draftDetails.desiredRole || draftDetails.currentRole || profile.targetRole}
          activeResumeText={
            hub.documents.find((d) => d.kind === 'resume' && d.isPrimary)?.content ||
            hub.documents.find((d) => d.kind === 'resume')?.content ||
            profile.savedResumeText ||
            ''
          }
          profileSummary={draftDetails.summary}
          existingSkills={skillsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)}
          onAddSkillsToProfile={(newSkills) => {
            const current = skillsInput
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            const seen = new Set(current.map((s) => s.toLowerCase()));
            const merged = [...current];
            let added = 0;
            for (const s of newSkills) {
              if (!seen.has(s.toLowerCase())) {
                seen.add(s.toLowerCase());
                merged.push(s);
                added += 1;
              }
            }
            if (added === 0) {
              onShowToast?.('Selected keywords are already in your profile skills.', 'success');
              return;
            }
            const nextStr = merged.join(', ');
            setSkillsInput(nextStr);
            setDraftDetails((p) => ({ ...p, skills: merged }));
            commitHubUpdate(
              (prevHub) => ({
                ...prevHub,
                details: { ...prevHub.details, skills: merged },
              }),
              { skills: merged }
            );
            onShowToast?.(`Added ${added} keyword(s) to your Career Profile skills.`, 'success');
          }}
          onInsertIntoSummary={(verbText) => {
            const nextSummary = draftDetails.summary.trim()
              ? `${draftDetails.summary.trim()} ${verbText}`
              : verbText;
            setDraftDetails((p) => ({ ...p, summary: nextSummary }));
            onShowToast?.(`Inserted "${verbText}" into Profile Summary draft.`, 'success');
          }}
          onShowToast={onShowToast}
        />
      )}

      {shareDraftTarget && (
        <PublicShareModal
          open={Boolean(shareDraftTarget)}
          onClose={() => setShareDraftTarget(null)}
          refKey={`resume:${shareDraftTarget.id}`}
          defaultSlugBase={slugifyShareBase(
            `${shareDraftTarget.structured?.fullName || profile.name}-${shareDraftTarget.targetRole || 'resume'}`
          )}
          buildPayload={(slug) =>
            buildTailoredResumeSharePayload(shareDraftTarget, slug, {
              location: hub.details?.location || '',
              email: hub.details?.email || '',
              githubUrl: hub.details?.githubUrl || '',
              linkedinUrl: hub.details?.linkedinUrl || '',
            })
          }
          onShowToast={onShowToast}
        />
      )}
    </div>
  );
}
