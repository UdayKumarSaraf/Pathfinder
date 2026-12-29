import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Loader2,
  Download,
  Eye,
  Plus,
  Trash2,
  FolderGit2,
  ExternalLink,
  Copy,
  Check,
  RotateCcw,
  X,
  Globe,
} from 'lucide-react';
import {
  PortfolioCaseStudy,
  PortfolioSpec,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import { generatePortfolioSpecWithAI } from '../services/aiClient';
import {
  buildStandalonePortfolioHtml,
  downloadTextFile,
  toSafeExternalUrl,
} from '../utils/workspaceHelpers';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { InterlinkStripItem, ResumeInterlinkStrip } from './ResumeInterlinkStrip';
import { LexiconCoachBar } from './LexiconCoachBar';
import { PublicShareModal } from './PublicShareModal';
import { buildPortfolioSharePayload, slugifyShareBase } from '../utils/publicShareClient';

interface PortfolioViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onNavigateView: (view: WorkspaceView) => void;
}

export function PortfolioView({
  profile,
  onUpdateProfile,
  onNavigateView,
}: PortfolioViewProps) {
  const savedPortfolio = profile.savedPortfolio || null;

  const [displayName, setDisplayName] = useState(savedPortfolio?.displayName || profile.name);
  const [headline, setHeadline] = useState(
    savedPortfolio?.heroHeadline || `${profile.targetRole} · ${profile.yearsExperience}`
  );
  const [contactEmail, setContactEmail] = useState(savedPortfolio?.contactEmail || '');
  const [githubUrl, setGithubUrl] = useState(savedPortfolio?.githubUrl || '');
  const [linkedinUrl, setLinkedinUrl] = useState(savedPortfolio?.linkedinUrl || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'remove' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const syncedProjectCount = (profile.projects || []).filter((p) => p.addedToPortfolio).length;
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  const standaloneHtml = useMemo(() => {
    if (!savedPortfolio) return '';
    return buildStandalonePortfolioHtml(savedPortfolio);
  }, [savedPortfolio]);

  const ensurePortfolio = (prev: WorkspaceProfile): PortfolioSpec =>
    prev.savedPortfolio || {
      displayName: displayName.trim() || prev.targetRole,
      heroHeadline: headline.trim() || prev.targetRole,
      aboutBio: prev.refinedProblemStatement || prev.background,
      coreSkills: prev.skills.length > 0 ? prev.skills : ['TypeScript', 'Python', 'AI Systems'],
      contactEmail: contactEmail.trim(),
      githubUrl: githubUrl.trim(),
      linkedinUrl: linkedinUrl.trim(),
      caseStudies: [],
    };

  const handleGenerateWithAI = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const spec = await generatePortfolioSpecWithAI({
        displayName: displayName.trim() || profile.targetRole,
        headline: headline.trim(),
        contactEmail: contactEmail.trim(),
        githubUrl: githubUrl.trim(),
        linkedinUrl: linkedinUrl.trim(),
        profile,
      });

      // Keep any user projects already marked addedToPortfolio at the top
      const syncedFromProjects = (profile.projects || [])
        .filter((p) => p.addedToPortfolio)
        .map((p): PortfolioCaseStudy => ({
          id: p.id,
          title: p.title,
          role: p.role,
          stack: p.stack,
          problem: p.problem,
          solution: p.solution,
          architecture: p.architecture,
          impactMetrics: p.impactMetrics,
          liveDemoUrl: p.gitConfig?.liveDemoUrl || undefined,
        }));

      onUpdateProfile((prev) => ({
        ...prev,
        savedPortfolio: {
          ...spec,
          caseStudies: [...syncedFromProjects, ...(spec.caseStudies || [])],
        },
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate portfolio specification.');
    } finally {
      setLoading(false);
    }
  };

  const updateField = <K extends keyof PortfolioSpec>(key: K, value: PortfolioSpec[K]) => {
    onUpdateProfile((prev) => {
      const base = ensurePortfolio(prev);
      return {
        ...prev,
        savedPortfolio: { ...base, [key]: value },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleAddManualCaseStudy = () => {
    const newCase: PortfolioCaseStudy = {
      id: `manual_${Date.now()}`,
      title: 'New Custom Portfolio Project',
      role: profile.targetRole || 'Lead Engineer',
      stack: profile.skills.slice(0, 4),
      problem: 'Describe the core bottleneck or challenge you tackled.',
      solution: 'Explain the engineering architecture and implementation choices.',
      architecture: 'Frontend -> API -> Storage / Queue',
      impactMetrics: 'Quantify the latency, cost, or time-saved impact.',
    };
    onUpdateProfile((prev) => {
      const base = ensurePortfolio(prev);
      return {
        ...prev,
        savedPortfolio: {
          ...base,
          caseStudies: [newCase, ...base.caseStudies],
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const updateCaseStudy = (
    idx: number,
    field: keyof PortfolioCaseStudy,
    value: string | string[]
  ) => {
    if (!savedPortfolio) return;
    const next = savedPortfolio.caseStudies.map((cs, i) =>
      i === idx ? { ...cs, [field]: value } : cs
    );
    updateField('caseStudies', next);
  };

  const removeCaseStudy = (idx: number) => {
    if (!savedPortfolio) return;
    const removed = savedPortfolio.caseStudies[idx];
    onUpdateProfile((prev) => {
      const base = ensurePortfolio(prev);
      return {
        ...prev,
        projects: removed?.id
          ? (prev.projects || []).map((p) =>
              p.id === removed.id ? { ...p, addedToPortfolio: false } : p
            )
          : prev.projects,
        savedPortfolio: {
          ...base,
          caseStudies: base.caseStudies.filter((_, i) => i !== idx),
        },
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleResetPortfolioToSynced = () => {
    const syncedFromProjects = (profile.projects || [])
      .filter((p) => p.addedToPortfolio)
      .map((p): PortfolioCaseStudy => ({
        id: p.id,
        title: p.title,
        role: p.role || 'Builder / Engineer',
        stack: p.stack,
        problem: p.problem,
        solution: p.solution,
        architecture: p.architecture,
        impactMetrics: p.impactMetrics,
        liveDemoUrl: p.gitConfig?.liveDemoUrl || undefined,
      }));
    const resetSpec: PortfolioSpec = {
      displayName: profile.name,
      heroHeadline: `${profile.targetRole || 'Builder'} · ${profile.yearsExperience || 'Portfolio'}`,
      aboutBio: profile.refinedProblemStatement || profile.background || '',
      coreSkills: profile.skills.length > 0 ? profile.skills : [],
      contactEmail: '',
      githubUrl: '',
      linkedinUrl: '',
      caseStudies: syncedFromProjects,
    };
    setDisplayName(resetSpec.displayName);
    setHeadline(resetSpec.heroHeadline);
    setContactEmail('');
    setGithubUrl('');
    setLinkedinUrl('');
    setShowPreview(false);
    setConfirmAction(null);
    onUpdateProfile((prev) => ({
      ...prev,
      savedPortfolio: resetSpec,
      updatedAt: new Date().toISOString(),
    }));
    flashNotice('Portfolio reset cleanly to your workspace defaults and synced projects.');
  };

  const handleRemovePortfolioData = () => {
    setShowPreview(false);
    setConfirmAction(null);
    setContactEmail('');
    setGithubUrl('');
    setLinkedinUrl('');
    onUpdateProfile((prev) => ({
      ...prev,
      savedPortfolio: null,
      projects: (prev.projects || []).map((p) => ({ ...p, addedToPortfolio: false })),
      updatedAt: new Date().toISOString(),
    }));
    flashNotice('Portfolio data removed from your workspace. Re-add anytime when needed.');
  };

  return (
    <div className="space-y-6 cq-panel">
      {statusNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-600 hover:text-emerald-900 dark:hover:text-emerald-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
            Portfolio Studio & Live Export
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Curate and customize your engineering portfolio, sync projects directly from Project Studio ({syncedProjectCount} synced), and export a standalone static HTML site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateView('projects')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            Add From Project Studio
          </button>
          {savedPortfolio && (
            <>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                {showPreview ? 'Edit Portfolio' : 'Live Preview'}
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" />
                Share &amp; QR
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('portfolio.html', standaloneHtml, 'text/html;charset=utf-8')
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download index.html
              </button>
            </>
          )}
        </div>
      </div>

      {/* Resume-Linked Portfolio Suggestions (Optional & User-Controlled) */}
      {(() => {
        const dismissed = new Set(interlinkBundle.settings.dismissedSuggestionIds);
        const autofill = interlinkBundle.portfolioAutofill;
        const portfolioItems: InterlinkStripItem[] = [];

        const applyHeaderContact = () => {
          if (autofill.displayName) setDisplayName(autofill.displayName);
          if (autofill.heroHeadline) setHeadline(autofill.heroHeadline);
          if (autofill.contactEmail) setContactEmail(autofill.contactEmail);
          if (autofill.githubUrl) setGithubUrl(autofill.githubUrl);
          if (autofill.linkedinUrl) setLinkedinUrl(autofill.linkedinUrl);

          onUpdateProfile((prev) => {
            const base = ensurePortfolio(prev);
            return {
              ...prev,
              savedPortfolio: {
                ...base,
                displayName: autofill.displayName || base.displayName,
                heroHeadline: autofill.heroHeadline || base.heroHeadline,
                aboutBio: base.aboutBio?.trim() ? base.aboutBio : autofill.aboutBio,
                contactEmail: autofill.contactEmail || base.contactEmail,
                githubUrl: autofill.githubUrl || base.githubUrl,
                linkedinUrl: autofill.linkedinUrl || base.linkedinUrl,
              },
              updatedAt: new Date().toISOString(),
            };
          });
          flashNotice('Synced headline, contact links, and bio from your Career Profile & Resume.');
        };

        const existingSkillSet = new Set(
          (savedPortfolio?.coreSkills || []).map((s) => s.trim().toLowerCase())
        );
        const newSkills = autofill.coreSkills.filter(
          (s) => !existingSkillSet.has(s.trim().toLowerCase())
        );

        const applySkillsSync = () => {
          if (newSkills.length === 0) return;
          onUpdateProfile((prev) => {
            const base = ensurePortfolio(prev);
            const merged = [...base.coreSkills];
            const seen = new Set(merged.map((s) => s.trim().toLowerCase()));
            for (const skill of autofill.coreSkills) {
              if (!seen.has(skill.trim().toLowerCase())) {
                merged.push(skill);
                seen.add(skill.trim().toLowerCase());
              }
            }
            return {
              ...prev,
              savedPortfolio: {
                ...base,
                coreSkills: merged,
              },
              updatedAt: new Date().toISOString(),
            };
          });
          flashNotice(`Merged ${newSkills.length} resume skill(s) into your Portfolio.`);
        };

        if (!dismissed.has('portfolio-header-contact')) {
          const contactSynced =
            (!autofill.contactEmail || contactEmail === autofill.contactEmail) &&
            (!autofill.githubUrl || githubUrl === autofill.githubUrl) &&
            (!autofill.linkedinUrl || linkedinUrl === autofill.linkedinUrl) &&
            Boolean(savedPortfolio);
          portfolioItems.push({
            id: 'portfolio-header-contact',
            title: 'Sync Name, Headline, Bio & Contact Links',
            detail:
              'Populates your portfolio header and contact details from your active resume without overwriting any custom case studies.',
            meta: [
              autofill.displayName,
              autofill.contactEmail || null,
              autofill.githubUrl ? 'GitHub' : null,
              autofill.linkedinUrl ? 'LinkedIn' : null,
            ]
              .filter(Boolean)
              .join(' · '),
            applied: contactSynced,
            actionLabel: 'Sync Header & Links',
            onApply: applyHeaderContact,
          });
        }

        if (autofill.coreSkills.length > 0 && !dismissed.has('portfolio-skills-sync')) {
          portfolioItems.push({
            id: 'portfolio-skills-sync',
            title:
              newSkills.length > 0
                ? `Merge ${newSkills.length} Resume Skills into Portfolio`
                : 'Resume Skills Already Synced',
            detail:
              newSkills.length > 0
                ? `Adds ${newSkills.slice(0, 6).join(', ')}${newSkills.length > 6 ? ` +${newSkills.length - 6} more` : ''} while keeping all your existing custom skills.`
                : 'All skills detected in your linked resume are already included in your portfolio.',
            meta: `${autofill.coreSkills.length} total linked skills`,
            applied: newSkills.length === 0 && Boolean(savedPortfolio),
            actionLabel: 'Merge Skills',
            onApply: applySkillsSync,
          });
        }

        const applyAllPortfolio = () => {
          applyHeaderContact();
          applySkillsSync();
        };

        return (
          <ResumeInterlinkStrip
            profile={profile}
            bundle={interlinkBundle}
            onUpdateProfile={onUpdateProfile}
            featureLabel="Portfolio"
            subtitle="Pull verified contact links, headline, and resume skills while preserving your custom edits"
            items={portfolioItems}
            onApplyAll={applyAllPortfolio}
            applyAllLabel="Sync All Details"
          />
        );
      })()}

      {/* Dynamic Portfolio Data Management Bar */}
      {savedPortfolio ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Portfolio is currently <strong className="text-emerald-600 dark:text-emerald-400">included</strong> in your workspace data ({savedPortfolio.caseStudies.length} case stud{savedPortfolio.caseStudies.length === 1 ? 'y' : 'ies'}).
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {confirmAction === 'reset' ? (
              <div className="flex items-center gap-2 text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-lg">
                <span className="text-amber-800 dark:text-amber-200">Reset to synced projects?</span>
                <button
                  type="button"
                  onClick={handleResetPortfolioToSynced}
                  className="px-2 py-0.5 rounded bg-amber-600 text-white font-semibold"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-1.5 py-0.5 text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('reset')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Portfolio
              </button>
            )}

            {confirmAction === 'remove' ? (
              <div className="flex items-center gap-2 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-2.5 py-1 rounded-lg">
                <span className="text-rose-700 dark:text-rose-200">Remove all portfolio data?</span>
                <button
                  type="button"
                  onClick={handleRemovePortfolioData}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold"
                >
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-1.5 py-0.5 text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('remove')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Portfolio from Data
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 rounded-xl bg-slate-100/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          Portfolio data is currently <strong className="text-slate-900 dark:text-slate-100">not included</strong> in your workspace. Generate a portfolio below, add a custom case study, or sync projects from Project Studio whenever you want to include it.
        </div>
      )}

      {/* Live Preview Frame */}
      {showPreview && savedPortfolio ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Standalone Portfolio Preview (ready for GitHub Pages / Netlify / Vercel)
            </span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(standaloneHtml);
                  setCopiedHtml(true);
                  window.setTimeout(() => setCopiedHtml(false), 1800);
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center gap-1 accent-text hover:underline"
            >
              {copiedHtml ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedHtml ? 'Copied HTML' : 'Copy HTML'}
            </button>
          </div>
          <iframe
            title="Portfolio preview"
            srcDoc={standaloneHtml}
            sandbox=""
            className="w-full h-[clamp(360px,66dvh,780px)] bg-white"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Profile & Generator */}
          <form
            onSubmit={handleGenerateWithAI}
            className="lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Portfolio Identity & Links
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize your header and links, or generate a polished narrative from your workspace.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={savedPortfolio?.displayName ?? displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (savedPortfolio) updateField('displayName', e.target.value);
                  }}
                  placeholder="Your Name"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Hero Headline
                </label>
                <input
                  type="text"
                  value={savedPortfolio?.heroHeadline ?? headline}
                  onChange={(e) => {
                    setHeadline(e.target.value);
                    if (savedPortfolio) updateField('heroHeadline', e.target.value);
                  }}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              {savedPortfolio && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    About Bio
                  </label>
                  <textarea
                    rows={4}
                    value={savedPortfolio.aboutBio}
                    onChange={(e) => updateField('aboutBio', e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                  />
                  <LexiconCoachBar
                    text={savedPortfolio.aboutBio}
                    targetRole={profile.targetRole}
                    contextLabel="Bio Verb & Impact Check"
                    compact
                    onInsertToken={(tok) =>
                      updateField(
                        'aboutBio',
                        savedPortfolio.aboutBio.trim() ? `${savedPortfolio.aboutBio.trim()} ${tok}` : tok
                      )
                    }
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={savedPortfolio?.contactEmail ?? contactEmail}
                  onChange={(e) => {
                    setContactEmail(e.target.value);
                    if (savedPortfolio) updateField('contactEmail', e.target.value);
                  }}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <div className="auto-grid-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GitHub / GitLab URL
                  </label>
                  <input
                    type="url"
                    value={savedPortfolio?.githubUrl ?? githubUrl}
                    onChange={(e) => {
                      setGithubUrl(e.target.value);
                      if (savedPortfolio) updateField('githubUrl', e.target.value);
                    }}
                    placeholder="https://github.com/..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    LinkedIn URL
                  </label>
                  <input
                    type="url"
                    value={savedPortfolio?.linkedinUrl ?? linkedinUrl}
                    onChange={(e) => {
                      setLinkedinUrl(e.target.value);
                      if (savedPortfolio) updateField('linkedinUrl', e.target.value);
                    }}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white accent-bg rounded-lg disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating Portfolio Narrative…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {savedPortfolio ? 'Refresh AI Portfolio Copy' : 'Generate Portfolio Studio'}
                </>
              )}
            </button>
          </form>

          {/* Right: Case Studies (Editable + Synced with Projects Studio) */}
          <div className="lg:col-span-7 min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display fluid-h2 font-semibold text-slate-900 dark:text-slate-100">
                Portfolio Case Studies ({savedPortfolio?.caseStudies.length || 0})
              </h2>
              <button
                type="button"
                onClick={handleAddManualCaseStudy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Custom Case Study
              </button>
            </div>

            {!savedPortfolio || savedPortfolio.caseStudies.length === 0 ? (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No portfolio case studies yet.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Click “Add to Portfolio” on any project inside Project Studio, add a custom case study above, or generate your portfolio on the left.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {savedPortfolio.caseStudies.map((cs, idx) => (
                  <div
                    key={cs.id || idx}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <input
                        type="text"
                        value={cs.title}
                        onChange={(e) => updateCaseStudy(idx, 'title', e.target.value)}
                        className="flex-1 min-w-0 font-display text-base font-semibold bg-transparent border-b border-transparent focus:border-slate-300 dark:focus:border-slate-700 text-slate-900 dark:text-slate-100 outline-none pb-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => removeCaseStudy(idx)}
                        aria-label="Remove case study"
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="auto-grid-sm text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Role</label>
                        <input
                          type="text"
                          value={cs.role}
                          onChange={(e) => updateCaseStudy(idx, 'role', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Stack (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={(cs.stack || []).join(', ')}
                          onChange={(e) =>
                            updateCaseStudy(
                              idx,
                              'stack',
                              e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean)
                            )
                          }
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="auto-grid-sm text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Problem</label>
                        <textarea
                          rows={2}
                          value={cs.problem}
                          onChange={(e) => updateCaseStudy(idx, 'problem', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Solution</label>
                        <textarea
                          rows={2}
                          value={cs.solution}
                          onChange={(e) => updateCaseStudy(idx, 'solution', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="auto-grid-sm text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Architecture</label>
                        <input
                          type="text"
                          value={cs.architecture}
                          onChange={(e) => updateCaseStudy(idx, 'architecture', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Quantified Impact
                        </label>
                        <input
                          type="text"
                          value={cs.impactMetrics}
                          onChange={(e) => updateCaseStudy(idx, 'impactMetrics', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <LexiconCoachBar
                      text={`${cs.problem}\n${cs.solution}\n${cs.impactMetrics}`}
                      targetRole={cs.role || profile.targetRole}
                      contextLabel="Case Study Action Verbs & Impact"
                      compact
                      onInsertToken={(tok) =>
                        updateCaseStudy(
                          idx,
                          'solution',
                          cs.solution.trim() ? `${cs.solution.trim()} ${tok}` : tok
                        )
                      }
                    />

                    {(() => {
                      const safeRepo = toSafeExternalUrl(cs.repoUrl);
                      const safeDemo = toSafeExternalUrl(cs.liveDemoUrl);
                      if (!safeRepo && !safeDemo) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                          {safeRepo && (
                            <a
                              href={safeRepo}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 accent-text hover:underline"
                            >
                              Repository
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {safeDemo && (
                            <a
                              href={safeDemo}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 accent-text hover:underline"
                            >
                              Live Demo
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {savedPortfolio && (
        <PublicShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          refKey={`portfolio:${profile.id}`}
          defaultSlugBase={slugifyShareBase(savedPortfolio.displayName || profile.name)}
          buildPayload={(slug) =>
            buildPortfolioSharePayload(
              savedPortfolio,
              slug,
              profile.careerProfileHub?.details?.location || ''
            )
          }
          onShowToast={(text) => flashNotice(text)}
        />
      )}
    </div>
  );
}
