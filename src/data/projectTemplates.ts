import { UserProjectItem } from '../types';

export interface ProjectTemplate {
  id: string;
  title: string;
  tagline: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  role: string;
  stack: string[];
  problem: string;
  solution: string;
  architecture: string;
  impactMetrics: string;
  features: string[];
  folderStructure: string;
  readmeMarkdown: string;
  files: { filename: string; language: string; content: string }[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'tpl-ai-rpa-orchestrator',
    title: 'AI-Powered RPA Exception & Document Orchestrator',
    tagline: 'Hybrid LLM + Python workflow engine that auto-heals brittle automation failures and parses unstructured invoices.',
    category: 'AI & Automation',
    difficulty: 'Intermediate',
    role: 'Intelligent Automation & AI Engineer',
    stack: ['Python', 'FastAPI', 'TypeScript', 'React', 'PostgreSQL', 'Docker'],
    problem:
      'Legacy attended RPA bots fail whenever PDF layouts, email formats, or UI selectors change, creating 15+ hours/week of manual exception handling.',
    solution:
      'Built an event-driven microservice with structured LLM extraction, confidence gating, automated retry policies, and a human-in-the-loop review dashboard.',
    architecture:
      'Client UI (React + Tailwind) -> FastAPI Orchestrator -> Schema Validator (Pydantic) -> LLM Extraction / Deterministic Rules Engine -> Queue & Audit Log (PostgreSQL).',
    impactMetrics:
      'Cut manual exception triage by 68%, maintained 99.2% schema accuracy with human-in-the-loop fallback on <85% confidence items.',
    features: [
      'Structured JSON schema extraction with strict Pydantic validation',
      'Confidence threshold routing (Auto-Approve vs Human Review Queue)',
      'Idempotent webhook retries and dead-letter audit trail',
      'Dockerized deployment with GitHub Actions CI checks',
    ],
    folderStructure: `ai-rpa-orchestrator/
├── app/
│   ├── main.py
│   ├── orchestrator.py
│   └── schemas.py
├── tests/
│   └── test_orchestrator.py
├── Dockerfile
├── requirements.txt
└── README.md`,
    readmeMarkdown: `# AI-Powered RPA Exception & Document Orchestrator

A production-ready hybrid automation engine that combines deterministic validation rules with LLM structured extraction and human-in-the-loop (HITL) approval.

## Why It Matters
Traditional RPA scripts break on unstructured documents and changing inputs. This architecture adds a resilient AI classification and extraction layer with confidence gating.

## Architecture
\`\`\`
Incoming Document / Bot Exception
        │
        ▼
  FastAPI Ingestion API
        │
        ▼
  Confidence-Gated AI Extractor ──(<85% conf)──▶ Human Review Queue
        │ (>=85% conf)
        ▼
  Deterministic ERP / Webhook Dispatch + Audit Log
\`\`\`

## Quick Start
\`\`\`bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
\`\`\`
`,
    files: [
      {
        filename: 'app/schemas.py',
        language: 'python',
        content: `from pydantic import BaseModel, Field
from typing import Literal

class ExceptionPayload(BaseModel):
    job_id: str
    bot_name: str
    raw_text: str
    source_system: str = "ERP"

class ExtractionResult(BaseModel):
    document_type: Literal["invoice", "purchase_order", "support_ticket", "unknown"]
    vendor_name: str
    total_amount: float = Field(ge=0)
    confidence: float = Field(ge=0.0, le=1.0)
    route: Literal["auto_approve", "human_review"]
`,
      },
      {
        filename: 'app/orchestrator.py',
        language: 'python',
        content: `from app.schemas import ExceptionPayload, ExtractionResult

CONFIDENCE_THRESHOLD = 0.85

def evaluate_exception(payload: ExceptionPayload) -> ExtractionResult:
    """
    Replace the heuristic extractor below with your preferred LLM client
    (e.g., Gemini structured JSON output) while keeping strict validation.
    """
    text = payload.raw_text.lower()
    doc_type = "invoice" if "invoice" in text else "support_ticket"
    confidence = 0.91 if "total" in text else 0.72
    route = "auto_approve" if confidence >= CONFIDENCE_THRESHOLD else "human_review"

    return ExtractionResult(
        document_type=doc_type,
        vendor_name="Acme Global Logistics",
        total_amount=4250.00 if doc_type == "invoice" else 0.0,
        confidence=confidence,
        route=route,
    )
`,
      },
      {
        filename: 'app/main.py',
        language: 'python',
        content: `from fastapi import FastAPI
from app.schemas import ExceptionPayload, ExtractionResult
from app.orchestrator import evaluate_exception

app = FastAPI(title="AI RPA Exception Orchestrator", version="1.0.0")

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/v1/triage", response_model=ExtractionResult)
def triage_exception(payload: ExceptionPayload):
    return evaluate_exception(payload)
`,
      },
    ],
  },
  {
    id: 'tpl-rag-knowledge-copilot',
    title: 'Enterprise RAG Knowledge & Citation Copilot',
    tagline: 'Chunking, hybrid retrieval, and strict inline citations with evaluation harness for internal engineering docs.',
    category: 'AI & LLM Systems',
    difficulty: 'Intermediate',
    role: 'AI Systems Engineer',
    stack: ['TypeScript', 'Node.js', 'React', 'pgvector', 'Gemini API'],
    problem:
      'Engineers waste hours searching fragmented runbooks and wikis, while naive LLM chatbots hallucinate outdated procedures without citations.',
    solution:
      'Designed a retrieval-augmented copilot using semantic + BM25 hybrid search, chunk metadata filtering, and an automated faithfulness evaluator.',
    architecture:
      'Ingestion Pipeline (Markdown/PDF Chunker) -> Embeddings + BM25 Index -> Reranker -> Grounded Prompt Builder -> Streaming SSE Answer with Clickable Citations.',
    impactMetrics:
      'Achieved 94% citation faithfulness across a 50-question golden eval suite and reduced average onboarding lookup time from 18 min to 45 sec.',
    features: [
      'Recursive markdown chunker preserving section headers & line numbers',
      'Hybrid lexical + vector similarity scoring with top-K reranking',
      'Strict refusal policy when evidence is missing from retrieved context',
      'Automated golden-dataset evaluation script (Precision@K & Faithfulness)',
    ],
    folderStructure: `rag-citation-copilot/
├── src/
│   ├── chunker.ts
│   ├── retriever.ts
│   └── eval.ts
├── package.json
└── README.md`,
    readmeMarkdown: `# Enterprise RAG Knowledge & Citation Copilot

A lightweight, inspectable RAG architecture featuring hybrid retrieval, strict grounding, and a built-in evaluation harness.

## Core Design Principles
1. **No citation, no claim** — Every answer references exact chunk IDs.
2. **Measurable retrieval** — Track Recall@5 before touching prompts.
3. **Zero-lock-in storage** — Works locally in-memory or with PostgreSQL \`pgvector\`.
`,
    files: [
      {
        filename: 'src/chunker.ts',
        language: 'typescript',
        content: `export interface DocChunk {
  id: string;
  source: string;
  heading: string;
  text: string;
}

export function chunkMarkdown(source: string, markdown: string, maxChars = 700): DocChunk[] {
  const sections = markdown.split(/^##\\s+/m).filter(Boolean);
  const chunks: DocChunk[] = [];

  sections.forEach((sec, idx) => {
    const [firstLine, ...rest] = sec.split('\\n');
    const heading = firstLine.trim();
    const body = rest.join('\\n').trim();
    for (let i = 0; i < body.length; i += maxChars) {
      chunks.push({
        id: \`\${source}#s\${idx}-c\${Math.floor(i / maxChars)}\`,
        source,
        heading,
        text: body.slice(i, i + maxChars),
      });
    }
  });

  return chunks;
}
`,
      },
      {
        filename: 'src/retriever.ts',
        language: 'typescript',
        content: `import { DocChunk } from './chunker';

export function keywordScore(query: string, text: string): number {
  const tokens = query.toLowerCase().split(/\\W+/).filter((t) => t.length > 2);
  const lower = text.toLowerCase();
  if (tokens.length === 0) return 0;
  const hits = tokens.filter((t) => lower.includes(t)).length;
  return hits / tokens.length;
}

export function retrieveTopK(query: string, chunks: DocChunk[], k = 4) {
  return chunks
    .map((chunk) => ({ chunk, score: keywordScore(query, \`\${chunk.heading} \${chunk.text}\`) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
`,
      },
    ],
  },
  {
    id: 'tpl-fullstack-saas-tracker',
    title: 'Multi-Tenant SaaS Analytics & Audit Dashboard',
    tagline: 'Clean full-stack TypeScript application with RBAC roles, real-time filtering, CSV export, and API rate limiting.',
    category: 'Full-Stack Web',
    difficulty: 'Intermediate',
    role: 'Full-Stack Engineer',
    stack: ['React', 'TypeScript', 'Tailwind CSS', 'Express', 'PostgreSQL'],
    problem:
      'Growing product teams lack a unified, role-safe operational dashboard for customer usage metrics and billing anomalies.',
    solution:
      'Shipped a modular React + Express workspace with typed API contracts, server-side pagination, RBAC middleware, and exportable audit logs.',
    architecture:
      'React SPA (Code-Split Routes) -> Express REST API (Zod Validation + RBAC Middleware) -> Indexed SQL Views & Audit Table.',
    impactMetrics:
      'Sub-120ms P95 query latency across 250k simulated event rows; 100% TypeScript strict mode with zero runtime schema mismatches.',
    features: [
      'Typed REST API with Zod request validation and structured error codes',
      'Role-based access guards (Admin, Analyst, Viewer)',
      'Instant multi-facet search, sorting, and CSV export',
      'Clean responsive layout optimized for desktop and mobile',
    ],
    folderStructure: `saas-analytics-dashboard/
├── server/
│   ├── index.ts
│   └── middleware/rbac.ts
├── client/
│   └── App.tsx
└── README.md`,
    readmeMarkdown: `# Multi-Tenant SaaS Analytics & Audit Dashboard

A clean, type-safe SaaS starter showcasing RBAC authorization, validated REST endpoints, and fast operational analytics.
`,
    files: [
      {
        filename: 'server/middleware/rbac.ts',
        language: 'typescript',
        content: `export type UserRole = 'admin' | 'analyst' | 'viewer';

export function requireRole(allowed: UserRole[]) {
  return (req: { user?: { role: UserRole } }, res: { status: (c: number) => { json: (b: unknown) => void } }, next: () => void) => {
    const role = req.user?.role;
    if (!role || !allowed.includes(role)) {
      res.status(403).json({ error: 'Insufficient role permissions' });
      return;
    }
    next();
  };
}
`,
      },
    ],
  },
  {
    id: 'tpl-realtime-data-pipeline',
    title: 'Real-Time KPI Anomaly & Data Quality Monitor',
    tagline: 'Automated data ingestion, schema drift alerts, and z-score anomaly detection for business pipelines.',
    category: 'Data & Analytics',
    difficulty: 'Beginner',
    role: 'Data / Analytics Engineer',
    stack: ['Python', 'SQL', 'Pandas', 'DuckDB', 'GitHub Actions'],
    problem:
      'Silent upstream schema changes and missing daily records corrupt executive dashboards days before anyone notices.',
    solution:
      'Created an automated quality gate that validates row counts, null thresholds, and rolling z-score anomalies on every data drop.',
    architecture:
      'Scheduled Extractor -> DuckDB Validation Layer -> Statistical Z-Score Detector -> Slack/Email Incident Digest.',
    impactMetrics:
      'Detected 100% of synthetic schema drifts and volume drops within 2 minutes of ingestion; runs for $0 via GitHub Actions cron.',
    features: [
      'Configurable YAML data quality rules (null %, uniqueness, freshness)',
      'Rolling 14-day z-score anomaly detection on revenue/order metrics',
      'Automated Markdown incident summary generation',
      'Zero-cost scheduled execution with GitHub Actions',
    ],
    folderStructure: `kpi-anomaly-monitor/
├── monitor/
│   ├── checks.py
│   └── anomaly.py
├── rules.yaml
└── README.md`,
    readmeMarkdown: `# Real-Time KPI Anomaly & Data Quality Monitor

Automated data reliability checks using Python and DuckDB with zero cloud infrastructure cost.
`,
    files: [
      {
        filename: 'monitor/anomaly.py',
        language: 'python',
        content: `import statistics
from typing import List, Dict

def detect_zscore_anomaly(history: List[float], current_value: float, threshold: float = 2.5) -> Dict[str, object]:
    if len(history) < 3:
        return {"is_anomaly": False, "z_score": 0.0, "reason": "Insufficient baseline"}
    mean = statistics.mean(history)
    stdev = statistics.stdev(history) or 1e-6
    z = (current_value - mean) / stdev
    return {
        "is_anomaly": abs(z) >= threshold,
        "z_score": round(z, 2),
        "baseline_mean": round(mean, 2),
        "current_value": current_value,
    }
`,
      },
    ],
  },
  {
    id: 'tpl-cloud-cicd-blueprint',
    title: 'Zero-Downtime Containerized Cloud Deploy Kit',
    tagline: 'Production Dockerfile, GitHub Actions CI/CD, Terraform IaC starter, and health/observability endpoints.',
    category: 'Cloud & DevOps',
    difficulty: 'Advanced',
    role: 'Cloud / DevOps Engineer',
    stack: ['Docker', 'GitHub Actions', 'Terraform', 'Node.js', 'Prometheus'],
    problem:
      'Manual deployments cause configuration drift, broken rollbacks, and inconsistent environments between local and production.',
    solution:
      'Built a hardened multi-stage container pipeline with automated security scanning, smoke tests, and declarative Cloud Run infrastructure.',
    architecture:
      'Git Push -> GitHub Actions (Lint + Test + Container Scan) -> Artifact Registry -> Cloud Run Blue/Green Revision -> Structured Logs.',
    impactMetrics:
      'Reduced release cycle from 45 min manual steps to 3.5 min automated pipeline with 1-click instant revision rollback.',
    features: [
      'Multi-stage non-root distroless Dockerfile (<90MB image)',
      'GitHub Actions workflow for lint, test, build, and deploy',
      'Readiness & liveness probes with structured JSON request logging',
      'Declarative infrastructure config ready for Cloud Run or ECS',
    ],
    folderStructure: `cloud-cicd-blueprint/
├── .github/workflows/ci.yml
├── Dockerfile
├── src/health.ts
└── README.md`,
    readmeMarkdown: `# Zero-Downtime Containerized Cloud Deploy Kit

Hardened CI/CD and container template demonstrating DevOps best practices for production services.
`,
    files: [
      {
        filename: '.github/workflows/ci.yml',
        language: 'yaml',
        content: `name: CI & Container Verify
on:
  push:
    branches: [main]
  pull_request:

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm run lint
      - run: npm run build
`,
      },
    ],
  },
  {
    id: 'tpl-system-design-rate-limiter',
    title: 'Distributed API Rate Limiter & Circuit Breaker',
    tagline: 'Token-bucket & sliding-window rate limiter with circuit breaker telemetry and load-test benchmark suite.',
    category: 'Backend & System Design',
    difficulty: 'Advanced',
    role: 'Backend / Systems Engineer',
    stack: ['TypeScript', 'Node.js', 'Redis', 'Docker', 'Vitest'],
    problem:
      'Unthrottled burst traffic and cascading third-party API timeouts bring down core backend services under peak load.',
    solution:
      'Implemented a modular token-bucket rate limiter paired with a 3-state circuit breaker (Closed, Open, Half-Open) and load benchmark.',
    architecture:
      'API Gateway Middleware -> Token Bucket Store (In-Memory / Redis Lua) -> Circuit Breaker Wrapper -> Upstream Service.',
    impactMetrics:
      'Handled 12,000 req/sec in local benchmark with <2ms middleware overhead and prevented cascading failure during simulated 500ms upstream outages.',
    features: [
      'Exact token-bucket refill algorithm with per-tenant quotas',
      '3-state Circuit Breaker with automatic half-open probe recovery',
      'Standard RFC rate-limit headers (X-RateLimit-Remaining, Retry-After)',
      'Deterministic unit tests & burst load simulation script',
    ],
    folderStructure: `distributed-rate-limiter/
├── src/
│   ├── tokenBucket.ts
│   └── circuitBreaker.ts
└── README.md`,
    readmeMarkdown: `# Distributed API Rate Limiter & Circuit Breaker

Clean reference implementation of high-throughput API protection patterns commonly evaluated in senior backend interviews.
`,
    files: [
      {
        filename: 'src/tokenBucket.ts',
        language: 'typescript',
        content: `export class TokenBucket {
  private tokens: number;
  private lastRefillMs: number;

  constructor(private readonly capacity: number, private readonly refillPerSec: number) {
    this.tokens = capacity;
    this.lastRefillMs = Date.now();
  }

  allow(cost = 1): { allowed: boolean; remaining: number } {
    const now = Date.now();
    const elapsedSec = (now - this.lastRefillMs) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.refillPerSec);
    this.lastRefillMs = now;

    if (this.tokens >= cost) {
      this.tokens -= cost;
      return { allowed: true, remaining: Math.floor(this.tokens) };
    }
    return { allowed: false, remaining: Math.floor(this.tokens) };
  }
}
`,
      },
    ],
  },
];

