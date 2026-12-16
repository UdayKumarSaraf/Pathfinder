import React, { useMemo, useState } from 'react';
import {
  Search,
  Copy,
  Check,
  Plus,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Globe,
  Sparkles,
  FileText,
} from 'lucide-react';
import {
  ACTION_VERB_CATEGORIES,
  CLICHE_BLOCKLIST,
  DOMAIN_PROCESS_KEYWORD_BANKS,
  INSTITUTIONAL_LEXICON_AUTHORITIES,
  PDF_EXTENDED_VERB_GROUPS,
  RECRUITER_FIELD_BENCHMARKS,
  REGIONAL_ATS_PLAYBOOKS,
  ROLE_KEYWORD_PACKS,
  UNIFIED_CONTENT_PLAYBOOKS,
  WEAK_VERB_REPLACEMENTS,
  analyzeCareerTextWithLexicon,
  matchRoleKeywordPack,
} from '../data/careerLexiconData';

interface CareerLexiconHubPanelProps {
  targetRole: string;
  activeResumeText: string;
  profileSummary: string;
  existingSkills: string[];
  onAddSkillsToProfile: (skills: string[]) => void;
  onInsertIntoSummary?: (text: string) => void;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
}

type HubSubTab = 'verbs' | 'analyzer' | 'keywords' | 'playbooks';
type RoleTagFilter = 'all' | 'ai' | 'rpa' | 'cloud' | 'fullstack' | 'data' | 'product' | 'leadership';

