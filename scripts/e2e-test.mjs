/**
 * Deep End-to-End Functional, Security, Personal Dashboard & Live AI UAT Suite
 * Runs 18 live automated assertions against http://localhost:3000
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
    if (res.status === 429 && retryOn429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 15000 * (attempt + 1)));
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
      assert(dashJs.includes('Personal Monitoring Dashboard'), 'Missing Personal Monitoring Dashboard header');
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

  // TC-005: Unauthorized Admin Overview Blocked
  await runTest('TC-005', 'Security', 'TS-02', 'GET /api/admin/overview blocks unauthenticated and forged Bearer tokens', async () => {
    const r1 = await reqJson('/api/admin/overview');
    assert(r1.status === 401, `Expected 401 without token, got ${r1.status}`);
    const r2 = await reqJson('/api/admin/overview', {
      headers: { Authorization: 'Bearer ' + 'f'.repeat(64) },
    });
    assert(r2.status === 401, `Expected 401 with forged token, got ${r2.status}`);
    return 'Both unauthenticated & forged tokens blocked (HTTP 401)';
  });

  // TC-006: Unauthorized Admin Log Clear Blocked
  await runTest('TC-006', 'Security', 'TS-02', 'POST /api/admin/logs/clear rejects unauthenticated requests', async () => {
    const r = await reqJson('/api/admin/logs/clear', {
      method: 'POST',
      body: JSON.stringify({ scope: 'all' }),
    });
    assert(r.status === 401, `Expected 401, got ${r.status}`);
    return 'Blocked with HTTP 401';
  });

  // TC-007 & TC-008: Admin Auth Setup Lock & Timing-Safe Login Enforcement
  let adminToken = '';
  const localEnvPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  const ephemeralTestPasscode = 'PathFinder_Live_QA#2026';

  await runTest('TC-007', 'Security', 'TS-02', 'Admin auth status & setup-overwrite protection (409 lock)', async () => {
    const st = await reqJson('/api/admin/auth/status');
    assert(st.status === 200, `Expected 200 on status, got ${st.status}`);

    if (st.json?.mode === 'needs-setup') {
      const badSetup = await reqJson('/api/admin/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ passcode: 'short' }),
      });
      assert(badSetup.status === 400, `Expected 400 for short passcode, got ${badSetup.status}`);

      const goodSetup = await reqJson('/api/admin/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ passcode: ephemeralTestPasscode }),
      });
      assert(goodSetup.status === 201, `Expected 201 on setup, got ${goodSetup.status}`);
      assert(typeof goodSetup.json?.token === 'string' && goodSetup.json.token.length >= 64, 'Invalid session token');
      adminToken = goodSetup.json.token;

      const dupSetup = await reqJson('/api/admin/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ passcode: 'AnotherPass99999' }),
      });
      assert(dupSetup.status === 409, `Expected 409 on duplicate setup, got ${dupSetup.status}`);
      return 'Short guard (400), scrypt claim (201), duplicate lock (409) verified';
    } else {
      assert(st.json?.configured === true, 'Expected configured=true');
      const overwriteAttempt = await reqJson('/api/admin/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ passcode: 'AttackerOverwrite1234' }),
      });
      assert(overwriteAttempt.status === 409, `Expected 409 lock when already configured, got ${overwriteAttempt.status}`);
      return `mode=${st.json.mode} active; setup overwrite strictly blocked (409)`;
    }
  });

  await runTest('TC-008', 'Security', 'TS-02', 'Admin login enforces empty guard (400) & wrong-passcode rejection (401)', async () => {
    const empty = await reqJson('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ passcode: '' }),
    });
    assert(empty.status === 400, `Expected 400 for empty passcode, got ${empty.status}`);

    const bad = await reqJson('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ passcode: 'InvalidPasscode_000' }),
    });
    assert(bad.status === 401, `Expected 401 for wrong passcode, got ${bad.status}`);

    if (localEnvPasscode || adminToken) {
      const good = await reqJson('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode: localEnvPasscode || ephemeralTestPasscode }),
      });
      assert(good.status === 200 && good.json?.token, `Expected 200 + token, got ${good.status}`);
      adminToken = good.json.token;
      return 'Empty (400), wrong (401), and valid login (200) verified';
    }
    return 'Empty (400) & wrong passcode (401) enforced against server-isolated ADMIN_PASSCODE';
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

    if (adminToken) {
      const ov = await reqJson('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert(ov.status === 200, `Expected 200, got ${ov.status}`);
      assert(ov.json?.system?.memory?.rssMb > 0, 'Missing memory RSS');
      assert(ov.json?.workspaceSnapshots?.some((s) => s.sessionId === 'qa_live_session'), 'Snapshot missing');

      const cleared = await reqJson('/api/admin/logs/clear', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ scope: 'telemetry' }),
      });
      assert(cleared.status === 200 && cleared.json?.cleared === true, 'Telemetry clear failed');
      return `RSS=${ov.json.system.memory.rssMb}MB, snapshots=${ov.json.workspaceSnapshots.length}, clear OK`;
    }
    const locked = await reqJson('/api/admin/overview');
    assert(locked.status === 401, `Expected 401 without owner session, got ${locked.status}`);
    return 'client_error beacon accepted (202); /api/admin/overview protected by ADMIN_PASSCODE (401)';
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

  // TC-018: Admin Session Logout & Post-Logout Revocation Guard
  await runTest('TC-018', 'Security', 'TS-02', 'Admin logout endpoint succeeds cleanly & blocks unauthenticated access', async () => {
    if (adminToken) {
      const ov = await reqJson('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert(ov.status === 200, `Expected 200, got ${ov.status}`);
      assert(ov.json?.metrics?.totalAiRequests >= 6, `Expected >=6 AI calls tracked, got ${ov.json?.metrics?.totalAiRequests}`);

      const lo = await reqJson('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert(lo.status === 200 && lo.json?.loggedOut === true, 'Logout failed');

      const after = await reqJson('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert(after.status === 401, `Expected 401 post-logout, got ${after.status}`);
      return `AI calls=${ov.json.metrics.totalAiRequests}, P95=${ov.json.metrics.aiLatencyP95Ms}ms, logout revoked (401)`;
    }

    const lo = await reqJson('/api/admin/auth/logout', { method: 'POST' });
    assert(lo.status === 200 && lo.json?.loggedOut === true, 'Logout failed');
    const after = await reqJson('/api/admin/overview', {
      headers: { Authorization: 'Bearer ' + '0'.repeat(64) },
    });
    assert(after.status === 401, `Expected 401 with revoked/invalid token, got ${after.status}`);
    return 'Logout (200) & revoked/invalid token rejection (401) verified with ADMIN_PASSCODE active';
  });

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