export function getBaseTemplateById(templateId?: string): ProjectTemplate | undefined {
  if (!templateId) return undefined;
  return PROJECT_TEMPLATES.find((tpl) => tpl.id === templateId);
}

export function createProjectFromTemplate(
  template: ProjectTemplate,
  usernameHint = 'your-username'
): UserProjectItem {
  const now = new Date().toISOString();
  const slug = template.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);

  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `${template.title} (My Copy)`,
    tagline: template.tagline,
    category: template.category,
    difficulty: template.difficulty,
    buildMode: 'self-coded',
    status: 'in-progress',
    role: template.role,
    stack: [...template.stack],
    problem: template.problem,
    solution: template.solution,
    architecture: template.architecture,
    impactMetrics: template.impactMetrics,
    features: [...template.features],
    folderStructure: template.folderStructure,
    readmeMarkdown: template.readmeMarkdown,
    files: template.files.map((f) => ({ ...f })),
    gitConfig: {
      provider: 'github',
      username: usernameHint,
      repoName: slug || 'portfolio-project',
      branch: 'main',
      visibility: 'public',
      commitMessage: `feat: initial commit for ${template.title}`,
      liveDemoUrl: '',
    },
    addedToPortfolio: false,
    sourceTemplateId: template.id,
    sourceTemplateTitle: template.title,
    createdAt: now,
    updatedAt: now,
  };
}
