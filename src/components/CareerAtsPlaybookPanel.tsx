import React, { useState } from 'react';
import {
  Sparkles,
  Loader2,
  Copy,
  Check,
  Download,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Mail,
  BookOpen,
  Globe,
  CheckCircle2,
  Save,
} from 'lucide-react';
import { CareerDocumentItem, CareerProfileDetails } from '../types';
import {
  buildDynamicOrStaticResumeWithAI,
  DynamicStaticResumeResponse,
  generateXyzCoverLetterWithAI,
  XyzCoverLetterResponse,
} from '../services/aiClient';
import { LexiconCoachBar } from './LexiconCoachBar';

interface CareerAtsPlaybookPanelProps {
  details: CareerProfileDetails;
  documents: CareerDocumentItem[];
  onSaveDocumentToVault: (doc: {
    kind: 'resume' | 'cover-letter';
    title: string;
    targetRole: string;
    content: string;
  }) => void;
}

const TARGET_COUNTRIES = [
  'Germany',
  'Singapore',
  'United Kingdom',
  'Netherlands',
  'United States',
  'Canada',
  'Australia',
  'United Arab Emirates',
  'India',
  'EU (Default Clean EU Style)',
  'Custom',
];

const FREE_ATS_TOOLS = [
  { name: 'Reactive Resume (Free Open-Source CV Builder)', url: 'https://rxresu.me/' },
  { name: 'Teal HQ Resume & JD Tracker', url: 'https://app.tealhq.com/home' },
  { name: 'Resume.com IT Cover Letter Templates', url: 'https://www.resume.com/coverletter/it/' },
  { name: 'Jobscan ATS Keyword Matcher', url: 'https://www.jobscan.co/' },
  { name: 'NodeFlair Free Resume Checker', url: 'https://www.nodeflair.com/' },
  { name: 'SkillSyncer Keyword Scanner', url: 'https://www.skillsyncer.com/' },
];

const TOP_5_ATS_WEIGHTS = [
  {
    rank: 1,
    title: 'Keyword Match',
    detail: 'Matches exact technical skills, tools, and domain phrases from the Job Description (e.g., SD-WAN, AWS, Kubernetes, Python, AI Evals).',
  },
  {
    rank: 2,
    title: 'Job Title Relevance',
    detail: 'Past and current titles align closely with the target role (accurate positioning without faking titles).',
  },
  {
    rank: 3,
    title: 'Years of Relevant Experience',
    detail: 'Clear MM/YYYY tenure showing hands-on years with the required platforms, tools, and production environments.',
  },
  {
    rank: 4,
    title: 'Clearly Listed Skills Section',
    detail: 'A dedicated, plain-text Skills section with clean comma-separated or grouped keywords that parsers read cleanly.',
  },
  {
    rank: 5,
    title: 'Achievements-Based Descriptions',
    detail: 'Action -> Skill -> Result bullets with measurable outcomes (e.g., "Reduced downtime by 30%") rather than passive job duties.',
  },
];

const RECOMMENDED_ORDER = [
  '1. Contact Information (Name, Phone, Email, LinkedIn, City/Country — no photo)',
  '2. Professional Summary (Max 50 words · ends with "Open to relocation.")',
  '3. Work Experience (Max 350 words · 50%+ bullets quantified)',
  '4. Project Title + Link (if applicable)',
  '5. Skills (Max 50 words · technical + soft skills from JD)',
  '6. Certifications & Training (Max 50 words · or "XYZ trained")',
  '7. Education (Max 50 words · MM/YYYY dates)',
  '8. Optional Add-Ons (Max 50 words · relevant languages/awards only)',
];

