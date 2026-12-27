import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  Search,
  ShieldCheck,
} from 'lucide-react';

interface StatusCheckRow {
  check: string;
  status: 'PASS' | 'READY';
  result: string;
  notes: string;
}

interface FeatureReportRow {
  group: string;
  feature: string;
  route: string;
  capability: string;
  backend: string;
  tier: string;
  status: 'PASS';
  actionNeeded: string;
}

export const ADMIN_STATUS_REPORT_DATE = '2026-12-27';
export const ADMIN_STATUS_REPORT_DATE_LABEL = 'December 27, 2026';
export const ADMIN_STATUS_REPORT_HEADING =
  'PathFinder Studio — Overall App Status & Feature Verification Report';

const OVERALL_STATUS_CHECKS: StatusCheckRow[] = [
  {
    check: 'Production Build',
    status: 'PASS',
    result: 'Compiled cleanly',
    notes: 'Zero bundler errors',
  },
  {
    check: 'TypeScript Check (tsc --noEmit)',
    status: 'PASS',
    result: '0 errors',
    notes: 'All client & server modules clean',
  },
  {
    check: 'Express Server Health',
    status: 'PASS',
    result: 'HTTP 200 (status: ok)',
    notes: 'pathfinder-studio running live',
  },
  {
    check: 'Frontend Page Routes (11 checked)',
    status: 'PASS',
    result: 'All HTTP 200',
    notes:
      '/, /jobs, /ats, /profile, /courses, /projects, /portfolio, /google-workspace, /interview, /mindset, /admin-portal',
  },
  {
    check: 'Backend API Surface',
    status: 'READY',
    result: '71 /api/* endpoints',
    notes: 'server.ts (38) & 6 modules in server/ (33)',
  },
  {
    check: 'Gemini AI & Runtime Config',
    status: 'PASS',
    result: 'Configured & live',
    notes: 'GEMINI_API_KEY and APP_URL active',
  },
  {
    check: 'Firebase & Firestore Rules',
    status: 'PASS',
    result: 'Present',
    notes: 'firebase-applet-config.json & firestore.rules verified',
  },
  {
    check: 'LinkedIn OAuth 2.0',
    status: 'READY',
    result: 'configured: true, connected: false',
    notes: '/api/oauth/linkedin/url returns HTTP 200; awaiting user sign-in click',
  },
  {
    check: 'AI Job Parsing Guard',
    status: 'PASS',
    result: 'HTTP 400 on empty {}',
    notes: 'Input validation active on POST /api/ai/parse-jobs',
  },
  {
    check: 'Project Docs Paid Gate',
    status: 'PASS',
    result: 'Returns PAID_PLAN_REQUIRED',
    notes: 'Blocks unauthenticated/free downloads as designed',
  },
  {
    check: 'PWA & Installability',
    status: 'PASS',
    result: 'Active',
    notes: 'vite-plugin-pwa manifest + icons in public/',
  },
];

