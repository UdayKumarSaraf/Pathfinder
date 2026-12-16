import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Sparkles,
  Loader2,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  PenTool,
  Award,
} from 'lucide-react';
import {
  CareerDocumentItem,
  CareerProfileDetails,
  LinkedInAuditAssets,
  LinkedInPostDraft,
} from '../types';
import {
  generateLinkedInPostWithAI,
  generateLinkedInProfilePackWithAI,
} from '../services/aiClient';
import { LexiconCoachBar } from './LexiconCoachBar';
import { matchRoleKeywordPack } from '../data/careerLexiconData';

interface LinkedInAuditStudioPanelProps {
  details: CareerProfileDetails;
  documents: CareerDocumentItem[];
  checklist: Record<string, boolean>;
  assets: LinkedInAuditAssets;
  onToggleStep: (stepId: string) => void;
  onUpdateAssets: (updater: (prev: LinkedInAuditAssets) => LinkedInAuditAssets) => void;
}

const LINKEDIN_12_STEPS = [
  {
    id: 'step-1',
    num: 1,
    title: 'Turn Off Activity Broadcasts Before Editing',
    tip: 'Go to Settings -> Visibility -> Share profile updates with your network -> OFF while overhauling your profile so recruiters only see the finished upgrade.',
  },
  {
    id: 'step-2',
    num: 2,
    title: 'Clean, Friendly, High-Contrast Profile Photo',
    tip: 'Clear headshot, good natural lighting, neutral background, shoulders-up framing, approachable expression.',
  },
  {
    id: 'step-3',
    num: 3,
    title: 'Custom Value Banner with Role & Tech Stack',
    tip: 'Replace the blank grey cover with a crisp banner featuring your role, 3–4 core technologies, and a short value hook (use the Plug-and-Play Banner Hooks below).',
  },
  {
    id: 'step-4',
    num: 4,
    title: 'Searchable Headline: [Role] + [Tech] + [Impact]',
    tip: 'Use the exact recruiter search keywords for your target role rather than vague titles like "Seeking Opportunities".',
  },
  {
    id: 'step-5',
    num: 5,
    title: 'Human About Section (150–200 Words)',
    tip: 'First-person story: who you are, core production problems you solve, top technical stack, 2–3 quantified wins, and "Open to relocation / global roles".',
  },
  {
    id: 'step-6',
    num: 6,
    title: 'Experience Section with 2–3 Impact Bullets Each',
    tip: 'Lead with Action -> Skill -> Outcome rather than copying HR job descriptions. Pin 1–2 live project links or repos under Featured.',
  },
  {
    id: 'step-7',
    num: 7,
    title: '10–15 Targeted Skills (Pinned Top 3 to Target Role)',
    tip: 'Align your top skills with exact JD terms so LinkedIn Recruiter search filters surface your profile.',
  },
  {
    id: 'step-8',
    num: 8,
    title: 'Request 2–3 Authentic Recommendations',
    tip: 'Ask a former manager or senior teammate using the polite 3-line outreach template below.',
  },
  {
    id: 'step-9',
    num: 9,
    title: 'Strategic Networking & Hiring Manager Outreach',
    tip: 'Send 5–10 personalized, respectful connection requests per week to engineers, leads, and recruiters in target markets.',
  },
  {
    id: 'step-10',
    num: 10,
    title: 'Consistent 70-20-10 Content Rhythm (1–2x/Week)',
    tip: '70% Hands-on expertise & lessons · 20% Community questions & industry discussions · 10% Personal wins, launches, or certifications.',
  },
  {
    id: 'step-11',
    num: 11,
    title: 'Certifications, Projects & Continuous Learning',
    tip: 'Keep current cloud/AI/security certifications and GitHub capstone projects visible with verifiable dates.',
  },
  {
    id: 'step-12',
    num: 12,
    title: 'Clean Custom Public LinkedIn URL',
    tip: 'Edit your public URL to linkedin.com/in/firstname-lastname (remove random numbers/characters) before adding it to your ATS resume.',
  },
];

const PLUG_AND_PLAY_BANNER_HOOKS = [
  'Building Resilient Cloud & AI Systems · Turning Complexity Into Uptime',
  'Forward Deployed & Applied AI Engineer · Shipping Production Workflows Fast',
  'Cloud Security · Automation · Scalable Architecture | Open to Global Roles',
  'From Legacy Bottlenecks to Observable, High-Speed Production Systems',
];

const REFERENCE_PROFILES = [
  { name: 'Rini Laha — Reference Profile', url: 'https://www.linkedin.com/in/rini-laha/' },
  { name: 'Saurabh Singh — Reference Profile', url: 'https://www.linkedin.com/in/singhsaurabhdev/' },
  { name: 'Anurag Kumar — Reference Profile', url: 'https://www.linkedin.com/in/anurag-kumar-ljmu/' },
];

const RECOMMENDATION_TEMPLATE =
  'Hi [Name], I really enjoyed working together on [Project/System] at [Company]. I am updating my LinkedIn profile for upcoming [Target Role] opportunities—if you have 2 minutes, would you mind writing a brief 2–3 sentence recommendation highlighting our work on [Specific Impact]? Happy to return the favor anytime!';

