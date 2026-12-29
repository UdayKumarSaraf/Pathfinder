import React, { useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Sparkles,
  Loader2,
  Copy,
  Check,
  Download,
  FileSearch,
  Send,
  CheckCircle2,
  AlertTriangle,
  Mail,
  X,
  FileEdit,
  Briefcase,
} from 'lucide-react';
import {
  AtsKeywordItem,
  JobHandoffPayload,
  OutreachAudience,
  WorkspaceProfile,
} from '../types';
import {
  AtsGapBulletsResponse,
  OutreachKitResponse,
  generateAtsGapBulletsWithAI,
  generateAtsKeywordsWithAI,
  generateOutreachKitWithAI,
} from '../services/aiClient';
import { downloadTextFile, uid } from '../utils/workspaceHelpers';
import { useAuth } from '../context/AuthContext';
import {
  WorkspaceApiError,
  createGmailDraft,
  sendGmailMessage,
} from '../services/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';
import { WorkspaceConfirmModal, WorkspaceConfirmSpec } from './WorkspaceConfirmModal';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { InterlinkStripItem, ResumeInterlinkStrip } from './ResumeInterlinkStrip';
import { LexiconCoachBar } from './LexiconCoachBar';
import { matchRoleKeywordPack } from '../data/careerLexiconData';

interface AtsOutreachViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
  jobHandoff?: JobHandoffPayload | null;
  onConsumeJobHandoff?: () => void;
}

const ROLE_PRESETS = [
  'Senior RPA Developer',
  'Intelligent Automation / AI Agent Engineer',
  'Full-Stack Developer',
  'Data Analyst',
  'Product Manager',
];

const REGION_OPTIONS = [
  'India - Naukri/LinkedIn',
  'Europe/Germany - StepStone/Xing',
  'US/UK - Workday/Greenhouse',
  'UAE/Middle East',
];

const AUDIENCE_OPTIONS: { id: OutreachAudience; label: string; hint: string }[] = [
  { id: 'recruiter-dm', label: 'Recruiter DM', hint: 'Concise LinkedIn/WhatsApp recruiter pitch' },
  { id: 'linkedin-note', label: 'LinkedIn Note (<300 chars)', hint: 'Strict 300-character invite limit' },
  { id: 'cold-email', label: 'Cold Email', hint: 'Hiring manager email with subject line' },
  { id: 'follow-up', label: 'Interview Follow-Up', hint: 'Post-application or post-screen nudge' },
];

