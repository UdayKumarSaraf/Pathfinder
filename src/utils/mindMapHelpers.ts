import {
  CourseItem,
  CourseLesson,
  CourseModule,
  MindMapNode,
  MindMapSourceItem,
  WorkspaceProfile,
} from '../types';

export interface NotebookLmPositionedNode {
  node: MindMapNode;
  x: number;
  y: number;
  depth: number;
  childCount: number;
  visibleChildCount: number;
  isCollapsed: boolean;
  branchIndex: number; // Color family index inherited from depth-1 branch
}

export interface NotebookLmLayoutResult {
  visibleNodes: NotebookLmPositionedNode[];
  edges: {
    parent: NotebookLmPositionedNode;
    child: NotebookLmPositionedNode;
    branchIndex: number;
  }[];
  hiddenCount: number;
}

/**
 * Computes a clean left-to-right Google NotebookLM-style hierarchical tree layout
 * with per-node collapse/expand support and branch color inheritance.
 */
export function computeNotebookLmTreeLayout(
  nodes: MindMapNode[],
  collapsedIds: Set<string>,
  xGap = 290,
  yGap = 86
): NotebookLmLayoutResult {
  if (nodes.length === 0) {
    return { visibleNodes: [], edges: [], hiddenCount: 0 };
  }

  const byId = new Map<string, MindMapNode>();
  const childrenMap = new Map<string, MindMapNode[]>();
  for (const n of nodes) {
    byId.set(n.id, n);
    childrenMap.set(n.id, []);
  }

  let root: MindMapNode | undefined;
  for (const n of nodes) {
    if (!n.parentId || !byId.has(n.parentId)) {
      if (!root) root = n;
    } else {
      childrenMap.get(n.parentId)!.push(n);
    }
  }
  if (!root) root = nodes[0];

  const positioned = new Map<string, NotebookLmPositionedNode>();
  let cursorY = 0;

  const place = (
    node: MindMapNode,
    depth: number,
    branchIndex: number
  ): { y: number; entry: NotebookLmPositionedNode } => {
    const allKids = childrenMap.get(node.id) ?? [];
    const isCollapsed = collapsedIds.has(node.id) && allKids.length > 0;
    const activeKids = isCollapsed ? [] : allKids;

    const x = depth * xGap;
    let y: number;

    if (activeKids.length === 0) {
      y = cursorY;
      cursorY += yGap;
    } else {
      const childYs = activeKids.map((child, idx) => {
        const nextBranchIdx = depth === 0 ? idx : branchIndex;
        return place(child, depth + 1, nextBranchIdx).y;
      });
      y = (childYs[0] + childYs[childYs.length - 1]) / 2;
    }

    const entry: NotebookLmPositionedNode = {
      node,
      x,
      y,
      depth,
      childCount: allKids.length,
      visibleChildCount: activeKids.length,
      isCollapsed,
      branchIndex,
    };
    positioned.set(node.id, entry);
    return { y, entry };
  };

  place(root, 0, -1);

  // Center vertically around y = 0
  const allEntries = Array.from(positioned.values());
  if (allEntries.length > 0) {
    const minY = Math.min(...allEntries.map((e) => e.y));
    const maxY = Math.max(...allEntries.map((e) => e.y));
    const offset = (minY + maxY) / 2;
    for (const e of allEntries) {
      e.y -= offset;
    }
  }

  const edges: NotebookLmLayoutResult['edges'] = [];
  for (const entry of allEntries) {
    if (entry.node.parentId && positioned.has(entry.node.parentId)) {
      const parent = positioned.get(entry.node.parentId)!;
      edges.push({
        parent,
        child: entry,
        branchIndex: entry.branchIndex,
      });
    }
  }

  return {
    visibleNodes: allEntries,
    edges,
    hiddenCount: Math.max(0, nodes.length - allEntries.length),
  };
}

export interface ConnectedCourseMatch {
  course: CourseItem;
  module: CourseModule;
  lesson: CourseLesson;
  score: number;
  matchReason: string;
  previewExcerpt: string;
}

