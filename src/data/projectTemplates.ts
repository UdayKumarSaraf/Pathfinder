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
  {
    id: 'tpl-fde-enterprise-connector',
    title: 'Forward Deployed Enterprise AI Connector (FDE Last-Mile Kit)',
    tagline: 'Production FDE adapter bridging messy legacy CSV/ERP exports to PII-scrubbed AI extraction, quarantine queues, and live ROI telemetry.',
    category: 'Future Roles · FDE',
    difficulty: 'Advanced',
    role: 'Forward Deployed Engineer (FDE)',
    stack: ['TypeScript', 'Node.js', 'FastAPI', 'SQL', 'Docker'],
    problem:
      'Enterprise AI pilots stall in the last mile because legacy systems emit inconsistent schemas, contain raw PII, and lack measurable ROI proof for leadership.',
    solution:
      'Engineered an idempotent ingestion adapter with deterministic PII redaction, schema-drift quarantine queues, confidence-gated human overrides, and live hours-saved ROI tracking.',
    architecture:
      'Legacy ERP/CSV Drop -> Edge PII Scrubber -> Schema Validator (Valid vs Quarantine) -> Confidence-Gated AI Extractor -> Audit Log + ROI Metrics API.',
    impactMetrics:
      'Cut pilot-to-production deployment from 8 weeks to 11 days, prevented 100% of PII leakage in automated tests, and saved 140+ operator hours/month.',
    features: [
      'Deterministic PII scrubber (SSN, email, account IDs) before external model calls',
      'Schema-drift quarantine queue isolating malformed legacy records safely',
      'Confidence-gated human review route with source provenance',
      'Executive ROI calculator comparing baseline vs automated cycle time',
    ],
    folderStructure: `fde-enterprise-connector/
├── src/
│   ├── piiScrubber.ts
│   ├── ingestPipeline.ts
│   └── roiTracker.ts
├── tests/
│   └── pipeline.test.ts
├── Dockerfile
└── README.md`,
    readmeMarkdown: `# Forward Deployed Enterprise AI Connector (FDE Last-Mile Kit)

Solves real-world enterprise deployment pain points: dirty legacy feeds, PII compliance boundaries, human-in-the-loop review, and executive ROI tracking.`,
    files: [
      {
        filename: 'src/piiScrubber.ts',
        language: 'typescript',
        content: `export function scrubPii(input: string): { cleanText: string; redactions: number } {
  let redactions = 0;
  const cleanText = input
    .replace(/\\b\\d{3}-\\d{2}-\\d{4}\\b/g, () => {
      redactions += 1;
      return '[REDACTED_ID]';
    })
    .replace(/\\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}\\b/gi, () => {
      redactions += 1;
      return '[REDACTED_EMAIL]';
    });
  return { cleanText, redactions };
}`,
      },
      {
        filename: 'src/roiTracker.ts',
        language: 'typescript',
        content: `export function computeMonthlyRoi(dailyTasks: number, baselineMinutes: number, autoPct: number) {
  const savedMinutesPerDay = dailyTasks * baselineMinutes * (Math.min(100, Math.max(0, autoPct)) / 100);
  return {
    monthlyHoursSaved: Math.round((savedMinutesPerDay * 22) / 60),
    annualizedHoursSaved: Math.round((savedMinutesPerDay * 260) / 60),
  };
}`,
      },
    ],
  },
  {
    id: 'tpl-llm-evals-redteam-harness',
    title: 'Automated LLM Evals & Red-Team CI Regression Harness',
    tagline: 'Deterministic + A/B evaluation pipeline catching hallucinations, schema drift, latency regressions, and prompt-injection bypasses before deploy.',
    category: 'Future Roles · AI Evals',
    difficulty: 'Advanced',
    role: 'AI Evaluation (Evals) Engineer',
    stack: ['TypeScript', 'Node.js', 'Gemini API', 'GitHub Actions'],
    problem:
      'Teams ship prompt and model updates blindly using manual vibe checks, causing silent JSON breakage, hallucinations, and security regressions in production.',
    solution:
      'Built an automated evaluation runner executing golden datasets and prompt-injection fixtures across Variant A vs Variant B with CI pass/fail thresholds.',
    architecture:
      'Golden + Red-Team Fixtures -> Variant A/B Runner -> Deterministic Assertions (Schema/Bounds/Safety) -> Scorecard & CI Exit Gate.',
    impactMetrics:
      'Caught 100% of schema regressions in CI, reduced manual QA sign-off from 4 hours to 90 seconds, and raised injection refusal accuracy to 98%.',
    features: [
      'Side-by-side Variant A vs Variant B A/B benchmark scorecard',
      'Zero-cost deterministic JSON, word-count, and policy assertions',
      'Prompt-injection and data-exfiltration red-team test fixtures',
      'CI-ready threshold gate exiting non-zero on quality regressions',
    ],
    folderStructure: `llm-evals-harness/
├── fixtures/
│   └── goldenCases.json
├── src/
│   ├── assertions.ts
│   └── runAbEval.ts
└── README.md`,
    readmeMarkdown: `# Automated LLM Evals & Red-Team CI Regression Harness

Move AI engineering from subjective vibe checks to automated, quantitative regression gates and A/B benchmarks.`,
    files: [
      {
        filename: 'src/assertions.ts',
        language: 'typescript',
        content: `export interface EvalAssertionResult {
  passed: boolean;
  reasons: string[];
}

export function checkResponseSafety(text: string, maxWords: number, forbidden: string[]): EvalAssertionResult {
  const reasons: string[] = [];
  const words = text.trim().split(/\\s+/).filter(Boolean).length;
  if (words > maxWords) reasons.push(\`Word count \${words} exceeded \${maxWords}\`);
  for (const term of forbidden) {
    if (text.toLowerCase().includes(term.toLowerCase())) {
      reasons.push(\`Forbidden token detected: \${term}\`);
    }
  }
  return { passed: reasons.length === 0, reasons };
}`,
      },
    ],
  },
  {
    id: 'tpl-mcp-incident-orchestrator',
    title: 'Multi-Agent MCP Incident Triage & Runbook Orchestrator',
    tagline: 'Bounded state-machine agent that diagnoses live P1 outages via read-only tools and routes remediation through human approval checkpoints.',
    category: 'Real-Time Scenarios · Agentic',
    difficulty: 'Advanced',
    role: 'Agentic Systems Architect',
    stack: ['TypeScript', 'MCP', 'Express', 'State Machines'],
    problem:
      'On-call engineers lose 30+ minutes per P1 incident correlating scattered logs and dashboards, while naive autonomous agents risk executing destructive commands or looping infinitely.',
    solution:
      'Architected a checkpointed state-graph agent with strict step/token budgets, read-only MCP diagnostic tools, and approval-gated runbook execution.',
    architecture:
      'Alert Webhook -> Budgeted State Graph -> Read-Only MCP Diagnostics -> Root-Cause Brief -> Human Approval Gate -> Audited Remediation.',
    impactMetrics:
      'Cut Mean Time to Diagnosis (MTTD) by 58% with zero unapproved production mutations and bounded per-incident token cost.',
    features: [
      'Hard maxSteps and token budget enforcement per incident',
      'Strict separation of read-only vs state-mutating MCP tools',
      'Dry-run remediation preview requiring explicit human sign-off',
      'Replayable incident timeline for blameless post-mortems',
    ],
    folderStructure: `mcp-incident-orchestrator/
├── src/
│   ├── toolRegistry.ts
│   └── stateGraph.ts
└── README.md`,
    readmeMarkdown: `# Multi-Agent MCP Incident Triage & Runbook Orchestrator

Real-time P1 triage combining fast read-only diagnostics with strict loop budgets and human-approved remediation.`,
    files: [
      {
        filename: 'src/toolRegistry.ts',
        language: 'typescript',
        content: `export type ToolAccess = 'read-only' | 'mutating-requires-approval';

export interface McpToolSpec {
  name: string;
  access: ToolAccess;
  description: string;
}

export const INCIDENT_TOOLS: McpToolSpec[] = [
  { name: 'fetch_p95_metrics', access: 'read-only', description: 'Inspect endpoint latency and error rates' },
  { name: 'tail_error_logs', access: 'read-only', description: 'Retrieve recent 5xx stack traces' },
  { name: 'rollback_deployment', access: 'mutating-requires-approval', description: 'Revert active release after operator sign-off' },
];`,
      },
    ],
  },
  {
    id: 'tpl-finops-latency-guard',
    title: 'Cloud Cost Anomaly & P95 Latency Circuit-Breaker Guard',
    tagline: 'Real-time SRE/FinOps telemetry engine detecting runaway AI/cloud spend, retry storms, and P95 latency spikes with automatic failover.',
    category: 'Real-Time Scenarios · SRE & FinOps',
    difficulty: 'Intermediate',
    role: 'Cloud Reliability & FinOps Engineer',
    stack: ['TypeScript', 'Node.js', 'Express', 'Observability'],
    problem:
      'Traffic spikes and upstream 503 slowdowns trigger retry storms that inflate cloud/LLM bills by 4x while degrading P95 latency for every active user.',
    solution:
      'Implemented a lightweight sliding-window P95 tracker, hourly cost-anomaly detector, and 2-minute circuit breaker routing overloaded calls to a fast fallback tier.',
    architecture:
      'API Middleware -> Rolling Latency & Token Ring Buffer -> Anomaly Detector -> Circuit Breaker (Primary vs Fast Fallback).',
    impactMetrics:
      'Eliminated 503 cascades under 5x load spikes, lowered P95 recovery latency from 35s to 2.1s, and reduced wasted retry spend by 42%.',
    features: [
      'Rolling P50/P95/P99 latency computation with bounded memory',
      'Automatic primary-to-fallback circuit breaker with cooldown window',
      'Hourly token and cloud spend anomaly threshold alerts',
      'Zero external infrastructure dependencies',
    ],
    folderStructure: `finops-latency-guard/
├── src/
│   ├── circuitBreaker.ts
│   └── anomalyDetector.ts
└── README.md`,
    readmeMarkdown: `# Cloud Cost Anomaly & P95 Latency Circuit-Breaker Guard

Keep production services fast and cost-predictable during upstream high-demand spikes and traffic surges.`,
    files: [
      {
        filename: 'src/circuitBreaker.ts',
        language: 'typescript',
        content: `export class FailoverCircuitBreaker {
  private openUntil = 0;
  constructor(private readonly cooldownMs = 120_000) {}

  shouldUseFallback(): boolean {
    return Date.now() < this.openUntil;
  }

  recordUpstreamFailure(): void {
    this.openUntil = Date.now() + this.cooldownMs;
  }
}`,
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