export function CareerAtsPlaybookPanel({
  details,
  documents,
  onSaveDocumentToVault,
}: CareerAtsPlaybookPanelProps) {
  const [subTab, setSubTab] = useState<'playbook' | 'dynamic-static' | 'xyz-cover'>('dynamic-static');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const primaryResume =
    documents.find((d) => d.kind === 'resume' && d.isPrimary) ||
    documents.find((d) => d.kind === 'resume');

  // Dynamic / Static Resume State
  const [resumeMode, setResumeMode] = useState<'dynamic' | 'static'>('dynamic');
  const [targetCountry, setTargetCountry] = useState('Germany');
  const [customCountry, setCustomCountry] = useState('');
  const [targetRole, setTargetRole] = useState(details.desiredRole || '');
  const [oldCvText, setOldCvText] = useState(primaryResume?.content || '');
  const [jobDescription, setJobDescription] = useState('');
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [resumeResult, setResumeResult] = useState<DynamicStaticResumeResponse | null>(null);

  // XYZ Cover Letter State
  const [clCompany, setClCompany] = useState('');
  const [clRole, setClRole] = useState(details.desiredRole || '');
  const [clCountry, setClCountry] = useState('Germany');
  const [clResume, setClResume] = useState(primaryResume?.content || '');
  const [clJd, setClJd] = useState('');
  const [clLoading, setClLoading] = useState(false);
  const [clError, setClError] = useState<string | null>(null);
  const [clResult, setClResult] = useState<XyzCoverLetterResponse | null>(null);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const downloadMarkdown = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleGenerateResume = async (e: React.FormEvent) => {
    e.preventDefault();
    setResumeLoading(true);
    setResumeError(null);
    try {
      const countryToUse =
        targetCountry === 'Custom'
          ? customCountry.trim() || 'EU (Default Clean EU Style)'
          : targetCountry;
      const result = await buildDynamicOrStaticResumeWithAI({
        mode: resumeMode,
        oldCvText: oldCvText.trim() || primaryResume?.content || '',
        jobDescription: resumeMode === 'dynamic' ? jobDescription.trim() : '',
        targetCountry: countryToUse,
        targetRole: targetRole.trim() || details.desiredRole || '',
        profileDetails: details,
      });
      setResumeResult(result);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Failed to generate ATS resume.');
    } finally {
      setResumeLoading(false);
    }
  };

  const handleGenerateXyzCoverLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    setClLoading(true);
    setClError(null);
    try {
      const result = await generateXyzCoverLetterWithAI({
        resumeText: clResume.trim() || primaryResume?.content || '',
        jobDescription: clJd.trim(),
        targetRole: clRole.trim() || details.desiredRole || '',
        companyName: clCompany.trim(),
        targetCountry: clCountry.trim(),
        profileDetails: details,
      });
      setClResult(result);
    } catch (err) {
      setClError(err instanceof Error ? err.message : 'Failed to generate XYZ cover letter.');
    } finally {
      setClLoading(false);
    }
  };

  const triggerVaultSave = (
    kind: 'resume' | 'cover-letter',
    title: string,
    role: string,
    content: string
  ) => {
    onSaveDocumentToVault({ kind, title, targetRole: role, content });
    setSavedNotice(`Saved "${title}" into your Resume & Cover Letter Vault.`);
    window.setTimeout(() => setSavedNotice(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('dynamic-static')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium min-h-[38px] ${
              subTab === 'dynamic-static'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Dynamic & Static Resume (500–600w)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('xyz-cover')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium min-h-[38px] ${
              subTab === 'xyz-cover'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            XYZ Cover Letter (220–250w)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('playbook')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium min-h-[38px] ${
              subTab === 'playbook'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            ATS Myths, Rules & Free Tools
          </button>
        </div>

        <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 px-2">
          Target ATS Range: 475–650 words · Clean single-column · Zero clichés
        </span>
      </div>

      {savedNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* SUBTAB 1: DYNAMIC COUNTRY-TAILORED & STATIC GENERAL PORTAL RESUME */}
      {subTab === 'dynamic-static' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateResume}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {resumeMode === 'dynamic'
                    ? 'Resume 1: Dynamic Country-Tailored ATS Builder (500–600 Words)'
                    : 'Resume 2: Static General Portal & LinkedIn Resume (Under 590 Words)'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {resumeMode === 'dynamic'
                    ? '3-step workflow: absorbs your Old CV, extracts JD keywords, and writes an international hiring-ready resume with strict section word budgets and 50%+ quantified Action -> Skill -> Result bullets.'
                    : 'One-time broad keyword-rich resume (15–25 researched APAC, EMEA, US & Canada keywords) optimized for job portals and recruiter search without targeting a single JD.'}
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setResumeMode('dynamic')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                    resumeMode === 'dynamic'
                      ? 'accent-bg text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Dynamic (JD + Country)
                </button>
                <button
                  type="button"
                  onClick={() => setResumeMode('static')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                    resumeMode === 'static'
                      ? 'accent-bg text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Static (General Portal)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Role / Title
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g. Cloud & AI Reliability Engineer"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              {resumeMode === 'dynamic' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Country Hiring Style
                  </label>
                  <select
                    value={targetCountry}
                    onChange={(e) => setTargetCountry(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {TARGET_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {resumeMode === 'dynamic' && targetCountry === 'Custom' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Specify Country
                  </label>
                  <input
                    type="text"
                    value={customCountry}
                    onChange={(e) => setCustomCountry(e.target.value)}
                    placeholder="e.g. Switzerland, Ireland, Japan"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Step 1: Your Existing / Old CV
                  </label>
                  {documents.filter((d) => d.kind === 'resume').length > 0 && (
                    <select
                      onChange={(e) => {
                        const found = documents.find((d) => d.id === e.target.value);
                        if (found) setOldCvText(found.content);
                      }}
                      defaultValue=""
                      className="text-[11px] px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                    >
                      <option value="" disabled>
                        Load from Vault…
                      </option>
                      {documents
                        .filter((d) => d.kind === 'resume')
                        .map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.title}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
                <textarea
                  rows={7}
                  value={oldCvText}
                  onChange={(e) => setOldCvText(e.target.value)}
                  placeholder="Paste your current/old CV here (or leave blank to build from your Career Profile tab details)..."
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <LexiconCoachBar
                  text={oldCvText}
                  targetRole={targetRole || details.desiredRole}
                  contextLabel="Source CV Verbs & Clichés"
                  compact
                  onInsertToken={(tok) =>
                    setOldCvText((prev) => (prev.trim() ? `${prev.trim()} ${tok}` : tok))
                  }
                />
              </div>

              {resumeMode === 'dynamic' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Step 2: Target Job Description (JD)
                  </label>
                  <textarea
                    rows={7}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste the exact Job Description you are applying for so keywords, skills, and role phrasing match..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Static General Portal Specification
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
                    <li>• Built for LinkedIn, Naukri, Indeed, StepStone, and global portals.</li>
                    <li>• Automatically weaves 15–25 broad APAC / EMEA / US / Canada keywords.</li>
                    <li>• Strictly capped under 590 words with clean single-column headings.</li>
                    <li>• Uses safe conservative impact phrasing ("approximately", "around", "over") when exact metrics aren’t in your source CV.</li>
                  </ul>
                </div>
              )}
            </div>

            {resumeError && <p className="text-xs text-rose-600 dark:text-rose-400">{resumeError}</p>}

            <button
              type="submit"
              disabled={resumeLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 min-h-[42px]"
            >
              {resumeLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Crafting & Auditing Word Budgets…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {resumeMode === 'dynamic'
                    ? `Generate ${targetCountry} Dynamic Resume (500–600w)`
                    : 'Generate Static General Portal Resume (≤590w)'}
                </>
              )}
            </button>
          </form>

          {resumeResult && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {resumeResult.modeLabel}
                    </span>
                    <span>·</span>
                    <span>Region Style: {resumeResult.targetCountryUsed}</span>
                    <span>·</span>
                    <span
                      className={`font-mono-num font-semibold ${
                        resumeResult.withinTargetBudget
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      Total: {resumeResult.totalWordCount} words
                    </span>
                    <span>·</span>
                    <span className="font-mono-num">
                      Quantified Bullets: {resumeResult.quantifiedBulletsPct}%
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText('dyn-md', resumeResult.markdownResume)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    {copiedKey === 'dyn-md' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'dyn-md' ? 'Copied' : 'Copy Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadMarkdown(
                        `pathfinder-${resumeResult.mode}-resume.md`,
                        resumeResult.markdownResume
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .md
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerVaultSave(
                        'resume',
                        `${resumeResult.mode === 'dynamic' ? `Dynamic (${resumeResult.targetCountryUsed})` : 'Static Portal'} — ${targetRole || details.desiredRole || 'ATS Resume'}`,
                        targetRole || details.desiredRole || '',
                        resumeResult.markdownResume
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save to Vault
                  </button>
                </div>
              </div>

              {/* Section-by-Section Word Count Audit */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Summary (≤50w)', val: resumeResult.sectionWordCounts.professionalSummary, max: 55 },
                  { label: 'Work Exp (≤350w)', val: resumeResult.sectionWordCounts.workExperience, max: 365 },
                  { label: 'Skills (≤50w)', val: resumeResult.sectionWordCounts.skills, max: 60 },
                  { label: 'Education (≤50w)', val: resumeResult.sectionWordCounts.education, max: 55 },
                  { label: 'Certs (≤50w)', val: resumeResult.sectionWordCounts.certifications, max: 55 },
                  { label: 'Projects', val: resumeResult.sectionWordCounts.projects, max: 100 },
                  { label: 'Optional (≤50w)', val: resumeResult.sectionWordCounts.optionalAddOns, max: 55 },
                  { label: 'Total Words', val: resumeResult.totalWordCount, max: 650 },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{metric.label}</div>
                    <div
                      className={`font-mono-num text-sm font-bold mt-0.5 ${
                        metric.val <= metric.max
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {metric.val}w
                    </div>
                  </div>
                ))}
              </div>

              {/* Extracted Keywords + Grammar/Tone Audit */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Keywords Woven In ({resumeResult.extractedKeywords.length})
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {resumeResult.extractedKeywords.join(' · ')}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Grammar, Spelling & Human-Tone Audit
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                    {resumeResult.grammarAndToneNotes.map((note, idx) => (
                      <li key={idx}>• {note}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Clean ATS Markdown Preview */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  ATS-Safe Resume Output (Copy straight into Reactive Resume / Teal / Notepad / Word)
                </div>
                <pre className="p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-800 max-h-[480px] overflow-y-auto">
                  {resumeResult.markdownResume}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: XYZ METHOD COVER LETTER (220-250 WORDS) */}
      {subTab === 'xyz-cover' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateXyzCoverLetter}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                XYZ Method Cover Letter Generator (220–250 Words)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Uses Google’s proven XYZ impact formula (<strong>X</strong> = What you did · <strong>Y</strong> = How you did it · <strong>Z</strong> = Measurable result), explicitly mentions openness to relocation, and eliminates robotic clichés.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Company
                </label>
                <input
                  type="text"
                  value={clCompany}
                  onChange={(e) => setClCompany(e.target.value)}
                  placeholder="e.g. Siemens, Stripe, SAP"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Role
                </label>
                <input
                  type="text"
                  value={clRole}
                  onChange={(e) => setClRole(e.target.value)}
                  placeholder="e.g. Forward Deployed Engineer"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Country / Relocation Location
                </label>
                <input
                  type="text"
                  value={clCountry}
                  onChange={(e) => setClCountry(e.target.value)}
                  placeholder="e.g. Germany, Singapore, UK"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Your Resume / Achievements
                </label>
                <textarea
                  rows={6}
                  value={clResume}
                  onChange={(e) => setClResume(e.target.value)}
                  placeholder="Paste your resume (or leave blank to pull from Career Profile)..."
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <LexiconCoachBar
                  text={clResume}
                  targetRole={clRole || details.desiredRole}
                  contextLabel="XYZ Action Verb Prep"
                  compact
                  onInsertToken={(tok) =>
                    setClResume((prev) => (prev.trim() ? `${prev.trim()} ${tok}` : tok))
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Job Description
                </label>
                <textarea
                  rows={6}
                  value={clJd}
                  onChange={(e) => setClJd(e.target.value)}
                  placeholder="Paste the Job Description to map your XYZ results directly to their priorities..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {clError && <p className="text-xs text-rose-600 dark:text-rose-400">{clError}</p>}

            <button
              type="submit"
              disabled={clLoading}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 min-h-[42px]"
            >
              {clLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Writing 220–250w XYZ Cover Letter…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate XYZ Cover Letter
                </>
              )}
            </button>
          </form>

          {clResult && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Subject: {clResult.subjectLine}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                    Word Count: <strong>{clResult.wordCount} words</strong> (Target: 220–250w)
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText('xyz-cl', clResult.coverLetterText)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    {copiedKey === 'xyz-cl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'xyz-cl' ? 'Copied' : 'Copy Cover Letter'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerVaultSave(
                        'cover-letter',
                        `XYZ Cover Letter — ${clCompany || clRole || 'Application'}`,
                        clRole || details.desiredRole || '',
                        `Subject: ${clResult.subjectLine}\n\n${clResult.coverLetterText}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save to Vault
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                {clResult.coverLetterText}
              </div>

              {clResult.xyzHighlights.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    XYZ Proof Breakdown
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {clResult.xyzHighlights.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                      >
                        <div>
                          <strong className="accent-text">X (Did):</strong> {item.xWhat}
                        </div>
                        <div>
                          <strong className="text-slate-800 dark:text-slate-200">Y (How):</strong> {item.yHow}
                        </div>
                        <div>
                          <strong className="text-emerald-700 dark:text-emerald-400">Z (Result):</strong>{' '}
                          {item.zResult}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: ATS MYTHS VS REALITY, TOP 5 WEIGHTAGE, FORMATTING & FREE TOOLS */}
      {subTab === 'playbook' && (
        <div className="space-y-5">
          {/* Myths vs Reality */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold">
                  ATS Myths (Why Only ~2% of Resumes Reach HR)
                </h3>
              </div>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2">
                <li>• <strong>Myth 1:</strong> Buying a paid ATS tool guarantees 100% pass rates across all companies.</li>
                <li>• <strong>Myth 2:</strong> Choosing DOCX vs. PDF alone decides whether your resume passes.</li>
                <li>• <strong>Myth 3:</strong> Multi-column graphic templates, logos, and skill bars impress ATS parsers.</li>
              </ul>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold">
                  ATS Reality & Best Practices
                </h3>
              </div>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2">
                <li>• Every company configures its own ATS filters — scores vary between tools, so never panic or buy random tools.</li>
                <li>• <strong>Tailor your resume per JD</strong> (Dynamic mode) and maintain a clean General Portal version (Static mode).</li>
                <li>• <strong>Audit & iterate calmly:</strong> treat shortlisting like rolling a dice for a 6 — troubleshoot keywords, proof, and outreach rather than complaining.</li>
              </ul>
            </div>
          </div>

          {/* Top 5 ATS Weightage */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Top 5 Things ATS Algorithms Weight (In Exact Priority Order)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              {TOP_5_ATS_WEIGHTS.map((item) => (
                <div
                  key={item.rank}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
                >
                  <div className="text-[11px] font-mono-num font-bold accent-text">
                    Priority #{item.rank}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Formatting Rules & Exact Section Order */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Formatting Rules for Clean ATS Parsing
              </h3>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
                <li>• Use clean, consistent <strong>11pt fonts</strong>: Arial, Calibri, or Times New Roman (PwC & Harvard formatting standard; paste through Notepad to strip hidden styles).</li>
                <li>• Keep total length inside <strong>475–650 words</strong> (1 page target for &lt;10 YOE per Ted Rogers 2025 &amp; Goldman Sachs recruiters) so key wins pop in the <strong>6–7s scan window</strong>.</li>
                <li>• Avoid tables, text boxes, multi-column layouts, graphics, photos, logos, or raw URLs inside bullets.</li>
                <li>• Use conventional headings: "Work Experience", "Skills", "Certifications", "Education" (or consider a <strong>Skills-Based CV</strong> grouping when pivoting careers).</li>
                <li>• <strong>Goldman Sachs Panel Rule — Zero Photos &amp; Peer Proofread:</strong> Skip headshots to save vital space, quantify even retail/volunteer work, and have 2+ peers review for zero SPAG typos.</li>
                <li>• <strong>Cover Letter Rule:</strong> Keep to 3–4 reflective paragraphs matching CV typography (220–250w XYZ tab above) with strict SPAG verification.</li>
              </ul>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recommended Resume Section Order
              </h3>
              <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
                {RECOMMENDED_ORDER.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 20-Year Experience Examples + Free Tools */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileText className="w-4 h-4 accent-text" />
                Handling 15–20+ Years Experience Without Bloating Word Count
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Keep deep detail on the <strong>last 10–12 years</strong> (5–6 impact bullets on latest role, 3–4 on prior 2 roles) and compress older roles into a concise 2-line <em>Earlier Career Summary</em> so your resume stays crisp inside 550–650 words.
              </p>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                <strong>Example Senior Summary (44 words):</strong> "Infrastructure & Cloud Architect with 20+ years delivering enterprise networks, AWS/Azure migrations, and SD-WAN modernization across global banks. Reduced multi-region downtime by 42% and cloud spend by 24% across 300+ production workloads. Led cross-functional teams up to 18 engineers. Open to relocation."
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recommended Free CV Builders & ATS Checkers
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FREE_ATS_TOOLS.map((tool) => (
                  <a
                    key={tool.url}
                    href={tool.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <span className="truncate">{tool.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
