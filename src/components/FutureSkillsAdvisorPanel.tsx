import React, { useState } from 'react';
import {
  Compass,
  Sparkles,
  Loader2,
  ExternalLink,
  Copy,
  Check,
  Download,
  Trash2,
  Info,
  Cpu,
  Users,
  TrendingUp,
} from 'lucide-react';
import { CareerProfileDetails, FutureSkillsAdvisorReport } from '../types';
import { generateFutureSkillsAdvisorWithAI } from '../services/aiClient';

interface FutureSkillsAdvisorPanelProps {
  details: CareerProfileDetails;
  savedReport: FutureSkillsAdvisorReport | null;
  onSaveReport: (report: FutureSkillsAdvisorReport | null) => void;
}

const VERIFIED_SOURCES = [
  {
    label: 'WEF Future of Jobs Report 2025 (Published)',
    url: 'https://www.weforum.org/publications/the-future-of-jobs-report-2025',
  },
  {
    label: 'WEF Future of Jobs Report 2027 (Biennial — Transparency Checked)',
    url: 'https://www.weforum.org/publications/the-future-of-jobs-report-2027',
  },
  {
    label: 'Global Tech Layoffs Tracker (Layoffs.fyi)',
    url: 'https://layoffs.fyi/',
  },
];

export function FutureSkillsAdvisorPanel({
  details,
  savedReport,
  onSaveReport,
}: FutureSkillsAdvisorPanelProps) {
  const [domain, setDomain] = useState(
    savedReport?.domain || details.desiredRole || details.currentRole || 'Cloud, Infrastructure & Applied AI'
  );
  const [yearsExperience, setYearsExperience] = useState(
    savedReport?.yearsExperience || details.yearsExperience || ''
  );
  const [skillsInput, setSkillsInput] = useState(
    savedReport?.coreSkills.join(', ') || details.skills.slice(0, 5).join(', ')
  );
  const [targetMarket, setTargetMarket] = useState('Global (EU, APAC, US, India)');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSkills = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!domain.trim() || parsedSkills.length === 0) {
      setError('Enter your current IT domain and at least 1–5 core technical skills.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const report = await generateFutureSkillsAdvisorWithAI({
        domain: domain.trim(),
        yearsExperience: yearsExperience.trim(),
        coreSkills: parsedSkills,
        targetMarket: targetMarket.trim(),
      });
      onSaveReport(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate Future Skills analysis.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!savedReport) return;
    try {
      await navigator.clipboard.writeText(savedReport.markdownReport);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadMarkdown = () => {
    if (!savedReport) return;
    const blob = new Blob([savedReport.markdownReport], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pathfinder-future-skills-advisor-${savedReport.createdAt.slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Input Form */}
      <form
        onSubmit={handleAnalyze}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Compass className="w-4 h-4 accent-text" />
            Global Career & Future Skills Advisor (Under 600 Words)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Compares your current domain & technical stack against WEF Future of Jobs (2025 published + 2027 availability transparency), Global Tech Layoffs (Layoffs.fyi), and emerging role demand (FDE, AI Evals, Agentic Systems, FinOps). Strictly separates Published Data from Projections.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Current IT Domain
            </label>
            <input
              type="text"
              required
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="e.g. RPA / Network / Cloud / Full-Stack"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Years of Experience
            </label>
            <input
              type="text"
              value={yearsExperience}
              onChange={(e) => setYearsExperience(e.target.value)}
              placeholder="e.g. 5.5 years"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Top 3–5 Core Technical Skills
            </label>
            <input
              type="text"
              required
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              placeholder="e.g. Python, AWS, Terraform, SQL, Automation"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Region / Market
            </label>
            <input
              type="text"
              value={targetMarket}
              onChange={(e) => setTargetMarket(e.target.value)}
              placeholder="e.g. EU, Singapore, US, Global"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Verified Benchmark Links */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {VERIFIED_SOURCES.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <span>{src.label}</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>
          ))}
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 min-h-[42px]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Benchmarking WEF & Market Trends…
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Run Future Skills & Career Advisor
            </>
          )}
        </button>
      </form>

      {/* Output Report */}
      {savedReport && (
        <div className="space-y-5">
          {/* Transparency Banner & Actions */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Future Skills Strategy: {savedReport.domain}
                </h3>
                <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  Experience: {savedReport.yearsExperience} · Concise Report ({savedReport.totalWords} words)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Report'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .md
                </button>
                <button
                  type="button"
                  onClick={() => onSaveReport(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Source Transparency:</strong> {savedReport.sourceStatusNote}
              </span>
            </div>
          </div>

          {/* Section 1: Future Direction (5 Insights) */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              1. Future Direction of Your Domain (Next 3–5 Years)
            </h4>
            <div className="space-y-2">
              {savedReport.futureDirection.map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <span className="text-slate-800 dark:text-slate-200">
                    <strong className="font-mono-num mr-1.5">{idx + 1}.</strong>
                    {item.insight}
                  </span>
                  <span className="text-[10px] font-mono-num font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                    [{item.evidenceBasis}]
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2 & 3: Tables */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 overflow-x-auto">
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                2. Current Skill Relevance
              </h4>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Skill</th>
                    <th className="py-2 pr-3 font-medium">Relevance</th>
                    <th className="py-2 font-medium">Why</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {savedReport.currentSkillRelevance.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                        {row.skill}
                      </td>
                      <td className="py-2.5 pr-3 font-mono-num font-semibold">
                        <span
                          className={
                            /high/i.test(row.relevance)
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : /low/i.test(row.relevance)
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {row.relevance}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-400">{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 overflow-x-auto">
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                3. Future Skills to Build (Prioritized)
              </h4>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Skill</th>
                    <th className="py-2 pr-3 font-medium">Category</th>
                    <th className="py-2 pr-3 font-medium">Priority</th>
                    <th className="py-2 font-medium">Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {savedReport.futureSkillsTable.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                        {row.skill}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400">
                        {row.category}
                      </td>
                      <td className="py-2.5 pr-3 font-mono-num font-semibold accent-text whitespace-nowrap">
                        {row.priority}
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-400">
                        {row.whyItMatters}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4 & 5: AI Advantage vs Human Advantage */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Cpu className="w-4 h-4 accent-text" />
                4. AI Advantage (3 Ways to Multiply Output Today)
              </h4>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {savedReport.aiAdvantage.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                5. Human Advantage (3 Areas AI Cannot Replace)
              </h4>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {savedReport.humanAdvantage.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Section 6: Emerging Roles + Top 3 Immediate Starting Priorities */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 accent-text" />
              6. Future Career Potential & Top 3 Starting Priorities
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {savedReport.emergingRoles.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.role}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.whyFits}
                  </p>
                </div>
              ))}
            </div>
            <div className="p-4 rounded-xl accent-soft-bg border accent-border space-y-1.5">
              <div className="text-xs font-semibold accent-text">
                Start Here — Your Top 3 Priorities
              </div>
              <ol className="text-xs text-slate-800 dark:text-slate-200 space-y-1 list-decimal list-inside">
                {savedReport.top3Priorities.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