const TOPIC_SYNONYM_GROUPS: string[][] = [
  ['python', 'fastapi', 'pydantic', 'pandas', 'async', 'backend', 'api', 'script'],
  ['fde', 'forward deployed', 'customer', 'deployment', 'integration', 'enterprise', 'field', 'discovery'],
  ['rag', 'retrieval', 'vector', 'embedding', 'hybrid search', 'citation', 'llm', 'agent', 'agentic', 'prompt', 'mcp'],
  ['eval', 'evaluation', 'guardrail', 'hallucination', 'benchmark', 'red team', 'testing', 'quality'],
  ['sql', 'postgres', 'database', 'schema', 'analytics', 'warehouse', 'dbt', 'data'],
  ['react', 'typescript', 'frontend', 'ui', 'tailwind', 'next', 'web', 'javascript'],
  ['docker', 'kubernetes', 'k8s', 'cloud', 'aws', 'terraform', 'sre', 'finops', 'observability', 'devops', 'ci/cd'],
  ['security', 'cryptography', 'tls', 'https', 'auth', 'oauth', 'zero trust', 'governance', 'compliance', 'encryption', 'injection'],
  ['rpa', 'automation', 'uipath', 'workflow', 'orchestration', 'n8n'],
  ['system design', 'architecture', 'microservice', 'distributed', 'scaling', 'latency', 'caching'],
];

function extractSearchTokens(text: string): string[] {
  const stopWords = new Set([
    'and',
    'the',
    'for',
    'with',
    'from',
    'into',
    'that',
    'this',
    'your',
    'how',
    'what',
    'core',
    'basics',
    'advanced',
    'track',
    'skills',
    'engineer',
    'engineering',
    'role',
    'plan',
  ]);
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9+#/.\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
  const expanded = new Set<string>(raw);
  const fullLower = text.toLowerCase();
  for (const group of TOPIC_SYNONYM_GROUPS) {
    if (group.some((term) => fullLower.includes(term))) {
      for (const term of group) expanded.add(term);
    }
  }
  return Array.from(expanded);
}

/**
 * Matches a clicked Mind Map node (e.g., "Python", "RAG Retrieval", "FDE Discovery")
 * to exact courses, modules, and lessons already available in the Courses Hub.
 */
