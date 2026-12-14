import { CourseItem } from '../types';

export const CURATED_COURSES: CourseItem[] = [
  {
    id: 'course-applied-ai-agents',
    title: 'Applied AI & Agentic Systems Engineering',
    subtitle:
      'Master structured outputs, RAG retrieval pipelines, tool-calling agents, guardrails, and evaluation harnesses for production AI.',
    category: 'AI Engineering',
    level: 'Intermediate',
    estimatedHours: '8 hrs',
    modules: [
      {
        id: 'mod-ai-1',
        title: 'Module 1: Structured Outputs & Reliable Prompt Engineering',
        objective: 'Turn unpredictable LLM text into strictly typed JSON contracts safe for production backends.',
        lessons: [
          {
            id: 'les-ai-1-1',
            title: 'JSON Schema Contracts & Deterministic Validation',
            duration: '20 min',
            summary:
              'Why free-form LLM text breaks downstream software and how schema-enforced outputs + runtime validation eliminate parsing bugs.',
            contentMarkdown: `Production AI engineering starts with treating the model as a probabilistic component inside a deterministic system.

1. Define an explicit output schema before writing a prompt. Every downstream consumer (database, UI, webhook) expects exact types, enums, and bounds.
2. Separate system instructions (role, rules, refusal criteria) from untrusted user input so prompt injection cannot silently override constraints.
3. Always validate model output on the server with Pydantic or Zod, and implement a bounded retry (max 1–2 retries) or human-in-the-loop fallback when confidence is low.
4. Track token usage, latency P95, and schema failure rates as first-class operational metrics.`,
            codeExample: `import { z } from 'zod';

export const TicketTriageSchema = z.object({
  category: z.enum(['billing', 'bug', 'access', 'feature']),
  severity: z.enum(['P1', 'P2', 'P3']),
  confidence: z.number().min(0).max(1),
  nextAction: z.string().min(10),
});

export function routeTriage(rawJson: unknown) {
  const parsed = TicketTriageSchema.parse(rawJson);
  if (parsed.confidence < 0.8) {
    return { route: 'human_review', payload: parsed };
  }
  return { route: 'auto_dispatch', payload: parsed };
}`,
            keyTakeaways: [
              'Always enforce strict JSON schemas and validate on the server before writing to a database.',
              'Use confidence thresholds to route uncertain outputs to human review.',
              'Keep system instructions cleanly separated from user-supplied text.',
            ],
            quiz: {
              id: 'q-ai-1-1',
              question: 'What is the safest way to handle low-confidence LLM classifications in an enterprise workflow?',
              options: [
                'Increase the model temperature until it sounds more confident',
                'Route outputs below a defined confidence threshold to a human-in-the-loop review queue',
                'Skip JSON validation to avoid runtime errors',
                'Retry indefinitely in a while(true) loop',
              ],
              correctIndex: 1,
              explanation:
                'Confidence gating with human-in-the-loop fallback prevents silent automation errors while keeping high-confidence traffic fast.',
            },
          },
          {
            id: 'les-ai-1-2',
            title: 'Hybrid RAG Retrieval & Grounded Citations',
            duration: '25 min',
            summary:
              'Design chunking strategies, combine lexical + semantic search, and measure Recall@K before tuning prompts.',
            contentMarkdown: `Most RAG quality bugs are retrieval bugs, not prompt bugs. If the right context chunk never enters the prompt window, even the strongest LLM will guess or hallucinate.

1. Structure-Aware Chunking: Split documents along semantic boundaries (Markdown headings, paragraphs, code blocks) rather than arbitrary character slices. Keep parent heading metadata on every chunk.
2. Hybrid Retrieval: Combine BM25/keyword search (great for exact error codes, IDs, and acronyms) with dense vector embeddings (great for conceptual similarity) using Reciprocal Rank Fusion (RRF).
3. Grounded Citation Policy: Instruct the model to attach chunk IDs to every factual claim and explicitly refuse when the retrieved chunks do not answer the question.
4. Evaluation First: Maintain 30–50 golden questions and measure Recall@5 (retrieval) separately from Faithfulness (generation).`,
            codeExample: `export function reciprocalRankFusion(
  lexicalRank: string[],
  vectorRank: string[],
  k = 60
): { id: string; score: number }[] {
  const scores = new Map<string, number>();
  lexicalRank.forEach((id, idx) => {
    scores.set(id, (scores.get(id) ?? 0) + 1 / (k + idx + 1));
  });
  vectorRank.forEach((id, idx) => {
    scores.set(id, (scores.get(id) ?? 0) + 1 / (k + idx + 1));
  });
  return Array.from(scores.entries())
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score);
}`,
            keyTakeaways: [
              'Evaluate retrieval (Recall@K) separately from answer generation (Faithfulness).',
              'Hybrid search (BM25 + embeddings) handles both exact identifiers and conceptual queries.',
              'Preserve document titles and section headings inside each chunk.',
            ],
            quiz: {
              id: 'q-ai-1-2',
              question: 'Why does Hybrid Search (BM25 + Vector Embeddings) outperform vector-only search in technical docs?',
              options: [
                'Vector search cannot run on cloud servers',
                'Lexical search catches exact error codes, SKUs, and acronyms while embeddings capture semantic meaning',
                'BM25 removes the need for chunking completely',
                'Hybrid search eliminates all LLM token costs',
              ],
              correctIndex: 1,
              explanation:
                'Dense embeddings can blur exact tokens like error codes (e.g., ERR_4092), whereas BM25 matches them precisely.',
            },
          },
        ],
      },
      {
        id: 'mod-ai-2',
        title: 'Module 2: Tool-Calling Agents, Guardrails & Evals',
        objective: 'Build safe multi-step agents with explicit tool permissions, loop budgets, and automated regression tests.',
        lessons: [
          {
            id: 'les-ai-2-1',
            title: 'Agent Loop Budgets, Idempotent Tools & Audit Logs',
            duration: '25 min',
            summary:
              'Prevent runaway costs and unsafe mutations by designing idempotent tools, step caps, and explicit approval checkpoints.',
            contentMarkdown: `An AI agent is simply an LLM running in a bounded loop with access to typed tools.

1. Bounded Execution: Always enforce a max_steps limit (e.g., 5–8 turns) and total timeout so the agent cannot loop forever on a failing tool.
2. Read vs. Write Separation: Allow read-only tools (search, fetch, calculate) freely, but require explicit human approval or dry-run validation before write tools (send email, update billing, delete records).
3. Idempotency Keys: Pass a deterministic request ID to every state-changing tool so retries never double-charge or send duplicate messages.
4. Structured Trace Logging: Log every tool input, output, latency, and model decision so failures are reproducible in seconds.`,
            codeExample: `export async function runBoundedAgent(
  goal: string,
  stepFn: (state: string[]) => Promise<{ done: boolean; output: string }>,
  maxSteps = 5
) {
  const trace: string[] = [\`GOAL: \${goal}\`];
  for (let step = 1; step <= maxSteps; step++) {
    const res = await stepFn(trace);
    trace.push(\`STEP \${step}: \${res.output}\`);
    if (res.done) return { status: 'completed', trace };
  }
  return { status: 'max_steps_reached', trace };
}`,
            keyTakeaways: [
              'Cap every agent loop with max_steps and request timeouts.',
              'Gate write/destructive tools behind confirmation or dry-run checks.',
              'Design every write tool with idempotency keys to survive network retries.',
            ],
            quiz: {
              id: 'q-ai-2-1',
              question: 'Which safeguard directly prevents an agent from triggering duplicate payments during a network retry?',
              options: [
                'Increasing the prompt length',
                'Idempotency keys on state-changing tool calls',
                'Switching to dark mode',
                'Removing all step logs',
              ],
              correctIndex: 1,
              explanation:
                'Idempotency keys ensure the downstream service executes a given logical operation at most once even if retried.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-ai-1',
        title: 'Citation-Verified Runbook RAG Assistant',
        difficulty: 'Intermediate',
        description:
          'Build an engineering runbook assistant that ingests Markdown docs, performs hybrid search, outputs grounded answers with exact chunk citations, and scores itself on a 10-question eval suite.',
        stack: ['TypeScript', 'Node.js', 'React', 'Zod', 'Gemini API'],
        acceptanceCriteria: [
          'Chunks Markdown by H2/H3 headers while preserving metadata',
          'Implements hybrid lexical + semantic ranking (RRF)',
          'Refuses gracefully when retrieved chunks lack evidence',
          'Includes an automated eval script printing Recall@3 & Faithfulness',
        ],
        freeAiPrompt:
          'Scaffold a TypeScript Citation-Verified Runbook RAG Assistant with a Markdown chunker, Reciprocal Rank Fusion retriever, strict citation JSON schema, and a 10-case evaluation runner.',
        selfCodedGuide:
          'Step 1: Write chunkMarkdown() preserving headings. Step 2: Implement BM25 + RRF ranking in retriever.ts. Step 3: Build a clean React search UI displaying inline chunk citations. Step 4: Add a CLI eval script and push to Git.',
      },
      {
        id: 'cproj-ai-2',
        title: 'Confidence-Gated Support & Invoice Triage Agent',
        difficulty: 'Beginner',
        description:
          'Create a bounded AI triage service that extracts structured fields from incoming support/invoice text, auto-approves high-confidence items, and routes ambiguous cases to a review queue.',
        stack: ['Python', 'FastAPI', 'Pydantic', 'Pytest', 'Docker'],
        acceptanceCriteria: [
          'Validates all outputs with strict Pydantic models',
          'Routes items with confidence < 0.85 to human review',
          'Logs structured JSON traces for every triage decision',
          'Includes unit tests covering edge cases and malformed inputs',
        ],
        freeAiPrompt:
          'Scaffold a Python FastAPI Confidence-Gated Triage Agent with Pydantic schemas, human-in-the-loop routing logic, audit logging, and Pytest tests.',
        selfCodedGuide:
          'Step 1: Define InputPayload & TriageDecision Pydantic models. Step 2: Write routing & retry middleware. Step 3: Expose /v1/triage and /v1/review-queue endpoints. Step 4: Write 5 Pytest tests and deploy repo to GitHub.',
      },
    ],
  },
  {
    id: 'course-rpa-to-python-api',
    title: 'Python Automation & RPA to Production APIs',
    subtitle:
      'Bridge attended RPA skills into resilient Python microservices, REST APIs, async job queues, and automated testing.',
    category: 'Automation & Backend',
    level: 'Beginner',
    estimatedHours: '6 hrs',
    modules: [
      {
        id: 'mod-py-1',
        title: 'Module 1: From UI Scripts to API-First Automation',
        objective: 'Replace brittle screen-scraping workflows with fast, testable Python HTTP clients and FastAPI endpoints.',
        lessons: [
          {
            id: 'les-py-1-1',
            title: 'Resilient HTTP Automation with Retries & Backoff',
            duration: '20 min',
            summary:
              'Why API-first automation runs 20x faster than UI bots and how exponential backoff + timeouts prevent flaky jobs.',
            contentMarkdown: `When transitioning from Attended RPA (UiPath, Blue Prism, Automation Anywhere) to Python backend engineering, your biggest superpower is already understanding enterprise workflows, exceptions, and SLAs.

1. Prefer APIs over UI clicks whenever an endpoint exists—API calls survive UI redesigns and run in milliseconds.
2. Always configure explicit connect/read timeouts. A missing timeout can hang a worker forever.
3. Use exponential backoff with jitter for transient 429 (rate limit) and 5xx errors, while failing fast on 400/401/403 client errors.
4. Separate pure business logic from HTTP I/O so you can unit-test rules without touching external servers.`,
            codeExample: `import time
import random

def call_with_backoff(fn, max_attempts=3, base_delay=0.5):
    for attempt in range(1, max_attempts + 1):
        try:
            return fn()
        except TransientError:
            if attempt == max_attempts:
                raise
            jitter = random.uniform(0, 0.2)
            time.sleep(base_delay * (2 ** (attempt - 1)) + jitter)`,
            keyTakeaways: [
              'Always set explicit network timeouts on every HTTP call.',
              'Retry transient 429/5xx errors with exponential backoff + jitter; fail fast on 4xx.',
              'Keep business validation separate from I/O for clean unit testing.',
            ],
            quiz: {
              id: 'q-py-1-1',
              question: 'Which HTTP status code should generally NOT be automatically retried with backoff?',
              options: ['429 Too Many Requests', '503 Service Unavailable', '400 Bad Request', '504 Gateway Timeout'],
              correctIndex: 2,
              explanation:
                '400 Bad Request indicates invalid input from the client; retrying the exact same payload will fail again.',
            },
          },
        ],
      },
      {
        id: 'mod-py-2',
        title: 'Module 2: FastAPI Services, Queues & Observability',
        objective: 'Package your automation as a clean, documented REST service with health probes and structured logs.',
        lessons: [
          {
            id: 'les-py-2-1',
            title: 'FastAPI Contracts, Health Probes & Structured Logging',
            duration: '25 min',
            summary:
              'Build self-documenting APIs with automatic OpenAPI docs, correlation IDs, and clean error handlers.',
            contentMarkdown: `Packaging an automation script as a FastAPI service turns a personal script into a team-ready microservice.

1. Request & Response Models: FastAPI uses Pydantic models to validate inputs and generate interactive Swagger docs (/docs) automatically.
2. Correlation IDs: Attach a unique job_id or request_id to every log line so you can trace a single transaction across retries and queues.
3. Health Endpoints: Provide /health (liveness) and /ready (dependency check) so orchestrators like Docker or Cloud Run know when your service is healthy.`,
            codeExample: `from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Automation Dispatch API")

class JobRequest(BaseModel):
    job_id: str
    vendor: str
    amount: float

@app.post("/v1/jobs")
def submit_job(req: JobRequest):
    return {"accepted": True, "job_id": req.job_id, "status": "queued"}`,
            keyTakeaways: [
              'FastAPI + Pydantic gives automatic validation and OpenAPI documentation.',
              'Include correlation/job IDs in structured JSON logs.',
              'Expose /health and /ready endpoints for container orchestrators.',
            ],
            quiz: {
              id: 'q-py-2-1',
              question: 'Why do production APIs include a correlation/request ID in every log entry?',
              options: [
                'To increase log file size',
                'To trace all steps of a single job or user request across services and retries',
                'To replace authentication tokens',
                'To encrypt JSON payloads',
              ],
              correctIndex: 1,
              explanation:
                'Correlation IDs let engineers filter logs for one exact transaction during incident debugging.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-py-1',
        title: 'ERP Webhook & Batch Reconciliation Microservice',
        difficulty: 'Intermediate',
        description:
          'Build a FastAPI service that ingests vendor CSV/JSON batches, reconciles totals against expected PO records, flags mismatches, and exports an audit report.',
        stack: ['Python', 'FastAPI', 'Pydantic', 'SQLite', 'Pytest'],
        acceptanceCriteria: [
          'Ingests batch payloads via POST /v1/reconcile with full validation',
          'Detects missing POs, duplicate invoice IDs, and amount variance > 1%',
          'Generates structured JSON + CSV discrepancy reports',
          'Passes 100% of unit tests in CI',
        ],
        freeAiPrompt:
          'Scaffold a Python FastAPI ERP Batch Reconciliation Microservice with Pydantic schemas, duplicate/variance detection engine, and Pytest test suite.',
        selfCodedGuide:
          'Step 1: Create schemas for Invoice & PurchaseOrder. Step 2: Implement pure reconciliation function returning matched & flagged rows. Step 3: Wrap with FastAPI endpoints and Pytest cases.',
      },
    ],
  },
  {
    id: 'course-fullstack-ts-react',
    title: 'Full-Stack TypeScript & React Architecture',
    subtitle:
      'Build fast, accessible, type-safe web apps with modular state, route code-splitting, Express APIs, and security-by-default.',
    category: 'Full-Stack Web',
    level: 'Intermediate',
    estimatedHours: '7 hrs',
    modules: [
      {
        id: 'mod-fs-1',
        title: 'Module 1: Modular React Architecture & Performance',
        objective: 'Keep large SPAs crisp and fast with clean state ownership, lazy route splitting, and accessible UI patterns.',
        lessons: [
          {
            id: 'les-fs-1-1',
            title: 'Route Code-Splitting & Clean Component Boundaries',
            duration: '20 min',
            summary:
              'Prevent bloated initial JS bundles and tangled prop drilling using React.lazy, Suspense, and focused feature pages.',
            contentMarkdown: `As web apps grow beyond 5–6 features, bundling every view into one monolithic file slows initial load and makes maintenance painful.

1. One Page, One Job: Separate distinct workflows onto dedicated URL-synced pages instead of cramming 4 unrelated tools into one crowded screen.
2. React.lazy + Suspense: Dynamically import heavy pages (canvases, code editors, audio engines) so the initial route loads in milliseconds.
3. Derived State Over Duplicate State: Compute totals, filtered lists, and progress percentages with useMemo instead of manually syncing duplicate state variables.`,
            codeExample: `import React, { Suspense } from 'react';

const ProjectsPage = React.lazy(() =>
  import('./ProjectsStudioView').then((m) => ({ default: m.ProjectsStudioView }))
);

export function RouteShell() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading studio…</div>}>
      <ProjectsPage />
    </Suspense>
  );
}`,
            keyTakeaways: [
              'Split heavy feature routes with React.lazy and Suspense.',
              'Give every major workflow its own dedicated, unclustered page.',
              'Derive computed values with useMemo rather than duplicating state.',
            ],
            quiz: {
              id: 'q-fs-1-1',
              question: 'What is the primary benefit of wrapping heavy route views in React.lazy()?',
              options: [
                'It disables TypeScript type checking',
                'It splits code into on-demand chunks so the initial page loads faster',
                'It automatically creates a SQL database',
                'It removes the need for CSS',
              ],
              correctIndex: 1,
              explanation:
                'Code-splitting defers downloading and parsing JavaScript for secondary routes until the user navigates to them.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-fs-1',
        title: 'Type-Safe Team Sprint & Release Tracker',
        difficulty: 'Intermediate',
        description:
          'Design a clean React + Express workspace with role permissions, search/filter views, keyboard shortcuts, and JSON/CSV export.',
        stack: ['React', 'TypeScript', 'Tailwind CSS', 'Express', 'Vite'],
        acceptanceCriteria: [
          'Shared TypeScript interfaces between frontend and backend',
          'Lazy-loaded dedicated pages for Board, Analytics, and Settings',
          'Server-side input validation and clean error handling',
          'Deployed to GitHub with CI lint & build check',
        ],
        freeAiPrompt:
          'Scaffold a Type-Safe Team Sprint & Release Tracker in React, TypeScript, and Express with clean REST endpoints and modular views.',
        selfCodedGuide:
          'Step 1: Define shared Task & Sprint types. Step 2: Build Express CRUD routes with validation. Step 3: Build React pages with React.lazy() and Tailwind styling. Step 4: Push to Git.',
      },
    ],
  },
  {
    id: 'course-system-design-git-cicd',
    title: 'System Design, Cloud & Git Version Control Mastery',
    subtitle:
      'Learn production Git workflows, branching strategies, CI/CD pipelines, caching, rate limiting, and zero-downtime cloud deployments.',
    category: 'Cloud & System Design',
    level: 'Advanced',
    estimatedHours: '6 hrs',
    modules: [
      {
        id: 'mod-sys-1',
        title: 'Module 1: Professional Git Workflows & CI/CD Pipelines',
        objective: 'Ship clean pull requests, semantic commits, and automated quality gates on GitHub, GitLab, or Bitbucket.',
        lessons: [
          {
            id: 'les-sys-1-1',
            title: 'Trunk-Based Branching, Conventional Commits & Protected Main',
            duration: '20 min',
            summary:
              'Adopt the exact Git workflow expected by senior engineering teams and automate lint/test checks on every push.',
            contentMarkdown: `Your Git history is a living resume. Hiring managers regularly inspect commit quality, README clarity, and CI workflows before scheduling final rounds.

1. Never commit secrets (.env, API keys, service account JSONs). Always keep a .env.example template and strict .gitignore.
2. Use Conventional Commits (feat:, fix:, refactor:, docs:, test:) so your changelog and PR history read clearly.
3. Keep branches short-lived (1–2 days) and merge via Pull Requests backed by automated CI checks (lint, typecheck, unit tests, build).
4. Write a crisp README featuring: Problem, Architecture diagram, Local setup in 3 commands, and Live Demo / Screenshots.`,
            codeExample: `# Clean feature branch workflow
git checkout -b feat/rate-limiter-middleware
git add src/rateLimiter.ts tests/rateLimiter.test.ts
git commit -m "feat(api): add token-bucket rate limiter with RFC headers"
git push -u origin feat/rate-limiter-middleware`,
            keyTakeaways: [
              'Keep .env and secrets strictly ignored; publish .env.example instead.',
              'Use Conventional Commits and short-lived feature branches.',
              'Automate lint, typecheck, and build verification via CI on every PR.',
            ],
            quiz: {
              id: 'q-sys-1-1',
              question: 'Which file should be committed to Git to document required environment variables safely?',
              options: ['.env.production with real passwords', '.env.example with placeholder values', 'private-key.pem', 'node_modules/'],
              correctIndex: 1,
              explanation:
                '.env.example documents every required variable name without exposing real credentials.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-sys-1',
        title: 'Production API Gateway with Rate Limiter & CI Pipeline',
        difficulty: 'Advanced',
        description:
          'Implement a token-bucket rate limiter + circuit breaker wrapped in Docker with a complete GitHub Actions CI pipeline and benchmark script.',
        stack: ['TypeScript', 'Node.js', 'Docker', 'GitHub Actions'],
        acceptanceCriteria: [
          'Token-bucket limiter enforcing per-client quotas with Retry-After headers',
          '3-state circuit breaker protecting flaky upstream calls',
          'Multi-stage Dockerfile + passing GitHub Actions workflow',
          'Published to GitHub/GitLab with architecture README',
        ],
        freeAiPrompt:
          'Scaffold a TypeScript API Gateway with a Token-Bucket Rate Limiter, 3-state Circuit Breaker, Dockerfile, and GitHub Actions CI workflow.',
        selfCodedGuide:
          'Step 1: Implement TokenBucket & CircuitBreaker classes. Step 2: Add Express middleware & health endpoint. Step 3: Write Dockerfile and .github/workflows/ci.yml. Step 4: Push to Git.',
      },
    ],
  },
];
