import React, { FormEvent, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  Clipboard,
  Download,
  Loader2,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  generateGrowthAgentResponse,
  GrowthAgentMode,
  GrowthAgentResponse,
} from '../services/aiClient';
import { downloadTextFile } from '../utils/workspaceHelpers';

const MODES: {
  id: GrowthAgentMode;
  title: string;
  description: string;
  icon: React.ReactNode;
  placeholder: string;
  buttonLabel: string;
}[] = [
  {
    id: 'trends',
    title: 'Live trends',
    description: 'Search current signals relevant to your product.',
    icon: <Activity className="h-4 w-4" />,
    placeholder: 'Which audience, market, or technology trends should I track?',
    buttonLabel: 'Research trends',
  },
  {
    id: 'improve',
    title: 'Improve the app',
    description: 'Get evidence-backed product, backend, and security priorities.',
    icon: <Wrench className="h-4 w-4" />,
    placeholder: 'What area should I review? For example: backend security, onboarding, or AI features.',
    buttonLabel: 'Build improvement plan',
  },
  {
    id: 'marketing',
    title: 'Marketing content',
    description: 'Create channel-ready copy for PathFinder Studio.',
    icon: <Megaphone className="h-4 w-4" />,
    placeholder: 'What should this campaign promote, and who should it reach?',
    buttonLabel: 'Create marketing kit',
  },
];

export function GrowthAgentView() {
  const [mode, setMode] = useState<GrowthAgentMode>('trends');
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState<{
    mode: GrowthAgentMode;
    response: GrowthAgentResponse;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const activeMode = MODES.find((item) => item.id === mode)!;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const request = prompt.trim();
    if (!request || loading) return;

    setError('');
    setCopied(false);
    setLoading(true);
    try {
      const response = await generateGrowthAgentResponse({ mode, prompt: request });
      setResult({ mode, response });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'The Growth Agent could not complete this request.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.response.reply);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard access is unavailable. You can still download the generated content.');
    }
  }

  function handleDownload() {
    if (!result) return;
    downloadTextFile(
      `pathfinder-${result.mode}-brief.md`,
      `${result.response.reply}\n\n${result.response.sources.length ? `## Sources\n${result.response.sources.map((source) => `- [${source.title}](${source.uri})`).join('\n')}` : ''}`,
      'text/markdown;charset=utf-8'
    );
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-6 dark:border-indigo-900 dark:from-indigo-950/50 dark:to-[#111827] sm:p-8">
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-indigo-100 p-3 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              PathFinder Studio
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Growth Agent
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              Research live product trends, find practical upgrade and security opportunities, or
              create marketing content grounded in PathFinder&apos;s actual features.
            </p>
          </div>
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-3">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setMode(item.id);
              setError('');
            }}
            aria-pressed={mode === item.id}
            className={`rounded-xl border p-4 text-left transition-colors ${
              mode === item.id
                ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-700 dark:bg-indigo-950/40'
                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700'
            }`}
          >
            <span className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <span className="text-indigo-600 dark:text-indigo-300">{item.icon}</span>
              {item.title}
            </span>
            <span className="mt-2 block text-xs leading-5 text-slate-500 dark:text-slate-400">
              {item.description}
            </span>
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
      >
        <label
          htmlFor="growth-agent-prompt"
          className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200"
        >
          {mode === 'marketing' ? 'Campaign brief' : 'What should the agent focus on?'}
        </label>
        <textarea
          id="growth-agent-prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={activeMode.placeholder}
          maxLength={2000}
          rows={4}
          required
          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {prompt.length}/2000 characters
          </p>
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Working…' : activeMode.buttonLabel}
          </button>
        </div>
      </form>

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Trend and improvement requests use live web research when available. Don&apos;t include
          secrets or private customer data. Suggestions are drafts only: this agent cannot read,
          change, or deploy repository code. Review and apply changes through your normal workflow.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}

      {result && (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-white">
                {MODES.find((item) => item.id === result.mode)?.title} result
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {result.response.modelLabel}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Clipboard className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          </div>
          {result.response.fallbackNote && (
            <p className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              {result.response.fallbackNote}
            </p>
          )}
          <div className="whitespace-pre-wrap px-5 py-5 text-sm leading-7 text-slate-700 dark:text-slate-300">
            {result.response.reply}
          </div>
          {result.response.sources.length > 0 && (
            <div className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Web sources
              </h3>
              <ul className="space-y-2">
                {result.response.sources.map((source) => (
                  <li key={source.uri}>
                    <a
                      href={source.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-indigo-700 hover:underline dark:text-indigo-300"
                    >
                      {source.title}
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