export function findConnectedCourseMatches(
  node: MindMapNode,
  ancestorLabels: string[],
  allCourses: CourseItem[],
  maxMatches = 3
): ConnectedCourseMatch[] {
  const primaryTokens = extractSearchTokens(`${node.label} ${node.notes || ''}`);
  const contextTokens = extractSearchTokens(ancestorLabels.join(' '));
  const nodeLower = node.label.toLowerCase().trim();

  const candidates: ConnectedCourseMatch[] = [];

  for (const course of allCourses) {
    const courseBlob = `${course.title} ${course.subtitle} ${course.category}`.toLowerCase();
    let bestLesson: { module: CourseModule; lesson: CourseLesson; score: number; reason: string } | null = null;

    for (const mod of course.modules) {
      const modBlob = `${mod.title} ${mod.objective}`.toLowerCase();
      for (const lesson of mod.lessons) {
        const lessonBlob = `${lesson.title} ${lesson.summary} ${lesson.contentMarkdown} ${lesson.codeExample || ''}`.toLowerCase();
        let score = 0;
        const matchedTerms: string[] = [];

        if (nodeLower.length >= 3 && (lesson.title.toLowerCase().includes(nodeLower) || courseBlob.includes(nodeLower))) {
          score += 12;
          matchedTerms.push(node.label);
        }

        for (const tok of primaryTokens) {
          if (lesson.title.toLowerCase().includes(tok)) {
            score += 5;
            if (matchedTerms.length < 3) matchedTerms.push(tok);
          } else if (modBlob.includes(tok) || courseBlob.includes(tok)) {
            score += 3;
            if (matchedTerms.length < 3) matchedTerms.push(tok);
          } else if (lessonBlob.includes(tok)) {
            score += 1.5;
          }
        }

        for (const ctxTok of contextTokens) {
          if (courseBlob.includes(ctxTok)) score += 1;
        }

        if (score > 0 && (!bestLesson || score > bestLesson.score)) {
          bestLesson = {
            module: mod,
            lesson,
            score,
            reason:
              matchedTerms.length > 0
                ? `Matches ${Array.from(new Set(matchedTerms)).slice(0, 3).join(', ')}`
                : `Related ${course.category} continuation`,
          };
        }
      }
    }

    if (bestLesson && bestLesson.score >= 3) {
      const cleanPreview =
        bestLesson.lesson.summary ||
        bestLesson.lesson.contentMarkdown.replace(/\s+/g, ' ').slice(0, 240);
      candidates.push({
        course,
        module: bestLesson.module,
        lesson: bestLesson.lesson,
        score: bestLesson.score,
        matchReason: bestLesson.reason,
        previewExcerpt: cleanPreview,
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, maxMatches);
}

/**
 * Checks whether a clicked Mind Map node maps to an interactive visual chapter in Well-Kept Secrets.
 */
export function findMatchingSecurityLabTopic(
  nodeLabel: string,
  nodeNotes?: string
): { chapterId: string; chapterTitle: string; reason: string } | null {
  const hay = `${nodeLabel} ${nodeNotes || ''}`.toLowerCase();
  const rules: { pattern: RegExp; chapterId: string; chapterTitle: string; reason: string }[] = [
    {
      pattern: /(prompt injection|ai agent|poison|guardrail|ai security|deepfake|llm safety)/i,
      chapterId: 'ch-11',
      chapterTitle: 'Ch. 11: The AI Era — Prompt Injection & Agent Security',
      reason: 'Interactive AI prompt-injection & agent trust-boundary sandbox',
    },
    {
      pattern: /(tls|https|ssl|certificate|hsts|dns|web security)/i,
      chapterId: 'ch-04',
      chapterTitle: 'Ch. 04: HTTPS & the Web — TLS 1.3 Handshake',
      reason: 'Step-by-step animated TLS 1.3 handshake & MitM simulator',
    },
    {
      pattern: /(rsa|diffie|elliptic|public key|digital signature|pkc|asymmetric)/i,
      chapterId: 'ch-03',
      chapterTitle: 'Ch. 03: Public Keys — Diffie-Hellman, RSA & Signatures',
      reason: 'Live Diffie-Hellman key exchange & RSA calculator playground',
    },
    {
      pattern: /(hash|sha|cipher|aes|ecb|cbc|encrypt|cryptograph|randomness)/i,
      chapterId: 'ch-02',
      chapterTitle: 'Ch. 02: Cryptography Basics — Ciphers, Hashes & Integrity',
      reason: 'Live SHA-256 avalanche visualizer, Caesar shifter & ECB Penguin lab',
    },
    {
      pattern: /(oauth|passkey|password|cookie|session|phishing|2fa|mfa|identity|login|auth)/i,
      chapterId: 'ch-06',
      chapterTitle: 'Ch. 06: Logins & Identity — Passkeys, Sessions & OAuth',
      reason: 'Visual breakdown of password hashing, cookies, passkeys & OAuth',
    },
    {
      pattern: /(sql injection|xss|heartbleed|zero-day|supply chain|vulnerability|appsec|owasp)/i,
      chapterId: 'ch-07',
      chapterTitle: 'Ch. 07: Breaking Software — SQLi, XSS & Supply Chains',
      reason: 'Animated exploit walkthroughs & secure coding defenses',
    },
    {
      pattern: /(quantum|post-quantum|shor|grover|kyber|lattice|ml-kem)/i,
      chapterId: 'ch-12',
      chapterTitle: 'Ch. 12–13: Quantum Computers & Post-Quantum Security',
      reason: 'Interactive quantum qubit threat & PQC migration calculator',
    },
    {
      pattern: /(wifi|wi-fi|wpa2|wep|network|vpn|tor|e2ee|end-to-end|bgp|zero trust)/i,
      chapterId: 'ch-14',
      chapterTitle: 'Ch. 14: The Complete System — E2EE, VPNs & Breach Anatomy',
      reason: 'End-to-end encrypted packet flow & defense-in-depth walkthrough',
    },
  ];

  for (const r of rules) {
    if (r.pattern.test(hay)) {
      return { chapterId: r.chapterId, chapterTitle: r.chapterTitle, reason: r.reason };
    }
  }
  return null;
}

/**
 * Produces a clean indented hierarchy outline of the mind map for AI report synthesis or export.
 */
export function buildMindMapOutlineText(nodes: MindMapNode[]): string {
  if (nodes.length === 0) return 'Empty Mind Map.';
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childrenMap = new Map<string, MindMapNode[]>();
  for (const n of nodes) childrenMap.set(n.id, []);
  let root: MindMapNode | undefined;
  for (const n of nodes) {
    if (!n.parentId || !byId.has(n.parentId)) {
      if (!root) root = n;
    } else {
      childrenMap.get(n.parentId)!.push(n);
    }
  }
  if (!root) root = nodes[0];

  const lines: string[] = [];
  const walk = (node: MindMapNode, depth: number) => {
    const indent = '  '.repeat(depth);
    const tier = node.importance ? ` [${node.importance.toUpperCase()}]` : '';
    lines.push(`${indent}- ${node.label}${tier}`);
    if (node.notes?.trim()) lines.push(`${indent}  Notes: ${node.notes.trim()}`);
    if (node.whyImportant?.trim()) lines.push(`${indent}  Why it matters: ${node.whyImportant.trim()}`);
    if (node.detail?.overview) {
      lines.push(`${indent}  Deep-Dive Summary: ${node.detail.overview.slice(0, 320)}`);
    }
    for (const child of childrenMap.get(node.id) ?? []) {
      walk(child, depth + 1);
    }
  };
  walk(root, 0);
  return lines.join('\n');
}

/**
 * Generates an instant, complete Markdown Study Document & Report directly from the Mind Map,
 * attached sources, node deep-dives, and connected courses (works 100% offline).
 */
export function buildInstantMindMapReportMarkdown(
  profile: WorkspaceProfile,
  nodes: MindMapNode[],
  sources: MindMapSourceItem[],
  allCourses: CourseItem[]
): { title: string; markdown: string } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childrenMap = new Map<string, MindMapNode[]>();
  for (const n of nodes) childrenMap.set(n.id, []);
  let root: MindMapNode | undefined;
  for (const n of nodes) {
    if (!n.parentId || !byId.has(n.parentId)) {
      if (!root) root = n;
    } else {
      childrenMap.get(n.parentId)!.push(n);
    }
  }
  if (!root) root = nodes[0];

  const rootTitle = root?.label || profile.targetRole || profile.name || 'Knowledge Mind Map';
  const mustKnow = nodes.filter((n) => n.parentId !== null && n.importance === 'must-know');
  const activeSources = sources.filter((s) => s.enabled);

  const lines: string[] = [
    `# ${rootTitle} — Comprehensive Mind Map Study Document`,
    '',
    `> **Workspace:** ${profile.name}  `,
    `> **Target Role:** ${profile.targetRole || rootTitle}  `,
    `> **Generated:** ${new Date().toLocaleDateString()} · **Nodes:** ${nodes.length} · **Must-Know Essentials:** ${mustKnow.length} · **Grounded Sources:** ${activeSources.length}`,
    '',
    '---',
    '',
    '## 1. Executive Overview',
    root?.notes?.trim() ||
      `Structured knowledge map covering core domains, technical building blocks, and execution priorities for ${rootTitle}.`,
    '',
  ];

  if (activeSources.length > 0) {
    lines.push('## 2. Attached Grounding Sources');
    activeSources.forEach((src, i) => {
      lines.push(
        `${i + 1}. **${src.title}** _(${src.kind})_${src.url ? ` — ${src.url}` : ''}`
      );
    });
    lines.push('');
  }

  lines.push('## 3. Must-Know Critical Topics');
  if (mustKnow.length > 0) {
    mustKnow.forEach((n) => {
      lines.push(`- **${n.label}** — ${n.whyImportant || n.notes || 'Core foundational requirement.'}`);
    });
  } else {
    lines.push('- Mark key topics as Must-Know on the Mind Map to highlight critical priorities here.');
  }
  lines.push('');

  lines.push('## 4. Branch-by-Branch Deep Study Breakdown');
  const topBranches = root ? childrenMap.get(root.id) ?? [] : [];
  topBranches.forEach((branch, idx) => {
    lines.push(`### 4.${idx + 1} ${branch.label}`);
    if (branch.notes) lines.push(branch.notes);
    if (branch.whyImportant) lines.push(`- **Impact:** ${branch.whyImportant}`);

    const branchCourses = findConnectedCourseMatches(branch, [rootTitle], allCourses, 1);
    if (branchCourses[0]) {
      lines.push(
        `- **Connected Course Resource:** _${branchCourses[0].course.title}_ → ${branchCourses[0].lesson.title}`
      );
    }

    const walkChildren = (parent: MindMapNode, level: number) => {
      const kids = childrenMap.get(parent.id) ?? [];
      for (const kid of kids) {
        const prefix = '  '.repeat(level - 1);
        const badge = kid.importance === 'must-know' ? ' ★ Must-Know' : '';
        lines.push(`${prefix}- **${kid.label}**${badge}: ${kid.notes || 'Key sub-topic.'}`);
        if (kid.detail?.overview) {
          lines.push(`${prefix}  - _Study Brief:_ ${kid.detail.overview}`);
        }
        if (kid.detail?.keyConcepts?.length) {
          lines.push(
            `${prefix}  - _Key Concepts:_ ${kid.detail.keyConcepts.map((c) => c.title).join(', ')}`
          );
        }
        const kidCourse = findConnectedCourseMatches(kid, [rootTitle, branch.label], allCourses, 1);
        if (kidCourse[0]) {
          lines.push(
            `${prefix}  - _Continue in Course:_ **${kidCourse[0].course.title}** (${kidCourse[0].lesson.title})`
          );
        }
        walkChildren(kid, level + 1);
      }
    };
    walkChildren(branch, 1);
    lines.push('');
  });

  // Collect deduplicated course recommendations
  const courseLinks = new Map<string, { title: string; lesson: string; reason: string }>();
  for (const n of nodes) {
    const matches = findConnectedCourseMatches(n, [rootTitle], allCourses, 1);
    for (const m of matches) {
      if (!courseLinks.has(m.course.id)) {
        courseLinks.set(m.course.id, {
          title: m.course.title,
          lesson: m.lesson.title,
          reason: `Linked from "${n.label}" (${m.matchReason})`,
        });
      }
    }
  }

  if (courseLinks.size > 0) {
    lines.push('## 5. Connected Course Continuation Roadmap');
    Array.from(courseLinks.values()).forEach((c) => {
      lines.push(`- **${c.title}** — Start with _${c.lesson}_ (${c.reason})`);
    });
    lines.push('');
  }

  return {
    title: `${rootTitle} — Mind Map Study Document`,
    markdown: lines.join('\n'),
  };
}

/**
 * Escapes HTML and renders clean Markdown into a standalone print/PDF-ready HTML document.
 */
export function buildPrintableReportHtml(title: string, markdown: string): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const lines = markdown.split('\n');
  const htmlParts: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
  };

  const inlineFmt = (raw: string) =>
    esc(raw)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/_(.+?)_/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }
    if (trimmed === '---') {
      closeList();
      htmlParts.push('<hr />');
    } else if (trimmed.startsWith('### ')) {
      closeList();
      htmlParts.push(`<h3>${inlineFmt(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      closeList();
      htmlParts.push(`<h2>${inlineFmt(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      closeList();
      htmlParts.push(`<h1>${inlineFmt(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('> ')) {
      closeList();
      htmlParts.push(`<blockquote>${inlineFmt(trimmed.slice(2))}</blockquote>`);
    } else if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      const content = trimmed.replace(/^([-*]|\d+\.)\s+/, '');
      htmlParts.push(`<li>${inlineFmt(content)}</li>`);
    } else {
      closeList();
      htmlParts.push(`<p>${inlineFmt(trimmed)}</p>`);
    }
  }
  closeList();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif; color: #0f172a; max-width: 820px; margin: 40px auto; padding: 0 24px 60px; line-height: 1.65; }
    h1 { font-size: 26px; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; margin-bottom: 16px; }
    h2 { font-size: 19px; color: #1e293b; margin-top: 28px; margin-bottom: 10px; }
    h3 { font-size: 15px; color: #334155; margin-top: 18px; margin-bottom: 6px; }
    p { margin: 8px 0; font-size: 14px; color: #334155; }
    ul { padding-left: 20px; margin: 8px 0 14px; }
    li { margin: 5px 0; font-size: 14px; color: #334155; }
    blockquote { border-left: 3px solid #4338ca; background: #f8fafc; padding: 10px 14px; margin: 12px 0; font-size: 13px; color: #475569; }
    code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 12.5px; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 20px 0; }
    @media print { body { margin: 16px; max-width: none; } }
  </style>
</head>
<body>
${htmlParts.join('\n')}
</body>
</html>`;
}
