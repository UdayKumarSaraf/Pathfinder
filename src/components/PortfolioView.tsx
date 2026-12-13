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
} from 'lucide-react';
import {
  PortfolioCaseStudy,
  PortfolioSpec,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import { generatePortfolioSpecWithAI } from '../services/aiClient';
import { buildStandalonePortfolioHtml, downloadTextFile } from '../utils/workspaceHelpers';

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

  const syncedProjectCount = (profile.projects || []).filter((p) => p.addedToPortfolio).length;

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
          liveDemoUrl: p.gitConfig.liveDemoUrl || undefined,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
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
            className="w-full h-[680px] bg-white"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Profile & Generator */}
          <form
            onSubmit={handleGenerateWithAI}
            className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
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
                        className="flex-1 font-display text-base font-semibold bg-transparent border-b border-transparent focus:border-slate-300 dark:focus:border-slate-700 text-slate-900 dark:text-slate-100 outline-none pb-0.5"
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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

                    {(cs.repoUrl || cs.liveDemoUrl) && (
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                        {cs.repoUrl && (
                          <a
                            href={cs.repoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 accent-text hover:underline"
                          >
                            Repository
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {cs.liveDemoUrl && (
                          <a
                            href={cs.liveDemoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 accent-text hover:underline"
                          >
                            Live Demo
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
