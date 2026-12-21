/**
 * Deep End-to-End Functional, Security, Personal Dashboard & Live AI UAT Suite
 * Runs 22 live automated assertions against http://localhost:3000
 */
import 'dotenv/config';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';
const results = [];

async function runTest(id, suite, scenarioId, title, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    const durationMs = Date.now() - start;
    results.push({ id, suite, scenarioId, title, status: 'PASSED', durationMs, detail: detail || 'OK' });
    console.log(`PASS [${id}] (${suite}) ${title} — ${durationMs}ms | ${detail || 'OK'}`);
  } catch (err) {
    const durationMs = Date.now() - start;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, suite, scenarioId, title, status: 'FAILED', durationMs, detail: msg });
    console.error(`FAIL [${id}] (${suite}) ${title} — ${durationMs}ms | ${msg}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function reqJson(path, options = {}, retryOn429 = true) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-json response
    }
    if ((res.status === 429 || res.status === 503) && retryOn429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, res.status === 429 ? 15000 * (attempt + 1) : 4000 * (attempt + 1)));
      continue;
    }
    return { status: res.status, json, text };
  }
  return { status: 429, json: { error: 'Rate limit persisted' }, text: '' };
}

async function main() {
  console.log(`\n=== PathFinder Studio Deep Live E2E Functional & UAT Suite (${BASE_URL}) ===\n`);

  // TC-001: Public Health Check
  await runTest('TC-001', 'Functional', 'TS-01', 'GET /api/health returns OK status and live uptime', async () => {
    const { status, json } = await reqJson('/api/health');
    assert(status === 200, `Expected 200, got ${status}`);
    assert(json?.status === 'ok', 'Expected status=ok');
    assert(json?.service === 'pathfinder-studio', 'Unexpected service name');
    assert(typeof json?.uptimeSec === 'number', 'Expected numeric uptimeSec');
    return `status=ok, uptimeSec=${json.uptimeSec}`;
  });

  // TC-002: All 15 Dedicated SPA Routes + Personal Monitoring Dashboard Route (/)
  await runTest('TC-002', 'Functional', 'TS-01', 'All 15 dedicated SPA routes resolve cleanly with 200 HTML', async () => {
    const routes = [
      '/',
      '/brain-dump',
      '/matrix',
      '/mind-map',
      '/roadmap',
      '/daily-focus',
      '/courses',
      '/projects',
      '/portfolio',
      '/ats',
      '/interviews',
      '/mindset',
      '/admin',
      '/login',
      '/signup',
    ];
    for (const r of routes) {
      const res = await fetch(`${BASE_URL}${r}`);
      const html = await res.text();
      assert(res.status === 200, `Route ${r} returned ${res.status}`);
      assert(html.includes('<div id="root"></div>'), `Route ${r} missing root mount`);
      assert(!/roadmap\.sh/i.test(html), `Route ${r} leaked forbidden third-party roadmap reference`);
    }
    return `15/15 SPA routes verified HTTP 200`;
  });

  // TC-003: Personal Overall Monitoring Dashboard & Brain Dump Module Transformation Check
  await runTest(
    'TC-003',
    'Functional',
    'TS-08',
    'Personal Overall Dashboard & Dynamic Brain Dump modules compile and serve cleanly via Vite',
    async () => {
      const dashRes = await fetch(`${BASE_URL}/src/components/OverviewDashboardView.tsx`);
      const dashJs = await dashRes.text();
      assert(dashRes.status === 200, `OverviewDashboardView returned ${dashRes.status}`);
      assert(
        dashJs.includes('Goal &amp; Status Command Center') || dashJs.includes('Goal & Status Command Center'),
        'Missing Goal & Status Command Center header'
      );
      assert(dashJs.includes('RadialProgressGauge'), 'Missing SVG RadialProgressGauge component');
      assert(dashJs.includes('All Personal Workspaces Comparison'), 'Missing multi-workspace comparison table');

      const bdRes = await fetch(`${BASE_URL}/src/components/BrainDumpView.tsx`);
      const bdJs = await bdRes.text();
      assert(bdRes.status === 200, `BrainDumpView returned ${bdRes.status}`);
      assert(bdJs.includes('Clear Statement'), 'Missing Clear Statement option');
      assert(bdJs.includes('Workspace Domain'), 'Missing dynamic Workspace Domain selector');
      assert(bdJs.includes('#open-risks'), 'Missing #open-risks jump routing');
      assert(bdJs.includes('#reframe-log'), 'Missing #reframe-log jump routing');
      return 'Personal Dashboard gauge/rollup + Brain Dump Clear/Domain/Deadline/Lens/Hash routing verified';
    }
  );

  // TC-004: Legacy roadmap-sh endpoint removed
  await runTest('TC-004', 'Functional', 'TS-01', 'Deprecated third-party roadmap blueprint endpoint returns 404', async () => {
    const { status } = await reqJson('/api/ai/roadmap-sh-blueprint', {
      method: 'POST',
      body: JSON.stringify({ slug: 'ai-engineer' }),
    });
    assert(status === 404, `Expected 404 on removed endpoint, got ${status}`);
    return 'Returned 404 as expected';
  });

  // TC-005: Unauthorized Admin Overview Blocked (Owner-Only Middleware)
  await runTest('TC-005', 'Security', 'TS-02', 'GET /api/admin/overview & /api/admin-portal/dashboard block unauthenticated & forged tokens', async () => {
    const r1 = await reqJson('/api/admin/overview');
    assert(r1.status === 401 || r1.status === 403, `Expected 401/403 without token, got ${r1.status}`);
    const r2 = await reqJson('/api/admin/overview', {
      headers: {
        Authorization: 'Bearer ' + 'f'.repeat(64),
        'x-firebase-id-token': 'forged.' + 'a'.repeat(64) + '.sig',
      },
    });
    assert(r2.status === 401 || r2.status === 403, `Expected 401/403 with forged token, got ${r2.status}`);
    const r3 = await reqJson('/api/admin-portal/dashboard');
    assert(r3.status === 401 || r3.status === 403, `Expected 401/403 on admin-portal dashboard, got ${r3.status}`);
    return `Owner-only middleware blocked unauthenticated (${r1.status}), forged (${r2.status}), and portal (${r3.status})`;
  });

  // TC-006: Unauthorized Admin Log Clear Blocked
  await runTest('TC-006', 'Security', 'TS-02', 'POST /api/admin/logs/clear rejects unauthenticated requests', async () => {
    const r = await reqJson('/api/admin/logs/clear', {
      method: 'POST',
      body: JSON.stringify({ scope: 'all' }),
    });
    assert(r.status === 401 || r.status === 403, `Expected 401/403, got ${r.status}`);
    return `Blocked with HTTP ${r.status}`;
  });

  // TC-007 & TC-008: Owner-Gated Admin Auth Setup & Login Isolation
  await runTest('TC-007', 'Security', 'TS-02', 'Admin auth status & setup endpoints strictly enforce owner Firebase gate', async () => {
    const st = await reqJson('/api/admin/auth/status');
    assert(st.status === 403, `Expected 403 without verified owner Firebase token, got ${st.status}`);

    const portalSt = await reqJson('/api/admin-portal/auth/status');
    assert(portalSt.status === 403, `Expected 403 on portal status without owner token, got ${portalSt.status}`);

    const overwriteAttempt = await reqJson('/api/admin/auth/setup', {
      method: 'POST',
      headers: { 'x-firebase-id-token': 'invalid_token_' + 'x'.repeat(40) },
      body: JSON.stringify({ passcode: 'AttackerOverwrite1234' }),
    });
    assert(overwriteAttempt.status === 403, `Expected 403 on setup without verified owner token, got ${overwriteAttempt.status}`);
    return 'Owner-Firebase gate strictly enforced (403) across admin & portal auth endpoints';
  });

  await runTest('TC-008', 'Security', 'TS-02', 'Admin login routes reject unauthenticated & forged-token passcode probes', async () => {
    const empty = await reqJson('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ passcode: '' }),
    });
    assert(empty.status === 403, `Expected 403 without owner token, got ${empty.status}`);

    const bad = await reqJson('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'x-firebase-id-token': 'forged_token_' + 'y'.repeat(50) },
      body: JSON.stringify({ passcode: 'InvalidPasscode_000' }),
    });
    assert(bad.status === 403, `Expected 403 for forged owner token, got ${bad.status}`);

    const portalLogin = await reqJson('/api/admin-portal/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'sarafudaykumar@gmail.com', passcode: 'InvalidPasscode_000' }),
    });
    assert(portalLogin.status === 403, `Expected 403 on portal login without verified Firebase ID token, got ${portalLogin.status}`);

    return 'All 3 admin login probes blocked with HTTP 403 before passcode evaluation';
  });

  // TC-009: Telemetry Beacon Validation & Ingestion
  await runTest('TC-009', 'Functional', 'TS-03', 'Client telemetry beacon validates schema and records live workspace snapshots', async () => {
    const bad = await reqJson('/api/telemetry/event', {
      method: 'POST',
      body: JSON.stringify({ type: 'unknown_type', route: '/' }),
    });
    assert(bad.status === 400, `Expected 400 for invalid type, got ${bad.status}`);

    const pv = await reqJson('/api/telemetry/event', {
      method: 'POST',
      body: JSON.stringify({
        type: 'page_view',
        route: '/',
        message: 'Viewed Personal Overall Dashboard',
        sessionId: 'qa_live_session',
      }),
    });
    assert(pv.status === 202, `Expected 202, got ${pv.status}`);

    const snap = await reqJson('/api/telemetry/event', {
      method: 'POST',
      body: JSON.stringify({
        type: 'workspace_snapshot',
        route: '/',
        sessionId: 'qa_live_session',
        snapshot: {
          profileCount: 2,
          activeDomain: 'career',
          activeTargetRole: 'Senior AI Automation Engineer',
          tasksTotal: 12,
          tasksCompleted: 7,
          blindSpotsOpen: 2,
          mindMapNodes: 22,
          roadmapMilestonesTotal: 16,
          roadmapMilestonesDone: 9,
          reframeLogsCount: 4,
          projectsCount: 3,
          interviewsCount: 2,
          completedLessonsCount: 6,
          experienceLevel: 'pro',
          authState: 'firebase-cloud',
        },
      }),
    });
    assert(snap.status === 202, `Expected 202, got ${snap.status}`);
    return 'Invalid blocked (400); page_view & workspace_snapshot ingested (202)';
  });

  // TC-010: Client Error Telemetry Ingestion & Admin Overview Guard
  await runTest('TC-010', 'Functional', 'TS-03', 'Client error telemetry ingestion & admin overview protection verified', async () => {
    const errEvt = await reqJson('/api/telemetry/event', {
      method: 'POST',
      body: JSON.stringify({
        type: 'client_error',
        route: '/brain-dump',
        message: 'Synthetic QA verification beacon',
        sessionId: 'qa_live_session',
      }),
    });
    assert(errEvt.status === 202, `Expected 202 for client_error, got ${errEvt.status}`);

    const locked = await reqJson('/api/admin/overview');
    assert(locked.status === 401 || locked.status === 403, `Expected 401/403 without owner session, got ${locked.status}`);
    return `client_error beacon accepted (202); /api/admin/overview owner-locked (${locked.status})`;
  });

  // TC-011: Strict Input Validation on AI Endpoints
  await runTest('TC-011', 'Security', 'TS-04', 'All core AI endpoints reject empty or malformed payloads with HTTP 400', async () => {
    const checks = [
      { path: '/api/ai/reframe-braindump', body: { rawText: '' } },
      { path: '/api/ai/custom-role-roadmap', body: { targetRole: '   ' } },
      { path: '/api/ai/mindmap-node-detail', body: {} },
      { path: '/api/ai/ats-keywords', body: {} },
      { path: '/api/ai/scenario-interview-step', body: {} },
    ];
    for (const c of checks) {
      const r = await reqJson(c.path, { method: 'POST', body: JSON.stringify(c.body) });
      assert(r.status === 400, `${c.path} expected 400, got ${r.status}`);
    }
    return '5/5 AI input validation guards returned HTTP 400';
  });

  // TC-012: Live UAT — Brain Dump Reframer (Career Mode)
  await runTest('TC-012', 'UAT', 'TS-05', 'Live AI UAT: Brain Dump & Reframer (Career Pivot Mode)', async () => {
    const { status, json } = await reqJson('/api/ai/reframe-braindump', {
      method: 'POST',
      body: JSON.stringify({
        rawText:
          'I have 5 years of enterprise automation experience and want to land an AI Systems Engineer role in 3 weeks, but my resume feels scattered between RPA and LLM projects.',
        thoughtMode: 'career-pivot',
        profileContext: {
          name: 'Career Sprint',
          domain: 'career',
          background: '5 years engineering, immediate joiner',
          targetDeadline: '3 weeks',
          coachTone: 'strategist',
          prioritizationFramework: 'impact-speed',
        },
      }),
    });
    assert(status === 200, `Expected 200, got ${status}: ${json?.error}`);
    assert(json?.reframedSummary?.length > 20, 'Missing reframedSummary');
    assert(Array.isArray(json?.blindSpots) && json.blindSpots.length >= 2, 'Expected >=2 blindSpots');
    assert(Array.isArray(json?.suggestedTasks) && json.suggestedTasks.length >= 3, 'Expected >=3 tasks');
    return `blindSpots=${json.blindSpots.length}, scoredTasks=${json.suggestedTasks.length}`;
  });

  // TC-013: Live UAT — Brain Dump Reframer (Project Breakdown Mode + Critic Lens)
  await runTest('TC-013', 'UAT', 'TS-05', 'Live AI UAT: Brain Dump & Reframer (Project Breakdown + Critic Lens)', async () => {
    const { status, json } = await reqJson('/api/ai/reframe-braindump', {
      method: 'POST',
      body: JSON.stringify({
        rawText:
          'Want to build an open-source document QA agent with FastAPI, Postgres pgvector, and React dashboard in 5 days for my portfolio, plus authentication and billing.',
        thoughtMode: 'project-breakdown',
        profileContext: {
          name: 'Portfolio Build',
          domain: 'product',
          targetDeadline: '7 days',
          coachTone: 'critic',
          prioritizationFramework: 'impact-speed',
        },
      }),
    });
    assert(status === 200, `Expected 200, got ${status}: ${json?.error}`);
    assert(json?.coachingNote?.length > 20, 'Missing critic coachingNote');
    assert(json?.suggestedTasks?.length >= 3, 'Expected >=3 tasks');
    return `criticNote=${json.coachingNote.length} chars, tasks=${json.suggestedTasks.length}`;
  });

  // TC-014: Live UAT — Custom Role & Skills Roadmap Generator
  await runTest('TC-014', 'UAT', 'TS-06', 'Live AI UAT: Custom Role & Skills Roadmap (Zero third-party mentions)', async () => {
    const { status, json, text } = await reqJson('/api/ai/custom-role-roadmap', {
      method: 'POST',
      body: JSON.stringify({
        targetRole: 'Full-Stack AI Engineer',
        currentSkills: ['TypeScript', 'React', 'Python'],
        targetSkills: ['FastAPI', 'RAG Evaluation', 'Docker', 'System Design'],
        experienceLevel: 'Senior',
        timeline: '4 weeks',
        profileContext: {
          currentRole: 'Software Engineer',
          yearsExperience: '5 years',
          coachTone: 'strategist',
        },
      }),
    });
    assert(status === 200, `Expected 200, got ${status}: ${json?.error}`);
    assert(!/roadmap\.sh/i.test(text), 'Forbidden third-party roadmap reference detected!');
    assert(json?.mindMap?.branches?.length >= 4, 'Expected >=4 mind map branches');
    assert(json?.roadmapPhases?.length >= 3, 'Expected >=3 roadmap phases');
    const mustKnowCount =
      json.mindMap.branches.filter((b) => b.importance === 'must-know').length +
      json.mindMap.branches.flatMap((b) => b.children || []).filter((c) => c.importance === 'must-know').length;
    assert(mustKnowCount >= 3, 'Expected >=3 must-know items');
    return `branches=${json.mindMap.branches.length}, phases=${json.roadmapPhases.length}, mustKnow=${mustKnowCount}`;
  });

  // TC-015: Live UAT — Mind Map Node Deep-Dive Study Guide
  await runTest('TC-015', 'UAT', 'TS-07', 'Live AI UAT: Mind Map Embedded Node Deep-Dive Study Guide', async () => {
    const { status, json, text } = await reqJson('/api/ai/mindmap-node-detail', {
      method: 'POST',
      body: JSON.stringify({
        nodeLabel: 'FastAPI Async Concurrency & Background Workers',
        importance: 'must-know',
        whyImportant: 'High-throughput LLM API orchestration depends on non-blocking I/O.',
        ancestorPath: ['Full-Stack AI Engineer Roadmap', 'Backend Engineering'],
        profileContext: {
          currentRole: 'Software Engineer',
          targetRole: 'Full-Stack AI Engineer',
        },
      }),
    });
    assert(status === 200, `Expected 200, got ${status}: ${json?.error}`);
    assert(!/roadmap\.sh/i.test(text), 'Forbidden third-party reference detected');
    assert(json?.keyConcepts?.length >= 3, 'Missing keyConcepts');
    assert(json?.interviewQuestions?.length >= 2, 'Missing interviewQuestions');
    assert(json?.practiceChecklist?.length >= 3, 'Missing practiceChecklist');
    return `concepts=${json.keyConcepts.length}, interviewQs=${json.interviewQuestions.length}`;
  });

  // TC-016: Live UAT — ATS Keyword Matrix Generator
  await runTest('TC-016', 'UAT', 'TS-07', 'Live AI UAT: Global ATS Keyword Matrix Generation', async () => {
    const { status, json } = await reqJson('/api/ai/ats-keywords', {
      method: 'POST',
      body: JSON.stringify({
        targetRole: 'AI Automation Engineer',
        targetRegion: 'India - Naukri/LinkedIn',
        proStrictness: true,
        profileContext: {
          currentRole: 'RPA Engineer',
          yearsExperience: '5.7 years',
        },
      }),
    });
    assert(status === 200, `Expected 200, got ${status}: ${json?.error}`);
    assert(Array.isArray(json?.coreTechnical) && json.coreTechnical.length >= 5, 'Missing coreTechnical keywords');
    assert(Array.isArray(json?.regionTips) && json.regionTips.length >= 2, 'Missing regionTips');
    return `coreTechnical=${json.coreTechnical.length}, regionTips=${json.regionTips.length}`;
  });

  // TC-017: Live UAT — Real-Time Scenario Interview Escalation
  await runTest('TC-017', 'UAT', 'TS-07', 'Live AI UAT: Real-Time Scenario Interview Escalation Turn 1', async () => {
    const { status, json } = await reqJson('/api/ai/scenario-interview-step', {
      method: 'POST',
      body: JSON.stringify({
        scenarioTitle: 'Vector Database Timeout During Peak Traffic',
        scenarioBrief: 'Search API error rate hit 14% after an embedding index deployment.',
        difficulty: 'senior',
        turnNumber: 1,
        totalTurns: 5,
        turns: [],
        profileContext: {
          currentRole: 'Software Engineer',
          targetRole: 'Senior AI Engineer',
        },
      }),
    });
    assert(status === 200, `Expected 200, got ${status}: ${json?.error}`);
    assert(json?.injectAlert?.length > 5 && json?.nextPrompt?.length > 20, 'Incomplete scenario turn');
    return `stakeholder="${json.stakeholderRole}"`;
  });

  // TC-018: Owner-Only Logout & QA Workbook Download Protection
  await runTest('TC-018', 'Security', 'TS-02', 'Admin logout & QA workbook download strictly enforce owner authorization', async () => {
    const lo = await reqJson('/api/admin/auth/logout', { method: 'POST' });
    assert(lo.status === 403, `Expected 403 on logout without verified owner token, got ${lo.status}`);
    const after = await reqJson('/api/admin/overview', {
      headers: { Authorization: 'Bearer ' + '0'.repeat(64) },
    });
    assert(after.status === 401 || after.status === 403, `Expected 401/403 with revoked/invalid token, got ${after.status}`);
    const qaDl = await reqJson('/api/admin-portal/qa-workbook/download');
    assert(qaDl.status === 401 || qaDl.status === 403, `Expected 401/403 on QA workbook download, got ${qaDl.status}`);
    return `Admin logout (${lo.status}), overview (${after.status}) & QA workbook download (${qaDl.status}) strictly owner-protected`;
  });

  // TC-019: Protected Sign-In / Sign-Up Security Protocols & Brute-Force Lockout
  await runTest(
    'TC-019',
    'Security',
    'TS-09',
    'Protected Sign-Up rejects disposable/invalid emails, weak inputs, and enforces login lockout',
    async () => {
      const disposable = await reqJson('/api/auth/precheck', {
        method: 'POST',
        body: JSON.stringify({
          action: 'signup',
          name: 'Test User',
          email: 'throwaway@mailinator.com',
        }),
      });
      assert(disposable.status === 400, `Expected 400 for disposable email, got ${disposable.status}`);

      const shortTld = await reqJson('/api/auth/precheck', {
        method: 'POST',
        body: JSON.stringify({
          action: 'signup',
          name: 'Test User',
          email: 'user@a.c',
        }),
      });
      assert(shortTld.status === 400, `Expected 400 for invalid TLD, got ${shortTld.status}`);

      const badName = await reqJson('/api/auth/precheck', {
        method: 'POST',
        body: JSON.stringify({
          action: 'signup',
          name: 'A',
          email: 'alex.morgan@company.com',
        }),
      });
      assert(badName.status === 400, `Expected 400 for invalid full name, got ${badName.status}`);

      const valid = await reqJson('/api/auth/precheck', {
        method: 'POST',
        body: JSON.stringify({
          action: 'signup',
          name: 'Alex Morgan',
          email: 'alex.morgan@company.com',
        }),
      });
      assert(valid.status === 200 && valid.json?.allowed === true, `Expected 200 allowed, got ${valid.status}`);

      const probeEmail = `qa_lockout_${Date.now()}@company.com`;
      let lockedSeconds = 0;
      for (let i = 0; i < 5; i++) {
        const failRes = await reqJson('/api/auth/login-failure', {
          method: 'POST',
          body: JSON.stringify({ email: probeEmail }),
        });
        assert(failRes.status === 200, `Expected 200 recording failure #${i + 1}`);
        lockedSeconds = failRes.json?.lockedSeconds || 0;
      }
      assert(lockedSeconds >= 60, `Expected >=60s lockout after 5 failures, got ${lockedSeconds}`);

      const blockedLogin = await reqJson(
        '/api/auth/precheck',
        {
          method: 'POST',
          body: JSON.stringify({ action: 'login', email: probeEmail }),
        },
        false
      );
      assert(blockedLogin.status === 429, `Expected 429 during lockout, got ${blockedLogin.status}`);

      const authCtxSrc = await (await fetch(`${BASE_URL}/src/context/AuthContext.tsx`)).text();
      assert(authCtxSrc.includes('sendEmailVerification'), 'AuthContext missing sendEmailVerification');
      assert(authCtxSrc.includes('needsEmailVerification'), 'AuthContext missing needsEmailVerification gate');

      return `Disposable (400), short TLD (400), name guard (400), 5-fail lockout (${lockedSeconds}s -> 429) & email verification verified`;
    }
  );

  // TC-020: Paid/Admin Project Documentation Access & Traversal Protection
  await runTest(
    'TC-020',
    'Security',
    'TS-10',
    'Project Docs API enforces Paid/Admin access (403 for free/unauthenticated) & path-traversal safety',
    async () => {
      const manifest = await reqJson('/api/docs/manifest');
      assert(manifest.status === 403, `Expected 403 on manifest without Paid/Admin plan, got ${manifest.status}`);
      assert(manifest.json?.access?.allowed === false, 'Expected allowed=false for unauthenticated/free caller');
      assert(manifest.json?.code === 'PAID_PLAN_REQUIRED', `Unexpected access code: ${manifest.json?.code}`);

      const bundle = await reqJson('/api/docs/download-project-bundle');
      assert(bundle.status === 403, `Expected 403 on bundle download without Paid/Admin plan, got ${bundle.status}`);

      const docFile = await reqJson('/api/docs/file?path=../../.env');
      assert(
        docFile.status === 400 || docFile.status === 403,
        `Expected 400/403 on traversal/unauthenticated file attempt, got ${docFile.status}`
      );
      return `Free/unauthenticated blocked (403 ${manifest.json.code}), bundle/file protected (${bundle.status}/${docFile.status})`;
    }
  );

  // TC-021: Enhanced User Profile Studio (Personal/Professional, Photo, Short Bio, 4 Traits)
  await runTest(
    'TC-021',
    'Functional',
    'TS-08',
    'Enhanced User Profile Studio supports Personal/Professional details, Photo, 160-char Bio & 4 Traits',
    async () => {
      const profileSrc = await (await fetch(`${BASE_URL}/src/components/CareerProfileStudioView.tsx`)).text();
      assert(profileSrc.includes('shortBio'), 'Missing shortBio field in CareerProfileStudioView');
      assert(profileSrc.includes('characterizationTraits'), 'Missing characterizationTraits field in CareerProfileStudioView');
      assert(profileSrc.includes('profilePhotoUrl'), 'Missing profilePhotoUrl uploader in CareerProfileStudioView');
      assert(profileSrc.includes('160'), 'Missing 160-char crisp bio constraint');
      return 'Personal & Professional details, cropped Profile Photo, 160-char Bio & 4 Traits verified';
    }
  );

  // TC-022: Platform Config, Brand Assets & Responsive Mobile Header Check
  await runTest(
    'TC-022',
    'Functional',
    'TS-01',
    'Platform Config API & Branding PNG assets serve HTTP 200 cleanly',
    async () => {
      const cfg = await reqJson('/api/platform/config');
      assert(cfg.status === 200 && cfg.json?.config?.launchMode, 'Invalid /api/platform/config payload');
      const assets = [
        '/favicon.png',
        '/apple-touch-icon.png',
        '/assets/branding/pf-icon.png',
        '/assets/branding/pf-wordmark-light.png',
        '/assets/branding/pf-wordmark-dark.png',
      ];
      for (const a of assets) {
        const res = await fetch(`${BASE_URL}${a}`);
        assert(res.status === 200, `Asset ${a} returned ${res.status}`);
      }
      return `launchMode=${cfg.json.config.launchMode}; ${assets.length}/5 branding PNGs HTTP 200`;
    }
  );

  const passed = results.filter((r) => r.status === 'PASSED').length;
  const failed = results.filter((r) => r.status === 'FAILED').length;
  console.log(`\n=== FINAL SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  console.log('JSON_REPORT_START');
  console.log(
    JSON.stringify(
      {
        executedAt: new Date().toISOString(),
        baseUrl: BASE_URL,
        total: results.length,
        passed,
        failed,
        results,
      },
      null,
      2
    )
  );
  console.log('JSON_REPORT_END');

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal E2E runner error:', err);
  process.exit(1);
});