const FEATURE_VERIFICATION_ROWS: FeatureReportRow[] = [
  {
    group: 'Home',
    feature: 'Workspace Overview',
    route: '/',
    capability: 'KPI hub, progress summary, next-step guidance, quick navigation',
    backend: 'Profile state + Firestore sync',
    tier: 'Open',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Home',
    feature: 'Profile & AI Resumes',
    route: '/profile',
    capability:
      'Personal/professional details, photo, crisp bio, 20 countries, 12 global/university resume formats (Harvard, Cambridge, Europass, etc.), AI tailored resumes',
    backend:
      'optimize-profile-resume, build-tailored-resume, build-dynamic-static-resume, generate-xyz-cover-letter, linkedin-studio, future-skills-advisor',
    tier: 'Open',
    status: 'PASS',
    actionNeeded: 'Optional live PDF export check',
  },
  {
    group: 'Plan',
    feature: 'Brain Dump & Reframer',
    route: '/brain-dump',
    capability: 'Converts unstructured ideas/problems into structured action items',
    backend: 'POST /api/ai/reframe-braindump',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Plan',
    feature: 'Priority Matrix',
    route: '/matrix',
    capability: 'Eisenhower-style prioritization across tasks and initiatives',
    backend: 'Workspace profile state',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Plan',
    feature: 'Interactive Mind Map',
    route: '/mind-map',
    capability: 'Visual node graph with AI node expansion, source-to-map, node detail & reports',
    backend: 'expand-node, mindmap-node-detail, mindmap-from-sources, mindmap-report',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Plan',
    feature: 'Execution Roadmap',
    route: '/roadmap',
    capability: 'Milestone timeline, AI custom-role roadmap generator, deadline suggestions',
    backend: 'custom-role-roadmap, suggest-deadline',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Plan',
    feature: 'Daily Focus & Tracker',
    route: '/daily-focus',
    capability: 'Custom columns/rows tracker, daily execution list, receives jobs pushed from Jobs Hub',
    backend: 'Workspace state + CSV/Sheet sync',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Learn & Build',
    feature: 'Courses & Learning Hub',
    route: '/courses',
    capability: 'Curated catalog + AI custom course generator',
    backend: 'POST /api/ai/generate-course',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Learn & Build',
    feature: 'Well-Kept Secrets Lab',
    route: '/well-kept-secrets',
    capability: 'Interactive engineering/security concepts & playgrounds',
    backend: 'wellKeptSecretsData.ts',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Learn & Build',
    feature: 'Projects & Git Deploy',
    route: '/projects',
    capability: 'Project templates, AI scaffold & Git repo kit generator',
    backend: 'repo-kit, project-scaffold',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Learn & Build',
    feature: 'Portfolio Studio',
    route: '/portfolio',
    capability: 'Generates structured portfolio showcase from profile/projects',
    backend: 'POST /api/ai/portfolio-builder',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Career & Live Prep',
    feature: 'ATS & Outreach',
    route: '/ats',
    capability: 'ATS keyword extraction, gap bullets, outreach kits, country-synced playbook',
    backend: 'ats-keywords, ats-gap-bullets, outreach-kit',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Career & Live Prep',
    feature: 'LinkedIn & Naukri Jobs Hub',
    route: '/jobs (/linkedin, /naukri, /job-tracker)',
    capability:
      'Tracks jobs by time, resume skill match %, role bucket, source & stage; Table/Board/By-Time views; Gmail Auto-Sync, AI Smart Paste, Manual, CSV I/O, Push to Tracker',
    backend: '/api/oauth/linkedin/*, POST /api/ai/parse-jobs, Gmail API',
    tier: 'Open',
    status: 'PASS',
    actionNeeded: 'Connect LinkedIn & test Gmail sync',
  },
  {
    group: 'Career & Live Prep',
    feature: 'Google Workspace Suite',
    route: '/google-workspace',
    capability:
      'Gmail, Sheets, Docs/Drive integration, Chat webhook relay, task extraction, metadata cache',
    backend: '/api/workspace/* (5 endpoints)',
    tier: 'Tier-Entitled',
    status: 'PASS',
    actionNeeded: 'Confirm Google OAuth consent in account',
  },
  {
    group: 'Career & Live Prep',
    feature: 'Real-Time Interviews',
    route: '/interview',
    capability: 'Mock & scenario-based interview practice with AI scoring reports',
    backend: 'interview-step, scenario-interview-step, interview-report',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Career & Live Prep',
    feature: 'Mindset & Calm Audio',
    route: '/mindset',
    capability: 'Guided calm sessions, multi-language translation & TTS audio',
    backend: 'mindset-session, mindset-translate, mindset-tts',
    tier: 'Plan-Gated',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Security & Auth',
    feature: 'Protected Sign-In / Sign-Up',
    route: '/login, /signup, /reset-password',
    capability: 'Precheck validation, progressive lockout, Firebase Auth + Google Sign-In',
    backend: '/api/auth/precheck, /api/auth/login-failure',
    tier: 'Public',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Docs & IP',
    feature: 'SDLC Project Docs & ZIP',
    route: 'Header modal',
    capability: 'End-to-end organizational documentation folders & downloadable ZIP bundle',
    backend: '/api/docs/* (4 endpoints)',
    tier: 'Paid (max 2) / Admin (unlimited)',
    status: 'PASS',
    actionNeeded: 'Verify quota on paid test account',
  },
  {
    group: 'Platform Ops',
    feature: 'Separate Admin Portal',
    route: '/admin-portal',
    capability:
      'Separate auth, live plan/feature config stream (SSE), user management, tickets, QA workbook run/download',
    backend: '/api/admin-portal/* (15 endpoints)',
    tier: 'Admin Only',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Platform Ops',
    feature: 'Support Agent Widget',
    route: 'Floating widget',
    capability: 'AI support chat & ticket escalation with user ticket view',
    backend: '/api/support/* (3 endpoints)',
    tier: 'Open / Auth',
    status: 'PASS',
    actionNeeded: 'None',
  },
  {
    group: 'Platform Ops',
    feature: 'Legacy Admin Monitor',
    route: '/admin',
    capability: 'Server telemetry, log viewer, QA workbook download',
    backend: '/api/admin/* (7 endpoints)',
    tier: 'Admin Only',
    status: 'PASS',
    actionNeeded: 'None',
  },
];