function keywordMatchesResume(term: string, normalizedResume: string): boolean {
  if (!normalizedResume.trim()) return false;
  const cleanTerm = term.toLowerCase().trim();
  if (!cleanTerm) return false;
  if (normalizedResume.includes(cleanTerm)) return true;
  const parts = cleanTerm
    .replace(/[()]/g, ' ')
    .split(/[/,|]/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  if (parts.length > 1 && parts.some((p) => normalizedResume.includes(p))) {
    return true;
  }
  return false;
}

export function AtsOutreachView({
  profile,
  onUpdateProfile,
  onShowToast,
  jobHandoff,
  onConsumeJobHandoff,
}: AtsOutreachViewProps) {
  const {
    googleAccessToken,
    hasGoogleWorkspaceAccess,
    connectGoogleWorkspace,
    clearGoogleAccessToken,
  } = useAuth();
  const isPro = profile.preferences.experienceLevel === 'pro';
  const [subTab, setSubTab] = useState<'ats' | 'outreach'>('ats');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Quick Gmail Send / Draft Modal state
  const [gmailModalOpen, setGmailModalOpen] = useState(false);
  const [gmailTo, setGmailTo] = useState('');
  const [gmailSubject, setGmailSubject] = useState('');
  const [gmailBody, setGmailBody] = useState('');
  const [gmailConnecting, setGmailConnecting] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [pendingGmailAction, setPendingGmailAction] = useState<{
    mode: 'send' | 'draft';
    spec: WorkspaceConfirmSpec;
  } | null>(null);
  const [gmailBusy, setGmailBusy] = useState(false);

  const openGmailComposer = (subject: string, body: string) => {
    setGmailSubject(subject);
    setGmailBody(body);
    setGmailError(null);
    setGmailModalOpen(true);
  };

  const handleConnectGoogleForGmail = async () => {
    setGmailConnecting(true);
    setGmailError(null);
    try {
      await connectGoogleWorkspace();
      onShowToast?.('Connected to Gmail');
    } catch (err) {
      setGmailError(err instanceof Error ? err.message : 'Failed to connect Google account.');
    } finally {
      setGmailConnecting(false);
    }
  };

  const requestGmailSendOrDraft = (mode: 'send' | 'draft') => {
    const to = gmailTo.trim();
    const subject = gmailSubject.trim();
    const body = gmailBody.trim();
    if (!to || !subject || !body) {
      setGmailError('Please fill in Recipient Email, Subject, and Message Body.');
      return;
    }
    setGmailError(null);
    setPendingGmailAction({
      mode,
      spec: {
        title: mode === 'send' ? 'Send Outreach Email via Gmail?' : 'Save Outreach Draft in Gmail?',
        description:
          mode === 'send'
            ? 'This will immediately send this outreach email from your connected Gmail account.'
            : 'Saves this message in your Gmail Drafts folder so you can review and send anytime.',
        impactLabel: mode === 'send' ? 'Live Gmail Send' : 'Gmail Draft Creation',
        tone: mode === 'send' ? 'warning' : 'primary',
        details: [
          { label: 'To', value: to },
          { label: 'Subject', value: subject },
        ],
        previewLabel: 'Email Body Preview',
        previewText: body,
        confirmLabel: mode === 'send' ? 'Confirm & Send Email' : 'Confirm & Save Draft',
      },
    });
  };

  const executeConfirmedGmailAction = async () => {
    if (!pendingGmailAction || !googleAccessToken) return;
    setGmailBusy(true);
    try {
      const to = gmailTo.trim();
      const subject = gmailSubject.trim();
      const body = gmailBody.trim();
      if (pendingGmailAction.mode === 'send') {
        const res = await sendGmailMessage(googleAccessToken, { to, subject, body });
        onUpdateProfile((prev) => {
          const gw = prev.googleWorkspace || { linkedSheet: null, recentOutreachLogs: [], syncHistory: [] };
          return {
            ...prev,
            googleWorkspace: {
              ...gw,
              recentOutreachLogs: [
                {
                  id: uid('gmail'),
                  type: 'sent' as const,
                  to,
                  subject,
                  snippet: body.slice(0, 140),
                  gmailId: res.id,
                  timestamp: new Date().toISOString(),
                },
                ...gw.recentOutreachLogs,
              ].slice(0, 30),
            },
            updatedAt: new Date().toISOString(),
          };
        });
        onShowToast?.(`Outreach email sent to ${to}`);
      } else {
        const res = await createGmailDraft(googleAccessToken, { to, subject, body });
        onUpdateProfile((prev) => {
          const gw = prev.googleWorkspace || { linkedSheet: null, recentOutreachLogs: [], syncHistory: [] };
          return {
            ...prev,
            googleWorkspace: {
              ...gw,
              recentOutreachLogs: [
                {
                  id: uid('draft'),
                  type: 'draft' as const,
                  to,
                  subject,
                  snippet: body.slice(0, 140),
                  gmailId: res.id,
                  timestamp: new Date().toISOString(),
                },
                ...gw.recentOutreachLogs,
              ].slice(0, 30),
            },
            updatedAt: new Date().toISOString(),
          };
        });
        onShowToast?.(`Saved Gmail draft for ${to}`);
      }
      setPendingGmailAction(null);
      setGmailModalOpen(false);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.isAuthError) {
        clearGoogleAccessToken();
        setGmailError('Your Google session expired. Please click "Sign in with Google" to reconnect.');
      } else {
        setGmailError(err instanceof Error ? err.message : 'Failed to complete Gmail request.');
      }
      setPendingGmailAction(null);
    } finally {
      setGmailBusy(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      // ignore
    }
  };

  // ATS State
  const [atsRole, setAtsRole] = useState(profile.atsVault?.role || profile.targetRole || '');
  const [atsRegion, setAtsRegion] = useState(profile.atsVault?.region || REGION_OPTIONS[0]);
  const [proStrictness, setProStrictness] = useState(isPro);
  const [atsLoading, setAtsLoading] = useState(false);
  const [atsError, setAtsError] = useState<string | null>(null);
  const [resumeDraft, setResumeDraft] = useState(profile.savedResumeText || '');
  const [gapLoading, setGapLoading] = useState(false);
  const [gapError, setGapError] = useState<string | null>(null);
  const [gapResult, setGapResult] = useState<AtsGapBulletsResponse | null>(null);

  // Outreach State
  const [targetCompany, setTargetCompany] = useState('');
  const [outreachAudience, setOutreachAudience] = useState<OutreachAudience>('recruiter-dm');
  const [jobDescription, setJobDescription] = useState('');
  const [outreachLoading, setOutreachLoading] = useState(false);
  const [outreachError, setOutreachError] = useState<string | null>(null);
  const [outreachResult, setOutreachResult] = useState<OutreachKitResponse | null>(null);
  const [activeHandoffBanner, setActiveHandoffBanner] = useState<JobHandoffPayload | null>(null);

  useEffect(() => {
    if (!jobHandoff) return;
    if (jobHandoff.target !== 'ats-scan' && jobHandoff.target !== 'outreach') return;
    setSubTab(jobHandoff.target === 'outreach' ? 'outreach' : 'ats');
    if (jobHandoff.title) setAtsRole(jobHandoff.title);
    if (jobHandoff.company) setTargetCompany(jobHandoff.company);
    if (jobHandoff.descriptionText) setJobDescription(jobHandoff.descriptionText);

    const locLow = `${jobHandoff.location} ${jobHandoff.source}`.toLowerCase();
    if (locLow.includes('naukri') || locLow.includes('india') || locLow.includes('bengaluru') || locLow.includes('bangalore') || locLow.includes('hyderabad') || locLow.includes('mumbai') || locLow.includes('pune') || locLow.includes('delhi') || locLow.includes('chennai')) {
      setAtsRegion('India - Naukri/LinkedIn');
    } else if (locLow.includes('germany') || locLow.includes('europe') || locLow.includes('berlin') || locLow.includes('munich') || locLow.includes('france') || locLow.includes('netherlands')) {
      setAtsRegion('Europe/Germany - StepStone/Xing');
    } else if (locLow.includes('uae') || locLow.includes('dubai') || locLow.includes('abu dhabi') || locLow.includes('saudi') || locLow.includes('qatar')) {
      setAtsRegion('UAE/Middle East');
    } else if (locLow.includes('us') || locLow.includes('united states') || locLow.includes('uk') || locLow.includes('london') || locLow.includes('new york')) {
      setAtsRegion('US/UK - Workday/Greenhouse');
    }

    setActiveHandoffBanner(jobHandoff);
    onConsumeJobHandoff?.();
  }, [jobHandoff?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const atsVault = profile.atsVault || null;
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  // Gently prefill empty draft/role from primary resume when auto-suggestions are active (never overwrites custom edits)
  useEffect(() => {
    if (!interlinkBundle.settings.autoSyncEnabled) return;
    if (!resumeDraft.trim() && interlinkBundle.primaryResume?.content) {
      setResumeDraft(interlinkBundle.primaryResume.content);
    }
    if (!atsRole.trim() && interlinkBundle.effectiveTargetRole) {
      setAtsRole(interlinkBundle.effectiveTargetRole);
    }
  }, [
    interlinkBundle.settings.autoSyncEnabled,
    interlinkBundle.primaryResume?.content,
    interlinkBundle.effectiveTargetRole,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  const allKeywords = useMemo(() => {
    if (!atsVault) return [] as (AtsKeywordItem & { group: string })[];
    return [
      ...(atsVault.coreTechnical || []).map((k) => ({ ...k, group: 'Core Technical & Tooling' })),
      ...(atsVault.architectureFrameworks || []).map((k) => ({
        ...k,
        group: 'Architecture & Frameworks',
      })),
      ...(atsVault.businessImpact || []).map((k) => ({
        ...k,
        group: 'Business Impact & Ownership',
      })),
      ...(atsVault.complianceRegional || []).map((k) => ({
        ...k,
        group: 'Compliance & Regional Signals',
      })),
    ];
  }, [atsVault]);

  const scanStats = useMemo(() => {
    const normalized = resumeDraft.toLowerCase();
    const matched: (AtsKeywordItem & { group: string })[] = [];
    const missing: (AtsKeywordItem & { group: string })[] = [];
    for (const kw of allKeywords) {
      if (keywordMatchesResume(kw.term, normalized)) matched.push(kw);
      else missing.push(kw);
    }
    const totalWeight = allKeywords.reduce((sum, k) => sum + (k.priority === 'high' ? 2 : 1), 0);
    const matchedWeight = matched.reduce((sum, k) => sum + (k.priority === 'high' ? 2 : 1), 0);
    const score = totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 0;
    return { matched, missing, score };
  }, [allKeywords, resumeDraft]);

  const handleGenerateAtsMatrix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!atsRole.trim()) return;
    setAtsLoading(true);
    setAtsError(null);
    setGapResult(null);
    try {
      const matrix = await generateAtsKeywordsWithAI({
        targetRole: atsRole.trim(),
        targetRegion: atsRegion,
        proStrictness,
        profile,
      });
      onUpdateProfile((prev) => ({
        ...prev,
        atsVault: matrix,
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      setAtsError(err instanceof Error ? err.message : 'Failed to generate ATS keyword matrix.');
    } finally {
      setAtsLoading(false);
    }
  };

  const handleSaveResumeDraft = (value: string) => {
    setResumeDraft(value);
    onUpdateProfile((prev) => ({
      ...prev,
      savedResumeText: value,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleGenerateGapBullets = async () => {
    if (scanStats.missing.length === 0) return;
    setGapLoading(true);
    setGapError(null);
    try {
      const prioritizedMissing = [...scanStats.missing]
        .sort((a, b) => (a.priority === 'high' ? -1 : 1) - (b.priority === 'high' ? -1 : 1))
        .slice(0, 12)
        .map((k) => k.term);
      const result = await generateAtsGapBulletsWithAI({
        resumeText: resumeDraft,
        missingKeywords: prioritizedMissing,
        targetRole: atsVault?.role || atsRole || profile.targetRole,
        targetRegion: atsVault?.region || atsRegion,
        profile,
      });
      setGapResult(result);
    } catch (err) {
      setGapError(err instanceof Error ? err.message : 'Failed to generate resume bullets.');
    } finally {
      setGapLoading(false);
    }
  };

  const handleGenerateOutreach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobDescription.trim()) return;
    setOutreachLoading(true);
    setOutreachError(null);
    try {
      const result = await generateOutreachKitWithAI({
        jobDescription: jobDescription.trim(),
        audience: outreachAudience,
        targetCompany: targetCompany.trim(),
        profile,
      });
      setOutreachResult(result);
    } catch (err) {
      setOutreachError(err instanceof Error ? err.message : 'Failed to generate outreach kit.');
    } finally {
      setOutreachLoading(false);
    }
  };

  const renderCategorySection = (title: string, items: AtsKeywordItem[]) => {
    const normalized = resumeDraft.toLowerCase();
    const hasResume = resumeDraft.trim().length > 20;
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {items.length} terms
          </span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((item, idx) => {
            const matched = hasResume && keywordMatchesResume(item.term, normalized);
            return (
              <div
                key={`${item.term}-${idx}`}
                className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {hasResume ? (
                      matched ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            item.priority === 'high'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        />
                      )
                    ) : null}
                    <span
                      className={`text-sm font-medium ${
                        hasResume
                          ? matched
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : item.priority === 'high'
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-amber-700 dark:text-amber-300'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {item.term}
                    </span>
                    <span className="text-[11px] font-mono-num text-slate-400">
                      {item.priority === 'high' ? 'Must-Have' : 'Plus'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {item.why}
                  </p>
                </div>
                {hasResume && (
                  <span
                    className={`text-[11px] font-medium shrink-0 ${
                      matched
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.priority === 'high'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {matched ? 'Matched' : 'Missing'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 cq-panel">
      {activeHandoffBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-emerald-900 dark:text-emerald-200">
            <Briefcase className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="truncate">
              Loaded from Jobs Hub: <strong>{activeHandoffBanner.title}</strong>
              {activeHandoffBanner.company ? ` at ${activeHandoffBanner.company}` : ''} — role, region, company &amp; job description are pre-filled.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveHandoffBanner(null)}
            aria-label="Dismiss loaded job banner"
            className="p-1 rounded-md text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
            Global ATS Scanner & Outreach Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Audit your resume against regional ATS systems and generate tailored cover letters and recruiter notes for {profile.targetRole}.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('ats')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              subTab === 'ats'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" />
            ATS Keyword Vault & Scanner
          </button>
          <button
            type="button"
            onClick={() => setSubTab('outreach')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              subTab === 'outreach'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            Cover Letter & Outreach
          </button>
        </div>
      </div>

      {/* Resume-Linked ATS & Outreach Interlink */}
      {(() => {
        const dismissed = new Set(interlinkBundle.settings.dismissedSuggestionIds);
        const atsItems: InterlinkStripItem[] = [];

        if (interlinkBundle.primaryResume?.content && !dismissed.has('ats-primary-resume')) {
          const isSame =
            resumeDraft.trim() === interlinkBundle.primaryResume.content.trim();
          atsItems.push({
            id: 'ats-primary-resume',
            title: `Use Primary Vault Resume: ${interlinkBundle.primaryResume.title}`,
            detail:
              'Loads your active resume from Profile Studio directly into the ATS Scanner. You can still edit or paste any custom version below.',
            meta: `${interlinkBundle.detectedSignals.wordCount} words · ${interlinkBundle.effectiveSkills.length} detected skills`,
            applied: isSame,
            actionLabel: 'Load into Scanner',
            onApply: () => {
              handleSaveResumeDraft(interlinkBundle.primaryResume!.content);
              setSubTab('ats');
              onShowToast?.(
                `Loaded "${interlinkBundle.primaryResume!.title}" into ATS Scanner.`,
                'success'
              );
            },
          });
        }

        if (interlinkBundle.effectiveTargetRole && !dismissed.has('ats-target-role')) {
          const roleMatches =
            atsRole.trim().toLowerCase() ===
            interlinkBundle.effectiveTargetRole.trim().toLowerCase();
          atsItems.push({
            id: 'ats-target-role',
            title: `Sync Target Role: ${interlinkBundle.effectiveTargetRole}`,
            detail:
              'Aligns the ATS Keyword Matrix generator with the desired role from your Career Profile.',
            meta: `Current scanner role: ${atsRole.trim() || 'Not set'}`,
            applied: roleMatches,
            actionLabel: 'Apply Role',
            onApply: () => {
              setAtsRole(interlinkBundle.effectiveTargetRole);
              onShowToast?.(
                `Target role updated to "${interlinkBundle.effectiveTargetRole}".`,
                'success'
              );
            },
          });
        }

        if (interlinkBundle.primaryCoverLetter?.content && !dismissed.has('ats-cover-letter')) {
          atsItems.push({
            id: 'ats-cover-letter',
            title: `Copy Primary Cover Letter: ${interlinkBundle.primaryCoverLetter.title}`,
            detail:
              'Copies your active cover letter from Profile Studio so you can reuse or adapt it alongside your Outreach Kit.',
            meta: 'Linked from Career Profile & Resume Vault',
            actionLabel: 'Copy & Open Outreach',
            onApply: () => {
              copyText('interlink-cover', interlinkBundle.primaryCoverLetter!.content);
              setSubTab('outreach');
              onShowToast?.(
                `Copied "${interlinkBundle.primaryCoverLetter!.title}" to clipboard.`,
                'success'
              );
            },
          });
        }

        const applyAllAts = () => {
          if (interlinkBundle.primaryResume?.content) {
            handleSaveResumeDraft(interlinkBundle.primaryResume.content);
          }
          if (interlinkBundle.effectiveTargetRole) {
            setAtsRole(interlinkBundle.effectiveTargetRole);
          }
          onShowToast?.('Synced primary resume and target role into ATS Scanner.', 'success');
        };

        return (
          <ResumeInterlinkStrip
            profile={profile}
            bundle={interlinkBundle}
            onUpdateProfile={onUpdateProfile}
            featureLabel="ATS & Outreach"
            subtitle="Sync your active vault resume and desired role without overwriting custom drafts"
            items={atsItems}
            onApplyAll={applyAllAts}
            applyAllLabel="Sync Resume & Role"
          />
        );
      })()}

      {subTab === 'ats' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateAtsMatrix}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Target Job Role
                </label>
                <input
                  type="text"
                  value={atsRole}
                  onChange={(e) => setAtsRole(e.target.value)}
                  placeholder="e.g. Intelligent Automation / AI Agent Engineer"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Target Hiring Region & ATS
                </label>
                <select
                  value={atsRegion}
                  onChange={(e) => setAtsRegion(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                >
                  {REGION_OPTIONS.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={atsLoading || !atsRole.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white accent-bg rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  {atsLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Generate Matrix
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <span className="text-slate-500 font-medium">Quick roles:</span>
                {ROLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAtsRole(preset)}
                    className={`hover:underline ${
                      atsRole === preset ? 'accent-text font-semibold' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              {isPro && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={proStrictness}
                    onChange={(e) => setProStrictness(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  Pro Strict ATS Parser Mode
                </label>
              )}
            </div>
            {atsError && <p className="text-xs text-rose-600 dark:text-rose-400">{atsError}</p>}
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Interactive Resume Gap Scanner
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Paste your current resume text to calculate live ATS keyword coverage.
                  </p>
                </div>
                {atsVault && (
                  <div className="text-right shrink-0">
                    <div
                      className={`font-display text-2xl font-bold font-mono-num ${
                        scanStats.score >= 75
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : scanStats.score >= 45
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {scanStats.score}%
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-num">
                      {scanStats.matched.length}/{allKeywords.length} matched
                    </div>
                  </div>
                )}
              </div>

              {atsVault && (
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      scanStats.score >= 75
                        ? 'bg-emerald-500'
                        : scanStats.score >= 45
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${scanStats.score}%` }}
                  />
                </div>
              )}

              <textarea
                rows={10}
                value={resumeDraft}
                onChange={(e) => handleSaveResumeDraft(e.target.value)}
                placeholder="Paste your plain-text resume summary, skills, and bullet points here..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 leading-relaxed resize-y accent-ring"
              />
              <LexiconCoachBar
                text={resumeDraft}
                targetRole={atsRole || profile.targetRole}
                contextLabel="Action Verbs, WMU IT/Mgmt Terms & Recruiter Scan Check"
                defaultOpen
                onInsertToken={(tok) =>
                  handleSaveResumeDraft(resumeDraft.trim() ? `${resumeDraft.trim()} ${tok}` : tok)
                }
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 font-mono-num">
                  {scanStats.missing.length} missing keywords
                </span>
                <button
                  type="button"
                  disabled={gapLoading || !atsVault || scanStats.missing.length === 0}
                  onClick={handleGenerateGapBullets}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white accent-bg rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  {gapLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Rewriting…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Generate Gap-Closing Bullets
                    </>
                  )}
                </button>
              </div>

              {gapError && <p className="text-xs text-rose-600 dark:text-rose-400">{gapError}</p>}

              {gapResult && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      AI Gap-Closing Summary & Bullets
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'gap-all',
                          `${gapResult.improvedSummary}\n\n${gapResult.bullets
                            .map((b) => `• ${b.text}`)
                            .join('\n')}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                    >
                      {copiedKey === 'gap-all' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'gap-all' ? 'Copied' : 'Copy All'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    {gapResult.improvedSummary}
                  </p>
                  <div className="space-y-2">
                    {gapResult.bullets.map((b, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
                      >
                        <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                          • {b.text}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate">
                            Weaves in: {(b.keywordsCovered || []).join(' · ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(`gap-b-${idx}`, b.text)}
                            className="shrink-0 accent-text hover:underline"
                          >
                            {copiedKey === `gap-b-${idx}` ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 min-w-0 space-y-4">
              {atsVault ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="min-w-0 break-words">
                      Active Vault: <strong className="text-slate-800 dark:text-slate-200">{atsVault.role}</strong> · {atsVault.region}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const text = allKeywords
                          .map((k) => `[${k.group}] ${k.term} (${k.priority}) — ${k.why}`)
                          .join('\n');
                        downloadTextFile('ats-keyword-vault.txt', text);
                      }}
                      className="inline-flex items-center gap-1 accent-text hover:underline font-medium shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Keywords
                    </button>
                  </div>

                  <div className="auto-grid">
                    {renderCategorySection('1. Core Technical & Tooling', atsVault.coreTechnical || [])}
                    {renderCategorySection('2. Architecture & Frameworks', atsVault.architectureFrameworks || [])}
                    {renderCategorySection('3. Business Impact & Ownership', atsVault.businessImpact || [])}
                    {renderCategorySection('4. Compliance & Regional Signals', atsVault.complianceRegional || [])}
                  </div>

                  {atsVault.regionTips && atsVault.regionTips.length > 0 && (
                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                      <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                        Regional ATS Playbook — {atsVault.region}
                      </h4>
                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        {atsVault.regionTips.map((tip, i) => (
                          <li key={i} className="leading-relaxed">
                            {i + 1}. {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    No ATS Keyword Vault generated yet.
                  </p>
                  <p className="text-xs text-slate-500">
                    Pick a role and region above, then click Generate Matrix to score your resume live.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleGenerateOutreach}
            className="lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Target Job & Recruiter Outreach Input
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste any job description to generate a tailored summary, 5 quantified bullets, cover letter, and outreach message.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target Company (optional)
              </label>
              <input
                type="text"
                value={targetCompany}
                onChange={(e) => setTargetCompany(e.target.value)}
                placeholder="e.g. Siemens, SAP, Atlassian"
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Outreach Format
              </label>
              <div className="auto-grid-sm">
                {AUDIENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOutreachAudience(opt.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      outreachAudience === opt.id
                        ? 'accent-border accent-soft-bg'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Paste Job Description
              </label>
              <textarea
                rows={8}
                required
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste responsibilities, requirements, location/visa notes, and tech stack..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 resize-y accent-ring"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                AI outreach automatically avoids clichés and opens bullets with{' '}
                {matchRoleKeywordPack(atsRole || profile.targetRole).powerVerbs.slice(0, 5).join(', ')}.
              </p>
            </div>

            {outreachError && <p className="text-xs text-rose-600 dark:text-rose-400">{outreachError}</p>}

            <button
              type="submit"
              disabled={outreachLoading || !jobDescription.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white accent-bg rounded-lg disabled:opacity-50"
            >
              {outreachLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Application Kit…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Resume, Cover Letter & Outreach
                </>
              )}
            </button>
          </form>

          <div className="lg:col-span-7 min-w-0 space-y-4">
            {outreachResult ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Generated Application & Outreach Kit
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const md = [
                        `# Tailored Application Kit${targetCompany ? ` — ${targetCompany}` : ''}`,
                        '',
                        '## Resume Summary',
                        outreachResult.resumeSummary,
                        '',
                        '## Quantified Bullets',
                        ...outreachResult.quantifiedBullets.map((b) => `- ${b}`),
                        '',
                        '## Cover Letter',
                        outreachResult.coverLetter,
                        '',
                        `## Outreach Message (${outreachAudience})`,
                        outreachResult.outreachSubject ? `Subject: ${outreachResult.outreachSubject}` : '',
                        outreachResult.outreachMessage,
                      ].join('\n');
                      downloadTextFile('application-outreach-kit.md', md, 'text/markdown;charset=utf-8');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium accent-text hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Full Kit (.md)
                  </button>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      ATS Resume Summary
                    </h4>
                    <button
                      type="button"
                      onClick={() => copyText('out-sum', outreachResult.resumeSummary)}
                      className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                    >
                      {copiedKey === 'out-sum' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'out-sum' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {outreachResult.resumeSummary}
                  </p>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      5 Quantified Impact Bullets
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'out-bullets',
                          outreachResult.quantifiedBullets.map((b) => `• ${b}`).join('\n')
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                    >
                      {copiedKey === 'out-bullets' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'out-bullets' ? 'Copied' : 'Copy All'}
                    </button>
                  </div>
                  <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    {outreachResult.quantifiedBullets.map((bullet, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {bullet}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Outreach Message ({outreachResult.outreachMessage.length} chars)
                    </h4>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          openGmailComposer(
                            outreachResult.outreachSubject ||
                              `Application for ${profile.targetRole || 'Role'}${targetCompany ? ` at ${targetCompany}` : ''}`,
                            outreachResult.outreachMessage
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Send / Draft in Gmail
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            'out-msg',
                            outreachResult.outreachSubject
                              ? `Subject: ${outreachResult.outreachSubject}\n\n${outreachResult.outreachMessage}`
                              : outreachResult.outreachMessage
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                      >
                        {copiedKey === 'out-msg' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === 'out-msg' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  {outreachResult.outreachSubject && (
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Subject: {outreachResult.outreachSubject}
                    </p>
                  )}
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    {outreachResult.outreachMessage}
                  </p>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Tailored Cover Letter
                    </h4>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          openGmailComposer(
                            `Cover Letter — ${profile.targetRole || 'Application'}${targetCompany ? ` (${targetCompany})` : ''}`,
                            outreachResult.coverLetter
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Send / Draft in Gmail
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadTextFile('cover-letter.txt', outreachResult.coverLetter)}
                        className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400"
                      >
                        <Download className="w-3.5 h-3.5" />
                        .txt
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText('out-cl', outreachResult.coverLetter)}
                        className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                      >
                        {copiedKey === 'out-cl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === 'out-cl' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {outreachResult.coverLetter}
                  </p>
                </div>
              </>
            ) : (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Ready to tailor your next application
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Paste a job description on the left to generate quantified bullets, a cover letter, and a recruiter outreach message tailored to your constraints.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Gmail Composer Modal */}
      {gmailModalOpen && (
        <ModalPortal onEscape={() => setGmailModalOpen(false)}>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setGmailModalOpen(false);
            }}
          >
            <div className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
              <div className="sticky top-0 z-10 shrink-0 px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Send or Draft via Gmail
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setGmailModalOpen(false)}
                  aria-label="Close Gmail composer"
                  className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 p-5 space-y-4 overflow-y-auto overscroll-contain">
              {!hasGoogleWorkspaceAccess ? (
                <div className="py-4 text-center space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Sign in with Google to authorize Gmail sending and drafting for this session.
                  </p>
                  <div className="flex justify-center">
                    <GoogleSignInButton
                      onClick={handleConnectGoogleForGmail}
                      loading={gmailConnecting}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Recipient Email
                    </label>
                    <input
                      type="email"
                      value={gmailTo}
                      onChange={(e) => setGmailTo(e.target.value)}
                      placeholder="hiring-manager@company.com"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={gmailSubject}
                      onChange={(e) => setGmailSubject(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Email Body
                    </label>
                    <textarea
                      rows={7}
                      value={gmailBody}
                      onChange={(e) => setGmailBody(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 leading-relaxed resize-y accent-ring"
                    />
                  </div>
                </>
              )}
              {gmailError && <p className="text-xs text-rose-600 dark:text-rose-400">{gmailError}</p>}
            </div>

            {hasGoogleWorkspaceAccess && (
              <div className="sticky bottom-0 z-10 shrink-0 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => requestGmailSendOrDraft('draft')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => requestGmailSendOrDraft('send')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                >
                  <Send className="w-3.5 h-3.5" />
                  Review & Send
                </button>
              </div>
            )}
            </div>
          </div>
        </ModalPortal>
      )}

      <WorkspaceConfirmModal
        spec={pendingGmailAction?.spec || null}
        busy={gmailBusy}
        onCancel={() => {
          if (!gmailBusy) setPendingGmailAction(null);
        }}
        onConfirm={executeConfirmedGmailAction}
      />
    </div>
  );
}