export function CareerLexiconHubPanel({
  targetRole,
  activeResumeText,
  profileSummary,
  existingSkills,
  onAddSkillsToProfile,
  onInsertIntoSummary,
  onShowToast,
}: CareerLexiconHubPanelProps) {
  const [subTab, setSubTab] = useState<HubSubTab>('verbs');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<RoleTagFilter>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const defaultPack = useMemo(() => matchRoleKeywordPack(targetRole), [targetRole]);
  const [selectedPackId, setSelectedPackId] = useState<string>(defaultPack.id);
  const [customAuditText, setCustomAuditText] = useState<string>(
    activeResumeText || profileSummary || ''
  );

  const existingSkillsLower = useMemo(
    () => new Set(existingSkills.map((s) => s.trim().toLowerCase())),
    [existingSkills]
  );

  const copyItem = async (key: string, value: string, label = 'Copied to clipboard') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onShowToast?.(label, 'success');
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const filteredVerbCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ACTION_VERB_CATEGORIES.filter(
      (cat) => selectedCategoryId === 'all' || cat.id === selectedCategoryId
    )
      .map((cat) => {
        const filteredVerbs = cat.verbs.filter((entry) => {
          const matchesRole = roleFilter === 'all' || entry.roleTags.includes(roleFilter);
          const matchesQuery =
            !q ||
            entry.verb.toLowerCase().includes(q) ||
            entry.bestFor.toLowerCase().includes(q) ||
            entry.exampleBullet.toLowerCase().includes(q);
          return matchesRole && matchesQuery;
        });
        return { ...cat, verbs: filteredVerbs };
      })
      .filter((cat) => cat.verbs.length > 0);
  }, [searchQuery, selectedCategoryId, roleFilter]);

  const totalDisplayedVerbs = useMemo(
    () => filteredVerbCategories.reduce((sum, c) => sum + c.verbs.length, 0),
    [filteredVerbCategories]
  );

  const filteredExtendedVerbGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PDF_EXTENDED_VERB_GROUPS.map((group) => ({
      ...group,
      verbs: group.verbs.filter((v) => !q || v.toLowerCase().includes(q)),
    })).filter((g) => g.verbs.length > 0);
  }, [searchQuery]);

  const totalExtendedPdfVerbs = useMemo(
    () =>
      new Set(
        PDF_EXTENDED_VERB_GROUPS.flatMap((g) => g.verbs.map((v) => v.toLowerCase()))
      ).size,
    []
  );

  const liveAudit = useMemo(
    () => analyzeCareerTextWithLexicon(customAuditText || activeResumeText || profileSummary, targetRole),
    [customAuditText, activeResumeText, profileSummary, targetRole]
  );

  const activePack = useMemo(
    () => ROLE_KEYWORD_PACKS.find((p) => p.id === selectedPackId) || defaultPack,
    [selectedPackId, defaultPack]
  );

  const handleAddMissingRoleKeywords = () => {
    const missingFromProfile = [
      ...activePack.coreTechnical,
      ...activePack.architectureSystems,
      ...activePack.impactDelivery,
    ]
      .map((item) => item.term)
      .filter((term) => !existingSkillsLower.has(term.toLowerCase()))
      .slice(0, 6);

    if (missingFromProfile.length === 0) {
      onShowToast?.('All highlighted role keywords are already in your profile skills.', 'success');
      return;
    }
    onAddSkillsToProfile(missingFromProfile);
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-Tab Strip */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 accent-text shrink-0" />
              Consolidated Action Verbs, Keywords & Recruiter Standards Hub
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
              Single source of truth integrating {totalExtendedPdfVerbs}+ researched verbs and benchmarks from Harvard OCS, Yale OCS, UPenn, MIT CAPD, Ted Rogers (2025), WMU Business/IT, Goldman Sachs Recruiters Panel, PwC Toolkit, O*NET, WEF 2025, and IEEE/ISO.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-right">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Active Resume Score
              </div>
              <div
                className={`font-mono-num text-xl font-bold ${
                  liveAudit.communicationScore >= 75
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : liveAudit.communicationScore >= 50
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {liveAudit.wordCount > 0 ? `${liveAudit.communicationScore}/100` : 'No Draft'}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-slate-100 dark:border-slate-800">
          {(
            [
              { id: 'verbs', label: 'Action Verbs Library' },
              { id: 'analyzer', label: 'Live Bullet & Cliché Audit' },
              { id: 'keywords', label: 'Role & Regional ATS Packs' },
              { id: 'playbooks', label: 'Unified Writing Playbooks' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
                subTab === t.id
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* ==================== TAB 1: HARVARD OCS ACTION VERBS LIBRARY ==================== */}
      {subTab === 'verbs' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search verb, use case, or example (e.g. RAG, latency, mentored)..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
              <div className="md:col-span-4">
                <select
                  aria-label="Filter by competency category"
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All {ACTION_VERB_CATEGORIES.length} Competency Categories</option>
                  {ACTION_VERB_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <select
                  aria-label="Filter by engineering track"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as RoleTagFilter)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Role Tracks</option>
                  <option value="ai">Applied AI / FDE / LLM</option>
                  <option value="rpa">RPA to AI Automation</option>
                  <option value="cloud">Cloud / SRE / Security</option>
                  <option value="fullstack">Full-Stack / Backend</option>
                  <option value="data">Data / ML Pipelines</option>
                  <option value="product">Product / TPM</option>
                  <option value="leadership">Leadership & Management</option>
                </select>
              </div>
            </div>
            <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              Showing {totalDisplayedVerbs} high-agency Harvard OCS verbs across {filteredVerbCategories.length} categories
            </div>
          </div>

          <div className="space-y-4">
            {filteredVerbCategories.map((cat) => (
              <section
                key={cat.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      {cat.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {cat.competencySummary}
                    </p>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {cat.formulaPattern}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {cat.verbs.map((entry) => (
                    <div
                      key={entry.verb}
                      className="p-3.5 rounded-lg bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-display text-sm font-bold accent-text">
                            {entry.verb}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono truncate">
                            {entry.roleTags.join(' · ')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              copyItem(`v_${entry.verb}`, entry.exampleBullet, `Copied "${entry.verb}" bullet example`)
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                          >
                            {copiedKey === `v_${entry.verb}` ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Copy Bullet</span>
                          </button>
                          {onInsertIntoSummary && (
                            <button
                              type="button"
                              onClick={() => onInsertIntoSummary(entry.verb)}
                              className="inline-flex items-center gap-0.5 text-[11px] font-semibold accent-text hover:underline whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              Use Verb
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Best for: {entry.bestFor}
                      </p>
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                        “{entry.exampleBullet}”
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ))}

            {/* Full 360+ Researched PDF Action Verb Reference Index */}
            {filteredExtendedVerbGroups.length > 0 && (
              <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Complete Functional Action Verb Index ({totalExtendedPdfVerbs}+ Verified Verbs)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every unique verb across Yale OCS, UPenn Career Services, MIT CAPD, Yana Parker, Ted Rogers (2025), and WMU Management & IT — click any verb to copy or insert.
                  </p>
                </div>

                <div className="space-y-4">
                  {filteredExtendedVerbGroups.map((group) => (
                    <div
                      key={group.id}
                      className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {group.title} ({group.verbs.length})
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {group.sources}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {group.verbs.map((verb) => (
                          <button
                            key={`${group.id}_${verb}`}
                            type="button"
                            onClick={() => {
                              if (onInsertIntoSummary) {
                                onInsertIntoSummary(verb);
                              } else {
                                copyItem(`ext_${group.id}_${verb}`, verb, `Copied "${verb}"`);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors"
                          >
                            {copiedKey === `ext_${group.id}_${verb}` ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : null}
                            <span>{verb}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: LIVE BULLET, WEAK VERB & CLICHE AUDIT ==================== */}
      {subTab === 'analyzer' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Test Any Resume, Bullet, Cover Letter, or Answer
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Instant deterministic check for Harvard OCS action verbs, passive phrasing, clichés, and metric density.
                  </p>
                </div>
                {activeResumeText && (
                  <button
                    type="button"
                    onClick={() => setCustomAuditText(activeResumeText)}
                    className="text-[11px] font-semibold accent-text hover:underline whitespace-nowrap shrink-0"
                  >
                    Load Primary Resume
                  </button>
                )}
              </div>

              <textarea
                rows={12}
                value={customAuditText}
                onChange={(e) => setCustomAuditText(e.target.value)}
                placeholder="Paste resume bullets, LinkedIn About copy, or cover letter text to audit..."
                className="w-full px-3 py-2.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Comm Score</div>
                  <div className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                    {liveAudit.communicationScore}/100
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Quantified</div>
                  <div className="font-mono-num text-base font-bold text-slate-900 dark:text-slate-100">
                    {liveAudit.metricRatioPct}%
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Strong Verbs</div>
                  <div className="font-mono-num text-base font-bold text-emerald-600 dark:text-emerald-400">
                    {liveAudit.strongVerbsFound.length}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Weak / Cliché</div>
                  <div className="font-mono-num text-base font-bold text-amber-600 dark:text-amber-400">
                    {liveAudit.weakOpenersFound.length + liveAudit.clichesFound.length}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              {/* Top Diagnostic Fixes */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 accent-text" />
                  Priority Writing Upgrades ({liveAudit.matchedRolePackTitle})
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {liveAudit.topFixes.map((fix, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {idx + 1}. {fix}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Detected Strong Verbs & Matched/Missing Keywords */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Strong Researched Action Verbs Found ({liveAudit.strongVerbsFound.length})
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {liveAudit.strongVerbsFound.length > 0
                    ? liveAudit.strongVerbsFound.map((v) => v.verb).join(' · ')
                    : 'None detected yet — open bullets with verbs from the Action Verbs Library.'}
                </p>
                {liveAudit.processKeywordsFound && liveAudit.processKeywordsFound.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Management & IT Process Terms Detected ({liveAudit.processKeywordsFound.length})
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {liveAudit.processKeywordsFound.join(' · ')}
                    </p>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Missing High-Value Keywords for {liveAudit.matchedRolePackTitle}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {liveAudit.missingRoleKeywords.slice(0, 8).map((kw) => (
                    <button
                      key={kw.term}
                      type="button"
                      onClick={() => copyItem(`aud_${kw.term}`, kw.term, `Copied "${kw.term}"`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                    >
                      <Copy className="w-3 h-3 text-slate-400" />
                      {kw.term}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Complete Weak-to-Strong Upgrade Reference + Cliche Blocklist */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Weak & Passive Openers → Harvard OCS Upgrades ({WEAK_VERB_REPLACEMENTS.length})
              </h3>
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {WEAK_VERB_REPLACEMENTS.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        Avoid: “{item.weakPhrase.trim()}”
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Use: {item.strongAlternatives.slice(0, 3).join(', ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Before: {item.beforeExample}
                    </p>
                    <p className="text-[11px] text-slate-800 dark:text-slate-200">
                      After: {item.afterExample}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-rose-500" />
                Banned AI & Corporate Clichés ({CLICHE_BLOCKLIST.length})
              </h3>
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {CLICHE_BLOCKLIST.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1 text-xs"
                  >
                    <div className="font-semibold text-rose-700 dark:text-rose-400">
                      Never write: “{item.phrase}”
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.whyAvoid}
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      Grounded Rewrite: “{item.rewriteExample}”
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: ROLE & REGIONAL ATS KEYWORD PACKS ==================== */}
      {subTab === 'keywords' && (
        <div className="space-y-5">
          {/* Role selector + 1-click skill sync */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Institutional Role Keyword Packs (O*NET · WEF 2025 · IEEE/ACM/ISO · SHRM/PMI)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Inspect verified keywords and click to copy or add directly into your Career Profile Skills.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddMissingRoleKeywords}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Missing Keywords to Profile
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ROLE_KEYWORD_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => setSelectedPackId(pack.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                    activePack.id === pack.id
                      ? 'accent-border accent-soft-bg accent-text'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {pack.roleTitle}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400 pt-1">
              <strong className="text-slate-800 dark:text-slate-200">ATS Title Synonyms:</strong>{' '}
              {activePack.synonyms.join(' · ')}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  { label: 'Core Technical & Tooling', items: activePack.coreTechnical },
                  { label: 'Architecture & Systems', items: activePack.architectureSystems },
                  { label: 'Impact & Delivery KPIs', items: activePack.impactDelivery },
                  { label: 'Compliance & Governance', items: activePack.complianceGovernance },
                ] as const
              ).map((group) => (
                <div
                  key={group.label}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {group.label}
                  </div>
                  <div className="space-y-2">
                    {group.items.map((item) => {
                      const inProfile = existingSkillsLower.has(item.term.toLowerCase());
                      return (
                        <div
                          key={item.term}
                          className="flex items-start justify-between gap-2 text-xs pb-2 border-b border-slate-200/60 dark:border-slate-800 last:border-b-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {item.term}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {item.institution}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.whyItMatters}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => copyItem(`kw_${item.term}`, item.term, `Copied "${item.term}"`)}
                              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            >
                              {copiedKey === `kw_${item.term}` ? 'Copied' : 'Copy'}
                            </button>
                            {!inProfile ? (
                              <button
                                type="button"
                                onClick={() => onAddSkillsToProfile([item.term])}
                                className="text-[11px] font-semibold accent-text hover:underline whitespace-nowrap"
                              >
                                + Skill
                              </button>
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Regional ATS Playbooks */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Globe className="w-4 h-4 accent-text" />
              Global Regional ATS Rules & Portal Tokens
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {REGIONAL_ATS_PLAYBOOKS.map((reg) => (
                <div
                  key={reg.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {reg.regionLabel}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                    Target: {reg.cvLengthTarget}
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {reg.keyParsersRules.map((rule, idx) => (
                      <li key={idx}>• {rule}</li>
                    ))}
                  </ul>
                  <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <strong>Availability Tokens:</strong> {reg.availabilityTokens.join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* WMU Management & IT Terms and Processes Explorer */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {DOMAIN_PROCESS_KEYWORD_BANKS.map((bank) => (
              <section
                key={bank.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {bank.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {bank.sourceLabel} · {bank.advisoryNote}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {bank.terms.map((term) => {
                    const inProfile = existingSkillsLower.has(term.toLowerCase());
                    return (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          if (!inProfile) {
                            onAddSkillsToProfile([term]);
                          } else {
                            copyItem(`proc_${term}`, term, `Copied "${term}"`);
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                          inProfile
                            ? 'accent-border accent-soft-bg accent-text'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                        }`}
                      >
                        {inProfile ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                        ) : (
                          <Plus className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span>{term}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-amber-800 dark:text-amber-300">
                  <strong>Avoid raw traits alone:</strong> Replace ungrounded adjectives ({bank.overusedTraitWarnings.join(', ')}) with quantified metrics + process terms above.
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: UNIFIED WRITING PLAYBOOKS & AUTHORITIES ==================== */}
      {subTab === 'playbooks' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {UNIFIED_CONTENT_PLAYBOOKS.map((guide) => (
              <div
                key={guide.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {guide.title}
                  </h3>
                  <span className="font-mono-num text-[11px] accent-text shrink-0">
                    {guide.lengthOrScoreTarget}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Best Used For: {guide.targetUseCase}
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  {guide.coreFormula}
                </div>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {guide.checklistRules.map((r, idx) => (
                    <li key={idx}>• {r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <FileText className="w-4 h-4 accent-text" />
              Authoritative Standards Indexed Across AI Prompts & Live Scanners
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {INSTITUTIONAL_LEXICON_AUTHORITIES.map((auth) => (
                <div
                  key={auth.id}
                  className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {auth.name}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{auth.focus}</p>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                    Rule: {auth.goldenRule}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Recruiter Panel Benchmarks (Ted Rogers 2025, Goldman Sachs, PwC) */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 accent-text" />
              Recruiter Screening Benchmarks (Ted Rogers 2025 · Goldman Sachs · PwC)
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
              {RECRUITER_FIELD_BENCHMARKS.map((bench) => (
                <div
                  key={bench.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {bench.source}
                  </div>
                  <div className="text-[11px] font-mono-num accent-text font-semibold">
                    {bench.headlineMetric}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {bench.summary}
                  </p>
                  <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                    {bench.actionableRules.map((rule, idx) => (
                      <li key={idx}>• {rule}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
