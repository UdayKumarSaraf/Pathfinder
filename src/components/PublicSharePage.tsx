import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Eye,
  Github,
  Linkedin,
  Loader2,
  Mail,
  MapPin,
  Printer,
} from 'lucide-react';
import {
  PublicShareRecordDto,
  fetchPublicShare,
  sanitizePublicHref,
} from '../utils/publicShareClient';

interface PublicSharePageProps {
  slug: string;
  onBackHome: () => void;
}

export function PublicSharePage({ slug, onBackHome }: PublicSharePageProps) {
  const [data, setData] = useState<PublicShareRecordDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const isPreview =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('preview') === '1';

    fetchPublicShare(slug, isPreview)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          document.title = `${res.title} — ${res.kind === 'resume' ? 'Resume' : 'Portfolio'}`;
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'This link could not be loaded.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] flex items-center justify-center p-6">
        <div className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin accent-text" />
          Loading shared {slug}…
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
          Shared link unavailable
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">
          {error || 'This page may have been unpublished or the link may be misspelled.'}
        </p>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Open PathFinder Studio
        </button>
      </div>
    );
  }

  const safeGithub = sanitizePublicHref(data.githubUrl);
  const safeLinkedin = sanitizePublicHref(data.linkedinUrl);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 print:bg-white print:text-black print:py-0">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Top Action Bar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            PathFinder Studio
          </button>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
              <Eye className="w-3.5 h-3.5" />
              {data.views} {data.views === 1 ? 'view' : 'views'}
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>

        {/* Main Card */}
        <article className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 sm:p-10 space-y-7 print:border-0 print:shadow-none print:p-0">
          <header className="space-y-2.5 border-b border-slate-200 dark:border-slate-800 pb-6">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              {data.kind === 'resume' ? 'Public Resume' : 'Public Portfolio'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {data.title}
            </h1>
            {data.subtitle && (
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                {data.subtitle}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-500 dark:text-slate-400">
              {data.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {data.location}
                </span>
              )}
              {data.contactEmail && (
                <a
                  href={`mailto:${data.contactEmail}`}
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {data.contactEmail}
                </a>
              )}
              {safeGithub && (
                <a
                  href={safeGithub}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <Github className="w-3.5 h-3.5" />
                  GitHub
                </a>
              )}
              {safeLinkedin && (
                <a
                  href={safeLinkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <Linkedin className="w-3.5 h-3.5" />
                  LinkedIn
                </a>
              )}
            </div>
          </header>

          {data.summary && data.kind === 'portfolio' && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                About
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {data.summary}
              </p>
            </section>
          )}

          {data.skills.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Core Skills
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {data.skills.join(' · ')}
              </p>
            </section>
          )}

          {data.caseStudies.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Featured Work
              </h2>
              <div className="space-y-4">
                {data.caseStudies.map((cs, idx) => {
                  const safeLive = sanitizePublicHref(cs.liveUrl);
                  const safeRepo = sanitizePublicHref(cs.repoUrl);
                  return (
                    <div
                      key={`${cs.title}-${idx}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-display text-base font-bold">{cs.title}</h3>
                        {cs.role && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {cs.role}
                          </span>
                        )}
                      </div>
                      {cs.impact && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {cs.impact}
                        </p>
                      )}
                      {cs.summary && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {cs.summary}
                        </p>
                      )}
                      {cs.stack.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {cs.stack.join(' · ')}
                        </p>
                      )}
                      {(safeLive || safeRepo) && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-semibold">
                          {safeLive && (
                            <a
                              href={safeLive}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              Live Demo <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {safeRepo && (
                            <a
                              href={safeRepo}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline"
                            >
                              Source Code <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {data.sections.length > 0 && (
            <div className="space-y-5">
              {data.sections.map((sec, idx) => (
                <section key={`${sec.heading}-${idx}`} className="space-y-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-1">
                    {sec.heading}
                  </h2>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                    {sec.bullets.map((b, bIdx) => (
                      <li key={bIdx} className="leading-relaxed">
                        {b}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          <footer className="pt-4 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 flex items-center justify-between gap-2">
            <span>Last updated {new Date(data.updatedAt).toLocaleDateString()}</span>
            <span>Read-only snapshot</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