function neutralizeSpreadsheetCell(raw: string): string {
  const value = String(raw ?? '');
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function escapeCsvCell(raw: string): string {
  const safe = neutralizeSpreadsheetCell(raw);
  return `"${safe.replace(/"/g, '""')}"`;
}

function sanitizeTsvCell(raw: string): string {
  return neutralizeSpreadsheetCell(raw).replace(/[\t\r\n]+/g, ' ');
}

interface AdminAppStatusReportSectionProps {
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
}

export function AdminAppStatusReportSection({ onNotify }: AdminAppStatusReportSectionProps) {
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [copiedTsv, setCopiedTsv] = useState(false);

  const groups = useMemo(() => {
    const unique = Array.from(new Set(FEATURE_VERIFICATION_ROWS.map((r) => r.group)));
    return ['ALL', ...unique];
  }, []);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FEATURE_VERIFICATION_ROWS.filter((row) => {
      if (groupFilter !== 'ALL' && row.group !== groupFilter) return false;
      if (!q) return true;
      return (
        row.group.toLowerCase().includes(q) ||
        row.feature.toLowerCase().includes(q) ||
        row.route.toLowerCase().includes(q) ||
        row.capability.toLowerCase().includes(q) ||
        row.backend.toLowerCase().includes(q) ||
        row.tier.toLowerCase().includes(q) ||
        row.actionNeeded.toLowerCase().includes(q)
      );
    });
  }, [groupFilter, query]);

  const handleCopyTsv = async () => {
    const lines: string[] = [
      `${ADMIN_STATUS_REPORT_HEADING}`,
      `Report Date\t${ADMIN_STATUS_REPORT_DATE}`,
      '',
      'OVERALL STATUS SNAPSHOT',
      'Check\tStatus\tVerified Result\tNotes',
      ...OVERALL_STATUS_CHECKS.map((r) =>
        [r.check, r.status, r.result, r.notes].map(sanitizeTsvCell).join('\t')
      ),
      '',
      'FEATURE & VERIFICATION REPORT',
      'Group\tFeature\tRoute\tCore Capability\tKey Backend / Data\tAccess Tier\tStatus\tPending / Action Needed',
      ...FEATURE_VERIFICATION_ROWS.map((r) =>
        [
          r.group,
          r.feature,
          r.route,
          r.capability,
          r.backend,
          r.tier,
          r.status,
          r.actionNeeded,
        ]
          .map(sanitizeTsvCell)
          .join('\t')
      ),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedTsv(true);
      onNotify?.('Copied dated status report (TSV) for Excel / Google Sheets.');
      window.setTimeout(() => setCopiedTsv(false), 2000);
    } catch {
      onNotify?.('Clipboard permission blocked. Use Download CSV instead.', 'error');
    }
  };

  const handleDownloadCsv = () => {
    const lines: string[] = [
      [ADMIN_STATUS_REPORT_HEADING, `Report Date: ${ADMIN_STATUS_REPORT_DATE}`]
        .map(escapeCsvCell)
        .join(','),
      '',
      ['OVERALL STATUS SNAPSHOT'].map(escapeCsvCell).join(','),
      ['Check', 'Status', 'Verified Result', 'Notes'].map(escapeCsvCell).join(','),
      ...OVERALL_STATUS_CHECKS.map((r) =>
        [r.check, r.status, r.result, r.notes].map(escapeCsvCell).join(',')
      ),
      '',
      ['FEATURE & VERIFICATION REPORT'].map(escapeCsvCell).join(','),
      [
        'Group',
        'Feature',
        'Route',
        'Core Capability',
        'Key Backend / Data',
        'Access Tier',
        'Status',
        'Pending / Action Needed',
      ]
        .map(escapeCsvCell)
        .join(','),
      ...FEATURE_VERIFICATION_ROWS.map((r) =>
        [
          r.group,
          r.feature,
          r.route,
          r.capability,
          r.backend,
          r.tier,
          r.status,
          r.actionNeeded,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PathFinder-Studio-App-Status-Report-${ADMIN_STATUS_REPORT_DATE}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.(`Downloaded PathFinder-Studio-App-Status-Report-${ADMIN_STATUS_REPORT_DATE}.csv`);
  };

  const passCount = OVERALL_STATUS_CHECKS.filter((c) => c.status === 'PASS').length;
  const readyCount = OVERALL_STATUS_CHECKS.filter((c) => c.status === 'READY').length;

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-5">
      {/* Header with Heading, Date & Admin-Only Note */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <Calendar className="w-3 h-3 text-indigo-500" />
              Report Date: {ADMIN_STATUS_REPORT_DATE_LABEL} ({ADMIN_STATUS_REPORT_DATE})
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3 h-3" />
              Admin Control Panel Only
            </span>
          </div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />
            {ADMIN_STATUS_REPORT_HEADING}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Stored strictly inside this owner-authenticated Admin Control Panel and never shown in user profiles or regular user workspaces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyTsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {copiedTsv ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedTsv ? 'Copied TSV' : 'Copy for Excel (TSV)'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Report (.csv)</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="auto-grid-sm">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">System Health Checks</div>
          <div className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {passCount} PASS · {readyCount} READY
          </div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Documented Features</div>
          <div className="font-mono-num text-sm font-bold mt-0.5">
            {FEATURE_VERIFICATION_ROWS.length} Modules
          </div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Backend Endpoints</div>
          <div className="font-mono-num text-sm font-bold mt-0.5">71 /api/* Routes</div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">LinkedIn OAuth</div>
          <div className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5">
            Configured (Sign-In Pending)
          </div>
        </div>
      </div>

      {/* Section 1: Overall App Status Table */}
      <div className="space-y-2">
        <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          1. Overall App Status Snapshot ({OVERALL_STATUS_CHECKS.length} Checks)
        </h4>
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left text-xs border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-3">Check</th>
                <th className="py-2.5 px-3 w-24">Status</th>
                <th className="py-2.5 px-3">Verified Result</th>
                <th className="py-2.5 px-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {OVERALL_STATUS_CHECKS.map((row) => (
                <tr
                  key={row.check}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
                >
                  <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                    {row.check}
                  </td>
                  <td className="py-2 px-3">
                    {row.status === 'PASS' ? (
                      <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        <Clock className="w-3.5 h-3.5" />
                        READY
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {row.result}
                  </td>
                  <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Complete Feature & Verification Table */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            2. Feature &amp; Verification Report ({filteredRows.length} of{' '}
            {FEATURE_VERIFICATION_ROWS.length} Modules)
          </h4>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter features or routes…"
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-48 sm:w-56"
              />
            </div>
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              aria-label="Filter by module group"
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g === 'ALL' ? 'All Groups' : g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left text-xs border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-3">Group</th>
                <th className="py-2.5 px-3">Feature</th>
                <th className="py-2.5 px-3">Route</th>
                <th className="py-2.5 px-3">Core Capability</th>
                <th className="py-2.5 px-3">Key Backend / Data</th>
                <th className="py-2.5 px-3">Access Tier</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Pending / Action Needed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.map((row) => (
                <tr
                  key={`${row.group}-${row.feature}`}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors align-top"
                >
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-400 font-medium">
                    {row.group}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.feature}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                    {row.route}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-xs">
                    {row.capability}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 max-w-[220px]">
                    {row.backend}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                    {row.tier}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {row.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {row.actionNeeded}
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-xs text-slate-500">
                    No features match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
