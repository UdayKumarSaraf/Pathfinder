import {
  CustomRoadmapMeta,
  DomainPreset,
  MindMapNode,
  PortfolioSpec,
  RoadmapPhase,
  TopicImportance,
  WorkspacePreferences,
  WorkspaceProfile,
} from '../types';

export function normalizeImportance(val?: string): TopicImportance {
  if (val === 'must-know' || val === 'recommended' || val === 'optional') {
    return val;
  }
  const lower = String(val || '').toLowerCase();
  if (lower.includes('must') || lower.includes('critical') || lower.includes('core') || lower.includes('high')) {
    return 'must-know';
  }
  if (lower.includes('opt') || lower.includes('nice') || lower.includes('low')) {
    return 'optional';
  }
  return 'recommended';
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Computes a clean, non-overlapping hierarchical horizontal tree layout for the mind map.
 */
export function autoLayoutMindMap(nodes: MindMapNode[]): MindMapNode[] {
  if (nodes.length === 0) return [];

  const byId = new Map<string, MindMapNode>();
  const childrenMap = new Map<string, MindMapNode[]>();
  for (const n of nodes) {
    byId.set(n.id, { ...n });
    childrenMap.set(n.id, []);
  }

  let root: MindMapNode | undefined;
  for (const n of byId.values()) {
    if (!n.parentId || !byId.has(n.parentId)) {
      if (!root) root = n;
    } else {
      childrenMap.get(n.parentId)!.push(n);
    }
  }
  if (!root) root = nodes[0];

  const assignDepth = (node: MindMapNode, depth: number) => {
    node.depth = depth;
    for (const child of childrenMap.get(node.id) ?? []) {
      assignDepth(child, depth + 1);
    }
  };
  assignDepth(root, 0);

  const topBranches = childrenMap.get(root.id) ?? [];
  const rightBranches: MindMapNode[] = [];
  const leftBranches: MindMapNode[] = [];
  topBranches.forEach((b, i) => {
    if (i % 2 === 0) rightBranches.push(b);
    else leftBranches.push(b);
  });

  const X_GAP = 270;
  const Y_GAP = 104;

  const subtreeLeafCount = (node: MindMapNode): number => {
    const kids = childrenMap.get(node.id) ?? [];
    if (kids.length === 0) return 1;
    return kids.reduce((acc, k) => acc + subtreeLeafCount(k), 0);
  };

  const layoutSide = (branches: MindMapNode[], dir: 1 | -1) => {
    const totalLeaves = branches.reduce((acc, b) => acc + subtreeLeafCount(b), 0);
    let cursorY = -((totalLeaves - 1) * Y_GAP) / 2;

    const place = (node: MindMapNode, depth: number): number => {
      const kids = childrenMap.get(node.id) ?? [];
      node.x = dir * depth * X_GAP;
      if (kids.length === 0) {
        const y = cursorY;
        cursorY += Y_GAP;
        node.y = y;
        return y;
      }
      const ys = kids.map((k) => place(k, depth + 1));
      const midY = (ys[0] + ys[ys.length - 1]) / 2;
      node.y = midY;
      return midY;
    };

    for (const b of branches) {
      place(b, 1);
    }
  };

  root.x = 0;
  root.y = 0;
  layoutSide(rightBranches, 1);
  layoutSide(leftBranches, -1);

  return Array.from(byId.values());
}

export interface GeneratedWorkspacePayload {
  refinedProblemStatement: string;
  blindSpots: { title: string; detail: string; mitigation: string }[];
  tasks: {
    title: string;
    description: string;
    impact: number;
    speed: number;
    urgent: boolean;
    important: boolean;
    ruleTier: string;
    effort: string;
    phaseIndex: number;
    category: string;
  }[];
  mindMap: {
    rootLabel: string;
    rootNotes: string;
    branches: {
      label: string;
      notes: string;
      importance?: string;
      whyImportant?: string;
      children: {
        label: string;
        notes: string;
        importance?: string;
        whyImportant?: string;
      }[];
    }[];
  };
  roadmapPhases: {
    title: string;
    timeframe: string;
    objective: string;
    milestones: (
      | string
      | { title: string; estimatedTime?: string; importance?: string; whyImportant?: string }
    )[];
  }[];
  tracker: {
    title: string;
    columns: { key: string; label: string; type: string }[];
    rows: { cells: { key: string; value: string }[] }[];
  };
}

export function buildMindMapNodesFromTree(
  tree: {
    rootLabel: string;
    rootNotes: string;
    branches: {
      label: string;
      notes: string;
      importance?: string;
      whyImportant?: string;
      children: {
        label: string;
        notes: string;
        importance?: string;
        whyImportant?: string;
      }[];
    }[];
  },
  fallbackRootLabel: string,
  sourceUrl?: string
): MindMapNode[] {
  const rootId = uid('node');
  const rawNodes: MindMapNode[] = [
    {
      id: rootId,
      parentId: null,
      label: tree?.rootLabel || fallbackRootLabel,
      notes: tree?.rootNotes || '',
      x: 0,
      y: 0,
      depth: 0,
      importance: 'must-know',
      sourceUrl,
    },
  ];

  (tree?.branches || []).forEach((branch) => {
    const branchId = uid('node');
    rawNodes.push({
      id: branchId,
      parentId: rootId,
      label: branch.label,
      notes: branch.notes,
      x: 0,
      y: 0,
      depth: 1,
      importance: normalizeImportance(branch.importance),
      whyImportant: branch.whyImportant || '',
      sourceUrl,
      aiGenerated: Boolean(sourceUrl),
    });
    (branch.children || []).forEach((child) => {
      rawNodes.push({
        id: uid('node'),
        parentId: branchId,
        label: child.label,
        notes: child.notes,
        x: 0,
        y: 0,
        depth: 2,
        importance: normalizeImportance(child.importance),
        whyImportant: child.whyImportant || '',
        sourceUrl,
        aiGenerated: Boolean(sourceUrl),
      });
    });
  });

  return autoLayoutMindMap(rawNodes);
}

export function buildRoadmapPhasesFromPayload(
  phases: {
    title: string;
    timeframe: string;
    objective: string;
    milestones: (
      | string
      | { title: string; estimatedTime?: string; importance?: string; whyImportant?: string }
    )[];
  }[],
  sourceUrl?: string
): RoadmapPhase[] {
  return (phases || []).map((p) => ({
    id: uid('phase'),
    title: p.title,
    timeframe: p.timeframe,
    objective: p.objective,
    milestones: (p.milestones || []).map((m) =>
      typeof m === 'string'
        ? { id: uid('ms'), title: m, estimatedTime: '1h', completed: false, importance: 'recommended', sourceUrl }
        : {
            id: uid('ms'),
            title: m.title,
            estimatedTime: m.estimatedTime || '1h',
            completed: false,
            importance: normalizeImportance(m.importance),
            whyImportant: m.whyImportant || '',
            sourceUrl,
          }
    ),
  }));
}

export function buildProfileFromGeneration(
  input: {
    name: string;
    domain: DomainPreset;
    currentRole: string;
    targetRole: string;
    yearsExperience: string;
    skills: string[];
    constraints: string;
    rawProblem: string;
    background: string;
    targetDeadline: string;
    preferences: WorkspacePreferences;
    customRoadmapMeta?: CustomRoadmapMeta | null;
  },
  generated: GeneratedWorkspacePayload
): WorkspaceProfile {
  const now = new Date().toISOString();
  const mindMapNodes = buildMindMapNodesFromTree(generated.mindMap, input.name);

  const tasks = (generated.tasks || []).map((t, idx) => {
    const tier =
      t.ruleTier === 'big' || t.ruleTier === 'medium' || t.ruleTier === 'small'
        ? t.ruleTier
        : idx === 0
          ? 'big'
          : idx <= 3
            ? 'medium'
            : 'small';
    return {
      id: uid('task'),
      title: t.title,
      description: t.description || '',
      impact: Math.max(1, Math.min(10, Math.round(Number(t.impact) || 7))),
      speed: Math.max(1, Math.min(10, Math.round(Number(t.speed) || 7))),
      urgent: Boolean(t.urgent),
      important: Boolean(t.important),
      ruleTier: tier as 'big' | 'medium' | 'small',
      effort: t.effort || '1h',
      category: t.category || 'Core',
      phaseIndex: Math.max(
        0,
        Math.min((generated.roadmapPhases?.length || 1) - 1, Number(t.phaseIndex) || 0)
      ),
      completed: false,
      pinnedToday: idx < 3,
      createdAt: now,
    };
  });

  const columns = (generated.tracker?.columns || []).map((c) => ({
    key: c.key,
    label: c.label,
    type: (c.type === 'status' || c.type === 'metric' ? c.type : 'text') as
      | 'text'
      | 'status'
      | 'metric',
  }));

  const rows = (generated.tracker?.rows || []).map((r) => {
    const values: Record<string, string> = {};
    for (const cell of r.cells || []) {
      values[cell.key] = cell.value;
    }
    return { id: uid('row'), values };
  });

  return {
    id: uid('profile'),
    name: input.name.trim() || 'Custom Workspace',
    domain: input.domain,
    currentRole: input.currentRole.trim() || 'Professional',
    targetRole: input.targetRole.trim() || input.name.trim(),
    yearsExperience: input.yearsExperience.trim() || 'Not specified',
    skills: input.skills,
    constraints: input.constraints.trim(),
    rawProblem: input.rawProblem,
    background: input.background,
    targetDeadline: input.targetDeadline.trim(),
    refinedProblemStatement: generated.refinedProblemStatement || input.rawProblem,
    preferences: input.preferences,
    blindSpots: (generated.blindSpots || []).map((b) => ({
      id: uid('bs'),
      title: b.title,
      detail: b.detail,
      mitigation: b.mitigation,
      addressed: false,
    })),
    brainDumpHistory: [],
    tasks,
    mindMapNodes,
    roadmapPhases: buildRoadmapPhasesFromPayload(generated.roadmapPhases),
    customRoadmapMeta: input.customRoadmapMeta ?? null,
    tracker: {
      title: generated.tracker?.title || 'Execution Tracker',
      columns:
        columns.length > 0
          ? columns
          : [
              { key: 'portal', label: 'Portal / Channel', type: 'text' },
              { key: 'role', label: 'Role / Milestone', type: 'text' },
              { key: 'status', label: 'Status', type: 'status' },
              { key: 'next_step', label: 'Next Step', type: 'text' },
            ],
      rows,
    },
    atsVault: null,
    savedResumeText: '',
    savedRepoKit: null,
    savedPortfolio: null,
    interviewReports: [],
    mindset: {
      affirmations: [
        {
          id: uid('aff'),
          category: 'Experience Anchor',
          text: `My real background as ${input.currentRole.trim() || 'a dedicated builder'} (${input.yearsExperience.trim() || 'with proven delivery'}) equips me to grow into ${input.targetRole.trim() || input.name.trim()} with steady confidence.`,
          favorite: true,
        },
        {
          id: uid('aff'),
          category: 'Resilience',
          text: 'Every challenge and constraint in my journey has sharpened my judgment; I carry my story forward with calm honesty, never apology.',
          favorite: true,
        },
        {
          id: uid('aff'),
          category: 'Clarity Under Pressure',
          text: 'Under pressure, I can slow my breathing, pause for two quiet seconds, and speak one clear, structured thought at a time.',
          favorite: false,
        },
        {
          id: uid('aff'),
          category: 'Consistent Action',
          text: input.targetDeadline.trim()
            ? `Small, focused wins each day build undeniable momentum toward my ${input.targetDeadline.trim()} milestone.`
            : 'Small, focused wins each day build undeniable momentum toward my next milestone.',
          favorite: false,
        },
        {
          id: uid('aff'),
          category: 'Peer Mindset',
          text: 'I bring real problem-solving value to every room I enter, and I evaluate opportunities with grounded self-respect.',
          favorite: false,
        },
      ],
      visualizationTitle: `Calm Focus: Stepping Into ${input.targetRole.trim() || input.name.trim()}`,
      visualizationMilestone: `Showing up calm, clear, and well-prepared for my next milestone toward ${input.targetRole.trim() || input.name.trim()}`,
      visualizationScript: `Let your shoulders drop away from your ears and soften your jaw. Take one slow inhale through your nose for four counts... pause gently... and exhale slowly for six counts.\n\nPicture yourself arriving at your next major milestone for ${input.targetRole.trim() || input.name.trim()}. Your preparation is solid, your workspace is clear, and your mind feels unhurried. You do not need to rush to prove yourself. Your voice sounds calm, grounded, and clear as you explain your experience and walk through your work step by step.\n\nWhen a difficult question or unexpected obstacle appears, notice how steady you remain. You take a quiet breath, organize your thoughts, and respond with practical clarity. Feel the genuine pride as you close out the conversation knowing you gave an honest, composed, senior performance. Take one final slow breath in... and release it gently.`,
      visualizationFavorite: false,
      savedVisualizations: [],
      calmResetScript: `Take sixty quiet seconds for yourself. Drop your shoulders and rest your feet firmly on the floor. Inhale slowly for four seconds... hold softly... and breathe out for six seconds. Let the next breath clear away any rush. You have put in real work toward ${input.targetRole.trim() || input.name.trim()}, and calm clarity always sounds stronger than speed. One last deep breath in... slow exhale... you are ready.`,
      preferredPreset: 'ambient-pad',
      speakingRate: 0.9,
      voiceVolume: 0.9,
      ambienceVolume: 0.35,
      sessionMinutes: 3,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportWorkspaceAsMarkdown(profile: WorkspaceProfile): void {
  const lines: string[] = [
    `# ${profile.name}`,
    '',
    `- **Current Role:** ${profile.currentRole} (${profile.yearsExperience})`,
    `- **Target Role / Goal:** ${profile.targetRole}`,
    `- **Target Deadline:** ${profile.targetDeadline?.trim() || 'Not set'}`,
    `- **Constraints:** ${profile.constraints || profile.background}`,
    '',
    '## Refined Problem Statement',
    profile.refinedProblemStatement,
    '',
    '## Blind Spots & Mitigations',
    ...profile.blindSpots.map(
      (b) => `- [${b.addressed ? 'x' : ' '}] **${b.title}** — ${b.detail} _Counter-move: ${b.mitigation}_`
    ),
    '',
    '## Priority Tasks',
    ...profile.tasks.map(
      (t) =>
        `- [${t.completed ? 'x' : ' '}] **${t.title}** (Impact ${t.impact}/10 · Speed ${t.speed}/10 · ${t.effort}) — ${t.description}`
    ),
    '',
    '## Execution Roadmap',
    ...profile.roadmapPhases.flatMap((p) => [
      `### ${p.timeframe}: ${p.title}`,
      p.objective,
      ...p.milestones.map((m) => `- [${m.completed ? 'x' : ' '}] ${m.title}${m.estimatedTime ? ` (${m.estimatedTime})` : ''}`),
      '',
    ]),
  ];

  const slug = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadTextFile(`${slug}-workspace.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function toSafeExternalUrl(raw?: string | null, allowMailto = false): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  if (allowMailto && /^mailto:[^\s]+$/i.test(trimmed)) return trimmed;
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

/**
 * Generates a complete, self-contained, responsive HTML personal portfolio webpage
 * with built-in dark/light mode toggle and zero external dependencies.
 */
export function buildStandalonePortfolioHtml(spec: PortfolioSpec): string {
  const name = escapeHtml(spec.displayName || 'Portfolio');
  const headline = escapeHtml(spec.heroHeadline);
  const bio = escapeHtml(spec.aboutBio);
  const skillsHtml = (spec.coreSkills || [])
    .map((s) => `<span class="skill">${escapeHtml(s)}</span>`)
    .join(' · ');

  const links: string[] = [];
  if (spec.contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(spec.contactEmail.trim())) {
    links.push(`<a href="mailto:${escapeHtml(spec.contactEmail.trim())}" class="btn primary">Email Me</a>`);
  }
  const safeGithub = toSafeExternalUrl(spec.githubUrl);
  if (safeGithub) {
    links.push(`<a href="${escapeHtml(safeGithub)}" target="_blank" rel="noopener noreferrer" class="btn">GitHub</a>`);
  }
  const safeLinkedin = toSafeExternalUrl(spec.linkedinUrl);
  if (safeLinkedin) {
    links.push(`<a href="${escapeHtml(safeLinkedin)}" target="_blank" rel="noopener noreferrer" class="btn">LinkedIn</a>`);
  }

  const studiesHtml = (spec.caseStudies || [])
    .map(
      (cs, idx) => `
      <article class="study">
        <div class="study-meta">0${idx + 1} / ${escapeHtml(cs.role)} · ${escapeHtml((cs.stack || []).join(' · '))}</div>
        <h3>${escapeHtml(cs.title)}</h3>
        <div class="grid">
          <div>
            <h4>Problem</h4>
            <p>${escapeHtml(cs.problem)}</p>
          </div>
          <div>
            <h4>Solution</h4>
            <p>${escapeHtml(cs.solution)}</p>
          </div>
          <div>
            <h4>Architecture</h4>
            <p>${escapeHtml(cs.architecture)}</p>
          </div>
          <div>
            <h4>Business Impact</h4>
            <p class="impact">${escapeHtml(cs.impactMetrics)}</p>
          </div>
        </div>
      </article>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name} — Engineering & Project Portfolio</title>
  <style>
    :root {
      --bg: #f8fafc; --surface: #ffffff; --text: #0f172a; --muted: #475569;
      --border: #e2e8f0; --accent: #4338ca; --accent-soft: #eef2ff;
    }
    [data-theme="dark"] {
      --bg: #0b0f19; --surface: #111827; --text: #f1f5f9; --muted: #94a3b8;
      --border: #1e293b; --accent: #818cf8; --accent-soft: rgba(99,102,241,0.14);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg); color: var(--text); line-height: 1.65;
      transition: background 0.2s ease, color 0.2s ease;
    }
    .wrap { max-width: 960px; margin: 0 auto; padding: 24px 20px 72px; }
    header {
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 16px 0 28px; border-bottom: 1px solid var(--border);
    }
    .brand { font-weight: 700; font-size: 1.05rem; letter-spacing: -0.02em; }
    .theme-btn {
      background: var(--surface); color: var(--text); border: 1px solid var(--border);
      padding: 7px 14px; border-radius: 8px; font-size: 0.82rem; font-weight: 500; cursor: pointer;
    }
    .hero { padding: 48px 0 40px; border-bottom: 1px solid var(--border); }
    .hero h1 { font-size: clamp(1.8rem, 4vw, 2.75rem); line-height: 1.18; letter-spacing: -0.03em; max-width: 24ch; }
    .hero p { margin-top: 16px; color: var(--muted); max-width: 66ch; font-size: 1.02rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 24px; }
    .btn {
      display: inline-block; text-decoration: none; padding: 9px 18px; border-radius: 8px;
      font-size: 0.88rem; font-weight: 600; border: 1px solid var(--border);
      background: var(--surface); color: var(--text);
    }
    .btn.primary { background: var(--accent); color: #ffffff; border-color: transparent; }
    .skills { margin-top: 24px; font-size: 0.88rem; color: var(--muted); }
    .skills strong { color: var(--text); margin-right: 6px; }
    section { padding-top: 40px; }
    section h2 { font-size: 1.35rem; letter-spacing: -0.02em; margin-bottom: 20px; }
    .study {
      background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
      padding: 24px; margin-bottom: 20px;
    }
    .study-meta { font-size: 0.78rem; color: var(--muted); font-family: ui-monospace, monospace; }
    .study h3 { font-size: 1.2rem; margin: 6px 0 18px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 18px; }
    .study h4 { font-size: 0.82rem; color: var(--muted); margin-bottom: 4px; font-weight: 600; }
    .study p { font-size: 0.92rem; }
    .study p.impact { color: var(--accent); font-weight: 600; }
    footer {
      margin-top: 48px; padding-top: 20px; border-top: 1px solid var(--border);
      font-size: 0.82rem; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">${name}</div>
      <button class="theme-btn" id="themeToggle" type="button">Toggle Dark Mode</button>
    </header>
    <main>
      <div class="hero">
        <h1>${headline}</h1>
        <p>${bio}</p>
        <div class="skills"><strong>Core Stack:</strong> ${skillsHtml}</div>
        ${links.length > 0 ? `<div class="actions">${links.join('')}</div>` : ''}
      </div>
      <section>
        <h2>Selected Case Studies</h2>
        ${studiesHtml}
      </section>
    </main>
    <footer>
      <span>${name}</span>
      <span>Built with PathFinder Studio</span>
    </footer>
  </div>
  <script>
    const btn = document.getElementById('themeToggle');
    let saved = null;
    try { saved = localStorage.getItem('pf_portfolio_theme'); } catch {}
    if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    btn.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
      try { localStorage.setItem('pf_portfolio_theme', isDark ? 'light' : 'dark'); } catch {}
    });
  </script>
</body>
</html>`;
}
