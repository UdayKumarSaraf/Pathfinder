import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Kanban,
  List,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Unplug,
  Upload,
  X,
  ArrowUpRight,
  AlertCircle,
  CheckCircle2,
  Link2,
  FileSearch,
  Send,
  Mic,
  Wand2,
  Bookmark,
  BarChart3,
  CalendarPlus,
  CheckSquare,
  Scale,
} from 'lucide-react';
import {
  JobHandoffTarget,
  JobHubState,
  JobSource,
  JobStage,
  JobWorkMode,
  TrackedJobItem,
  WorkspaceProfile,
} from '../types';
import { useAuth } from '../context/AuthContext';
import {
  WorkspaceApiError,
  createGoogleTaskReminder,
  getGmailMessageDetail,
  listGmailMessages,
} from '../services/googleWorkspace';
import { parseJobsWithAI } from '../services/aiClient';
import { downloadTextFile, uid } from '../utils/workspaceHelpers';
import {
  GMAIL_SYNC_PLATFORM_META,
  GmailSyncPlatform,
  JOB_SOURCE_LABELS,
  JOB_STAGE_META,
  ResumeMatchResult,
  ResumeMatchTier,
  STAGE_ORDER,
  TIME_BUCKET_META,
  TimeBucketId,
  assignTargetRoleBucket,
  buildAllJobBoardLaunchers,
  buildGmailSyncQuery,
  buildJobDedupeKey,
  buildLinkedInJobSearchUrl,
  buildNaukriJobSearchUrl,
  classifyTimeBucket,
  computeResumeJobMatch,
  deriveDefaultTargetRoles,
  exportJobsToCsv,
  formatRelativeJobDate,
  getResumeTextAndSkills,
  parseJobsCsv,
  sanitizeHttpUrl,
} from '../utils/jobTrackerEngine';
import { ModalPortal } from './ModalPortal';
import { JobClipperModal } from './JobClipperModal';
import { parseClippedJobFromSearchParams } from '../utils/jobClipperKit';
import { JobFunnelAnalyticsPanel } from './JobFunnelAnalyticsPanel';
import { OfferComparatorPanel } from './OfferComparatorPanel';
import {
  addDaysYmd,
  buildGoogleCalendarFollowUpUrl,
  computeJobFunnelAnalytics,
  downloadFollowUpIcs,
} from '../utils/jobAnalyticsAndCalendar';
import {
  assessJobFreshnessAndRisk,
  parseAndNormalizeSalary,
} from '../utils/ghostJobAndSalary';

interface LinkedInNaukriHubViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
  onHandoffJob?: (job: TrackedJobItem, target: JobHandoffTarget) => void;
}

interface LinkedInOAuthStatus {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  profile: {
    sub: string;
    name: string;
    email: string;
    picture: string;
    connectedAt: string;
  } | null;
}

type ViewMode = 'table' | 'board' | 'timeline' | 'analytics' | 'compare';
type SortMode = 'newest' | 'match' | 'updated' | 'company';
type AddModalTab = 'paste' | 'manual' | 'csv';

function createEmptyJobHub(profile: WorkspaceProfile): JobHubState {
  return {
    jobs: [],
    targetRoles: deriveDefaultTargetRoles(profile),
    selectedResumeId: '',
    syncedGmailMessageIds: [],
  };
}