const NETWORKING_TEMPLATE =
  'Hi [Name], I noticed your work leading [Team/Domain] at [Company]. I have [X] years of hands-on experience in [Top 2 Skills] and recently shipped [Brief Concrete Win]. Would love to connect and follow your insights on [Topic].';

export function LinkedInAuditStudioPanel({
  details,
  documents,
  checklist,
  assets,
  onToggleStep,
  onUpdateAssets,
}: LinkedInAuditStudioPanelProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [targetRole, setTargetRole] = useState(details.desiredRole || details.currentRole || '');
  const [techStack, setTechStack] = useState(details.skills.slice(0, 6).join(', '));
  const [packLoading, setPackLoading] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);

  const [postPillar, setPostPillar] = useState<'70-expertise' | '20-engagement' | '10-wins'>(
    '70-expertise'
  );
  const [postTopic, setPostTopic] = useState('');
  const [postLoading, setPostLoading] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const primaryResume =
    documents.find((d) => d.kind === 'resume' && d.isPrimary) ||
    documents.find((d) => d.kind === 'resume');

  const doneCount = LINKEDIN_12_STEPS.filter((s) => Boolean(checklist[s.id])).length;
  const pct = Math.round((doneCount / LINKEDIN_12_STEPS.length) * 100);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const handleGenerateProfilePack = async () => {
    setPackLoading(true);
    setPackError(null);
    try {
      const res = await generateLinkedInProfilePackWithAI({
        resumeText: primaryResume?.content || '',
        targetRole: targetRole.trim() || details.desiredRole || 'Software & AI Engineer',
        techStack: techStack.trim(),
        profileDetails: details,
      });
      onUpdateAssets((prev) => ({
        ...prev,
        headline: res.headline,
        about: res.aboutSection,
        experienceBullets: res.experienceBullets,
        bannerHooks: res.bannerHooks,
      }));
    } catch (err) {
      setPackError(err instanceof Error ? err.message : 'Failed to generate LinkedIn pack.');
    } finally {
      setPackLoading(false);
    }
  };

  const handleGeneratePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostLoading(true);
    setPostError(null);
    try {
      const res = await generateLinkedInPostWithAI({
        targetRole: targetRole.trim() || details.desiredRole || 'Engineer',
        techStack: techStack.trim(),
        postPillar,
        postTopic: postTopic.trim(),
        profileDetails: details,
      });
      const draft: LinkedInPostDraft = {
        id: `lipost_${Date.now()}`,
        pillar: postPillar,
        topic: postTopic.trim() || res.hookLine,
        content: `${res.postContent}\n\n${res.hashtags.join(' ')}`,
        wordCount: res.wordCount,
        createdAt: new Date().toISOString(),
      };
      onUpdateAssets((prev) => ({
        ...prev,
        posts: [draft, ...(prev.posts || [])].slice(0, 12),
      }));
      setPostTopic('');
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Failed to generate LinkedIn post.');
    } finally {
      setPostLoading(false);
    }
  };

  const handleDeletePost = (id: string) => {
    onUpdateAssets((prev) => ({
      ...prev,
      posts: (prev.posts || []).filter((p) => p.id !== id),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header Progress Card */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            12-Step LinkedIn Self-Audit & AI Optimization Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Complete the 12-step recruiter readiness audit, generate your Headline + 150–200w About + Impact Bullets, and publish consistent 70-20-10 LinkedIn posts.
          </p>
        </div>
        <div className="sm:text-right shrink-0">
          <div className="text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100">
            {doneCount} / 12 Steps Complete ({pct}%)
          </div>
          <div className="w-44 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1.5">
            <div className="h-full accent-bg transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* Interactive 12-Step Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {LINKEDIN_12_STEPS.map((step) => {
          const checked = Boolean(checklist[step.id]);
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onToggleStep(step.id)}
              className={`p-4 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                checked
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/70'
                  : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              {checked ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Step {step.num}: {step.title}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  {step.tip}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* AI LinkedIn Profile Pack Generator */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Award className="w-4 h-4 accent-text" />
              AI LinkedIn Profile Pack (Headline · 150–200w About · Experience Bullets · Banner Hooks)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Uses your Career Profile and primary Vault resume to craft recruiter-searchable copy.
            </p>
          </div>
          <button
            type="button"
            disabled={packLoading}
            onClick={handleGenerateProfilePack}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 min-h-[40px] shrink-0"
          >
            {packLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating Pack…
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate LinkedIn Profile Pack
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="Target Role (e.g. Forward Deployed AI Engineer)"
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={techStack}
            onChange={(e) => setTechStack(e.target.value)}
            placeholder="Core Tech Stack (comma-separated)"
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
          />
        </div>

        {packError && <p className="text-xs text-rose-600 dark:text-rose-400">{packError}</p>}

        {(assets.headline || assets.about) && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {assets.headline && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide accent-text">
                    Optimized Headline
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('li-headline', assets.headline || '')}
                    className="inline-flex items-center gap-1 text-[11px] accent-text hover:underline"
                  >
                    {copiedKey === 'li-headline' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === 'li-headline' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {assets.headline}
                </p>
              </div>
            )}

            {assets.about && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide accent-text">
                    About Section (150–200 Words)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('li-about', assets.about || '')}
                    className="inline-flex items-center gap-1 text-[11px] accent-text hover:underline"
                  >
                    {copiedKey === 'li-about' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === 'li-about' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                  {assets.about}
                </p>
                <LexiconCoachBar
                  text={assets.about}
                  targetRole={targetRole || details.desiredRole}
                  contextLabel="About Cliché & Impact Audit"
                  compact
                />
              </div>
            )}

            {assets.experienceBullets && assets.experienceBullets.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide accent-text">
                    Experience Impact Bullets
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText('li-bullets', (assets.experienceBullets || []).map((b) => `• ${b}`).join('\n'))
                    }
                    className="inline-flex items-center gap-1 text-[11px] accent-text hover:underline"
                  >
                    {copiedKey === 'li-bullets' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === 'li-bullets' ? 'Copied' : 'Copy All'}
                  </button>
                </div>
                <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                  {assets.experienceBullets.map((b, i) => (
                    <li key={i}>• {b}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 70-20-10 LinkedIn Post Writer */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <PenTool className="w-4 h-4 accent-text" />
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            AI LinkedIn Post Writer (70-20-10 Content Mix · 200–300 Words)
          </h3>
        </div>

        <form onSubmit={handleGeneratePost} className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: '70-expertise', label: '70% Expertise & Lessons' },
                { id: '20-engagement', label: '20% Engagement & Questions' },
                { id: '10-wins', label: '10% Personal Wins & Projects' },
              ] as const
            ).map((pillar) => (
              <button
                key={pillar.id}
                type="button"
                onClick={() => setPostPillar(pillar.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  postPillar === pillar.id
                    ? 'accent-border accent-soft-bg accent-text'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {pillar.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={postTopic}
              onChange={(e) => setPostTopic(e.target.value)}
              placeholder="What lesson, incident fix, architecture tradeoff, or shipped milestone do you want to share?"
              className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={postLoading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 min-h-[40px] whitespace-nowrap"
            >
              {postLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Draft 200–300w Post
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Power Verbs for {matchRoleKeywordPack(targetRole || details.desiredRole).roleTitle}:</span>
            {matchRoleKeywordPack(targetRole || details.desiredRole).powerVerbs.slice(0, 6).map((verb) => (
              <button
                key={verb}
                type="button"
                onClick={() =>
                  setPostTopic((prev) => (prev.trim() ? `${prev.trim()} ${verb}` : `How I ${verb.toLowerCase()} `))
                }
                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
              >
                + {verb}
              </button>
            ))}
          </div>
          {postError && <p className="text-xs text-rose-600 dark:text-rose-400">{postError}</p>}
        </form>

        {(assets.posts || []).length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {(assets.posts || []).map((post) => (
              <div
                key={post.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono-num">
                    {post.pillar} · {post.wordCount} words
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(post.id, post.content)}
                      className="inline-flex items-center gap-1 accent-text hover:underline"
                    >
                      {copiedKey === post.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedKey === post.id ? 'Copied' : 'Copy Post'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePost(post.id)}
                      className="text-slate-400 hover:text-rose-500"
                      aria-label="Delete post draft"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                  {post.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Templates, Banner Hooks & Reference Profiles */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <h4 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
            Plug-and-Play Banner Hooks
          </h4>
          <div className="space-y-2">
            {(assets.bannerHooks && assets.bannerHooks.length > 0
              ? assets.bannerHooks
              : PLUG_AND_PLAY_BANNER_HOOKS
            ).map((hook, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300"
              >
                <span>{hook}</span>
                <button
                  type="button"
                  onClick={() => copyText(`hook_${idx}`, hook)}
                  className="accent-text shrink-0"
                  aria-label="Copy banner hook"
                >
                  {copiedKey === `hook_${idx}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <h4 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
            Outreach & Recommendation Scripts
          </h4>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
              <span>Step 8: Recommendation Request</span>
              <button
                type="button"
                onClick={() => copyText('rec-tpl', RECOMMENDATION_TEMPLATE)}
                className="accent-text"
              >
                {copiedKey === 'rec-tpl' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p>{RECOMMENDATION_TEMPLATE}</p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
              <span>Step 9: Networking Note</span>
              <button
                type="button"
                onClick={() => copyText('net-tpl', NETWORKING_TEMPLATE)}
                className="accent-text"
              >
                {copiedKey === 'net-tpl' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p>{NETWORKING_TEMPLATE}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <h4 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
            Benchmark Reference LinkedIn Profiles
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Study strong headline structure, featured sections, and clear storytelling from these reference profiles:
          </p>
          <div className="space-y-2">
            {REFERENCE_PROFILES.map((ref) => (
              <a
                key={ref.url}
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs text-slate-700 dark:text-slate-200"
              >
                <span>{ref.name}</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
