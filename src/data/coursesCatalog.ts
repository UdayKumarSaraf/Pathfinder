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
  {
    id: 'course-git-github-foundations',
    title: 'Git, GitHub & Modern Developer Foundations',
    subtitle:
      'Start from scratch with repositories, commits, branches, pull requests, clean READMEs, and safe secret management.',
    category: 'Developer Foundations',
    level: 'Beginner',
    estimatedHours: '4 hrs',
    modules: [
      {
        id: 'mod-git-beg-1',
        title: 'Module 1: Everyday Git Commits, Branching & Recovery',
        objective: 'Track changes confidently, isolate work on branches, and undo mistakes without losing code.',
        lessons: [
          {
            id: 'les-git-beg-1-1',
            title: 'Working Tree, Staging Area & Clean Commit History',
            duration: '15 min',
            summary:
              'Understand the three Git states and write small, atomic commits that teammates can review in seconds.',
            contentMarkdown: `Git manages your code across three areas: the Working Directory (files you edit), the Staging Area (changes queued for your next snapshot), and the Repository history (committed snapshots).

1. Check status before every commit with git status and git diff so unintended files never slip in.
2. Stage focused changes (git add src/feature.ts) instead of dumping unrelated edits into one giant commit.
3. Write descriptive commit messages in imperative mood (e.g., "feat: add level filter to course catalog").
4. Always create a .gitignore file on day one to exclude node_modules/, .env, and build artifacts.`,
            codeExample: `# Initialize a repo and make your first clean commit
git init -b main
git status
git add README.md src/
git commit -m "feat: add initial project scaffold and README"
git log --oneline -n 5`,
            keyTakeaways: [
              'Review git status and git diff before committing.',
              'Keep each commit small and focused on one logical change.',
              'Always ignore .env and dependency folders with .gitignore.',
            ],
            quiz: {
              id: 'q-git-beg-1-1',
              question: 'Which Git command lets you inspect unstaged line-by-line changes before running git add?',
              options: ['git push', 'git diff', 'git init', 'git tag'],
              correctIndex: 1,
              explanation:
                'git diff shows exact line additions and removals in your working tree compared to the staging area.',
            },
          },
          {
            id: 'les-git-beg-1-2',
            title: 'Feature Branches, Pull Requests & Resolving Conflicts',
            duration: '20 min',
            summary:
              'Work cleanly on feature branches, open clear pull requests, and resolve merge conflicts calmly.',
            contentMarkdown: `Never develop risky changes directly on main. Feature branches let you experiment freely while keeping main always deployable.

1. Create a branch per task: git checkout -b feat/user-profile.
2. Sync frequently with main (git fetch origin && git merge origin/main) to keep conflicts tiny.
3. When a merge conflict occurs, Git marks both versions between <<<<<<< and >>>>>>> — pick the right code, remove the markers, test locally, and commit.`,
            codeExample: `# Safe feature branch flow
git checkout -b feat/search-filter
# ... edit and test ...
git add .
git commit -m "feat: add difficulty level filter"
git push -u origin feat/search-filter`,
            keyTakeaways: [
              'Use one short-lived branch per feature or bug fix.',
              'Sync with main regularly to minimize merge conflicts.',
              'Always run tests locally after resolving any conflict.',
            ],
            quiz: {
              id: 'q-git-beg-1-2',
              question: 'Why do engineering teams use short-lived feature branches instead of pushing directly to main?',
              options: [
                'To make repositories slower',
                'To isolate changes for code review and automated CI checks before merging',
                'Because Git only allows commits on branches named feat',
                'To avoid writing commit messages',
              ],
              correctIndex: 1,
              explanation:
                'Feature branches protect main so every change is reviewed and passes CI tests before shipping.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-git-beg-1',
        title: 'Personal Developer Handbook & Starter CLI Repo',
        difficulty: 'Beginner',
        description:
          'Build a clean starter repository with semantic commits, a structured README, .gitignore, .env.example, and a Pull Request checklist template.',
        stack: ['Git', 'GitHub', 'Markdown', 'Shell'],
        acceptanceCriteria: [
          'Includes clean .gitignore and .env.example files',
          'At least 4 clear atomic commits across a feature branch merged into main',
          'Structured README with setup steps and architecture notes',
        ],
        freeAiPrompt:
          'Scaffold a beginner-friendly Developer Handbook & Starter CLI repository with clean README, .gitignore, PR template, and starter script.',
        selfCodedGuide:
          'Step 1: Initialize repo and add .gitignore. Step 2: Create README.md and starter script on a feature branch. Step 3: Merge to main and push to GitHub.',
      },
    ],
  },
  {
    id: 'course-web-rest-api-basics',
    title: 'Modern Web, JavaScript & REST API Essentials',
    subtitle:
      'Build interactive web apps from zero — learn HTTP requests, JSON APIs, async/await, error handling, and responsive layouts.',
    category: 'Full-Stack Web',
    level: 'Beginner',
    estimatedHours: '5 hrs',
    modules: [
      {
        id: 'mod-web-beg-1',
        title: 'Module 1: HTTP, JSON & Async JavaScript Fundamentals',
        objective: 'Fetch real API data reliably with loading states, error boundaries, and clean typed parsing.',
        lessons: [
          {
            id: 'les-web-beg-1-1',
            title: 'REST Methods, Status Codes & Fetch with Error Handling',
            duration: '20 min',
            summary:
              'Master GET, POST, PATCH, DELETE and learn why checking response.ok prevents silent bugs.',
            contentMarkdown: `Almost every modern web and mobile app talks to a backend over HTTP using JSON payloads.

1. HTTP Verbs: GET reads data, POST creates resources, PUT/PATCH updates them, and DELETE removes them.
2. Status Codes: 2xx means success, 4xx means client input/auth issue (400, 401, 403, 404), and 5xx means server failure.
3. Fetch Gotcha: Browser fetch() only rejects on network failures — it does NOT throw on 404 or 500! Always check if (!res.ok) before parsing JSON.`,
            codeExample: `export async function fetchTaskList(apiUrl: string) {
  const res = await fetch(apiUrl, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(\`Request failed with status \${res.status}\`);
  }
  return (await res.json()) as { id: string; title: string; done: boolean }[];
}`,
            keyTakeaways: [
              'Always verify res.ok when using fetch() before reading JSON.',
              'Handle loading, empty, and error UI states explicitly.',
              'Keep API calls in a dedicated client module separate from UI components.',
            ],
            quiz: {
              id: 'q-web-beg-1-1',
              question: 'What happens when browser fetch() receives an HTTP 404 response?',
              options: [
                'It automatically throws an exception',
                'It resolves normally with res.ok === false and res.status === 404',
                'It retries 5 times automatically',
                'It reloads the entire browser tab',
              ],
              correctIndex: 1,
              explanation:
                'fetch() only rejects on network errors; HTTP error status codes resolve with res.ok set to false.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-web-beg-1',
        title: 'Responsive Habit & API Bookmark Dashboard',
        difficulty: 'Beginner',
        description:
          'Create a clean, mobile-friendly web dashboard that fetches public REST data, filters items in real time, and persists favorites locally.',
        stack: ['HTML', 'Tailwind CSS', 'TypeScript', 'REST API'],
        acceptanceCriteria: [
          'Responsive layout across mobile and desktop viewports',
          'Explicit loading, empty, and error states for API calls',
          'Live search filter and localStorage bookmark persistence',
        ],
        freeAiPrompt:
          'Scaffold a beginner-friendly Responsive Habit & API Bookmark Dashboard using TypeScript and Tailwind CSS with clean fetch error handling.',
        selfCodedGuide:
          'Step 1: Build a typed fetch helper checking res.ok. Step 2: Render loading/error/data states. Step 3: Add search filter and localStorage favorites.',
      },
    ],
  },
  {
    id: 'course-sql-data-foundations',
    title: 'SQL, Relational Data & Analytics Foundations',
    subtitle:
      'Learn schema design, JOINs, GROUP BY analytics, safe parameterized queries, and indexing fundamentals from day one.',
    category: 'Data & Analytics',
    level: 'Beginner',
    estimatedHours: '4.5 hrs',
    modules: [
      {
        id: 'mod-sql-beg-1',
        title: 'Module 1: Queries, Joins & Parameterized Safety',
        objective: 'Query multi-table business datasets accurately and avoid SQL injection vulnerabilities.',
        lessons: [
          {
            id: 'les-sql-beg-1-1',
            title: 'INNER vs LEFT JOIN, Aggregations & Parameterized Queries',
            duration: '20 min',
            summary:
              'Combine normalized tables without dropping rows and keep user inputs strictly parameterized.',
            contentMarkdown: `Relational databases power most production software because they enforce data integrity and fast reporting.

1. INNER JOIN returns only rows that match in both tables; LEFT JOIN keeps every row from the left table even when no match exists on the right.
2. Use GROUP BY with COUNT, SUM, and AVG to build dashboard KPIs, and filter aggregated groups with HAVING.
3. Never build SQL strings by concatenating user input — always pass bind parameters ($1, ?) so user text can never execute as SQL.`,
            codeExample: `-- Monthly revenue per active customer (safe parameterized filter)
SELECT
  c.customer_name,
  COUNT(o.id) AS total_orders,
  COALESCE(SUM(o.amount_cents), 0) / 100.0 AS total_spent_usd
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE c.created_at >= $1
GROUP BY c.id, c.customer_name
ORDER BY total_spent_usd DESC;`,
            keyTakeaways: [
              'Choose LEFT JOIN when you want to keep parent records with zero child matches.',
              'Use COALESCE to convert NULL aggregates into clean zero defaults.',
              'Always use parameterized queries ($1 / ?) to prevent SQL injection.',
            ],
            quiz: {
              id: 'q-sql-beg-1-1',
              question: 'Which JOIN should you use to list all customers including those who have placed zero orders?',
              options: ['INNER JOIN', 'LEFT JOIN', 'CROSS JOIN', 'SELF JOIN'],
              correctIndex: 1,
              explanation:
                'LEFT JOIN preserves every row from the left table (customers) and fills unmatched order columns with NULL.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-sql-beg-1',
        title: 'SaaS Revenue & Cohort SQL Analytics Pack',
        difficulty: 'Beginner',
        description:
          'Design a 4-table relational schema (users, plans, invoices, events) and write verified SQL KPI queries for MRR, churn, and active retention.',
        stack: ['SQL', 'PostgreSQL', 'SQLite', 'Data Modeling'],
        acceptanceCriteria: [
          'Normalized schema with primary/foreign keys and timestamps',
          'Accurate MRR, active-user, and unpaid-invoice queries',
          '100% parameterized query examples with seed dataset',
        ],
        freeAiPrompt:
          'Scaffold a SaaS Revenue & Cohort SQL Analytics Pack with schema DDL, sample seed data, and parameterized KPI queries.',
        selfCodedGuide:
          'Step 1: Define tables with foreign keys. Step 2: Insert 20 sample records. Step 3: Write LEFT JOIN and GROUP BY queries for revenue and retention.',
      },
    ],
  },
  {
    id: 'course-docker-cloud-cicd',
    title: 'Docker, Cloud Containers & Automated CI/CD',
    subtitle:
      'Bridge development and production with multi-stage Dockerfiles, environment parity, health checks, and GitHub Actions.',
    category: 'Cloud & DevOps',
    level: 'Intermediate',
    estimatedHours: '6 hrs',
    modules: [
      {
        id: 'mod-dock-mid-1',
        title: 'Module 1: Multi-Stage Containers & Cloud Run Readiness',
        objective: 'Ship small, secure, fast-starting container images that scale to zero and pass health checks.',
        lessons: [
          {
            id: 'les-dock-mid-1-1',
            title: 'Multi-Stage Docker Builds & Non-Root Security',
            duration: '25 min',
            summary:
              'Cut container image size by 70%+, run as a non-root user, and expose fast liveness endpoints.',
            contentMarkdown: `Shipping your build toolchain (compilers, devDependencies, source caches) into production bloats images and expands attack surface.

1. Multi-Stage Builds: Use a builder stage to compile TypeScript/Vite assets, then copy only dist/ and production dependencies into a slim runtime image.
2. Layer Caching: Copy package.json and package-lock.json BEFORE copying source code so npm ci stays cached on code-only edits.
3. Non-Root Execution: Switch to a non-root USER (like node) before CMD so container breakouts cannot gain root privileges.
4. Bind to 0.0.0.0 and respect process.env.PORT for Cloud Run, Render, and Kubernetes compatibility.`,
            codeExample: `FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]`,
            keyTakeaways: [
              'Use multi-stage Dockerfiles to keep production images lean and fast.',
              'Copy lockfiles before source code to maximize build cache hits.',
              'Always run production containers as a non-root user.',
            ],
            quiz: {
              id: 'q-dock-mid-1-1',
              question: 'Why should package.json and package-lock.json be copied before the rest of your source code in a Dockerfile?',
              options: [
                'Docker refuses to run npm ci otherwise',
                'So Docker can reuse the cached dependency layer when only application code changes',
                'To include .env secrets in the image',
                'To skip compiling TypeScript',
              ],
              correctIndex: 1,
              explanation:
                'Ordering dependency installation before copying app code lets Docker skip reinstalling packages on every code edit.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-dock-mid-1',
        title: 'Zero-Downtime Containerized API + CI Pipeline',
        difficulty: 'Intermediate',
        description:
          'Containerize a Node/TypeScript service with a multi-stage Dockerfile, /api/health probe, and automated GitHub Actions lint + build + Docker check.',
        stack: ['Docker', 'GitHub Actions', 'Node.js', 'Cloud Run'],
        acceptanceCriteria: [
          'Multi-stage Dockerfile running as non-root user',
          'Health endpoint verifying process readiness under 50ms',
          'CI workflow automatically running lint, test, and container build',
        ],
        freeAiPrompt:
          'Scaffold a containerized Node/TypeScript microservice with a multi-stage non-root Dockerfile, /api/health endpoint, and GitHub Actions CI workflow.',
        selfCodedGuide:
          'Step 1: Add /api/health route binding 0.0.0.0:PORT. Step 2: Write two-stage Alpine Dockerfile. Step 3: Add .github/workflows/ci.yml and verify locally.',
      },
    ],
  },
  {
    id: 'course-distributed-systems-scale',
    title: 'Distributed Systems, High-Scale Architecture & Reliability',
    subtitle:
      'Expert-level patterns for idempotent APIs, event-driven backpressure, distributed caching, SLO budgets, and graceful degradation.',
    category: 'Cloud & System Design',
    level: 'Advanced',
    estimatedHours: '8 hrs',
    modules: [
      {
        id: 'mod-dist-pro-1',
        title: 'Module 1: Idempotency, Outbox Pattern & Backpressure',
        objective: 'Guarantee safe retries and zero silent data corruption across unreliable networks.',
        lessons: [
          {
            id: 'les-dist-pro-1-1',
            title: 'Idempotency Keys & Transactional Outbox Delivery',
            duration: '30 min',
            summary:
              'Prevent double-charges and lost events when networks drop mid-request between databases and message brokers.',
            contentMarkdown: `In distributed systems, networks fail after a server commits a write but before the client receives HTTP 200. When the client retries, non-idempotent APIs duplicate side effects.

1. Idempotency Keys: Require clients to pass an Idempotency-Key UUID header on mutating endpoints. Persist the key + response hash atomically alongside the domain write so retries return the exact original outcome.
2. Dual-Write Bug: Writing to PostgreSQL and then publishing to Kafka/PubSub without a transaction can leave state out of sync if the process crashes between the two calls.
3. Transactional Outbox: Insert the domain row AND an outbox_events row in the same database transaction; a background relay polls and publishes events with at-least-once delivery.`,
            codeExample: `export async function handleIdempotentWrite<T>(
  key: string,
  store: Map<string, T>,
  execute: () => Promise<T>
): Promise<{ replayed: boolean; result: T }> {
  const existing = store.get(key);
  if (existing !== undefined) {
    return { replayed: true, result: existing };
  }
  const result = await execute();
  store.set(key, result);
  return { replayed: false, result };
}`,
            keyTakeaways: [
              'Require Idempotency-Key headers on every retryable financial or state-mutating endpoint.',
              'Avoid naive dual writes between databases and message brokers.',
              'Use the Transactional Outbox pattern with idempotent consumers.',
            ],
            quiz: {
              id: 'q-dist-pro-1-1',
              question: 'What problem does the Transactional Outbox pattern solve?',
              options: [
                'Slow CSS rendering on mobile browsers',
                'Inconsistency caused when a database write succeeds but publishing the follow-up event to a queue fails',
                'Choosing between REST and GraphQL',
                'Compressing image uploads',
              ],
              correctIndex: 1,
              explanation:
                'Writing the event into an outbox table inside the same DB transaction eliminates partial dual-write failures.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-dist-pro-1',
        title: 'Idempotent Ledger & Event Outbox Processor',
        difficulty: 'Advanced',
        description:
          'Build an expert-grade payment/credit ledger supporting Idempotency-Key deduplication, transactional outbox relay, dead-letter queue handling, and load test benchmarks.',
        stack: ['TypeScript', 'PostgreSQL', 'Redis', 'Event Queues'],
        acceptanceCriteria: [
          'Concurrent duplicate requests with the same Idempotency-Key execute exactly once',
          'Outbox worker retries failed deliveries with exponential backoff and DLQ routing',
          'Includes p50/p95/p99 latency benchmark and failure-mode runbook',
        ],
        freeAiPrompt:
          'Scaffold an expert-level Idempotent Ledger & Transactional Outbox Processor in TypeScript with retry backoff, DLQ handling, and concurrency tests.',
        selfCodedGuide:
          'Step 1: Model ledger + idempotency + outbox tables. Step 2: Implement atomic transaction handler. Step 3: Build relay worker with DLQ and concurrency tests.',
      },
    ],
  },
  {
    id: 'course-enterprise-ai-security-evals',
    title: 'Enterprise Multi-Agent AI, Security Hardening & Evals',
    subtitle:
      'Pro-level LLM engineering: prompt-injection defense, RBAC tool scoping, golden eval pipelines, model routing, and full audit trails.',
    category: 'AI Engineering',
    level: 'Advanced',
    estimatedHours: '7.5 hrs',
    modules: [
      {
        id: 'mod-ai-pro-1',
        title: 'Module 1: Agent Security Boundaries & Deterministic Evals',
        objective: 'Deploy multi-agent workflows with zero unauthorized tool execution and measurable regression gates.',
        lessons: [
          {
            id: 'les-ai-pro-1-1',
            title: 'Least-Privilege Tool Scoping & Prompt-Injection Defense',
            duration: '30 min',
            summary:
              'Never trust LLM outputs to enforce authorization — enforce RBAC and parameter allowlists in deterministic server code.',
            contentMarkdown: `When an AI agent can read untrusted external content (emails, web pages, PDFs) AND call tools, indirect prompt injection becomes a critical security risk.

1. Server-Side Authorization Only: Every tool invocation must verify the authenticated user's real role/tenant ID in backend code — never accept userId or role solely from model arguments.
2. Action Classification: Separate read-only tools from state-mutating tools; require explicit user confirmation before destructive or external-send actions.
3. Golden Eval Suites: Run automated evals on every prompt or model update measuring JSON validity, citation groundedness, refusal accuracy on adversarial prompts, and P95 latency.`,
            codeExample: `export interface ToolContext {
  authenticatedUserId: string;
  role: 'owner' | 'member' | 'guest';
}

export function authorizeToolCall(
  ctx: ToolContext,
  toolName: 'read_notes' | 'delete_workspace' | 'admin_config'
): void {
  if (toolName === 'admin_config' && ctx.role !== 'owner') {
    throw new Error('403 Forbidden: owner privileges required');
  }
  if (toolName === 'delete_workspace' && ctx.role === 'guest') {
    throw new Error('403 Forbidden: guests cannot delete workspaces');
  }
}`,
            keyTakeaways: [
              'Enforce RBAC and tenant isolation deterministically in server code, never via prompt instructions alone.',
              'Gate destructive agent actions behind explicit user confirmation.',
              'Automate regression and adversarial eval suites before deploying prompt changes.',
            ],
            quiz: {
              id: 'q-ai-pro-1-1',
              question: 'Where must role-based access control (RBAC) be enforced when an AI agent invokes backend tools?',
              options: [
                'Only inside the system prompt text',
                'Deterministically in server-side tool execution code using verified session identity',
                'In a browser localStorage flag',
                'Inside the model temperature parameter',
              ],
              correctIndex: 1,
              explanation:
                'Prompts can be bypassed via prompt injection; only server-side enforcement against verified user identity is secure.',
            },
          },
        ],
      },
    ],
    projects: [
      {
        id: 'cproj-ai-pro-1',
        title: 'Guardrailed Multi-Agent Router & Automated Eval Harness',
        difficulty: 'Advanced',
        description:
          'Build a production-grade agent orchestrator with RBAC tool guards, fast/reasoning model routing, injection test fixtures, and CI eval scorecards.',
        stack: ['TypeScript', 'Gemini API', 'Zod', 'Security Evals'],
        acceptanceCriteria: [
          'Enforces server-side RBAC on every tool call with audit logging',
          'Routes simple queries to low-latency Flash and complex reasoning appropriately',
          'Automated eval runner scoring >= 95% on schema validity and injection resistance',
        ],
        freeAiPrompt:
          'Scaffold an Enterprise Multi-Agent Router & Automated Eval Harness in TypeScript with RBAC tool authorization, Zod schemas, and adversarial eval tests.',
        selfCodedGuide:
          'Step 1: Define typed tool registry with RBAC middleware. Step 2: Implement model router + fallback. Step 3: Build CLI eval runner over 25 golden + adversarial test cases.',
      },
    ],
  },
];

