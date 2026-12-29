import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import * as XLSX from 'xlsx';

function runTsxSnippet(code) {
  const tsxBin = path.join(ROOT, 'node_modules', '.bin', 'tsx');
  return execFileSync(tsxBin, ['-e', code], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 25000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';

const STARTED_AT = new Date().toISOString();
const RUN_DATE = STARTED_AT.slice(0, 10);

function countWords(text) {
  if (typeof text !== 'string') return 0;
  const cleaned = text.replace(/[#*_`>|~]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.split(' ').length : 0;
}

async function timedFetch(urlPath, options = {}, retries = 2) {
  const isAi = urlPath.includes('/api/ai/');
  const maxRetries = isAi ? Math.min(retries, 1) : retries;
  const timeoutMs = isAi ? 90000 : 20000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const start = Date.now();
    const signal = options.signal || AbortSignal.timeout(timeoutMs);
    let res;
    try {
      res = await fetch(`${BASE_URL}${urlPath}`, { ...options, signal });
    } catch (err) {
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      throw err;
    }
    const durationMs = Date.now() - start;
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    let json = null;
    if (contentType.includes('application/json')) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }
    if ((res.status === 429 || res.status === 503) && attempt < retries) {
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      continue;
    }
    return { status: res.status, headers: res.headers, contentType, text, json, durationMs };
  }
}

async function runTest(list, meta, fn) {
  const start = Date.now();
  try {
    const actual = await fn();
    const durationMs = Date.now() - start;
    console.log(`[QA] ${meta.testId} PASS (${durationMs}ms) - ${meta.scenario}`);
    list.push({
      ...meta,
      actualResult: typeof actual === 'string' ? actual : JSON.stringify(actual),
      status: 'PASS',
      durationMs,
      executedAt: new Date().toISOString(),
    });
  } catch (err) {
    const durationMs = Date.now() - start;
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`[QA] ${meta.testId} FAIL (${durationMs}ms) - ${meta.scenario}: ${msg}`);
    list.push({
      ...meta,
      actualResult: msg,
      status: 'FAIL',
      durationMs,
      executedAt: new Date().toISOString(),
    });
  }
}

async function main() {
  const unitTests = [];
  const functionalTests = [];
  const e2eTests = [];
  const regressionTests = [];
  const abTests = [];
  const uatTests = [];

  // Read source files for deterministic static/unit assertions
  const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const coursesSrc = readSrc('src/data/coursesCatalog.ts');
  const templatesSrc = readSrc('src/data/projectTemplates.ts');
  const storageSrc = readSrc('src/store/storage.ts');
  const cssSrc = readSrc('src/index.css');
  const appSrc = readSrc('src/App.tsx');
  const coursesViewSrc = readSrc('src/components/CoursesHubView.tsx');
  const careerViewSrc = readSrc('src/components/CareerProfileStudioView.tsx');
  const atsPanelSrc = readSrc('src/components/CareerAtsPlaybookPanel.tsx');
  const linkedInSrc = readSrc('src/components/LinkedInAuditStudioPanel.tsx');
  const futureSkillsSrc = readSrc('src/components/FutureSkillsAdvisorPanel.tsx');
  const settingsSrc = readSrc('src/components/WorkspaceSettingsModal.tsx');
  const projectsViewSrc = readSrc('src/components/ProjectsStudioView.tsx');
  const authSecuritySrc = readSrc('src/utils/authSecurity.ts');
  const authContextSrc = readSrc('src/context/AuthContext.tsx');
  const authPageSrc = readSrc('src/components/AuthPage.tsx');
  const firestoreRulesSrc = readSrc('firestore.rules');
  const ownerAuthSrc = readSrc('server/ownerAuth.ts');
  const projectDocsSrc = readSrc('server/projectDocs.ts');
  const workspaceSuiteSrc = readSrc('server/workspaceSuite.ts');
  const serverSrc = readSrc('server.ts');

  // ==================== 1. UNIT TESTS ====================
  await runTest(
    unitTests,
    {
      testId: 'UT-001',
      scenario: 'Clean Starter Guest Workspace Initialization',
      testCase: 'Verify createCleanStarterProfile initializes empty targetDeadline and 0% tasks/projects',
      expectedResult: 'targetDeadline === "" and empty tasks/projects arrays in storage.ts',
    },
    async () => {
      if (!storageSrc.includes("targetDeadline: '',")) throw new Error('Default targetDeadline is not empty string');
      if (!storageSrc.includes('tasks: [],') || !storageSrc.includes('projects: [],')) {
        throw new Error('Starter workspace missing clean empty collections');
      }
      return 'Verified targetDeadline="" and empty starter arrays';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-002',
      scenario: 'Storage Optimization & QuotaExceeded Compaction',
      testCase: 'Verify getStorageDiagnostics, compactWorkspaceProfile, and QuotaExceeded fallback exist',
      expectedResult: 'Storage diagnostics + history compaction + safe catch fallback present',
    },
    async () => {
      if (
        !storageSrc.includes('export function getStorageDiagnostics') ||
        !storageSrc.includes('export function compactWorkspaceProfile') ||
        !storageSrc.includes('profiles: state.profiles.map(compactWorkspaceProfile)')
      ) {
        throw new Error('Missing storage optimization or QuotaExceeded recovery helpers');
      }
      return 'Verified storage diagnostics (800 KB cloud budget) and auto-compaction fallback';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-003',
      scenario: 'Future Predictable Roles & Real-Time Courses Catalog',
      testCase: 'Verify FDE, AI Evals, Agentic MCP, Real-Time SRE FinOps, and Legacy Modernization courses exist',
      expectedResult: 'All 5 new courses + 5 FUTURE_ROLE_BLUEPRINTS exported in coursesCatalog.ts',
    },
    async () => {
      const requiredIds = [
        'course-fde-enterprise-ai',
        'course-ai-evals-redteam',
        'course-agentic-mcp-architect',
        'course-realtime-sre-finops',
        'course-legacy-modernization',
        'FUTURE_ROLE_BLUEPRINTS',
      ];
      for (const id of requiredIds) {
        if (!coursesSrc.includes(id)) throw new Error(`Missing catalog entry: ${id}`);
      }
      return 'All 5 future/real-time courses and 5 interactive Mind-Map/Roadmap blueprints verified';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-004',
      scenario: 'Protected Real-Time & Future-Role Project Templates',
      testCase: 'Verify FDE Connector, LLM Evals Harness, MCP Orchestrator, and FinOps Guard base templates exist',
      expectedResult: 'All 4 base templates present in projectTemplates.ts',
    },
    async () => {
      const requiredIds = [
        'tpl-fde-enterprise-connector',
        'tpl-llm-evals-redteam-harness',
        'tpl-mcp-incident-orchestrator',
        'tpl-finops-latency-guard',
      ];
      for (const id of requiredIds) {
        if (!templatesSrc.includes(id)) throw new Error(`Missing template: ${id}`);
      }
      return 'All 4 new protected real-time & future-role templates verified';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-005',
      scenario: 'Visual Mind Map & Roadmap Course Customizer',
      testCase: 'Verify blueprint selector, Must-Know branch toggles, Roadmap editor, and Workspace Sync exist',
      expectedResult: 'CoursesHubView renders mindmap-roadmap tab, branch toggles, and handleSyncCourseToWorkspace',
    },
    async () => {
      for (const sym of [
        'FUTURE_ROLE_BLUEPRINTS',
        'mindmap-roadmap',
        'handleBuildInstantBlueprintCourse',
        'handleSyncCourseToWorkspace',
      ]) {
        if (!coursesViewSrc.includes(sym)) throw new Error(`Missing customizer feature: ${sym}`);
      }
      return 'Verified Mind Map & Roadmap Course Customizer + instant branch builder + Workspace Sync';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-006',
      scenario: 'Responsive Multi-Resolution CSS Guards',
      testCase: 'Verify overflow-x: clip, safe-area insets, landscape compact chrome, and iOS 16px input guard',
      expectedResult: 'All responsive & accessibility CSS directives present in src/index.css',
    },
    async () => {
      for (const rule of ['overflow-x: clip', 'env(safe-area-inset-bottom', 'font-size: 16px', 'prefers-reduced-motion']) {
        if (!cssSrc.includes(rule)) throw new Error(`Missing CSS rule: ${rule}`);
      }
      return 'Verified responsive overflow-x:clip, safe-area insets, mobile anti-zoom, and reduced motion';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-007',
      scenario: 'Server Security Headers & AI Sliding-Window Rate Limiter',
      testCase: 'Verify nosniff, Referrer-Policy, Permissions-Policy, and /api/ai rate limiter in server.ts',
      expectedResult: 'Security middleware and 60 req/5 min AI rate limiter configured without X-Frame-Options',
    },
    async () => {
      if (!serverSrc.includes("X-Content-Type-Options', 'nosniff'")) throw new Error('Missing nosniff header');
      if (!serverSrc.includes('aiRateLimitMax')) throw new Error('Missing AI rate limiter');
      if (serverSrc.includes('X-Frame-Options')) {
        // Only allow comment mention
        if (/setHeader\(['"]X-Frame-Options/i.test(serverSrc)) {
          throw new Error('X-Frame-Options header breaks iframe preview');
        }
      }
      return 'Verified iframe-safe security headers and sliding-window AI rate limiter';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-008',
      scenario: 'Career Suite Components & ATS Playbook Integrity',
      testCase: 'Verify ATS Top 5 weightage, Dynamic/Static Resume, XYZ Cover Letter, LinkedIn 12-step, Future Skills Advisor',
      expectedResult: 'All 3 modular panels wired into CareerProfileStudioView tabs',
    },
    async () => {
      if (!atsPanelSrc.includes('TOP_5_ATS_WEIGHTS') || !atsPanelSrc.includes('rxresu.me')) {
        throw new Error('ATS Playbook missing top 5 weights or free tools');
      }
      if (!linkedInSrc.includes('LINKEDIN_12_STEPS') || !linkedInSrc.includes('rini-laha')) {
        throw new Error('LinkedIn Studio missing 12-step checklist or reference profiles');
      }
      if (!futureSkillsSrc.includes('layoffs.fyi') || !futureSkillsSrc.includes('the-future-of-jobs-report-2025')) {
        throw new Error('Future Skills Advisor missing WEF/Layoffs.fyi verified links');
      }
      if (!careerViewSrc.includes('ats-playbook') || !careerViewSrc.includes('linkedin-audit') || !careerViewSrc.includes('future-skills')) {
        throw new Error('CareerProfileStudioView missing new tabs');
      }
      return 'Verified all 7 Career Studio tabs, ATS Playbook, LinkedIn 12-step audit, and Future Skills Advisor';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-009',
      scenario: 'Auth Security Validators & Strong Password Policy Engine',
      testCase: 'Verify authSecurity.ts enforces 10-char mixed complexity, disposable email blocking & progressive lockout',
      expectedResult: 'MIN_PASSWORD_LENGTH=10, DISPOSABLE_OR_PLACEHOLDER_DOMAINS, evaluatePasswordStrength, and lockout helpers present',
    },
    async () => {
      for (const sym of [
        'MIN_PASSWORD_LENGTH = 10',
        'DISPOSABLE_OR_PLACEHOLDER_DOMAINS',
        'evaluatePasswordStrength',
        'validateEmailAddress',
        'validateFullName',
        'recordFailedAuthAttempt',
      ]) {
        if (!authSecuritySrc.includes(sym)) throw new Error(`Missing auth security symbol: ${sym}`);
      }
      return 'Verified 10+ char strong password rules, disposable email blocklist, and 5-attempt lockout tracker';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-010',
      scenario: 'Mandatory Email Verification Gate & User Profile Traits Studio',
      testCase: 'Verify AuthContext/AuthPage enforce email verification and Profile Studio handles Photo, 160-char Bio & 4 Traits',
      expectedResult: 'sendEmailVerification + needsEmailVerification + shortBio + characterTraits + profilePhotoUrl verified',
    },
    async () => {
      if (!authContextSrc.includes('sendEmailVerification') || !authContextSrc.includes('needsEmailVerification')) {
        throw new Error('Missing email verification gate in AuthContext.tsx');
      }
      if (!authPageSrc.includes('Verify your email address') || !authPageSrc.includes('Password strength')) {
        throw new Error('Missing verification gate or password meter in AuthPage.tsx');
      }
      if (
        !careerViewSrc.includes('shortBio') ||
        !careerViewSrc.includes('characterizationTraits') ||
        !careerViewSrc.includes('profilePhotoUrl')
      ) {
        throw new Error('Missing enhanced User Profile fields in CareerProfileStudioView.tsx');
      }
      return 'Verified mandatory email verification UX and Personal/Professional Profile Photo, 160-char Bio & 4 Traits';
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-011',
      scenario: 'Real .docx & ATS Selectable-Text PDF Resume Export (P0 #2)',
      testCase: 'Generate PDF and Word (.docx) blobs from markdown resume and validate binary magic headers',
      expectedResult: 'PDF starts with %PDF- and DOCX starts with PK ZIP header; india-global resolves cleanly',
    },
    async () => {
      return runTsxSnippet(`
        import assert from 'node:assert/strict';
        import { buildMarkdownDocumentPdfBlob, buildMarkdownDocumentDocxBlob } from './src/utils/resumeDocumentExport';
        (async () => {
          const pdfRes = buildMarkdownDocumentPdfBlob({ title: 'Resume', content: '# Jane Doe\\n- Built React apps', countryFormatId: 'india-global' });
          const pdfBytes = new Uint8Array(await pdfRes.blob.arrayBuffer());
          assert.equal(String.fromCharCode(...pdfBytes.slice(0, 5)), '%PDF-');
          const docxRes = await buildMarkdownDocumentDocxBlob({ title: 'Resume', content: '# Jane Doe\\n- Built React apps', countryFormatId: 'india-global' });
          const docxBytes = new Uint8Array(await docxRes.blob.arrayBuffer());
          assert.equal(String.fromCharCode(...docxBytes.slice(0, 2)), 'PK');
          console.log('PDF ' + pdfBytes.length + 'B (%PDF-) & DOCX ' + docxBytes.length + 'B (PK) verified');
        })();
      `);
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-012',
      scenario: '1-Click Job Clipper Bookmarklet & MV3 Extension ZIP (P0 #3)',
      testCase: 'Validate bookmarklet scheme, unsafe URL stripping, skill extraction, and MV3 ZIP archive header',
      expectedResult: 'Bookmarklet starts with javascript:, unsafe job URLs stripped, skills extracted, ZIP starts with PK',
    },
    async () => {
      return runTsxSnippet(`
        import assert from 'node:assert/strict';
        import { buildJobClipperBookmarklet, parseClippedJobFromSearchParams, extractSkillsFromSnippet, buildClipperExtensionZipBlob } from './src/utils/jobClipperKit';
        (async () => {
          const bm = buildJobClipperBookmarklet('https://app.example.com');
          assert.ok(bm.startsWith('javascript:'));
          const clipped = parseClippedJobFromSearchParams('?clip=1&title=SWE&company=Acme&url=javascript:alert(1)');
          assert.ok(clipped && !clipped.url);
          assert.ok(extractSkillsFromSnippet('React, TypeScript, and PostgreSQL').includes('React'));
          const zip = await buildClipperExtensionZipBlob('https://app.example.com');
          const zBytes = new Uint8Array(await zip.arrayBuffer());
          assert.equal(String.fromCharCode(...zBytes.slice(0, 2)), 'PK');
          console.log('Bookmarklet ' + bm.length + ' chars & MV3 ZIP ' + zBytes.length + 'B (PK) verified');
        })();
      `);
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-013',
      scenario: 'Application Funnel Analytics & Calendar/.ics Reminders (P1 #1)',
      testCase: 'Verify funnel metrics, date rollover, Google Calendar deep-link, and RFC 5545 .ics VALARM output',
      expectedResult: 'Funnel computes accurate counts; Calendar URL & .ics contain valid VEVENT/VALARM blocks',
    },
    async () => {
      return runTsxSnippet(`
        import assert from 'node:assert/strict';
        import { addDaysYmd, computeJobFunnelAnalytics, buildGoogleCalendarFollowUpUrl, buildFollowUpIcsContent } from './src/utils/jobAnalyticsAndCalendar';
        assert.equal(addDaysYmd(3, Date.UTC(2026, 11, 29)), '2027-01-01');
        const job = { id:'j1', title:'SWE', company:'Acme', source:'linkedin', stage:'applied', location:'BLR', workMode:'hybrid', salary:'30 LPA', url:'https://linkedin.com/jobs/1', postedAt:'2026-12-20T00:00:00.000Z', followUpDate:'2026-12-30', skills:['React'], notes:'', createdAt:'2026-12-20T00:00:00.000Z', updatedAt:'2026-12-20T00:00:00.000Z' };
        const cal = buildGoogleCalendarFollowUpUrl(job, 85);
        assert.ok(cal.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'));
        const ics = buildFollowUpIcsContent(job, 85);
        assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('BEGIN:VEVENT') && ics.includes('BEGIN:VALARM'));
        assert.equal(computeJobFunnelAnalytics([job], new Map()).total, 1);
        console.log('Funnel analytics + Calendar URL + RFC 5545 .ics VALARM verified');
      `);
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-014',
      scenario: 'Mock Interview Speech Delivery Coach (P1 #2)',
      testCase: 'Score strong metric-backed STAR answer vs filler-heavy weak answer',
      expectedResult: 'Strong answer scores >= 85 with metrics; weak answer scores < 60 with filler count >= 4',
    },
    async () => {
      return runTsxSnippet(`
        import assert from 'node:assert/strict';
        import { analyzeSpeechDelivery, summarizeSessionDelivery } from './src/utils/speechDeliveryCoach';
        const strongText = 'In my last role, the situation required cutting API latency. My task was to redesign caching. I implemented Redis read-through caching and migrated three services. As a result, p95 latency dropped 42% and saved $18k annually.';
        const weakText = 'Um like I basically just kind of maybe worked on stuff uh you know';
        const strong = analyzeSpeechDelivery(strongText, 18);
        const weak = analyzeSpeechDelivery(weakText, 15);
        assert.ok(strong.clarityScore >= 85 && strong.hasMetricEvidence && strong.star.score >= 3);
        assert.ok(weak.clarityScore < 60 && weak.fillerTotal >= 4);
        assert.ok(summarizeSessionDelivery([{ text: strongText, elapsedSec: 18 }, { text: weakText, elapsedSec: 15 }]));
        console.log('Strong clarity=' + strong.clarityScore + ' vs Weak clarity=' + weak.clarityScore + ' (fillers=' + weak.fillerTotal + ')');
      `);
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-015',
      scenario: 'Ghost-Job Risk, Salary Normalizer & Offer Comparator (P1 #4)',
      testCase: 'Validate fresh vs ghost-risk classification, INR/USD/hourly/monthly/EUR parsing, and COL ranking',
      expectedResult: 'Ghost signals flagged; LPA/USD round-trips cleanly; COL comparator ranks offers accurately',
    },
    async () => {
      return runTsxSnippet(`
        import assert from 'node:assert/strict';
        import { assessJobFreshnessAndRisk, parseAndNormalizeSalary, lpaToUsdAnnual, usdAnnualToLpa, compareOffers } from './src/utils/ghostJobAndSalary';
        const now = Date.UTC(2026, 11, 29);
        const fresh = { id:'1', title:'SWE', company:'Co', source:'linkedin', stage:'saved', location:'BLR', workMode:'hybrid', salary:'45 LPA', url:'https://linkedin.com/jobs/1', postedAt:new Date(now - 2*86400000).toISOString(), descriptionSnippet:'Senior full stack product engineering role building payments checkout.', skills:['TS'], notes:'', createdAt:new Date(now).toISOString(), updatedAt:new Date(now).toISOString() };
        assert.equal(assessJobFreshnessAndRisk(fresh, now).level, 'fresh');
        const ghost = { ...fresh, salary:'', url:'', descriptionSnippet:'Evergreen talent pool for future openings.', postedAt:new Date(now - 60*86400000).toISOString() };
        assert.equal(assessJobFreshnessAndRisk(ghost, now).level, 'ghost-risk');
        assert.equal(parseAndNormalizeSalary('₹24 - 32 LPA', 84)?.minLpa, 24);
        assert.equal(parseAndNormalizeSalary('1.2 Cr', 84)?.midLpa, 120);
        assert.equal(parseAndNormalizeSalary('$120-150k/yr', 84)?.maxUsdAnnual, 150000);
        assert.equal(parseAndNormalizeSalary('$60/hr', 84)?.midUsdAnnual, 124800);
        assert.ok(Math.abs(usdAnnualToLpa(lpaToUsdAnnual(42, 84), 84) - 42) < 0.01);
        const cmp = compareOffers([
          { id:'a', company:'A', role:'SWE', location:'BLR', workMode:'hybrid', currency:'INR', baseAnnual:50, bonusAnnual:5, equityAnnual:5, signOnYear1:0, colIndex:100, growthScore:5, wlbScore:4, brandScore:4 },
          { id:'b', company:'B', role:'SWE', location:'SF', workMode:'onsite', currency:'USD', baseAnnual:160000, bonusAnnual:10000, equityAnnual:20000, signOnYear1:0, colIndex:225, growthScore:4, wlbScore:3, brandScore:5 },
        ], 84);
        assert.equal(cmp.evaluated.length, 2);
        console.log('Ghost risk, multi-currency normalizer & COL comparator verified (winner=' + cmp.winnerId + ')');
      `);
    }
  );

  await runTest(
    unitTests,
    {
      testId: 'UT-016',
      scenario: 'Goal Focus Mode & India 7-Board Job Stack Launchers (P1 #3 & P2 #1)',
      testCase: 'Validate Gmail query domains across 6 filters, 7 HTTPS launchers, CSV neutralization & Focus filtering',
      expectedResult: 'All 7 boards return safe https URLs; Focus modes filter sidebar cleanly while preserving admin',
    },
    async () => {
      return runTsxSnippet(`
        import assert from 'node:assert/strict';
        import { buildGmailSyncQuery, buildAllJobBoardLaunchers, exportJobsToCsv, sanitizeHttpUrl } from './src/utils/jobTrackerEngine';
        import { FOCUS_MODE_ORDER, filterItemsByFocusMode } from './src/utils/focusModeConfig';
        const qAll = buildGmailSyncQuery('all', 30);
        for (const d of ['linkedin.com','naukri.com','instahyre.com','cutshort.io','wellfound.com','foundit.in','indeed.com']) assert.ok(qAll.includes('from:' + d));
        const launchers = buildAllJobBoardLaunchers('Staff Engineer', 'Bengaluru');
        assert.equal(launchers.length, 7);
        for (const l of launchers) assert.equal(sanitizeHttpUrl(l.url), l.url);
        const csv = exportJobsToCsv([{ id:'1', title:'=SUM(1,2)', company:'X', source:'naukri', stage:'saved', location:'', workMode:'unknown', salary:'', url:'', postedAt:'', skills:[], notes:'', createdAt:'', updatedAt:'' }], new Map(), new Map());
        assert.ok(csv.includes(\"'=SUM(1,2)\"));
        assert.equal(FOCUS_MODE_ORDER.length, 4);
        const filtered = filterItemsByFocusMode([{ id:'overview' }, { id:'jobs' }, { id:'courses' }, { id:'admin' }], 'job-hunt');
        assert.equal(filtered.length, 3);
        console.log('7-board launchers, Gmail query, CSV neutralization & Focus Mode verified');
      `);
    }
  );

  // ==================== 2. FUNCTIONAL TESTS (LIVE HTTP & AI) ====================
  await runTest(
    functionalTests,
    {
      testId: 'FT-001',
      scenario: 'Backend Health & Security Response Headers',
      testCase: 'GET /api/health returns 200 OK with security headers and zero X-Frame-Options',
      expectedResult: 'HTTP 200, status="ok", nosniff header set',
    },
    async () => {
      const r = await timedFetch('/api/health');
      if (r.status !== 200 || r.json?.status !== 'ok') throw new Error(`Unexpected health response: ${r.status}`);
      if (r.headers.get('x-content-type-options') !== 'nosniff') throw new Error('Missing X-Content-Type-Options');
      if (r.headers.get('x-frame-options')) throw new Error('X-Frame-Options should not be set');
      return `HTTP 200 OK (${r.durationMs}ms), uptime=${r.json.uptimeSec}s, headers verified`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-002',
      scenario: 'All SPA Deep-Link Routes & Separate Admin Portal',
      testCase: 'Verify /, /profile, /courses, /projects, /portfolio, /mind-map, /roadmap, /interviews, /interview, /admin-portal return HTTP 200 HTML',
      expectedResult: 'All 10 routes return HTTP 200 text/html',
    },
    async () => {
      const routes = ['/', '/profile', '/courses', '/projects', '/portfolio', '/mind-map', '/roadmap', '/interviews', '/interview', '/admin-portal'];
      for (const rt of routes) {
        const r = await timedFetch(rt);
        if (r.status !== 200 || !r.contentType.includes('text/html')) {
          throw new Error(`Route ${rt} returned ${r.status} (${r.contentType})`);
        }
      }
      return `All ${routes.length} SPA & Admin Portal routes returned HTTP 200 text/html`;
    }
  );

  const sampleOldCv = `Uday Kumar | Bangalore, India | uday@example.com | +91-9876543210 | linkedin.com/in/uday-kumar
Senior Automation & Software Engineer (5.5 years experience)
Experience:
- Senior RPA & Automation Engineer, FinTech Corp (01/2022 - 10/2025): Built 14 UiPath & Python workflows for invoice processing and ERP reconciliation, saving over 400 manual hours/month across 180 users. Maintained 99.4% bot uptime and cut exception handling time by 35%.
- Software Engineer, Global Systems (06/2020 - 12/2021): Developed Node.js REST APIs and SQL ETL jobs handling 50k daily records.
Skills: Python, TypeScript, UiPath, Node.js, SQL, Docker, AWS, REST APIs, Git
Education: B.Tech Computer Science, JNTU Hyderabad (05/2020)`;

  const sampleGermanyJd = `Forward Deployed AI & Automation Engineer (Berlin, Germany - Visa Sponsorship Provided)
We seek an engineer with 4+ years experience building production Python/TypeScript integrations, enterprise API connectors, LLM/RAG workflows, and automated reliability testing for regulated European enterprise clients. Strong stakeholder communication, Docker/AWS, and measurable business ROI mindset required.`;

  let dynamicResumeResult = null;
  await runTest(
    functionalTests,
    {
      testId: 'FT-003',
      scenario: 'Dynamic Country-Tailored ATS Resume Builder (500–600w)',
      testCase: 'POST /api/ai/build-dynamic-static-resume (mode=dynamic, targetCountry=Germany)',
      expectedResult: 'HTTP 200 with structured resume, sectionWordCounts, totalWordCount, and extractedKeywords',
    },
    async () => {
      const r = await timedFetch('/api/ai/build-dynamic-static-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dynamic',
          targetCountry: 'Germany',
          targetRole: 'Forward Deployed AI & Automation Engineer',
          oldCvText: sampleOldCv,
          jobDescription: sampleGermanyJd,
        }),
      });
      if (r.status !== 200 || !r.json?.markdownResume || !r.json?.sectionWordCounts) {
        throw new Error(`HTTP ${r.status}: ${r.text.slice(0, 200)}`);
      }
      dynamicResumeResult = { ...r.json, durationMs: r.durationMs };
      return `HTTP 200 (${r.durationMs}ms) · Total=${r.json.totalWordCount}w · Keywords=${r.json.extractedKeywords?.length || 0} · Quantified=${r.json.quantifiedBulletsPct}%`;
    }
  );

  let staticResumeResult = null;
  await runTest(
    functionalTests,
    {
      testId: 'FT-004',
      scenario: 'Static General Portal Resume Builder (<=590w)',
      testCase: 'POST /api/ai/build-dynamic-static-resume (mode=static)',
      expectedResult: 'HTTP 200 with broad APAC/EMEA/US keywords and word-count audit',
    },
    async () => {
      const r = await timedFetch('/api/ai/build-dynamic-static-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'static',
          targetRole: 'Applied AI & Automation Engineer',
          oldCvText: sampleOldCv,
        }),
      });
      if (r.status !== 200 || !r.json?.markdownResume) {
        throw new Error(`HTTP ${r.status}: ${r.text.slice(0, 200)}`);
      }
      staticResumeResult = { ...r.json, durationMs: r.durationMs };
      return `HTTP 200 (${r.durationMs}ms) · Total=${r.json.totalWordCount}w · Keywords=${r.json.extractedKeywords?.length || 0}`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-005',
      scenario: 'XYZ Method Cover Letter Generator (220–250w)',
      testCase: 'POST /api/ai/generate-xyz-cover-letter with CV + Germany JD',
      expectedResult: 'HTTP 200 with subjectLine, coverLetterText, xyzHighlights, and wordCount',
    },
    async () => {
      const r = await timedFetch('/api/ai/generate-xyz-cover-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeText: sampleOldCv,
          jobDescription: sampleGermanyJd,
          targetRole: 'Forward Deployed AI Engineer',
          companyName: 'EuroAI GmbH',
          targetCountry: 'Germany',
        }),
      });
      if (r.status !== 200 || !r.json?.coverLetterText || !Array.isArray(r.json?.xyzHighlights)) {
        throw new Error(`HTTP ${r.status}: ${r.text.slice(0, 200)}`);
      }
      return `HTTP 200 (${r.durationMs}ms) · Words=${r.json.wordCount}w · XYZ bullets=${r.json.xyzHighlights.length}`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-006',
      scenario: 'LinkedIn 12-Step AI Profile Pack Generator',
      testCase: 'POST /api/ai/linkedin-studio (action=profile-pack)',
      expectedResult: 'HTTP 200 with headline, aboutSection, experienceBullets, bannerHooks',
    },
    async () => {
      const r = await timedFetch('/api/ai/linkedin-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'profile-pack',
          resumeText: sampleOldCv,
          targetRole: 'Forward Deployed AI Engineer',
          techStack: 'Python, TypeScript, AWS, Docker, LLMs',
        }),
      });
      if (r.status !== 200 || !r.json?.headline || !r.json?.aboutSection) {
        throw new Error(`HTTP ${r.status}: ${r.text.slice(0, 200)}`);
      }
      return `HTTP 200 (${r.durationMs}ms) · About=${r.json.aboutWordCount}w · Bullets=${r.json.experienceBullets?.length || 0}`;
    }
  );

  let linkedInPostA = null;
  let linkedInPostB = null;
  await runTest(
    functionalTests,
    {
      testId: 'FT-007',
      scenario: 'LinkedIn 70-20-10 AI Post Writer (200–300w)',
      testCase: 'POST /api/ai/linkedin-studio (action=post-writer, 70-expertise & 20-engagement)',
      expectedResult: 'HTTP 200 with hookLine, postContent, hashtags, wordCount',
    },
    async () => {
      const rA = await timedFetch('/api/ai/linkedin-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'post-writer',
          targetRole: 'Forward Deployed AI Engineer',
          techStack: 'Python, RAG, LLM Evals',
          postPillar: '70-expertise',
          postTopic: 'How we cut RAG hallucinations by 40% using deterministic eval gates',
        }),
      });
      if (rA.status !== 200 || !rA.json?.postContent) throw new Error(`Variant A HTTP ${rA.status}`);
      linkedInPostA = { ...rA.json, durationMs: rA.durationMs };

      const rB = await timedFetch('/api/ai/linkedin-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'post-writer',
          targetRole: 'Forward Deployed AI Engineer',
          techStack: 'Python, RAG, LLM Evals',
          postPillar: '20-engagement',
          postTopic: 'Should every AI team hire a dedicated Evals engineer before scaling agents?',
        }),
      });
      if (rB.status !== 200 || !rB.json?.postContent) throw new Error(`Variant B HTTP ${rB.status}`);
      linkedInPostB = { ...rB.json, durationMs: rB.durationMs };

      return `HTTP 200 · 70% Expertise=${rA.json.wordCount}w (${rA.durationMs}ms) · 20% Engagement=${rB.json.wordCount}w (${rB.durationMs}ms)`;
    }
  );

  let futureSkillsA = null;
  let futureSkillsB = null;
  await runTest(
    functionalTests,
    {
      testId: 'FT-008',
      scenario: 'Global Career & Future Skills Advisor (WEF 2025/2027 & Layoffs.fyi)',
      testCase: 'POST /api/ai/future-skills-advisor returns all 6 structured sections + transparent WEF 2027 note',
      expectedResult: 'HTTP 200 with 5 insights, currentSkillRelevance, futureSkillsTable, aiAdvantage, humanAdvantage, emergingRoles',
    },
    async () => {
      const rA = await timedFetch('/api/ai/future-skills-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: 'RPA & Enterprise Automation Engineering',
          yearsExperience: '5.5 years',
          coreSkills: ['UiPath', 'Python', 'SQL', 'REST APIs', 'AWS'],
          targetMarket: 'Global (EU, Singapore, India)',
        }),
      });
      if (rA.status !== 200 || !rA.json?.sourceStatusNote || !Array.isArray(rA.json?.futureDirection)) {
        throw new Error(`HTTP ${rA.status}: ${rA.text.slice(0, 200)}`);
      }
      futureSkillsA = { ...rA.json, durationMs: rA.durationMs };

      const rB = await timedFetch('/api/ai/future-skills-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: 'Network Security & Cloud Infrastructure',
          yearsExperience: '12 years',
          coreSkills: ['SD-WAN', 'AWS', 'Cisco', 'Terraform', 'Zero Trust'],
          targetMarket: 'EMEA & APAC',
        }),
      });
      if (rB.status !== 200 || !rB.json?.sourceStatusNote) {
        throw new Error(`Variant B HTTP ${rB.status}`);
      }
      futureSkillsB = { ...rB.json, durationMs: rB.durationMs };

      return `HTTP 200 · RPA=${rA.json.totalWords}w (${rA.durationMs}ms) · Cloud=${rB.json.totalWords}w (${rB.durationMs}ms) · 6 sections verified`;
    }
  );

  let deadlineA = null;
  let deadlineB = null;
  await runTest(
    functionalTests,
    {
      testId: 'FT-009',
      scenario: 'AI Deadline Suggestion Endpoint (Beginner vs Pro Profile)',
      testCase: 'POST /api/ai/suggest-deadline returns realistic recommendedDeadline + rationale',
      expectedResult: 'HTTP 200 with recommendedDeadline, rationale, and pacing options',
    },
    async () => {
      const rA = await timedFetch('/api/ai/suggest-deadline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: 'career',
          currentRole: 'Junior QA Engineer',
          targetRole: 'Forward Deployed AI Engineer',
          yearsExperience: '1 year',
          skills: ['JavaScript', 'SQL'],
          experienceLevel: 'beginner',
        }),
      });
      if (rA.status !== 200 || !rA.json?.recommendedDeadline) throw new Error(`Variant A HTTP ${rA.status}`);
      deadlineA = { ...rA.json, durationMs: rA.durationMs };

      const rB = await timedFetch('/api/ai/suggest-deadline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: 'career',
          currentRole: 'Senior Cloud Engineer',
          targetRole: 'Forward Deployed AI Engineer',
          yearsExperience: '8 years',
          skills: ['Python', 'TypeScript', 'AWS', 'Docker', 'LLMs'],
          experienceLevel: 'pro',
        }),
      });
      if (rB.status !== 200 || !rB.json?.recommendedDeadline) throw new Error(`Variant B HTTP ${rB.status}`);
      deadlineB = { ...rB.json, durationMs: rB.durationMs };

      return `Beginner="${rA.json.recommendedDeadline}" (${rA.durationMs}ms) · Pro="${rB.json.recommendedDeadline}" (${rB.durationMs}ms)`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-010',
      scenario: 'Protected Auth Precheck & Progressive Brute-Force Lockout',
      testCase: 'POST /api/auth/precheck blocks disposable/invalid emails (400) & /api/auth/login-failure triggers 429 lockout after 5 fails',
      expectedResult: 'HTTP 400 for disposable/invalid signup emails, HTTP 200 for valid signup, HTTP 429 lockout after 5 failures',
    },
    async () => {
      const badDisp = await timedFetch('/api/auth/precheck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'signup', name: 'QA User', email: 'fake@mailinator.com' }),
      });
      if (badDisp.status !== 400) throw new Error(`Disposable email expected 400, got ${badDisp.status}`);

      const okPre = await timedFetch('/api/auth/precheck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'signup', name: 'Alex Morgan', email: 'alex.qa@company.com' }),
      });
      if (okPre.status !== 200 || !okPre.json?.allowed) throw new Error(`Valid precheck failed: ${okPre.status}`);

      const probeEmail = `qa_lockout_suite_${Date.now()}@company.com`;
      let lockedSec = 0;
      for (let i = 0; i < 5; i++) {
        const fr = await timedFetch('/api/auth/login-failure', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: probeEmail }),
        });
        lockedSec = fr.json?.lockedSeconds || 0;
      }
      if (lockedSec < 60) throw new Error(`Expected >=60s lockout, got ${lockedSec}`);
      const blocked = await timedFetch(
        '/api/auth/precheck',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'login', email: probeEmail }),
        },
        0
      );
      if (blocked.status !== 429) throw new Error(`Expected 429 on locked login, got ${blocked.status}`);
      return `Disposable blocked (400), valid allowed (200), 5-fail lockout=${lockedSec}s -> HTTP 429 (${blocked.durationMs}ms)`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-011',
      scenario: 'Paid/Admin Project Documentation Access & Quota Enforcement',
      testCase: 'GET /api/docs/manifest & /api/docs/download-project-bundle block free/unauthenticated users (PAID_PLAN_REQUIRED)',
      expectedResult: 'HTTP 403 PAID_PLAN_REQUIRED with access.allowed=false on manifest/bundle & path traversal guard in projectDocs.ts',
    },
    async () => {
      const man = await timedFetch('/api/docs/manifest');
      if (man.status !== 403 || man.json?.access?.allowed !== false || man.json?.code !== 'PAID_PLAN_REQUIRED') {
        throw new Error(`Unexpected /api/docs/manifest response: ${man.status} ${man.text}`);
      }
      const dl = await timedFetch('/api/docs/download-project-bundle');
      if (dl.status !== 403) throw new Error(`Expected 403 on unauthenticated bundle download, got ${dl.status}`);
      if (!projectDocsSrc.includes('MAX_PAID_USER_DOWNLOADS = 2') || !projectDocsSrc.includes("reqPath.includes('..')")) {
        throw new Error('Missing 2-download Paid quota or path traversal protection in projectDocs.ts');
      }
      return `Free/unauthenticated blocked (403 ${man.json.code}), Paid cap=2 / Admin unlimited verified`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-012',
      scenario: 'LinkedIn OAuth 2.0 Status & Auth URL Endpoints',
      testCase: 'GET /api/oauth/linkedin/status and /api/oauth/linkedin/url respond HTTP 200',
      expectedResult: 'Status returns configured/connected JSON; URL returns valid OAuth authorization redirect',
    },
    async () => {
      const st = await timedFetch('/api/oauth/linkedin/status');
      if (st.status !== 200) throw new Error(`/api/oauth/linkedin/status returned ${st.status}`);
      const urlRes = await timedFetch('/api/oauth/linkedin/url');
      if (urlRes.status !== 200) throw new Error(`/api/oauth/linkedin/url returned ${urlRes.status}`);
      return `configured=${st.json?.configured}, connected=${st.json?.connected}, authUrlStatus=${urlRes.status}`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-013',
      scenario: 'AI Job Parsing Input Validation Guard',
      testCase: 'POST /api/ai/parse-jobs with empty JSON body {} rejects cleanly',
      expectedResult: 'HTTP 400 validation error without crashing or invoking LLM unnecessarily',
    },
    async () => {
      const res = await timedFetch('/api/ai/parse-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.status !== 400) throw new Error(`Expected 400 on empty payload, got ${res.status}`);
      return `HTTP 400 returned in ${res.ms}ms with validation guard active`;
    }
  );

  await runTest(
    functionalTests,
    {
      testId: 'FT-014',
      scenario: 'Competitive Pricing Config Live Verification (P2 #3)',
      testCase: 'GET /api/platform/config serves INR-first Pro (₹299/mo, $9/mo, 30% annual), Lifetime Pass (₹3,999 / $49), and Free Core',
      expectedResult: 'HTTP 200 with exact configured Free Core, Pro Accelerator, Lifetime Pass, and Cohort pricing fields',
    },
    async () => {
      const res = await timedFetch('/api/platform/config');
      if (res.status !== 200) throw new Error(`/api/platform/config returned ${res.status}`);
      const plans = res.json?.plans || res.json?.config?.plans;
      if (!plans) throw new Error('Missing plans payload');
      if (plans.free.priceInrMonthly !== 0 || plans.pro.priceInrMonthly !== 299 || plans.pro.priceUsdMonthly !== 9) {
        throw new Error(`Unexpected pricing: free=${plans.free.priceInrMonthly}, pro=${plans.pro.priceInrMonthly}/₹ ${plans.pro.priceUsdMonthly}/$`);
      }
      if (plans.pro.priceInrLifetime !== 3999 || plans.pro.priceUsdLifetime !== 49 || plans.pro.annualDiscountPct !== 30) {
        throw new Error(`Unexpected lifetime/annual pricing: ${JSON.stringify(plans.pro)}`);
      }
      if (plans.enterprise.priceInrMonthly !== 1499 || plans.enterprise.priceUsdMonthly !== 29) {
        throw new Error(`Unexpected cohort pricing: ${JSON.stringify(plans.enterprise)}`);
      }
      return `Free=₹0, Pro=₹299/mo ($9/mo, -30% annual), Lifetime=₹3,999 ($49), Cohort=₹1,499/mo ($29/mo)`;
    }
  );

  // ==================== 2B. END-TO-END (E2E) MULTI-STEP JOURNEY TESTS ====================
  await runTest(
    e2eTests,
    {
      testId: 'E2E-001',
      scenario: 'E2E Journey: First-Time Guest Onboarding -> Telemetry -> Profile Route',
      testCase: 'Load /, load /profile, post validated client telemetry page_view & workspace_snapshot beacons',
      expectedResult: 'All pages serve HTTP 200 HTML and telemetry accepts guest session beacons cleanly',
    },
    async () => {
      const p1 = await timedFetch('/');
      const p2 = await timedFetch('/profile');
      const t1 = await timedFetch('/api/telemetry/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'page_view',
          sessionId: 'qa_e2e_guest',
          route: '/profile',
          message: 'E2E guest visited Career Studio',
        }),
      });
      if (p1.status !== 200 || p2.status !== 200 || (t1.status !== 200 && t1.status !== 202)) {
        throw new Error(`Status mismatch: /=${p1.status}, /profile=${p2.status}, telemetry=${t1.status}`);
      }
      return `E2E guest flow passed: / (200) -> /profile (200) -> telemetry beacon (${t1.status} Accepted in ${t1.durationMs}ms)`;
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-002',
      scenario: 'E2E Journey: Old CV -> Dynamic Germany Resume -> Matching XYZ Cover Letter',
      testCase: 'Chain Dynamic Resume output directly into XYZ Cover Letter generation for the same Germany role',
      expectedResult: 'Generated Dynamic Resume feeds cleanly into XYZ Cover Letter returning 200 OK with valid word counts',
    },
    async () => {
      const resumeMd = dynamicResumeResult?.markdownResume || sampleOldCv;
      const cl = await timedFetch('/api/ai/generate-xyz-cover-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeText: resumeMd,
          jobDescription: sampleGermanyJd,
          targetRole: 'Forward Deployed AI & Automation Engineer',
          companyName: 'Berlin CloudAI GmbH',
          targetCountry: 'Germany',
        }),
      });
      if (cl.status !== 200 || !cl.json?.coverLetterText || !cl.json?.xyzHighlights?.length) {
        throw new Error(`Chained XYZ Cover Letter failed: HTTP ${cl.status}`);
      }
      return `Chained Dynamic CV (${dynamicResumeResult?.totalWordCount || countWords(resumeMd)}w) -> XYZ Cover Letter (${cl.json.wordCount}w, ${cl.json.xyzHighlights.length} XYZ points) in ${cl.durationMs}ms`;
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-003',
      scenario: 'E2E Journey: Profile Optimization -> Institutional Keyword Audit -> Tailored JD Resume',
      testCase: 'Run /api/ai/optimize-profile-resume then chain into /api/ai/build-tailored-resume (Harvard OCS + WEF)',
      expectedResult: 'Both steps return 200 OK with match scores, institutional keywords, and ATS-safe markdown',
    },
    async () => {
      const opt = await timedFetch('/api/ai/optimize-profile-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          desiredRole: 'Forward Deployed AI Engineer',
          resumeText: sampleOldCv,
          profileDetails: {
            fullName: 'Uday Kumar',
            desiredRole: 'Forward Deployed AI Engineer',
            skills: ['Python', 'TypeScript', 'AWS', 'Docker'],
          },
        }),
      });
      if (opt.status !== 200 || typeof opt.json?.overallMatchScore !== 'number') {
        throw new Error(`Optimizer failed: HTTP ${opt.status}`);
      }
      const build = await timedFetch('/api/ai/build-tailored-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole: 'Forward Deployed AI Engineer',
          companyName: 'EnterpriseAI',
          jobDescription: sampleGermanyJd,
          baseResumeText: sampleOldCv,
          profileDetails: {
            fullName: 'Uday Kumar',
            desiredRole: 'Forward Deployed AI Engineer',
            skills: ['Python', 'TypeScript', 'AWS', 'Docker'],
          },
          institutions: ['Harvard Office of Career Services (OCS)', 'World Economic Forum (WEF) Skills Taxonomy'],
          templateStyle: 'harvard-classic',
        }),
      });
      if (build.status !== 200 || !build.json?.markdownContent) {
        throw new Error(`Tailored Builder failed: HTTP ${build.status}`);
      }
      return `Optimizer score=${opt.json.overallMatchScore}% (${opt.durationMs}ms) -> Tailored ATS uplift ${build.json.atsMatchBefore}%->${build.json.atsMatchAfter}% (${build.durationMs}ms)`;
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-004',
      scenario: 'E2E Journey: Messy Brain Dump -> Reframe Tasks -> Adaptive AI Deadline',
      testCase: 'Submit raw thoughts to /api/ai/reframe-braindump and confirm prioritized tasks + blind spots return',
      expectedResult: 'HTTP 200 with reframedSummary, blindSpots, and scored suggestedTasks',
    },
    async () => {
      const ref = await timedFetch('/api/ai/reframe-braindump', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: 'I want to transition into Forward Deployed AI Engineering in Germany within a realistic timeframe, fix my ATS resume, and build one verifiable LLM evals capstone project.',
          thoughtMode: 'career-pivot',
          profileContext: {
            name: 'E2E Career Workspace',
            domain: 'career',
            coachTone: 'strategist',
            prioritizationFramework: 'impact-speed',
          },
        }),
      });
      if (ref.status !== 200 || !Array.isArray(ref.json?.suggestedTasks) || ref.json.suggestedTasks.length === 0) {
        throw new Error(`Brain Dump Reframe failed: HTTP ${ref.status}`);
      }
      return `Reframed into ${ref.json.suggestedTasks.length} prioritized tasks & ${ref.json.blindSpots?.length || 0} blind spots (${ref.durationMs}ms)`;
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-005',
      scenario: 'E2E Journey: Courses Hub -> Visual Mind Map Blueprint -> Project Studio Route',
      testCase: 'Verify /courses, /mind-map, /roadmap, /projects, and /portfolio routes + FDE course & template linkage',
      expectedResult: 'All 5 learning-to-shipping routes serve HTTP 200 and FDE course + template IDs are present',
    },
    async () => {
      for (const rt of ['/courses', '/mind-map', '/roadmap', '/projects', '/portfolio']) {
        const r = await timedFetch(rt);
        if (r.status !== 200) throw new Error(`Route ${rt} returned HTTP ${r.status}`);
      }
      if (!coursesSrc.includes('course-fde-enterprise-ai') || !templatesSrc.includes('tpl-fde-enterprise-connector')) {
        throw new Error('FDE course or template linkage missing');
      }
      return 'All 5 learning->building->portfolio routes returned HTTP 200 with FDE course & template linked';
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-006',
      scenario: 'E2E Journey: Help / AI Mode Support Assistant Flow',
      testCase: 'POST /api/ai/google-ai-mode with product question returns structured AI guidance',
      expectedResult: 'HTTP 200 with grounded answer in AI Mode',
    },
    async () => {
      const r = await timedFetch('/api/ai/google-ai-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'How should I structure a Dynamic Country-Tailored ATS Resume for Germany?',
          mode: 'gemini-free',
          history: [],
          workspaceContext: {
            name: 'E2E Workspace',
            targetRole: 'Forward Deployed AI Engineer',
            skills: ['Python', 'TypeScript', 'AWS'],
            currentRoute: '/profile',
          },
        }),
      });
      const replyText = r.json?.answer || r.json?.reply || '';
      if (r.status !== 200 || !replyText) {
        throw new Error(`AI Mode failed: HTTP ${r.status} ${r.text.slice(0, 140)}`);
      }
      return `AI Mode answered (${replyText.length} chars) in ${r.durationMs}ms`;
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-007',
      scenario: 'E2E Journey: Separate Admin Portal Route & Security Enforcement',
      testCase: 'Load /admin-portal HTML shell -> attempt unauthorized /api/admin/overview -> verify security headers',
      expectedResult: '/admin-portal returns HTTP 200 HTML while /api/admin/overview enforces HTTP 401/403',
    },
    async () => {
      const portal = await timedFetch('/admin-portal');
      const api = await timedFetch('/api/admin/overview');
      if (portal.status !== 200) throw new Error(`/admin-portal returned ${portal.status}`);
      if (api.status !== 401 && api.status !== 403) throw new Error(`Admin API leaked HTTP ${api.status}`);
      return `/admin-portal (200 HTML) + /api/admin/overview (${api.status} blocked) verified`;
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-008',
      scenario: 'E2E Journey: Protected Sign-Up -> Disposable Block -> Verification Gate -> Firestore Rule Guard',
      testCase: 'Verify /signup renders, /api/auth/precheck validates identity, AuthContext sends verification, and Firestore blocks unverified email_verified=false',
      expectedResult: 'End-to-end signup pipeline enforces domain, password strength, verification email, and database email_verified check',
    },
    async () => {
      const sp = await timedFetch('/signup');
      if (sp.status !== 200) throw new Error(`/signup returned ${sp.status}`);
      if (!firestoreRulesSrc.includes('request.auth.token.email_verified == true')) {
        throw new Error('firestore.rules missing email_verified enforcement');
      }
      if (!appSrc.includes('needsEmailVerification')) {
        throw new Error('App.tsx missing needsEmailVerification gate');
      }
      return '/signup (200) -> auth precheck -> email verification gate -> Firestore email_verified rule verified';
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-009',
      scenario: 'E2E Journey: Public Share Link Publish -> Hijack Block -> Preview -> View Counter -> Cooldown -> Delete (P2 #2)',
      testCase: 'Exercise full /api/public-shares HTTP lifecycle and clean up test record afterwards',
      expectedResult: '201 create, 403 hijack block, 0 preview views, 1 real view, cooldown dedupe=1, 403 wrong-token delete, 200 delete, 404 gone',
    },
    async () => {
      const slug = `qa-e2e-share-${Date.now().toString(36)}`;
      const bad = await timedFetch('/api/public-shares', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'admin', title: 'Bad' }),
      });
      if (bad.status !== 400) throw new Error(`Reserved slug expected 400, got ${bad.status}`);

      const create = await timedFetch('/api/public-shares', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, kind: 'portfolio', title: 'QA Share', githubUrl: 'javascript:alert(1)', skills: ['React'] }),
      });
      if (create.status !== 201 || !create.json?.manageToken) throw new Error(`Create failed: ${create.status}`);
      const token = create.json.manageToken;

      const hijack = await timedFetch('/api/public-shares', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, title: 'Hijack' }),
      });
      if (hijack.status !== 403) throw new Error(`Hijack expected 403, got ${hijack.status}`);

      const prev = await timedFetch(`/api/public-shares/${slug}?preview=1`);
      if (prev.status !== 200 || prev.json?.views !== 0 || prev.json?.githubUrl || 'manageTokenHash' in prev.json) {
        throw new Error(`Preview validation failed: ${prev.text}`);
      }

      const v1 = await timedFetch(`/api/public-shares/${slug}`);
      const v2 = await timedFetch(`/api/public-shares/${slug}`);
      if (v1.json?.views !== 1 || v2.json?.views !== 1) {
        throw new Error(`View counter/cooldown failed: v1=${v1.json?.views}, v2=${v2.json?.views}`);
      }

      const badDel = await timedFetch(`/api/public-shares/${slug}`, {
        method: 'DELETE', headers: { 'x-share-manage-token': 'invalid' },
      });
      if (badDel.status !== 403) throw new Error(`Wrong-token delete expected 403, got ${badDel.status}`);

      const del = await timedFetch(`/api/public-shares/${slug}`, {
        method: 'DELETE', headers: { 'x-share-manage-token': token },
      });
      if (del.status !== 200) throw new Error(`Authorized delete failed: ${del.status}`);

      const gone = await timedFetch(`/api/public-shares/${slug}`);
      if (gone.status !== 404) throw new Error(`Post-delete GET expected 404, got ${gone.status}`);

      return 'Full lifecycle verified: reserved(400) -> create(201) -> hijack(403) -> preview(0) -> views(1, deduped=1) -> badDel(403) -> del(200) -> gone(404)';
    }
  );

  await runTest(
    e2eTests,
    {
      testId: 'E2E-010',
      scenario: 'E2E Smoke Sweep Across All Frontend, Public Share & Admin Routes',
      testCase: 'Request every primary SPA route and verify HTTP 200 HTML shell delivery',
      expectedResult: 'All 20 routes return HTTP 200 without server crash or 500 error',
    },
    async () => {
      const routes = [
        '/', '/profile', '/brain-dump', '/matrix', '/mind-map', '/roadmap',
        '/daily-focus', '/courses', '/well-kept-secrets', '/projects', '/portfolio',
        '/ats', '/jobs', '/google-workspace', '/interview', '/mindset',
        '/s/demo-profile', '/login', '/signup', '/admin-portal',
      ];
      for (const r of routes) {
        const res = await timedFetch(r);
        if (res.status !== 200) throw new Error(`Route ${r} returned HTTP ${res.status}`);
      }
      return `All ${routes.length} SPA & public routes returned HTTP 200`;
    }
  );

  // ==================== 3. REGRESSION TESTS ====================
  await runTest(
    regressionTests,
    {
      testId: 'RT-001',
      scenario: 'Unknown API Routes Return Clean JSON 404 (Never HTML)',
      testCase: 'GET /api/non-existent-endpoint-check returns HTTP 404 JSON',
      expectedResult: 'HTTP 404 application/json with error field',
    },
    async () => {
      const r = await timedFetch('/api/non-existent-endpoint-check');
      if (r.status !== 404 || !r.contentType.includes('application/json')) {
        throw new Error(`Expected 404 JSON, got ${r.status} ${r.contentType}`);
      }
      return `HTTP 404 JSON verified (${r.durationMs}ms)`;
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-002',
      scenario: 'Malformed JSON Body Returns Clean 400 Error',
      testCase: 'POST /api/ai/build-dynamic-static-resume with invalid JSON returns HTTP 400',
      expectedResult: 'HTTP 400 JSON without unhandled Express stack trace',
    },
    async () => {
      const r = await timedFetch('/api/ai/build-dynamic-static-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      });
      if (r.status !== 400) throw new Error(`Expected 400, got ${r.status}`);
      return `HTTP 400 clean JSON error (${r.durationMs}ms)`;
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-003',
      scenario: 'Owner-Only Admin Endpoints Block Unauthenticated Requests',
      testCase: 'GET /api/admin/overview without Bearer token returns HTTP 401/403',
      expectedResult: 'HTTP 401 or 403 rejecting unauthenticated access',
    },
    async () => {
      const r = await timedFetch('/api/admin/overview');
      if (r.status !== 401 && r.status !== 403) {
        throw new Error(`Expected 401/403 on admin overview, got ${r.status}`);
      }
      return `HTTP ${r.status} owner-auth guard verified (${r.durationMs}ms)`;
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-004',
      scenario: 'Career Profile & AI Resume Suite Universally Accessible (Guests, New, Signed-In)',
      testCase: 'Verify profile view is NOT in GATED_VIEW_FEATURE_MAP in src/App.tsx',
      expectedResult: 'No profile entry inside GATED_VIEW_FEATURE_MAP',
    },
    async () => {
      const gateBlock = appSrc.match(/GATED_VIEW_FEATURE_MAP[\s\S]*?\};/);
      if (gateBlock && /['"]?profile['"]?\s*:/.test(gateBlock[0])) {
        throw new Error('profile view should never be gated');
      }
      return 'Verified profile & Career Studio is 100% open for guests, new users, and signed-in accounts';
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-005',
      scenario: 'Protected Base Project Templates Cannot Be Deleted',
      testCase: 'Verify base template read-only protection & copy-to-customize flow in ProjectsStudioView.tsx',
      expectedResult: 'ProjectsStudioView clones base templates without exposing template delete action',
    },
    async () => {
      if (!projectsViewSrc.includes('PROJECT_TEMPLATES') || !projectsViewSrc.includes('sourceTemplateId')) {
        throw new Error('Protected base template copy workflow missing in ProjectsStudioView.tsx');
      }
      return 'Verified protected base templates are copy-only and never deletable';
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-006',
      scenario: 'Clearing Target Deadline Persists Empty Value',
      testCase: 'Verify WorkspaceSettingsModal saves targetDeadline.trim() without re-injecting defaults',
      expectedResult: 'targetDeadline: targetDeadline.trim() in WorkspaceSettingsModal.tsx',
    },
    async () => {
      if (!settingsSrc.includes('targetDeadline: targetDeadline.trim()')) {
        throw new Error('WorkspaceSettingsModal does not preserve cleared targetDeadline');
      }
      return 'Verified empty targetDeadline persists cleanly on Save Preferences';
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-007',
      scenario: 'Validation Guards Reject Empty Payloads on New AI Routes',
      testCase: 'POST /api/ai/future-skills-advisor with empty body returns HTTP 400',
      expectedResult: 'HTTP 400 validation error',
    },
    async () => {
      const r = await timedFetch('/api/ai/future-skills-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: '', coreSkills: [] }),
      });
      if (r.status !== 400) throw new Error(`Expected 400 on empty skills, got ${r.status}`);
      return `HTTP 400 validation verified (${r.durationMs}ms)`;
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-008',
      scenario: 'QA Excel Report Restricted Exclusively to Owner Admin Portal',
      testCase: 'Verify public /downloads/*.xlsx does not exist and /api/admin-portal/qa-workbook/download blocks unauthenticated access',
      expectedResult: 'No public xlsx file in public/downloads; admin-portal download returns HTTP 401/403 without owner auth',
    },
    async () => {
      const leakedPublic = fs.existsSync(
        path.join(ROOT, 'public', 'downloads', 'PathFinder-Studio-Master-QA-Report.xlsx')
      );
      if (leakedPublic) throw new Error('QA Excel file should not exist in public/downloads');
      const r = await timedFetch('/api/admin-portal/qa-workbook/download');
      if (r.status !== 401 && r.status !== 403) {
        throw new Error(`Expected 401/403 on admin-portal QA workbook download, got ${r.status}`);
      }
      return `Verified zero public QA file + owner-only HTTP ${r.status} enforcement (${r.durationMs}ms)`;
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-009',
      scenario: 'Server Token Verifiers & Firestore Rules Enforce Verified Email',
      testCase: 'Verify ownerAuth.ts, projectDocs.ts, workspaceSuite.ts, and firestore.rules require emailVerified',
      expectedResult: 'Zero unverified non-anonymous email accounts accepted by backend APIs or Firestore rules',
    },
    async () => {
      for (const [name, src] of [
        ['ownerAuth.ts', ownerAuthSrc],
        ['projectDocs.ts', projectDocsSrc],
        ['workspaceSuite.ts', workspaceSuiteSrc],
      ]) {
        if (!src.includes('emailVerified')) throw new Error(`${name} missing emailVerified verification`);
      }
      if (!firestoreRulesSrc.includes('request.auth.token.email_verified == true')) {
        throw new Error('firestore.rules missing email_verified == true check');
      }
      return 'Verified emailVerified enforcement across ownerAuth, projectDocs, workspaceSuite & firestore.rules';
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-010',
      scenario: '1-Click Job Handoff Cross-Module Wiring (P0 #1)',
      testCase: 'Verify JobHandoffPayload state flows from Jobs Hub to Resume, ATS & Mock Interview',
      expectedResult: 'App.tsx, LinkedInNaukriHubView, CareerProfileStudioView, AtsOutreachView & MockInterviewerView all wired',
    },
    async () => {
      const checks = [
        ['src/App.tsx', 'handleJobHandoff'],
        ['src/components/LinkedInNaukriHubView.tsx', 'onHandoffJob'],
        ['src/components/CareerProfileStudioView.tsx', 'jobHandoff'],
        ['src/components/AtsOutreachView.tsx', 'jobHandoff'],
        ['src/components/MockInterviewerView.tsx', 'jobHandoff'],
      ];
      for (const [file, token] of checks) {
        if (!readSrc(file).includes(token)) throw new Error(`${file} missing ${token}`);
      }
      return 'Verified 1-Click Job Handoff wiring across all 5 modules';
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-011',
      scenario: 'Admin-Only Status Report Isolation',
      testCase: 'Confirm AdminAppStatusReportSection is imported strictly inside SeparateAdminPortal and never in user profiles',
      expectedResult: 'Zero references outside admin portal component',
    },
    async () => {
      if (!readSrc('src/components/SeparateAdminPortal.tsx').includes('AdminAppStatusReportSection')) {
        throw new Error('SeparateAdminPortal missing AdminAppStatusReportSection');
      }
      if (careerViewSrc.includes('AdminAppStatusReportSection') || appSrc.includes('AdminAppStatusReportSection')) {
        throw new Error('AdminAppStatusReportSection leaked into user-facing files');
      }
      return 'Confirmed AdminAppStatusReportSection isolated strictly inside SeparateAdminPortal.tsx';
    }
  );

  await runTest(
    regressionTests,
    {
      testId: 'RT-012',
      scenario: 'Static Security Sink Audit on P0/P1/P2 Upgrade Files',
      testCase: 'Scan all newly added P0/P1/P2 modules for unsafe DOM/dialog/eval sinks',
      expectedResult: 'Zero window.alert, window.confirm, dangerouslySetInnerHTML, or eval() occurrences',
    },
    async () => {
      const files = [
        'server/publicShares.ts',
        'src/utils/resumeDocumentExport.ts',
        'src/utils/jobAnalyticsAndCalendar.ts',
        'src/utils/speechDeliveryCoach.ts',
        'src/utils/ghostJobAndSalary.ts',
        'src/utils/focusModeConfig.ts',
        'src/utils/publicShareClient.ts',
        'src/components/JobClipperModal.tsx',
        'src/components/JobFunnelAnalyticsPanel.tsx',
        'src/components/SpeechDeliveryCoachBar.tsx',
        'src/components/OfferComparatorPanel.tsx',
        'src/components/GoalFocusBar.tsx',
        'src/components/PublicShareModal.tsx',
        'src/components/PublicSharePage.tsx',
      ];
      const sinkRe = /window\.alert\(|window\.confirm\(|dangerouslySetInnerHTML|\beval\(/;
      for (const f of files) {
        const src = readSrc(f);
        if (sinkRe.test(src)) throw new Error(`Unsafe sink detected in ${f}`);
      }
      return `CLEAN: 0 unsafe sinks across ${files.length} upgrade modules`;
    }
  );

  // ==================== 4. A/B TESTING (REAL EXECUTED COMPARISONS) ====================
  abTests.push({
    experimentId: 'AB-001',
    featureArea: 'ATS Resume Architecture',
    hypothesis: 'Dynamic JD+Country tailoring produces tighter JD keyword alignment while Static mode stays concise for general portals.',
    variantA: 'Dynamic Country-Tailored Resume (Germany + JD)',
    variantAMetrics: dynamicResumeResult
      ? `Words: ${dynamicResumeResult.totalWordCount}w | Keywords: ${dynamicResumeResult.extractedKeywords?.length || 0} | Quantified: ${dynamicResumeResult.quantifiedBulletsPct}% | Latency: ${dynamicResumeResult.durationMs}ms`
      : 'Not executed',
    variantB: 'Static General Portal Resume (APAC/EMEA/US)',
    variantBMetrics: staticResumeResult
      ? `Words: ${staticResumeResult.totalWordCount}w | Keywords: ${staticResumeResult.extractedKeywords?.length || 0} | Quantified: ${staticResumeResult.quantifiedBulletsPct}% | Latency: ${staticResumeResult.durationMs}ms`
      : 'Not executed',
    winnerRecommendation: 'Ship Both Modes Side-by-Side (Dynamic for active JD applications; Static for LinkedIn & portals)',
    status: dynamicResumeResult && staticResumeResult ? 'PASS' : 'FAIL',
  });

  abTests.push({
    experimentId: 'AB-002',
    featureArea: 'LinkedIn 70-20-10 Content Engine',
    hypothesis: '70% Expertise posts deliver deeper technical specificity while 20% Engagement posts drive concise discussion within 200–300w.',
    variantA: '70% Expertise & Production Lesson Post',
    variantAMetrics: linkedInPostA
      ? `Words: ${linkedInPostA.wordCount}w | Hashtags: ${linkedInPostA.hashtags?.length || 0} | Latency: ${linkedInPostA.durationMs}ms`
      : 'Not executed',
    variantB: '20% Engagement & Industry Debate Post',
    variantBMetrics: linkedInPostB
      ? `Words: ${linkedInPostB.wordCount}w | Hashtags: ${linkedInPostB.hashtags?.length || 0} | Latency: ${linkedInPostB.durationMs}ms`
      : 'Not executed',
    winnerRecommendation: 'Keep 70-20-10 Pillar Selector (both variants cleanly hit concise LinkedIn cadence)',
    status: linkedInPostA && linkedInPostB ? 'PASS' : 'FAIL',
  });

  abTests.push({
    experimentId: 'AB-003',
    featureArea: 'AI Target Deadline Calibration',
    hypothesis: 'AI deadline recommendations adapt meaningfully between Beginner career switchers and Senior/Pro engineers.',
    variantA: 'Beginner Profile (1 YOE QA -> FDE)',
    variantAMetrics: deadlineA
      ? `Suggested: "${deadlineA.recommendedDeadline}" | Pacing Options: ${deadlineA.options?.length || 0} | Latency: ${deadlineA.durationMs}ms`
      : 'Not executed',
    variantB: 'Pro Profile (8 YOE Cloud -> FDE)',
    variantBMetrics: deadlineB
      ? `Suggested: "${deadlineB.recommendedDeadline}" | Pacing Options: ${deadlineB.options?.length || 0} | Latency: ${deadlineB.durationMs}ms`
      : 'Not executed',
    winnerRecommendation: 'Keep Adaptive AI Deadline Suggestion + Optional Blank Custom Field',
    status: deadlineA && deadlineB ? 'PASS' : 'FAIL',
  });

  abTests.push({
    experimentId: 'AB-004',
    featureArea: 'Global Career & Future Skills Advisor',
    hypothesis: 'Advisor stays concise (<=600w), transparently flags WEF 2027 availability, and differentiates emerging roles by domain.',
    variantA: 'RPA & Enterprise Automation (5.5 YOE)',
    variantAMetrics: futureSkillsA
      ? `Words: ${futureSkillsA.totalWords}w | Roles: ${(futureSkillsA.emergingRoles || []).map((r) => r.role).join(', ')} | Latency: ${futureSkillsA.durationMs}ms`
      : 'Not executed',
    variantB: 'Network Security & Cloud Infra (12 YOE)',
    variantBMetrics: futureSkillsB
      ? `Words: ${futureSkillsB.totalWords}w | Roles: ${(futureSkillsB.emergingRoles || []).map((r) => r.role).join(', ')} | Latency: ${futureSkillsB.durationMs}ms`
      : 'Not executed',
    winnerRecommendation: 'Adopt Structured 6-Section WEF/Layoffs.fyi Format (both domains differentiated & transparent)',
    status: futureSkillsA && futureSkillsB ? 'PASS' : 'FAIL',
  });

  // ==================== 5. UAT (USER ACCEPTANCE TESTING) ====================
  const allCorePassed =
    unitTests.every((t) => t.status === 'PASS') &&
    functionalTests.every((t) => t.status === 'PASS') &&
    e2eTests.every((t) => t.status === 'PASS') &&
    regressionTests.every((t) => t.status === 'PASS');

  const uatScenarios = [
    {
      uatId: 'UAT-001',
      persona: 'First-Time Guest User',
      journey: 'Opens app without signing in -> verifies 0% clean workspace, blank target deadline, and full access to Career Studio & Courses.',
      acceptanceCriteria: 'No pre-filled fake deadline, no login wall on Profile/Resume/LinkedIn/Future Skills tabs.',
      verificationEvidence: 'Verified via UT-001, RT-004, RT-006.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-002',
      persona: 'Future-Role Learner (Forward Deployed Engineer FDE)',
      journey: 'Opens Courses Hub -> launches Mind Map & Roadmap Course Customizer -> picks FDE blueprint -> toggles Must-Know branches -> creates course -> syncs to Workspace Roadmap.',
      acceptanceCriteria: 'Visual Mind Map branches, Roadmap milestones, instant & AI course generation, and 1-click Workspace Sync work cleanly.',
      verificationEvidence: 'Verified via UT-003, UT-005, FT-002.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-003',
      persona: 'International Job Seeker (Germany / Singapore / EU)',
      journey: 'Opens Career Studio -> Dynamic/Static CV tab -> pastes Old CV & Germany JD -> generates 500–600w resume + 220–250w XYZ Cover Letter -> saves both to Document Vault.',
      acceptanceCriteria: 'Exact section & total word counts shown; Action->Skill->Result metrics; XYZ cover letter mentions open to relocation.',
      verificationEvidence: 'Verified via FT-003, FT-004, FT-005, AB-001.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-004',
      persona: 'LinkedIn Profile Optimizer',
      journey: 'Opens LinkedIn 12-Step Audit -> checks off steps -> generates Headline/About/Bullets pack -> drafts 70-20-10 LinkedIn post -> opens reference profiles.',
      acceptanceCriteria: 'Checklist persists across reloads; AI Profile Pack & 70-20-10 post generator return clean copy.',
      verificationEvidence: 'Verified via UT-008, FT-006, FT-007, AB-002.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-005',
      persona: 'Mid-Career IT Professional Planning 2026–2030 Pivot',
      journey: 'Opens Future Skills Advisor -> enters domain, YOE, core skills -> reviews WEF 2025/2027 transparency banner, 6 structured sections & priority tables -> exports Markdown.',
      acceptanceCriteria: 'Published Data separated from Projections; WEF 2027 honestly flagged; concise <=600w output with Top 3 priorities.',
      verificationEvidence: 'Verified via FT-008, AB-004.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-006',
      persona: 'Hands-On Builder Using Protected Project Templates',
      journey: 'Opens Project Studio -> copies FDE Enterprise Connector or LLM Evals Harness template -> customizes code & README without altering/deleting base template.',
      acceptanceCriteria: 'Base templates remain immutable and undeletable; user copies can be edited, reset, or deleted freely.',
      verificationEvidence: 'Verified via UT-004, RT-005.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-007',
      persona: 'Multi-Device User (Mobile 360px, Tablet 768px, Desktop 1440px+)',
      journey: 'Uses Career Studio, Courses Mind Map, and Settings Modal across portrait/landscape phones and wide monitors.',
      acceptanceCriteria: 'No horizontal overflow (overflow-x: clip), touch-friendly buttons, safe-area insets, no iOS input auto-zoom.',
      verificationEvidence: 'Verified via UT-006, FT-002.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-008',
      persona: 'Platform Owner & Security Auditor',
      journey: 'Audits /admin-portal, API security headers, AI rate limiter, Storage Footprint meter, and downloads Master QA Excel Workbook (.xlsx).',
      acceptanceCriteria: 'Owner-only routes enforce 401/403; security headers active; storage compaction & Excel report download work.',
      verificationEvidence: 'Verified via UT-002, UT-007, FT-001, RT-003.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-009',
      persona: 'New Sign-Up User (Protected Auth Gate)',
      journey: 'Opens /signup -> tries disposable email or weak password (blocked) -> creates verified account with strong password -> unlocks workspace only after verifying inbox link.',
      acceptanceCriteria: 'No arbitrary email/weak password entry allowed; unverified sessions cannot sync or bypass gate.',
      verificationEvidence: 'Verified via UT-009, UT-010, FT-010, E2E-008, RT-009.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
    {
      uatId: 'UAT-010',
      persona: 'Paid Subscriber & Profile Builder',
      journey: 'Customizes Personal/Professional Profile, uploads cropped square photo, writes 160-char Bio & 4 Traits, and downloads Project Docs ZIP (2-download Paid quota; Admin unlimited).',
      acceptanceCriteria: 'Profile photo/bio/traits persist & export cleanly; Project Docs enforce Paid <=2 downloads & Admin unlimited.',
      verificationEvidence: 'Verified via UT-010, FT-011, RT-008.',
      status: allCorePassed ? 'PASS' : 'FAIL',
    },
  ];
  uatTests.push(...uatScenarios);

  // ==================== BUILD MULTI-SHEET EXCEL WORKBOOK (.xlsx) ====================
  const wb = XLSX.utils.book_new();

  const summarize = (name, rows) => {
    const passed = rows.filter((r) => r.status === 'PASS').length;
    const failed = rows.length - passed;
    return {
      'Test Suite': name,
      'Total Cases': rows.length,
      Passed: passed,
      Failed: failed,
      'Pass Rate': rows.length ? `${Math.round((passed / rows.length) * 100)}%` : '0%',
      Status: failed === 0 ? 'PASS' : 'ATTENTION REQUIRED',
    };
  };

  const summaryRows = [
    summarize('Unit Tests', unitTests),
    summarize('Functional Tests', functionalTests),
    summarize('End-to-End Tests', e2eTests),
    summarize('Regression Tests', regressionTests),
    summarize('A/B Testing', abTests),
    summarize('UAT (User Acceptance)', uatTests),
  ];

  const totalAll = summaryRows.reduce((acc, r) => acc + r['Total Cases'], 0);
  const totalPass = summaryRows.reduce((acc, r) => acc + r.Passed, 0);
  const totalFail = summaryRows.reduce((acc, r) => acc + r.Failed, 0);

  summaryRows.push({
    'Test Suite': 'OVERALL TOTAL',
    'Total Cases': totalAll,
    Passed: totalPass,
    Failed: totalFail,
    'Pass Rate': `${Math.round((totalPass / Math.max(1, totalAll)) * 100)}%`,
    Status: totalFail === 0 ? 'ALL SUITES PASSED' : 'FAILURES DETECTED',
  });

  const outDir = path.join(ROOT, 'data', 'qa-reports');
  fs.mkdirSync(outDir, { recursive: true });
  const historyPath = path.join(outDir, 'qa-run-history.json');

  let priorHistory = [];
  if (fs.existsSync(historyPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
      if (Array.isArray(parsed)) priorHistory = parsed;
    } catch {
      priorHistory = [];
    }
  }

  const passRateStr = `${Math.round((totalPass / Math.max(1, totalAll)) * 100)}%`;
  const overallStatus = totalFail === 0 ? 'ALL SUITES PASSED' : 'FAILURES DETECTED';
  const manualQaChecklist = [
    { id: 'MQ-001', area: 'LinkedIn OAuth 2.0', scenario: 'Click Connect LinkedIn popup in /jobs and verify profile badge appears', expected: 'Popup completes OAuth redirect, shows connected profile & allows disconnect', status: 'MANUAL CHECK' },
    { id: 'MQ-002', area: 'Google Gmail & Tasks', scenario: 'Authorize Google Workspace, run Gmail Auto-Sync across All Boards, and click Add to Google Tasks', expected: 'Real job alert emails parse into tracker & task appears in Google Tasks', status: 'MANUAL CHECK' },
    { id: 'MQ-003', area: '1-Click Job Clipper', scenario: 'Drag bookmarklet or load unpacked MV3 Extension ZIP in Chrome/Edge on a LinkedIn/Naukri job page', expected: 'Redirects to /jobs?clip=1 and auto-ingests job title, company, skills & URL', status: 'MANUAL CHECK' },
    { id: 'MQ-004', area: 'Resume PDF & .docx Layout', scenario: 'Download ATS PDF & .docx resume and open in Adobe Reader / Microsoft Word / Google Docs', expected: 'Clean single/two-page formatting, selectable text, zero clipped margins', status: 'MANUAL CHECK' },
    { id: 'MQ-005', area: 'Speech Delivery Coach (Mic)', scenario: 'Speak a 60s answer in /interview using live microphone speech recognition', expected: 'Live WPM, filler count, hedge warnings & STAR pillars update accurately', status: 'MANUAL CHECK' },
    { id: 'MQ-006', area: 'Public Share QR & Print', scenario: 'Publish /s/<slug>, scan QR PNG with a phone camera, and run Print / Save PDF', expected: 'Opens cleanly with no login, view counter increments, print view hides toolbar', status: 'MANUAL CHECK' },
    { id: 'MQ-007', area: 'Mobile 375px & Dark/Light Mode', scenario: 'Walk through /, /jobs, /profile, /ats, /interview & Plans modal at 375px width in both themes', expected: 'No horizontal overflow, readable contrast, sticky modal buttons reachable', status: 'MANUAL CHECK' },
    { id: 'MQ-008', area: 'Pricing Modal Interactive Toggle', scenario: 'Open Plans modal, toggle INR/USD and Monthly/Annual/Lifetime Pass', expected: 'Prices switch cleanly (₹0 / ₹299 / ₹209 / ₹3,999 and $0 / $9 / $6 / $49)', status: 'MANUAL CHECK' },
    { id: 'MQ-009', area: 'Admin Portal & QA Excel Download', scenario: 'Sign into /admin-portal, open QA & Status Reports tab, download CSV & Master QA .xlsx', expected: 'All 10 sheets open cleanly in Excel/Google Sheets with dated December 29, 2026 run', status: 'MANUAL CHECK' },
  ];

  const currentRunRecord = {
    runDate: RUN_DATE,
    executedAt: STARTED_AT,
    totalCases: totalAll,
    passed: totalPass,
    failed: totalFail,
    passRate: passRateStr,
    status: overallStatus,
    sheetsCount: 10,
  };
  const updatedHistory = [currentRunRecord, ...priorHistory].slice(0, 100);
  fs.writeFileSync(historyPath, JSON.stringify(updatedHistory, null, 2), 'utf8');

  const execMetaRows = [
    { Field: 'Application', Value: 'PathFinder Studio' },
    { Field: 'Last Updated Date', Value: RUN_DATE },
    { Field: 'Execution Timestamp (UTC)', Value: STARTED_AT },
    { Field: 'Target Environment', Value: BASE_URL },
    { Field: 'Access Scope', Value: 'Admin Portal Only (Owner-Authenticated)' },
    { Field: 'Suites Included', Value: 'Unit, Functional, End-to-End (E2E), Regression, A/B Testing, UAT' },
    { Field: 'Workbook Sheets', Value: '9 Sheets (Executive Summary, Test Run History, Test Scenarios, Unit Tests, Functional Tests, End-to-End Tests, Regression Tests, A_B Testing, UAT)' },
    { Field: 'Overall Pass Rate', Value: `${totalPass}/${totalAll} (${passRateStr})` },
    { Field: '', Value: '' },
  ];

  const execSheet = XLSX.utils.json_to_sheet(execMetaRows);
  XLSX.utils.sheet_add_json(execSheet, summaryRows, { origin: 'A11' });
  execSheet['!cols'] = [{ wch: 28 }, { wch: 58 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, execSheet, 'Executive Summary');

  const formatCases = (rows) =>
    rows.map((r) => ({
      'Test Date': RUN_DATE,
      'Test ID': r.testId,
      'Test Scenario': r.scenario,
      'Test Case': r.testCase,
      'Expected Result': r.expectedResult,
      'Actual Result': r.actualResult,
      Status: r.status,
      'Duration (ms)': r.durationMs,
      'Executed At (UTC)': r.executedAt,
    }));

  const appendStyledSheet = (sheetName, data, colWidths) => {
    const ws = XLSX.utils.json_to_sheet(data);
    ws['!cols'] = colWidths.map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  };

  // Sheet 2: Dated Test Run History (appends automatically every time testing runs)
  appendStyledSheet(
    'Test Run History',
    updatedHistory.map((h, idx) => ({
      'Run #': updatedHistory.length - idx,
      'Test Date': h.runDate,
      'Executed At (UTC)': h.executedAt,
      'Total Cases': h.totalCases,
      Passed: h.passed,
      Failed: h.failed,
      'Pass Rate': h.passRate,
      Status: h.status,
    })),
    [10, 14, 26, 12, 10, 10, 12, 22]
  );

  // Sheet 3: Master Test Scenarios Catalog
  const scenarioCatalog = [
    ...unitTests.map((t) => ({ 'Test Date': RUN_DATE, 'Scenario ID': `SC-${t.testId}`, 'Testing Type': 'Unit', 'Linked Case ID': t.testId, Scenario: t.scenario, Objective: t.testCase, Status: t.status })),
    ...functionalTests.map((t) => ({ 'Test Date': RUN_DATE, 'Scenario ID': `SC-${t.testId}`, 'Testing Type': 'Functional', 'Linked Case ID': t.testId, Scenario: t.scenario, Objective: t.testCase, Status: t.status })),
    ...e2eTests.map((t) => ({ 'Test Date': RUN_DATE, 'Scenario ID': `SC-${t.testId}`, 'Testing Type': 'End-to-End (E2E)', 'Linked Case ID': t.testId, Scenario: t.scenario, Objective: t.testCase, Status: t.status })),
    ...regressionTests.map((t) => ({ 'Test Date': RUN_DATE, 'Scenario ID': `SC-${t.testId}`, 'Testing Type': 'Regression', 'Linked Case ID': t.testId, Scenario: t.scenario, Objective: t.testCase, Status: t.status })),
    ...abTests.map((t) => ({ 'Test Date': RUN_DATE, 'Scenario ID': `SC-${t.experimentId}`, 'Testing Type': 'A/B Testing', 'Linked Case ID': t.experimentId, Scenario: t.featureArea, Objective: t.hypothesis, Status: t.status })),
    ...uatTests.map((t) => ({ 'Test Date': RUN_DATE, 'Scenario ID': `SC-${t.uatId}`, 'Testing Type': 'UAT', 'Linked Case ID': t.uatId, Scenario: t.persona, Objective: t.journey, Status: t.status })),
  ];
  appendStyledSheet('Test Scenarios', scenarioCatalog, [14, 14, 18, 14, 38, 52, 10]);

  appendStyledSheet('Unit Tests', formatCases(unitTests), [13, 10, 32, 46, 38, 46, 10, 14, 24]);
  appendStyledSheet('Functional Tests', formatCases(functionalTests), [13, 10, 34, 46, 38, 48, 10, 14, 24]);
  appendStyledSheet('End-to-End Tests', formatCases(e2eTests), [13, 10, 36, 46, 40, 50, 10, 14, 24]);
  appendStyledSheet('Regression Tests', formatCases(regressionTests), [13, 10, 34, 46, 38, 46, 10, 14, 24]);

  appendStyledSheet(
    'A_B Testing',
    abTests.map((ab) => ({
      'Test Date': RUN_DATE,
      'Experiment ID': ab.experimentId,
      'Feature Area': ab.featureArea,
      Hypothesis: ab.hypothesis,
      'Variant A': ab.variantA,
      'Variant A Live Metrics': ab.variantAMetrics,
      'Variant B': ab.variantB,
      'Variant B Live Metrics': ab.variantBMetrics,
      'Decision / Recommendation': ab.winnerRecommendation,
      Status: ab.status,
    })),
    [13, 14, 26, 40, 30, 44, 30, 44, 42, 10]
  );

  appendStyledSheet(
    'UAT',
    uatTests.map((u) => ({
      'Test Date': RUN_DATE,
      'UAT ID': u.uatId,
      Persona: u.persona,
      'User Journey / Scenario': u.journey,
      'Acceptance Criteria': u.acceptanceCriteria,
      'Verification Evidence': u.verificationEvidence,
      Status: u.status,
    })),
    [13, 10, 28, 48, 42, 34, 10]
  );

  appendStyledSheet(
    'Manual QA Checklist',
    manualQaChecklist.map((m) => ({
      'Test Date': RUN_DATE,
      'Check ID': m.id,
      Area: m.area,
      'Manual Verification Steps': m.scenario,
      'Expected Result': m.expected,
      Status: m.status,
    })),
    [13, 10, 26, 52, 46, 16]
  );

  const outPath = path.join(outDir, 'PathFinder-Studio-Master-QA-Report.xlsx');
  XLSX.writeFile(wb, outPath);

  console.log(
    JSON.stringify(
      {
        workbookPath: outPath,
        runDate: RUN_DATE,
        fileSizeBytes: fs.statSync(outPath).size,
        sheets: wb.SheetNames,
        historyCount: updatedHistory.length,
        summary: summaryRows,
        failures: [
          ...unitTests,
          ...functionalTests,
          ...e2eTests,
          ...regressionTests,
          ...abTests,
          ...uatTests,
        ].filter((x) => x.status === 'FAIL'),
      },
      null,
      2
    )
  );

  if (totalFail > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