export function LinkedInNaukriHubView({
  profile,
  onUpdateProfile,
  onShowToast,
  onHandoffJob,
}: LinkedInNaukriHubViewProps) {
  const {
    googleAccessToken,
    hasGoogleWorkspaceAccess,
    connectGoogleWorkspace,
    clearGoogleAccessToken,
  } = useAuth();

  const jobHub = useMemo<JobHubState>(() => {
    const existing = profile.jobHub;
    if (existing) {
      return {
        ...existing,
        jobs: existing.jobs || [],
        targetRoles:
          existing.targetRoles && existing.targetRoles.length > 0
            ? existing.targetRoles
            : deriveDefaultTargetRoles(profile),
        syncedGmailMessageIds: existing.syncedGmailMessageIds || [],
      };
    }
    return createEmptyJobHub(profile);
  }, [profile]);

  const commitJobHub = useCallback(
    (updater: (prev: JobHubState) => JobHubState) => {
      onUpdateProfile((prev) => {
        const base = prev.jobHub
          ? {
              ...prev.jobHub,
              jobs: prev.jobHub.jobs || [],
              targetRoles:
                prev.jobHub.targetRoles && prev.jobHub.targetRoles.length > 0
                  ? prev.jobHub.targetRoles
                  : deriveDefaultTargetRoles(prev),
              syncedGmailMessageIds: prev.jobHub.syncedGmailMessageIds || [],
            }
          : createEmptyJobHub(prev);
        return {
          ...prev,
          jobHub: updater(base),
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [onUpdateProfile]
  );

  // LinkedIn OAuth status
  const [liStatus, setLiStatus] = useState<LinkedInOAuthStatus | null>(null);
  const [liLoading, setLiLoading] = useState(false);
  const [liError, setLiError] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);

  const fetchLinkedInStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/oauth/linkedin/status', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as LinkedInOAuthStatus;
      setLiStatus(data);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    fetchLinkedInStatus();
  }, [fetchLinkedInStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      const data = event.data as { type?: string; error?: string } | null;
      if (!data?.type) return;
      if (data.type === 'LINKEDIN_OAUTH_SUCCESS') {
        setLiLoading(false);
        setLiError(null);
        fetchLinkedInStatus();
        onShowToast?.('LinkedIn account connected.', 'success');
      } else if (data.type === 'LINKEDIN_OAUTH_ERROR') {
        setLiLoading(false);
        setLiError(data.error || 'LinkedIn connection failed.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [fetchLinkedInStatus, onShowToast]);

  const handleConnectLinkedIn = async () => {
    setLiLoading(true);
    setLiError(null);
    try {
      const res = await fetch('/api/oauth/linkedin/url', { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setLiError(
          data.error ||
            'Configure LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in Settings > Secrets to enable LinkedIn sign-in.'
        );
        setLiLoading(false);
        return;
      }
      const popup = window.open(data.url, 'pf_linkedin_oauth', 'width=600,height=700');
      if (!popup) {
        setLiError('Popup blocked by browser. Please allow popups for this site and try again.');
        setLiLoading(false);
        return;
      }
      popupRef.current = popup;
      const poll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(poll);
          popupRef.current = null;
          setLiLoading(false);
          fetchLinkedInStatus();
        }
      }, 600);
    } catch {
      setLiError('Unable to reach LinkedIn OAuth endpoint.');
      setLiLoading(false);
    }
  };

  const handleDisconnectLinkedIn = async () => {
    try {
      await fetch('/api/oauth/linkedin/logout', { method: 'POST', credentials: 'include' });
      setLiStatus((prev) => (prev ? { ...prev, connected: false, profile: null } : prev));
      onShowToast?.('LinkedIn disconnected.');
    } catch {
      setLiError('Could not disconnect LinkedIn.');
    }
  };

  // Gmail Auto-Sync across LinkedIn, Naukri, India Tech stack & Indeed
  const [syncPlatform, setSyncPlatform] = useState<GmailSyncPlatform>('all');
  const [syncWindowDays, setSyncWindowDays] = useState<7 | 30 | 90>(30);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const resumeDocs = useMemo(
    () => (profile.careerProfileHub?.documents || []).filter((d) => d.kind === 'resume'),
    [profile.careerProfileHub?.documents]
  );

  const activeResumeInfo = useMemo(
    () => getResumeTextAndSkills(profile, jobHub.selectedResumeId),
    [profile, jobHub.selectedResumeId]
  );

  const mergeParsedJobs = useCallback(
    (
      incoming: Omit<TrackedJobItem, 'id' | 'createdAt' | 'updatedAt'>[],
      gmailIdsSeen: string[] = []
    ): { added: number; updated: number } => {
      let added = 0;
      let updated = 0;
      const now = new Date().toISOString();

      commitJobHub((prev) => {
        const nextJobs = [...prev.jobs];
        const keyToIndex = new Map<string, number>();
        nextJobs.forEach((j, idx) => keyToIndex.set(buildJobDedupeKey(j), idx));
        const gmailIdSet = new Set(prev.syncedGmailMessageIds || []);

        for (const item of incoming) {
          const temp: TrackedJobItem = {
            ...item,
            id: uid('job'),
            createdAt: now,
            updatedAt: now,
          };
          const key = buildJobDedupeKey(temp);
          const existingIdx = keyToIndex.get(key);
          if (existingIdx !== undefined) {
            const existing = nextJobs[existingIdx];
            const existingOrder = JOB_STAGE_META[existing.stage]?.order ?? 0;
            const nextOrder = JOB_STAGE_META[item.stage]?.order ?? 0;
            const shouldAdvance = nextOrder > existingOrder && existing.stage !== 'archived';
            nextJobs[existingIdx] = {
              ...existing,
              stage: shouldAdvance ? item.stage : existing.stage,
              url: existing.url || item.url,
              salary: existing.salary || item.salary,
              location: existing.location || item.location,
              requiredSkills:
                existing.requiredSkills.length >= item.requiredSkills.length
                  ? existing.requiredSkills
                  : item.requiredSkills,
              recruiterName: existing.recruiterName || item.recruiterName,
              emailSubject: existing.emailSubject || item.emailSubject,
              updatedAt: now,
            };
            updated += 1;
          } else {
            keyToIndex.set(key, nextJobs.length);
            nextJobs.unshift(temp);
            added += 1;
          }
        }

        for (const gid of gmailIdsSeen) gmailIdSet.add(gid);

        return {
          ...prev,
          jobs: nextJobs.slice(0, 300),
          syncedGmailMessageIds: Array.from(gmailIdSet).slice(-500),
          lastGmailSyncAt: gmailIdsSeen.length > 0 ? now : prev.lastGmailSyncAt,
          lastGmailSyncSummary:
            gmailIdsSeen.length > 0
              ? `Scanned ${gmailIdsSeen.length} new email${gmailIdsSeen.length === 1 ? '' : 's'} · ${added} added · ${updated} updated`
              : prev.lastGmailSyncSummary,
        };
      });

      return { added, updated };
    },
    [commitJobHub]
  );

  // Auto-ingest jobs sent from the 1-Click Bookmarklet or Chrome/Edge Extension (/jobs?clip=1&...)
  const clipHandledRef = useRef(false);
  useEffect(() => {
    if (clipHandledRef.current || typeof window === 'undefined') return;
    if (!window.location.search.includes('clip=1')) return;
    clipHandledRef.current = true;
    const clipped = parseClippedJobFromSearchParams(window.location.search);
    window.history.replaceState({}, '', window.location.pathname);
    if (!clipped) return;
    const { added } = mergeParsedJobs([clipped]);
    onShowToast?.(
      added > 0
        ? `Clipped "${clipped.title}" (${clipped.company}) into your Jobs Hub.`
        : `Updated existing job "${clipped.title}" (${clipped.company}).`,
      'success'
    );
  }, [mergeParsedJobs, onShowToast]);

  const handleGmailSync = async () => {
    setSyncError(null);
    let token = googleAccessToken;
    if (!token || !hasGoogleWorkspaceAccess) {
      setSyncLoading(true);
      try {
        token = await connectGoogleWorkspace();
      } catch (err) {
        setSyncLoading(false);
        setSyncError(
          err instanceof Error ? err.message : 'Google Workspace connection was cancelled.'
        );
        return;
      }
    }
    if (!token) {
      setSyncLoading(false);
      setSyncError(
        'Connect Google Gmail first to auto-sync alerts from LinkedIn, Naukri, India tech boards, and Indeed.'
      );
      return;
    }

    setSyncLoading(true);
    try {
      const q = buildGmailSyncQuery(syncPlatform, syncWindowDays);
      const summaries = await listGmailMessages(token, { q, maxResults: 15 });
      const alreadySynced = new Set(jobHub.syncedGmailMessageIds || []);
      const fresh = summaries.filter((m) => !alreadySynced.has(m.id));
      const platformMeta = GMAIL_SYNC_PLATFORM_META[syncPlatform];

      if (fresh.length === 0) {
        const msg =
          summaries.length === 0
            ? `No ${platformMeta.shortLabel} emails found in the last ${syncWindowDays} days.`
            : `All ${summaries.length} recent ${platformMeta.shortLabel} emails are already synced.`;
        commitJobHub((prev) => ({
          ...prev,
          lastGmailSyncAt: new Date().toISOString(),
          lastGmailSyncSummary: msg,
        }));
        onShowToast?.(msg);
        return;
      }

      const details = await Promise.all(
        fresh.slice(0, 12).map((m) => getGmailMessageDetail(token!, m.id).catch(() => null))
      );
      const validDetails = details.filter((d): d is NonNullable<typeof d> => Boolean(d));
      const payloadItems = validDetails.map((d) => ({
        subject: d.subject,
        from: d.from,
        date: d.date,
        body: d.bodyText.slice(0, 2600),
      }));

      const parsed = await parseJobsWithAI({
        sourceHint:
          syncPlatform === 'linkedin' || syncPlatform === 'naukri' ? syncPlatform : 'auto',
        targetRoles: jobHub.targetRoles,
        resumeSkills: activeResumeInfo.skills,
        items: payloadItems,
      });

      const normalized = parsed.jobs.map((j) => ({
        title: j.title,
        company: j.company,
        source: j.source as JobSource,
        stage: j.stage as JobStage,
        location: j.location,
        workMode: j.workMode as JobWorkMode,
        salary: j.salary,
        url: sanitizeHttpUrl(j.url),
        postedAt: j.postedAt,
        requiredSkills: j.requiredSkills,
        descriptionSnippet: j.descriptionSnippet,
        roleBucket: j.suggestedRoleBucket || undefined,
        recruiterName: j.recruiterName || undefined,
        emailSubject: j.emailSubject || undefined,
        gmailMessageId: validDetails.length === 1 ? validDetails[0].id : undefined,
      }));

      const { added, updated } = mergeParsedJobs(
        normalized,
        validDetails.map((d) => d.id)
      );
      onShowToast?.(
        `Synced ${validDetails.length} emails: ${added} new job${added === 1 ? '' : 's'} added, ${updated} updated.`,
        'success'
      );
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.isAuthError) {
        clearGoogleAccessToken();
        setSyncError('Gmail session expired. Please click Sync Gmail Alerts again to reconnect.');
      } else {
        setSyncError(err instanceof Error ? err.message : 'Unable to sync Gmail alerts right now.');
      }
    } finally {
      setSyncLoading(false);
    }
  };

  // Filters, sorting, and view mode
  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<TimeBucketId>('all');
  const [matchFilter, setMatchFilter] = useState<ResumeMatchTier>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | JobSource>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<'all' | JobStage>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  // Target Role quick-add
  const [newRoleInput, setNewRoleInput] = useState('');
  const handleAddTargetRole = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newRoleInput.trim().slice(0, 60);
    if (!clean) return;
    if (jobHub.targetRoles.some((r) => r.toLowerCase() === clean.toLowerCase())) {
      setNewRoleInput('');
      return;
    }
    commitJobHub((prev) => ({
      ...prev,
      targetRoles: [...prev.targetRoles, clean].slice(0, 12),
    }));
    setNewRoleInput('');
  };

  const handleRemoveTargetRole = (role: string) => {
    commitJobHub((prev) => ({
      ...prev,
      targetRoles: prev.targetRoles.filter((r) => r !== role),
    }));
    if (roleFilter === role) setRoleFilter('all');
  };

  // Computed match & role buckets for all jobs
  const { matchMap, roleBucketMap } = useMemo(() => {
    const mMap = new Map<string, ResumeMatchResult>();
    const rMap = new Map<string, string>();
    for (const job of jobHub.jobs) {
      mMap.set(
        job.id,
        computeResumeJobMatch(job, activeResumeInfo.text, activeResumeInfo.skills)
      );
      rMap.set(job.id, assignTargetRoleBucket(job, jobHub.targetRoles));
    }
    return { matchMap: mMap, roleBucketMap: rMap };
  }, [jobHub.jobs, jobHub.targetRoles, activeResumeInfo.text, activeResumeInfo.skills]);

  const roleOptions = useMemo(() => {
    const set = new Set<string>(jobHub.targetRoles);
    roleBucketMap.forEach((v) => set.add(v));
    return Array.from(set);
  }, [jobHub.targetRoles, roleBucketMap]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = jobHub.jobs.filter((job) => {
      if (sourceFilter !== 'all' && job.source !== sourceFilter) return false;
      if (stageFilter !== 'all' && job.stage !== stageFilter) return false;
      if (timeFilter !== 'all' && classifyTimeBucket(job.postedAt) !== timeFilter) return false;
      const m = matchMap.get(job.id);
      if (matchFilter !== 'all' && m?.tier !== matchFilter) return false;
      const bucket = roleBucketMap.get(job.id) || 'Other Roles';
      if (roleFilter !== 'all' && bucket !== roleFilter) return false;
      if (q) {
        const hay = `${job.title} ${job.company} ${job.location} ${job.requiredSkills.join(' ')} ${job.notes || ''} ${job.descriptionSnippet || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortMode === 'match') {
        return (matchMap.get(b.id)?.matchPct ?? 0) - (matchMap.get(a.id)?.matchPct ?? 0);
      }
      if (sortMode === 'updated') {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (sortMode === 'company') {
        return a.company.localeCompare(b.company);
      }
      return (b.postedAt || b.createdAt).localeCompare(a.postedAt || a.createdAt);
    });
    return list;
  }, [
    jobHub.jobs,
    sourceFilter,
    stageFilter,
    timeFilter,
    matchFilter,
    roleFilter,
    searchQuery,
    sortMode,
    matchMap,
    roleBucketMap,
  ]);

  // KPI metrics
  const kpis = useMemo(() => {
    const total = jobHub.jobs.length;
    const activeApps = jobHub.jobs.filter((j) =>
      ['applied', 'viewed', 'interview', 'offer'].includes(j.stage)
    ).length;
    const strongMatches = jobHub.jobs.filter((j) => matchMap.get(j.id)?.tier === 'strong').length;
    const thisWeek = jobHub.jobs.filter((j) =>
      ['24h', '3d', '7d'].includes(classifyTimeBucket(j.postedAt))
    ).length;
    return { total, activeApps, strongMatches, thisWeek };
  }, [jobHub.jobs, matchMap]);

  // Add / Import Modal
  const [addOpen, setAddOpen] = useState(false);
  const [clipperOpen, setClipperOpen] = useState(false);
  const [taskBusyJobId, setTaskBusyJobId] = useState<string | null>(null);
  const [addTab, setAddTab] = useState<AddModalTab>('paste');
  const [pasteText, setPasteText] = useState('');
  const [pasteSourceHint, setPasteSourceHint] = useState<'auto' | 'linkedin' | 'naukri'>('auto');
  const [pasteLoading, setPasteLoading] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  const [manTitle, setManTitle] = useState('');
  const [manCompany, setManCompany] = useState('');
  const [manSource, setManSource] = useState<JobSource>('linkedin');
  const [manStage, setManStage] = useState<JobStage>('saved');
  const [manLocation, setManLocation] = useState('');
  const [manWorkMode, setManWorkMode] = useState<JobWorkMode>('hybrid');
  const [manSalary, setManSalary] = useState('');
  const [manUrl, setManUrl] = useState('');
  const [manSkills, setManSkills] = useState('');
  const [manPostedAt, setManPostedAt] = useState(new Date().toISOString().slice(0, 10));
  const [manRoleBucket, setManRoleBucket] = useState('');
  const [manNotes, setManNotes] = useState('');

  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const handleSmartPasteImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) {
      setPasteError('Paste a LinkedIn or Naukri job description, alert email, or list of roles.');
      return;
    }
    setPasteLoading(true);
    setPasteError(null);
    try {
      const result = await parseJobsWithAI({
        rawText: pasteText.trim(),
        sourceHint: pasteSourceHint,
        targetRoles: jobHub.targetRoles,
        resumeSkills: activeResumeInfo.skills,
      });
      if (result.jobs.length === 0) {
        setPasteError('No job listings were detected in that text. Try pasting the full job post or alert email.');
        return;
      }
      const { added, updated } = mergeParsedJobs(
        result.jobs.map((j) => ({
          title: j.title,
          company: j.company,
          source: j.source as JobSource,
          stage: j.stage as JobStage,
          location: j.location,
          workMode: j.workMode as JobWorkMode,
          salary: j.salary,
          url: sanitizeHttpUrl(j.url),
          postedAt: j.postedAt,
          requiredSkills: j.requiredSkills,
          descriptionSnippet: j.descriptionSnippet,
          roleBucket: j.suggestedRoleBucket || undefined,
          recruiterName: j.recruiterName || undefined,
          emailSubject: j.emailSubject || undefined,
        }))
      );
      setPasteText('');
      setAddOpen(false);
      onShowToast?.(
        `Imported ${added} job${added === 1 ? '' : 's'}${updated ? `, updated ${updated}` : ''}.`,
        'success'
      );
    } catch (err) {
      setPasteError(err instanceof Error ? err.message : 'Unable to parse job listings.');
    } finally {
      setPasteLoading(false);
    }
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manTitle.trim() || !manCompany.trim()) return;
    const now = new Date().toISOString();
    const newJob: TrackedJobItem = {
      id: uid('job'),
      title: manTitle.trim(),
      company: manCompany.trim(),
      source: manSource,
      stage: manStage,
      location: manLocation.trim(),
      workMode: manWorkMode,
      salary: manSalary.trim(),
      url: sanitizeHttpUrl(manUrl),
      postedAt: manPostedAt || now.slice(0, 10),
      appliedAt: manStage === 'applied' ? now.slice(0, 10) : undefined,
      requiredSkills: manSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 14),
      roleBucket: manRoleBucket || undefined,
      notes: manNotes.trim(),
      createdAt: now,
      updatedAt: now,
    };
    commitJobHub((prev) => ({
      ...prev,
      jobs: [newJob, ...prev.jobs].slice(0, 300),
    }));
    setManTitle('');
    setManCompany('');
    setManLocation('');
    setManSalary('');
    setManUrl('');
    setManSkills('');
    setManNotes('');
    setAddOpen(false);
    onShowToast?.(`Added "${newJob.title}" at ${newJob.company}.`, 'success');
  };

  const handleCsvUpload = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseJobsCsv(text);
      if (parsed.length === 0) {
        setCsvFeedback('Could not find Title or Company columns in that CSV file.');
        return;
      }
      const { added, updated } = mergeParsedJobs(
        parsed.map(({ id: _i, createdAt: _c, updatedAt: _u, ...rest }) => rest)
      );
      setCsvFeedback(`Imported ${added} new job${added === 1 ? '' : 's'} (${updated} updated).`);
      onShowToast?.(`CSV import complete: ${added} added.`, 'success');
    } catch {
      setCsvFeedback('Failed to read the selected CSV file.');
    }
  };

  const handleUpdateJob = (jobId: string, patch: Partial<TrackedJobItem>) => {
    const now = new Date().toISOString();
    commitJobHub((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              ...patch,
              appliedAt:
                patch.stage === 'applied' && !j.appliedAt ? now.slice(0, 10) : j.appliedAt,
              updatedAt: now,
            }
          : j
      ),
    }));
  };

  const handleDeleteJob = (jobId: string) => {
    commitJobHub((prev) => ({
      ...prev,
      jobs: prev.jobs.filter((j) => j.id !== jobId),
    }));
    if (selectedJobId === jobId) setSelectedJobId(null);
    onShowToast?.('Removed job from tracker.');
  };

  const handlePushToDailyTracker = (job: TrackedJobItem) => {
    onUpdateProfile((prev) => {
      const cols = prev.tracker?.columns || [];
      const newValues: Record<string, string> = {};
      cols.forEach((col, idx) => {
        const label = col.label.toLowerCase();
        if (label.includes('company') || label.includes('org') || idx === 0) {
          newValues[col.key] = job.company;
        } else if (label.includes('role') || label.includes('title') || label.includes('position')) {
          newValues[col.key] = job.title;
        } else if (label.includes('source') || label.includes('channel') || label.includes('platform')) {
          newValues[col.key] = JOB_SOURCE_LABELS[job.source];
        } else if (label.includes('status') || label.includes('stage')) {
          newValues[col.key] = JOB_STAGE_META[job.stage].label;
        } else if (label.includes('date') || label.includes('follow')) {
          newValues[col.key] = job.followUpDate || job.postedAt;
        } else if (label.includes('note') || label.includes('next')) {
          const match = matchMap.get(job.id);
          newValues[col.key] = `${match?.matchPct ?? 0}% match · ${job.notes || job.location || ''}`.trim();
        } else if (label.includes('link') || label.includes('url')) {
          newValues[col.key] = job.url || '';
        }
      });

      return {
        ...prev,
        tracker: {
          ...prev.tracker,
          rows: [
            { id: uid('row'), values: newValues },
            ...(prev.tracker?.rows || []),
          ],
        },
        jobHub: prev.jobHub
          ? {
              ...prev.jobHub,
              jobs: prev.jobHub.jobs.map((j) =>
                j.id === job.id ? { ...j, pushedToTracker: true } : j
              ),
            }
          : prev.jobHub,
        updatedAt: new Date().toISOString(),
      };
    });
    onShowToast?.(`Sent "${job.title}" to Daily Focus & Tracker.`, 'success');
  };

  const funnelAnalytics = useMemo(
    () => computeJobFunnelAnalytics(jobHub.jobs, matchMap),
    [jobHub.jobs, matchMap]
  );

  const handleAddGoogleTask = async (job: TrackedJobItem) => {
    setTaskBusyJobId(job.id);
    try {
      let token = googleAccessToken;
      if (!token || !hasGoogleWorkspaceAccess) {
        token = await connectGoogleWorkspace();
      }
      if (!token) {
        throw new Error('Google sign-in is required to create a Google Task.');
      }
      const dueYmd = job.followUpDate || addDaysYmd(5);
      const matchPct = matchMap.get(job.id)?.matchPct;
      await createGoogleTaskReminder(token, {
        title: `Follow up: ${job.title} — ${job.company}`,
        dueYmd,
        notes: [
          `Source: ${JOB_SOURCE_LABELS[job.source]}`,
          matchPct !== undefined ? `Resume Match: ${matchPct}%` : '',
          job.url ? `Posting: ${sanitizeHttpUrl(job.url)}` : '',
          job.notes || '',
        ]
          .filter(Boolean)
          .join('\n'),
      });
      if (!job.followUpDate) {
        handleUpdateJob(job.id, { followUpDate: dueYmd });
      }
      onShowToast?.(`Added follow-up task to Google Tasks (due ${dueYmd}).`, 'success');
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.isAuthError) {
        clearGoogleAccessToken();
      }
      onShowToast?.(
        err instanceof Error ? err.message : 'Could not create Google Task reminder.',
        'error'
      );
    } finally {
      setTaskBusyJobId((prev) => (prev === job.id ? null : prev));
    }
  };

  // Ghost-job / staleness risk map
  const freshnessMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof assessJobFreshnessAndRisk>>();
    for (const job of jobHub.jobs) {
      map.set(job.id, assessJobFreshnessAndRisk(job));
    }
    return map;
  }, [jobHub.jobs]);

  // Detail modal
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const selectedJob = useMemo(
    () => jobHub.jobs.find((j) => j.id === selectedJobId) || null,
    [jobHub.jobs, selectedJobId]
  );

  // Quick search launcher values
  const primaryRoleForSearch =
    (roleFilter !== 'all' && roleFilter !== 'Other Roles' ? roleFilter : jobHub.targetRoles[0]) ||
    profile.targetRole ||
    '';
  const defaultLocForSearch = profile.careerProfileHub?.details?.location || '';

  return (
    <div className="space-y-5 @container">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            LinkedIn &amp; Naukri Jobs Hub
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Track every alert, application, and recruiter thread in one workspace—categorized by
            time, resume content match, and the roles you want to apply for.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setClipperOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Bookmark className="w-3.5 h-3.5" />
            1-Click Clipper
          </button>
          <button
            type="button"
            onClick={() => {
              const csv = exportJobsToCsv(filteredJobs, matchMap, roleBucketMap);
              downloadTextFile(
                `pathfinder-jobs-${new Date().toISOString().slice(0, 10)}.csv`,
                csv,
                'text/csv;charset=utf-8'
              );
            }}
            disabled={filteredJobs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setAddTab('paste');
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add / Import Jobs
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="auto-grid-sm gap-3">
        {[
          { label: 'Total Tracked', value: kpis.total, sub: 'LinkedIn, Naukri & direct' },
          { label: 'Active Pipeline', value: kpis.activeApps, sub: 'Applied, viewed & interviews' },
          { label: 'Strong Resume Fit', value: kpis.strongMatches, sub: '≥75% skill & title match' },
          { label: 'Added This Week', value: kpis.thisWeek, sub: 'Posted in last 7 days' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {stat.label}
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {stat.value}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {stat.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Connections Bar: LinkedIn OAuth + Gmail Auto-Sync + Naukri Direct */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* LinkedIn OAuth Card */}
        <section className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#0A66C2]" />
                LinkedIn Account (OAuth 2.0)
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {liStatus?.connected ? 'Connected' : 'Not connected'}
              </span>
            </div>
            {liStatus?.connected && liStatus.profile ? (
              <div className="flex items-center gap-2.5 pt-1">
                {liStatus.profile.picture && (
                  <img
                    src={liStatus.profile.picture}
                    alt={liStatus.profile.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {liStatus.profile.name}
                  </div>
                  {liStatus.profile.email && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {liStatus.profile.email}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Connect your official LinkedIn identity via OpenID Connect. Because LinkedIn does
                not expose saved jobs via public API, use Gmail Auto-Sync below or Smart Paste to
                track applications and alerts automatically.
              </p>
            )}
            {liError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-start gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="break-words">{liError}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {liStatus?.connected ? (
              <button
                type="button"
                onClick={handleDisconnectLinkedIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Unplug className="w-3.5 h-3.5" />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectLinkedIn}
                disabled={liLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0A66C2] hover:bg-[#004182] rounded-lg disabled:opacity-50"
              >
                {liLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                Connect LinkedIn
              </button>
            )}
            <a
              href={buildLinkedInJobSearchUrl(primaryRoleForSearch, defaultLocForSearch, '7d')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium accent-text hover:underline whitespace-nowrap"
            >
              Browse LinkedIn Jobs
              <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
        </section>

        {/* Gmail Auto-Sync Card (LinkedIn, Naukri, India Tech & Indeed) */}
        <section className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 accent-text" />
                Gmail Auto-Sync (All Boards)
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {hasGoogleWorkspaceAccess ? 'Gmail Ready' : 'Sign in needed'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Scans job alerts, confirmations, recruiter messages, and interview invites from{' '}
              <strong className="font-semibold">
                {GMAIL_SYNC_PLATFORM_META[syncPlatform].description}
              </strong>{' '}
              in your Gmail inbox.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={syncPlatform}
                onChange={(e) => setSyncPlatform(e.target.value as GmailSyncPlatform)}
                aria-label="Sync platform filter"
                className="max-w-full px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                {(Object.keys(GMAIL_SYNC_PLATFORM_META) as GmailSyncPlatform[]).map((key) => (
                  <option key={key} value={key}>
                    {GMAIL_SYNC_PLATFORM_META[key].label}
                  </option>
                ))}
              </select>
              <select
                value={syncWindowDays}
                onChange={(e) => setSyncWindowDays(Number(e.target.value) as 7 | 30 | 90)}
                aria-label="Sync time window"
                className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                <option value={7}>Last 7 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={90}>Last 90 Days</option>
              </select>
            </div>
            {jobHub.lastGmailSyncSummary && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {jobHub.lastGmailSyncSummary}
              </p>
            )}
            {syncError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-start gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="break-words">{syncError}</span>
              </p>
            )}
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleGmailSync}
              disabled={syncLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50"
            >
              {syncLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {syncLoading
                ? 'Scanning Inbox…'
                : hasGoogleWorkspaceAccess
                  ? 'Sync Gmail Alerts'
                  : 'Connect Gmail & Sync'}
            </button>
          </div>
        </section>

        {/* Naukri Direct & Quick Launch Card */}
        <section className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Naukri Integration &amp; Bulk Import
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Naukri does not provide a public OAuth API for personal accounts. Track every Naukri
              alert and recruiter update automatically via Gmail Auto-Sync, paste any job page with
              AI extraction, or upload a CSV sheet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setPasteSourceHint('naukri');
                setAddTab('paste');
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Sparkles className="w-3.5 h-3.5 accent-text" />
              Paste Naukri / LinkedIn
            </button>
            <a
              href={buildNaukriJobSearchUrl(primaryRoleForSearch, defaultLocForSearch, 7)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium accent-text hover:underline whitespace-nowrap"
            >
              Browse Naukri Jobs
              <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
        </section>
      </div>

      {/* Job Board Quick Launchers (Pre-Filled Search across India & Global Stack) */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Job Board Quick Launchers
            <span className="ml-2 font-normal text-[11px] text-slate-500 dark:text-slate-400">
              Pre-filled for <strong className="font-medium text-slate-700 dark:text-slate-300">{primaryRoleForSearch}</strong>
              {defaultLocForSearch ? ` · ${defaultLocForSearch}` : ''}
            </span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Use 1-Click Clipper on any listing to save it here
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {buildAllJobBoardLaunchers(primaryRoleForSearch, defaultLocForSearch).map((board) => (
            <a
              key={board.id}
              href={board.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group min-w-0 flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-indigo-400/70 dark:hover:border-indigo-500/60 hover:bg-white dark:hover:bg-slate-900 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {board.label}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {board.bestFor}
                </div>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-indigo-500 transition-colors" />
            </a>
          ))}
        </div>
      </section>

      {/* Resume Match Source + Target Role Buckets */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 min-w-0">
            <label
              htmlFor="job-hub-resume-select"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              <FileText className="w-3.5 h-3.5 accent-text shrink-0" />
              Score Matches Against Resume
            </label>
            <select
              id="job-hub-resume-select"
              value={jobHub.selectedResumeId || ''}
              onChange={(e) =>
                commitJobHub((prev) => ({ ...prev, selectedResumeId: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="">
                Auto: {activeResumeInfo.label} ({activeResumeInfo.skills.length} profile skills)
              </option>
              {resumeDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} {doc.isPrimary ? '(Primary)' : ''}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleAddTargetRole} className="md:col-span-7 flex items-end gap-2 min-w-0">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="job-hub-target-role-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Target Roles You Want to Apply For (auto-categorizes jobs)
              </label>
              <input
                id="job-hub-target-role-input"
                type="text"
                value={newRoleInput}
                onChange={(e) => setNewRoleInput(e.target.value)}
                placeholder="e.g., Business Analyst, AI Engineer, Product Manager"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Add Role
            </button>
          </form>
        </div>

        {jobHub.targetRoles.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`font-medium whitespace-nowrap ${
                roleFilter === 'all'
                  ? 'accent-text underline underline-offset-4'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All Roles ({jobHub.jobs.length})
            </button>
            {jobHub.targetRoles.map((role) => {
              const count = jobHub.jobs.filter((j) => roleBucketMap.get(j.id) === role).length;
              return (
                <span key={role} className="inline-flex items-center gap-1 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setRoleFilter(roleFilter === role ? 'all' : role)}
                    className={`font-medium ${
                      roleFilter === role
                        ? 'accent-text underline underline-offset-4'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {role} <span className="tabular-nums text-slate-400">({count})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveTargetRole(role)}
                    aria-label={`Remove target role ${role}`}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Multi-Dimensional Filter Toolbar + View Switcher */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, company, skill, location..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <select
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value as TimeBucketId)}
            aria-label="Filter by time"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            {TIME_BUCKET_META.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            value={matchFilter}
            onChange={(e) => setMatchFilter(e.target.value as ResumeMatchTier)}
            aria-label="Filter by resume match"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Resume Matches</option>
            <option value="strong">Strong Match (≥75%)</option>
            <option value="good">Good Match (50–74%)</option>
            <option value="stretch">Stretch / Gap (&lt;50%)</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | JobSource)}
            aria-label="Filter by source"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Sources</option>
            <option value="linkedin">LinkedIn</option>
            <option value="naukri">Naukri</option>
            <option value="email">Email</option>
            <option value="manual">Manual</option>
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | JobStage)}
            aria-label="Filter by stage"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Stages</option>
            {STAGE_ORDER.map((st) => (
              <option key={st} value={st}>
                {JOB_STAGE_META[st].label}
              </option>
            ))}
          </select>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Sort jobs"
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="newest">Sort: Newest</option>
            <option value="match">Sort: Highest Match</option>
            <option value="updated">Sort: Recently Updated</option>
            <option value="company">Sort: Company A–Z</option>
          </select>

          <div
            role="tablist"
            aria-label="Job list layout"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 ml-auto"
          >
            {(
              [
                { id: 'table', label: 'Table', icon: List },
                { id: 'board', label: 'Board', icon: Kanban },
                { id: 'timeline', label: 'By Time', icon: Clock },
                { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                { id: 'compare', label: 'Offers & Salary', icon: Scale },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === tab.id}
                  onClick={() => setViewMode(tab.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    viewMode === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Area: Compare / Empty State / Analytics / Table / Board / Timeline */}
      {viewMode === 'compare' ? (
        <OfferComparatorPanel
          jobs={jobHub.jobs}
          freshnessMap={freshnessMap}
          onSelectJob={(jobId) => setSelectedJobId(jobId)}
          onShowToast={onShowToast}
        />
      ) : jobHub.jobs.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-3">
          <Briefcase className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No LinkedIn or Naukri jobs tracked yet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Pull real LinkedIn and Naukri job alerts, application confirmations, and recruiter
            messages from Gmail, paste any job listing for instant AI extraction, or upload a CSV
            tracker.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleGmailSync}
              disabled={syncLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50"
            >
              <Mail className="w-3.5 h-3.5" />
              Sync Gmail Alerts
            </button>
            <button
              type="button"
              onClick={() => {
                setAddTab('paste');
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <Sparkles className="w-3.5 h-3.5 accent-text" />
              Paste Job / Email
            </button>
          </div>
        </div>
      ) : viewMode === 'analytics' ? (
        <JobFunnelAnalyticsPanel
          analytics={funnelAnalytics}
          matchMap={matchMap}
          onSelectJob={(jobId) => setSelectedJobId(jobId)}
          onSetFollowUpDate={(jobId, ymd) => {
            handleUpdateJob(jobId, { followUpDate: ymd });
            onShowToast?.(`Scheduled follow-up for ${ymd}.`, 'success');
          }}
          onAddGoogleTask={handleAddGoogleTask}
          taskBusyJobId={taskBusyJobId}
          onShowToast={onShowToast}
        />
      ) : filteredJobs.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No jobs match your active filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTimeFilter('all');
              setMatchFilter('all');
              setSourceFilter('all');
              setRoleFilter('all');
              setStageFilter('all');
            }}
            className="text-xs font-semibold accent-text hover:underline"
          >
            Reset all filters
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3.5">Role &amp; Company</th>
                  <th className="py-2.5 px-3">Source</th>
                  <th className="py-2.5 px-3">Posted</th>
                  <th className="py-2.5 px-3">Target Role</th>
                  <th className="py-2.5 px-3 text-right">Resume Fit</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredJobs.map((job) => {
                  const match = matchMap.get(job.id);
                  const bucket = roleBucketMap.get(job.id) || 'Other Roles';
                  const safeUrl = sanitizeHttpUrl(job.url);
                  const risk = freshnessMap.get(job.id);
                  const normSalary = parseAndNormalizeSalary(job.salary);
                  return (
                    <tr
                      key={job.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
                    >
                      <td className="py-2.5 px-3.5 min-w-[210px] max-w-[320px]">
                        <button
                          type="button"
                          onClick={() => setSelectedJobId(job.id)}
                          className="text-left group block w-full min-w-0"
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100 group-hover:underline truncate">
                            {job.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {job.company}
                            {job.location ? ` · ${job.location}` : ''}
                            {job.workMode !== 'unknown' ? ` · ${job.workMode}` : ''}
                          </div>
                          {normSalary && (
                            <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums truncate mt-0.5">
                              {normSalary.formattedInrLpa} · {normSalary.formattedUsd}
                            </div>
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {JOB_SOURCE_LABELS[job.source]}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-400">
                        <div>{formatRelativeJobDate(job.postedAt)}</div>
                        {risk && (risk.level === 'ghost-risk' || risk.level === 'stale') && (
                          <div
                            title={risk.reasons.join(' ')}
                            className={`mt-0.5 inline-block px-1.5 py-0.5 text-[10px] font-medium rounded border ${risk.toneClass}`}
                          >
                            {risk.level === 'ghost-risk' ? 'Ghost Risk' : 'Stale'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {bucket}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span
                          className={`font-semibold tabular-nums ${
                            match?.tier === 'strong'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : match?.tier === 'good'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {match?.matchPct ?? 0}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <select
                          value={job.stage}
                          onChange={(e) =>
                            handleUpdateJob(job.id, { stage: e.target.value as JobStage })
                          }
                          aria-label={`Stage for ${job.title}`}
                          className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-transparent text-slate-800 dark:text-slate-200"
                        >
                          {STAGE_ORDER.map((st) => (
                            <option key={st} value={st} className="bg-white dark:bg-slate-900">
                              {JOB_STAGE_META[st].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open original job posting"
                              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(job.id)}
                            title="Delete job"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === 'board' ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {(['alert', 'saved', 'applied', 'viewed', 'interview', 'offer'] as JobStage[]).map(
            (stage) => {
              const items = filteredJobs.filter((j) => j.stage === stage);
              return (
                <div
                  key={stage}
                  className="w-[260px] shrink-0 bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className={JOB_STAGE_META[stage].toneClass}>
                      {JOB_STAGE_META[stage].label}
                    </span>
                    <span className="tabular-nums text-slate-400">{items.length}</span>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-4 text-center">No jobs here</p>
                  ) : (
                    items.map((job) => {
                      const match = matchMap.get(job.id);
                      return (
                        <button
                          key={job.id}
                          type="button"
                          onClick={() => setSelectedJobId(job.id)}
                          className="w-full text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 space-y-1 hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
                        >
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 break-words">
                            {job.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {job.company} · {JOB_SOURCE_LABELS[job.source]}
                          </div>
                          <div className="flex items-center justify-between text-[11px] pt-1">
                            <span className="text-slate-400 tabular-nums">
                              {formatRelativeJobDate(job.postedAt)}
                            </span>
                            <span
                              className={`font-semibold tabular-nums ${
                                match?.tier === 'strong'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : match?.tier === 'good'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-500'
                              }`}
                            >
                              {match?.matchPct ?? 0}% fit
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              );
            }
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {TIME_BUCKET_META.filter((t) => t.id !== 'all').map((bucket) => {
            const items = filteredJobs.filter((j) => classifyTimeBucket(j.postedAt) === bucket.id);
            if (items.length === 0) return null;
            return (
              <section
                key={bucket.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-baseline justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {bucket.label}
                  </h3>
                  <span className="text-[11px] tabular-nums text-slate-500">
                    {items.length} job{items.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {items.map((job) => {
                    const match = matchMap.get(job.id);
                    return (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => setSelectedJobId(job.id)}
                        className="w-full py-2.5 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/60 dark:hover:bg-slate-900/40 px-1 rounded"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {job.title} — {job.company}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {JOB_SOURCE_LABELS[job.source]} ·{' '}
                            {roleBucketMap.get(job.id) || 'Other Roles'} ·{' '}
                            {JOB_STAGE_META[job.stage].label}
                            {job.location ? ` · ${job.location}` : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`text-xs font-semibold tabular-nums ${
                              match?.tier === 'strong'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : match?.tier === 'good'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {match?.matchPct ?? 0}% fit
                          </div>
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            {job.postedAt}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add / Import Modal */}
      {addOpen && (
        <ModalPortal onEscape={() => setAddOpen(false)}>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setAddOpen(false)}
          >
            <div
              className="w-full max-w-xl max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="sticky top-0 z-10 bg-white dark:bg-[#111827] px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Add or Import LinkedIn &amp; Naukri Jobs
              </h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1">
              {(
                [
                  { id: 'paste', label: 'Smart Paste (AI)' },
                  { id: 'manual', label: 'Manual Entry' },
                  { id: 'csv', label: 'CSV Import' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAddTab(tab.id)}
                  className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                    addTab === tab.id
                      ? 'border-[var(--accent)] accent-text'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-5 space-y-4">
              {addTab === 'paste' && (
                <form onSubmit={handleSmartPasteImport} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Source Platform
                    </label>
                    <select
                      value={pasteSourceHint}
                      onChange={(e) =>
                        setPasteSourceHint(e.target.value as 'auto' | 'linkedin' | 'naukri')
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value="auto">Auto-detect (LinkedIn / Naukri / Email)</option>
                      <option value="linkedin">LinkedIn</option>
                      <option value="naukri">Naukri</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Paste Job Listing, Alert Email, or Application Confirmation
                    </label>
                    <textarea
                      rows={7}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      placeholder="Paste one or multiple job posts or copied LinkedIn/Naukri alert emails here. PathFinder extracts roles, companies, skills, stage, dates, and URLs automatically."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>
                  {pasteError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">{pasteError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={pasteLoading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50"
                  >
                    {pasteLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Extracting &amp; Categorizing Jobs…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Extract &amp; Track Jobs
                      </>
                    )}
                  </button>
                </form>
              )}

              {addTab === 'manual' && (
                <form onSubmit={handleManualAdd} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Job Title *
                      </label>
                      <input
                        required
                        type="text"
                        value={manTitle}
                        onChange={(e) => setManTitle(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Company *
                      </label>
                      <input
                        required
                        type="text"
                        value={manCompany}
                        onChange={(e) => setManCompany(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Source
                      </label>
                      <select
                        value={manSource}
                        onChange={(e) => setManSource(e.target.value as JobSource)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="linkedin">LinkedIn</option>
                        <option value="naukri">Naukri</option>
                        <option value="email">Email / Recruiter</option>
                        <option value="manual">Manual / Career Page</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Stage
                      </label>
                      <select
                        value={manStage}
                        onChange={(e) => setManStage(e.target.value as JobStage)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        {STAGE_ORDER.map((st) => (
                          <option key={st} value={st}>
                            {JOB_STAGE_META[st].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={manLocation}
                        onChange={(e) => setManLocation(e.target.value)}
                        placeholder="Bengaluru / Remote"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Work Mode
                      </label>
                      <select
                        value={manWorkMode}
                        onChange={(e) => setManWorkMode(e.target.value as JobWorkMode)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="hybrid">Hybrid</option>
                        <option value="remote">Remote</option>
                        <option value="onsite">Onsite</option>
                        <option value="unknown">Unspecified</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Posted Date
                      </label>
                      <input
                        type="date"
                        value={manPostedAt}
                        onChange={(e) => setManPostedAt(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Target Role Bucket
                      </label>
                      <select
                        value={manRoleBucket}
                        onChange={(e) => setManRoleBucket(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="">Auto-assign</option>
                        {jobHub.targetRoles.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Salary / CTC (optional)
                      </label>
                      <input
                        type="text"
                        value={manSalary}
                        onChange={(e) => setManSalary(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Job URL (https://...)
                      </label>
                      <input
                        type="url"
                        value={manUrl}
                        onChange={(e) => setManUrl(e.target.value)}
                        placeholder="https://www.linkedin.com/jobs/view/..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Required Skills (comma-separated for Resume Match)
                    </label>
                    <input
                      type="text"
                      value={manSkills}
                      onChange={(e) => setManSkills(e.target.value)}
                      placeholder="SQL, Python, Power BI, Stakeholder Management"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Notes
                    </label>
                    <textarea
                      rows={2}
                      value={manNotes}
                      onChange={(e) => setManNotes(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full px-4 py-2.5 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    Save Job
                  </button>
                </form>
              )}

              {addTab === 'csv' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Upload a CSV containing columns like <strong>Title</strong>,{' '}
                    <strong>Company</strong>, <strong>Source</strong> (LinkedIn/Naukri),{' '}
                    <strong>Stage</strong>, <strong>Location</strong>, <strong>Posted Date</strong>,{' '}
                    <strong>Skills</strong>, and <strong>URL</strong>.
                  </p>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => handleCsvUpload(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className="w-full py-6 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl flex flex-col items-center justify-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
                  >
                    <Upload className="w-5 h-5 accent-text" />
                    Choose CSV File
                  </button>
                  {csvFeedback && (
                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {csvFeedback}
                    </p>
                  )}
                </div>
              )}
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Job Detail & Resume Match Breakdown Modal */}
      {selectedJob && (() => {
        const match = matchMap.get(selectedJob.id);
        const bucket = roleBucketMap.get(selectedJob.id) || 'Other Roles';
        const safeUrl = sanitizeHttpUrl(selectedJob.url);
        return (
          <ModalPortal onEscape={() => setSelectedJobId(null)}>
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setSelectedJobId(null)}
            >
              <div
                className="w-full max-w-xl max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
              <div className="sticky top-0 z-10 bg-white dark:bg-[#111827] px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 break-words">
                    {selectedJob.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedJob.company} · {JOB_SOURCE_LABELS[selectedJob.source]} ·{' '}
                    {formatRelativeJobDate(selectedJob.postedAt)}
                    {selectedJob.location ? ` · ${selectedJob.location}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJobId(null)}
                  aria-label="Close detail"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Application Stage
                    </label>
                    <select
                      value={selectedJob.stage}
                      onChange={(e) =>
                        handleUpdateJob(selectedJob.id, { stage: e.target.value as JobStage })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      {STAGE_ORDER.map((st) => (
                        <option key={st} value={st}>
                          {JOB_STAGE_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Target Role Bucket
                    </label>
                    <select
                      value={selectedJob.roleBucket || ''}
                      onChange={(e) =>
                        handleUpdateJob(selectedJob.id, {
                          roleBucket: e.target.value || undefined,
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Auto ({bucket})</option>
                      {roleOptions.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Listing Health (Ghost/Staleness) & Normalized Compensation */}
                {(() => {
                  const risk = freshnessMap.get(selectedJob.id);
                  const normSalary = parseAndNormalizeSalary(selectedJob.salary);
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {risk && (
                        <div className={`rounded-lg border p-2.5 space-y-1 ${risk.toneClass}`}>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                            <span>Listing Health: {risk.label}</span>
                            {risk.level !== 'active' && (
                              <span className="tabular-nums opacity-80">Risk {risk.score}/100</span>
                            )}
                          </div>
                          <p className="text-[10px] leading-relaxed opacity-90">
                            {risk.reasons[0]}
                          </p>
                        </div>
                      )}
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                          <span>Normalized Salary</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedJobId(null);
                              setViewMode('compare');
                            }}
                            className="text-[10px] font-medium accent-text hover:underline"
                          >
                            Compare Offers →
                          </button>
                        </div>
                        {normSalary ? (
                          <p className="text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
                            <strong>{normSalary.formattedInrLpa}</strong> · {normSalary.formattedUsd}
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            {selectedJob.salary?.trim()
                              ? `Listed: ${selectedJob.salary}`
                              : 'No salary disclosed on this listing.'}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Resume Fit Breakdown */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Resume Match ({activeResumeInfo.label})
                    </span>
                    <span className="font-display text-lg font-bold tabular-nums accent-text">
                      {match?.matchPct ?? 0}% · {match?.tierLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mb-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Matched Skills ({match?.matchedSkills.length || 0})
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {match?.matchedSkills.length
                          ? match.matchedSkills.join(' · ')
                          : 'No direct keyword overlap detected yet.'}
                      </p>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1 mb-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Missing / To Tailor ({match?.missingSkills.length || 0})
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {match?.missingSkills.length
                          ? match.missingSkills.join(' · ')
                          : 'All listed skills match your active resume!'}
                      </p>
                    </div>
                  </div>
                </div>

                {selectedJob.descriptionSnippet && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Listing / Email Summary
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                      {selectedJob.descriptionSnippet}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Follow-Up Date
                    </label>
                    <input
                      type="date"
                      value={selectedJob.followUpDate || ''}
                      onChange={(e) =>
                        handleUpdateJob(selectedJob.id, { followUpDate: e.target.value })
                      }
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {[3, 5, 7].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => {
                            const nextDate = addDaysYmd(days);
                            handleUpdateJob(selectedJob.id, { followUpDate: nextDate });
                            onShowToast?.(`Follow-up set for ${nextDate}.`, 'success');
                          }}
                          className="px-2 py-0.5 text-[10px] font-semibold rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          +{days}d
                        </button>
                      ))}
                      <a
                        href={buildGoogleCalendarFollowUpUrl(
                          selectedJob,
                          matchMap.get(selectedJob.id)?.matchPct
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        Google Cal
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const f = downloadFollowUpIcs(
                            selectedJob,
                            matchMap.get(selectedJob.id)?.matchPct
                          );
                          onShowToast?.(`Downloaded ${f}`, 'success');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3 h-3" />
                        .ics
                      </button>
                      <button
                        type="button"
                        disabled={taskBusyJobId === selectedJob.id}
                        onClick={() => handleAddGoogleTask(selectedJob)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50"
                      >
                        {taskBusyJobId === selectedJob.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <CheckSquare className="w-3 h-3" />
                        )}
                        Tasks
                      </button>
                    </div>
                  </div>
                  {selectedJob.salary && (
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 mb-1">
                        Compensation
                      </div>
                      <div className="py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                        {selectedJob.salary}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Personal Notes
                  </label>
                  <textarea
                    rows={3}
                    value={selectedJob.notes || ''}
                    onChange={(e) => handleUpdateJob(selectedJob.id, { notes: e.target.value })}
                    placeholder="Recruiter name, interview feedback, referral contacts..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>

                {onHandoffJob && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      1-Click Action Workflow (Pre-Loads This Job)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJobId(null);
                          onHandoffJob(selectedJob, 'tailor-resume');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 transition-colors"
                      >
                        <Wand2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Tailor Resume</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJobId(null);
                          onHandoffJob(selectedJob, 'ats-scan');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 transition-colors"
                      >
                        <FileSearch className="w-3.5 h-3.5 shrink-0" />
                        <span>ATS Scan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJobId(null);
                          onHandoffJob(selectedJob, 'outreach');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-950/70 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>Draft Outreach</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJobId(null);
                          onHandoffJob(selectedJob, 'interview');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70 transition-colors"
                      >
                        <Mic className="w-3.5 h-3.5 shrink-0" />
                        <span>Mock Interview</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 bg-white dark:bg-[#111827] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleDeleteJob(selectedJob.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePushToDailyTracker(selectedJob)}
                    disabled={selectedJob.pushedToTracker}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50"
                  >
                    {selectedJob.pushedToTracker ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        In Daily Tracker
                      </>
                    ) : (
                      'Push to Daily Tracker'
                    )}
                  </button>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                    >
                      Open Posting
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {clipperOpen && (
        <JobClipperModal
          onClose={() => setClipperOpen(false)}
          onShowToast={onShowToast}
        />
      )}
    </div>
  );
}
