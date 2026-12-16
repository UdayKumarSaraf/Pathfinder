export type LexiconRoleTag =
  | 'ai'
  | 'rpa'
  | 'cloud'
  | 'fullstack'
  | 'data'
  | 'product'
  | 'leadership';

export interface ActionVerbEntry {
  verb: string;
  roleTags: LexiconRoleTag[];
  bestFor: string;
  exampleBullet: string;
}

export interface ActionVerbCategory {
  id: string;
  title: string;
  competencySummary: string;
  formulaPattern: string;
  harvardPrinciple: string;
  verbs: ActionVerbEntry[];
}

export interface WeakVerbReplacement {
  id: string;
  weakPhrase: string;
  whyAvoid: string;
  strongAlternatives: string[];
  beforeExample: string;
  afterExample: string;
}

export interface ClicheEntry {
  id: string;
  phrase: string;
  whyAvoid: string;
  groundedReplacementHint: string;
  rewriteExample: string;
}

export interface RoleKeywordItem {
  term: string;
  institution: 'Harvard OCS' | 'O*NET' | 'WEF 2025' | 'IEEE/ACM/ISO' | 'SHRM/PMI';
  whyItMatters: string;
}

export interface RoleKeywordPack {
  id: string;
  roleTitle: string;
  matchPatterns: string[];
  synonyms: string[];
  powerVerbs: string[];
  coreTechnical: RoleKeywordItem[];
  architectureSystems: RoleKeywordItem[];
  impactDelivery: RoleKeywordItem[];
  complianceGovernance: RoleKeywordItem[];
}

export interface RegionalAtsPlaybook {
  id: string;
  regionLabel: string;
  portals: string;
  cvLengthTarget: string;
  keyParsersRules: string[];
  availabilityTokens: string[];
  formatMandates: string[];
}

export interface WritingFrameworkGuide {
  id: string;
  title: string;
  targetUseCase: string;
  lengthOrScoreTarget: string;
  coreFormula: string;
  checklistRules: string[];
}

export interface LexiconTextAuditResult {
  wordCount: number;
  lineCount: number;
  quantifiedLineCount: number;
  metricRatioPct: number;
  strongVerbsFound: { verb: string; category: string }[];
  weakOpenersFound: WeakVerbReplacement[];
  clichesFound: ClicheEntry[];
  matchedRolePackId: string;
  matchedRolePackTitle: string;
  matchedRoleKeywords: RoleKeywordItem[];
  missingRoleKeywords: RoleKeywordItem[];
  recommendedPowerVerbs: string[];
  communicationScore: number;
  topFixes: string[];
  processKeywordsFound?: string[];
}

export interface PdfExtendedVerbGroup {
  id: string;
  title: string;
  sources: string;
  verbs: string[];
}

export interface DomainProcessBank {
  id: 'wmu-management' | 'wmu-it';
  title: string;
  sourceLabel: string;
  advisoryNote: string;
  terms: string[];
  overusedTraitWarnings: string[];
}

export interface RecruiterFieldBenchmark {
  id: string;
  source: string;
  headlineMetric: string;
  summary: string;
  actionableRules: string[];
}

// ============================================================================
// 1. HARVARD OCS & EXECUTIVE ACTION VERBS (8 COMPETENCY CATEGORIES, 160+ VERBS)
// ============================================================================
export const ACTION_VERB_CATEGORIES: ActionVerbCategory[] = [
  {
    id: 'leadership',
    title: 'Leadership, Vision & Strategic Ownership',
    competencySummary:
      'Demonstrates executive accountability, multi-team alignment, and end-to-end program sponsorship without passive delegation language.',
    formulaPattern: 'Leadership Verb + Team/Program Scope + Quantified Strategic Outcome',
    harvardPrinciple: 'Harvard OCS recommends leading senior bullets with ownership verbs rather than helper verbs.',
    verbs: [
      {
        verb: 'Spearheaded',
        roleTags: ['leadership', 'ai', 'product', 'cloud'],
        bestFor: 'First-of-its-kind initiatives, migrations, or strategic pivots',
        exampleBullet:
          'Spearheaded company-wide migration from legacy RPA scripts to LLM-assisted document pipelines, cutting manual exception handling by 58%.',
      },
      {
        verb: 'Directed',
        roleTags: ['leadership', 'product', 'cloud'],
        bestFor: 'Managing cross-functional engineers, budgets, or vendor tracks',
        exampleBullet:
          'Directed a 9-person cross-functional squad across SRE and backend teams to hit 99.98% uptime across 14 enterprise accounts.',
      },
      {
        verb: 'Orchestrated',
        roleTags: ['leadership', 'ai', 'cloud', 'rpa'],
        bestFor: 'Coordinating multi-system workflows, agents, or release cutovers',
        exampleBullet:
          'Orchestrated zero-downtime cutover of 320+ automated bots into containerized Python microservices across 3 cloud regions.',
      },
      {
        verb: 'Championed',
        roleTags: ['leadership', 'product', 'ai'],
        bestFor: 'Driving engineering standards, evaluation gates, or accessibility adoption',
        exampleBullet:
          'Championed automated LLM regression evaluation gates in CI/CD, preventing 14 prompt-drift regressions prior to production release.',
      },
      {
        verb: 'Pioneered',
        roleTags: ['leadership', 'ai', 'rpa'],
        bestFor: 'Introducing greenfield capabilities or new architectures',
        exampleBullet:
          'Pioneered retrieval-augmented troubleshooting assistants for Tier-2 engineers, shrinking mean time to resolution (MTTR) by 41%.',
      },
      {
        verb: 'Scaled',
        roleTags: ['leadership', 'fullstack', 'cloud', 'ai'],
        bestFor: 'Growing throughput, users, pipelines, or enterprise adoption',
        exampleBullet:
          'Scaled internal agentic document triage from 1 pilot department to 18 global business units processing 120K+ requests/month.',
      },
      {
        verb: 'Transformed',
        roleTags: ['leadership', 'rpa', 'product'],
        bestFor: 'High-impact operational or career-track turnarounds',
        exampleBullet:
          'Transformed brittle UI-scraped workflows into resilient API-first AI orchestrations, eliminating 1,400 hours of monthly maintenance.',
      },
      {
        verb: 'Governed',
        roleTags: ['leadership', 'cloud', 'ai'],
        bestFor: 'Security guardrails, SLA compliance, and architecture review boards',
        exampleBullet:
          'Governed enterprise AI data-boundary policies and SOC 2 access controls across 6 customer-facing RAG deployments.',
      },
      {
        verb: 'Steered',
        roleTags: ['leadership', 'product'],
        bestFor: 'Executive stakeholder alignment and roadmap trade-offs',
        exampleBullet:
          'Steered quarterly platform prioritization across VP Engineering and Sales leads, accelerating enterprise onboarding by 3 weeks.',
      },
      {
        verb: 'Mobilized',
        roleTags: ['leadership', 'product'],
        bestFor: 'Rapid incident response or cross-team taskforces',
        exampleBullet:
          'Mobilized 4 engineering pods during a critical vendor deprecation to ship an OAuth 2.1 replacement 10 days ahead of cutoff.',
      },
      {
        verb: 'Established',
        roleTags: ['leadership', 'cloud', 'fullstack'],
        bestFor: 'Creating runbooks, SLOs, observability baselines, or hiring bars',
        exampleBullet:
          'Established production OpenTelemetry tracing standards across 19 services, reducing blind-spot alert fatigue by 47%.',
      },
      {
        verb: 'Owned',
        roleTags: ['leadership', 'ai', 'fullstack', 'product'],
        bestFor: 'End-to-end accountability from customer discovery to production SLA',
        exampleBullet:
          'Owned forward-deployed customer integration end-to-end, delivering 4 enterprise pilots into annual contracts within 90 days.',
      },
      {
        verb: 'Consolidated',
        roleTags: ['leadership', 'cloud', 'rpa'],
        bestFor: 'Unifying fragmented tools, pipelines, or duplicate accounts',
        exampleBullet:
          'Consolidated 7 redundant monitoring and queueing stacks into one unified event pipeline, saving $84K/year.',
      },
      {
        verb: 'Chartered',
        roleTags: ['leadership', 'product'],
        bestFor: 'Launching new committees, guilds, or reliability programs',
        exampleBullet:
          'Chartered the weekly AI Evaluation & Guardrails review, cutting hallucination rates in financial summaries below 0.8%.',
      },
      {
        verb: 'Aligned',
        roleTags: ['leadership', 'product'],
        bestFor: 'Bridging conflicting engineering, product, and compliance goals',
        exampleBullet:
          'Aligned InfoSec, Legal, and ML Engineering on PII redaction contracts, unblocking enterprise go-live 4 weeks early.',
      },
      {
        verb: 'Restructured',
        roleTags: ['leadership', 'fullstack'],
        bestFor: 'Reorganizing codebases, backlog triage, or support tiers',
        exampleBullet:
          'Restructured the monolithic intake queue into prioritized SLA lanes, cutting urgent ticket breach rates from 14% to 1.2%.',
      },
      {
        verb: 'Sponsored',
        roleTags: ['leadership', 'product'],
        bestFor: 'Backing architectural modernization or team upskilling',
        exampleBullet:
          'Sponsored internal TypeScript & Python testing guild adoption across 25 developers, raising critical-path coverage to 88%.',
      },
      {
        verb: 'Anchored',
        roleTags: ['leadership', 'fullstack', 'ai'],
        bestFor: 'Serving as lead technical owner during ambiguous deliveries',
        exampleBullet:
          'Anchored field engineering architecture for 3 regulated banking deployments with zero post-launch severity-1 incidents.',
      },
      {
        verb: 'Drove',
        roleTags: ['leadership', 'product', 'ai'],
        bestFor: 'Short, punchy ownership over adoption, velocity, or KPI lift',
        exampleBullet:
          'Drove self-serve portal adoption from 22% to 79% within two quarters by redesigning onboarding error recovery.',
      },
      {
        verb: 'Headed',
        roleTags: ['leadership', 'cloud', 'rpa'],
        bestFor: 'Heading functional pods, automation Centers of Excellence, or SRE rotations',
        exampleBullet:
          'Headed the Intelligent Automation Center of Excellence across 14 enterprise processes delivering $420K annualized savings.',
      },
    ],
  },
  {
    id: 'engineering',
    title: 'Systems Architecture & Software Engineering',
    competencySummary:
      'Signals hands-on system design, production build quality, reliability, and maintainability recognized by IEEE/ACM and bar-raiser interviewers.',
    formulaPattern: 'Build Verb + Component/Protocol + Scale/Reliability Result',
    harvardPrinciple: 'Specify the exact technical mechanism ("via Redis", "using OAuth 2.1") before the outcome.',
    verbs: [
      {
        verb: 'Architected',
        roleTags: ['fullstack', 'cloud', 'ai', 'data'],
        bestFor: 'End-to-end distributed systems, API boundaries, or multi-tenant design',
        exampleBullet:
          'Architected a multi-tenant event-driven backend using FastAPI, Redis Streams, and PostgreSQL handling 4,500 req/min at p95 < 110ms.',
      },
      {
        verb: 'Engineered',
        roleTags: ['fullstack', 'ai', 'cloud', 'data'],
        bestFor: 'Production codebases, resilient integrations, and performance fixes',
        exampleBullet:
          'Engineered idempotent webhook ingestion and dead-letter replay workers, recovering 100% of transient partner API failures.',
      },
      {
        verb: 'Built',
        roleTags: ['fullstack', 'ai', 'rpa'],
        bestFor: 'Clear, direct delivery of tools, SDKs, or customer-facing apps',
        exampleBullet:
          'Built a React + TypeScript forward-deployed diagnostics console used by 60+ field engineers to inspect live agent traces.',
      },
      {
        verb: 'Designed',
        roleTags: ['fullstack', 'cloud', 'data', 'product'],
        bestFor: 'Schemas, state machines, API contracts, and modular interfaces',
        exampleBullet:
          'Designed versioned JSON schema validation contracts between client portals and backend LLM extractors, cutting 400 errors by 92%.',
      },
      {
        verb: 'Refactored',
        roleTags: ['fullstack', 'data'],
        bestFor: 'Eliminating technical debt, coupling, or memory leaks',
        exampleBullet:
          'Refactored a 12K-line synchronous billing worker into typed async tasks, reducing peak container memory consumption by 61%.',
      },
      {
        verb: 'Modularized',
        roleTags: ['fullstack', 'rpa', 'ai'],
        bestFor: 'Splitting monoliths into reusable packages or shared libraries',
        exampleBullet:
          'Modularized authentication, rate-limiting, and audit logging into shared TypeScript middleware adopted by 8 internal services.',
      },
      {
        verb: 'Containerized',
        roleTags: ['cloud', 'fullstack', 'ai'],
        bestFor: 'Dockerizing services and standardizing reproducible deployments',
        exampleBullet:
          'Containerized Python inference workers with multi-stage Docker builds, trimming image size from 2.4 GB to 380 MB.',
      },
      {
        verb: 'Deployed',
        roleTags: ['cloud', 'ai', 'fullstack'],
        bestFor: 'Shipping workloads to AWS, GCP, Azure, Kubernetes, or edge runtimes',
        exampleBullet:
          'Deployed autoscaling FastAPI microservices on AWS ECS with canary rollouts, achieving zero rollback incidents over 6 months.',
      },
      {
        verb: 'Migrated',
        roleTags: ['cloud', 'rpa', 'fullstack', 'data'],
        bestFor: 'Moving databases, cloud providers, RPA platforms, or auth schemes',
        exampleBullet:
          'Migrated 1.8M customer records from legacy SQL Server to partitioned PostgreSQL with zero data loss and 4x faster reads.',
      },
      {
        verb: 'Provisioned',
        roleTags: ['cloud'],
        bestFor: 'Infrastructure-as-Code (Terraform, CDK, Bicep) environments',
        exampleBullet:
          'Provisioned reproducible staging and production VPC topologies using Terraform modules, cutting environment setup from 3 days to 18 minutes.',
      },
      {
        verb: 'Integrated',
        roleTags: ['fullstack', 'rpa', 'ai'],
        bestFor: 'Connecting ERPs, CRMs, OAuth providers, LLM APIs, or payment webhooks',
        exampleBullet:
          'Integrated Salesforce, SAP OData APIs, and Slack approval workflows to automate quote-to-cash reconciliations in real time.',
      },
      {
        verb: 'Hardened',
        roleTags: ['cloud', 'fullstack', 'ai'],
        bestFor: 'Zero-trust posture, input sanitization, RBAC, and secrets governance',
        exampleBullet:
          'Hardened API gateway endpoints with strict JWT audience checks, parameterized queries, and CSP headers, passing third-party pentesting cleanly.',
      },
      {
        verb: 'Decoupled',
        roleTags: ['fullstack', 'cloud', 'ai'],
        bestFor: 'Breaking tight service dependencies via queues or interfaces',
        exampleBullet:
          'Decoupled PDF OCR ingestion from user-facing HTTP requests via async job queues, dropping UI wait times from 19s to 240ms.',
      },
      {
        verb: 'Standardized',
        roleTags: ['fullstack', 'cloud', 'rpa'],
        bestFor: 'Enforcing lint rules, telemetry schemas, or CI templates',
        exampleBullet:
          'Standardized OpenAPI contract tests and structured JSON logging across 11 repositories, halving cross-team integration bugs.',
      },
      {
        verb: 'Debugged',
        roleTags: ['fullstack', 'cloud', 'ai'],
        bestFor: 'Root-causing race conditions, memory leaks, or distributed latency spikes',
        exampleBullet:
          'Debugged intermittent connection-pool exhaustion under burst load, restoring 99.99% checkout availability.',
      },
      {
        verb: 'Shipped',
        roleTags: ['fullstack', 'product', 'ai'],
        bestFor: 'Fast, outcome-focused product delivery',
        exampleBullet:
          'Shipped bilingual voice and transcript coaching workflows in 3 weeks, lifting weekly active user retention by 28%.',
      },
      {
        verb: 'Maintained',
        roleTags: ['cloud', 'fullstack'],
        bestFor: 'Only use when paired with uptime, SLA, or upgrade metrics',
        exampleBullet:
          'Maintained 99.97% SLA across 14 production microservices handling 2.1M daily API transactions with automated failover.',
      },
      {
        verb: 'Configured',
        roleTags: ['cloud', 'rpa'],
        bestFor: 'SD-WAN, IAM policies, Kubernetes HPA, or CI/CD runners',
        exampleBullet:
          'Configured SD-WAN failover policies and Zero-Trust firewall rules across 22 branch offices with sub-second failover.',
      },
      {
        verb: 'Implemented',
        roleTags: ['fullstack', 'ai', 'cloud', 'data'],
        bestFor: 'Translating specifications, RFCs, or compliance controls into working code',
        exampleBullet:
          'Implemented hybrid BM25 + dense-vector retrieval with citation verification, boosting grounded answer accuracy from 71% to 94%.',
      },
      {
        verb: 'Overhauled',
        roleTags: ['fullstack', 'cloud', 'rpa'],
        bestFor: 'Major architectural upgrades to slow or brittle components',
        exampleBullet:
          'Overhauled legacy cron-based ETL scripts into incremental event pipelines, cutting daily warehouse sync time from 4 hours to 11 minutes.',
      },
    ],
  },
  {
    id: 'ai-automation',
    title: 'AI, Agents, Automation & Data Pipelines',
    competencySummary:
      'High-signal verbs tailored for Applied AI, Forward Deployed Engineering (FDE), Agentic Workflows, RAG, Evaluation, and RPA-to-AI transitions.',
    formulaPattern: 'AI/Data Verb + Pipeline/Eval Technique + Accuracy, Latency, or Hours Saved',
    harvardPrinciple: 'Prove engineering rigor over hype: highlight evaluations, guardrails, latency, and cost-per-task.',
    verbs: [
      {
        verb: 'Grounded',
        roleTags: ['ai', 'data'],
        bestFor: 'RAG citation pipelines, schema-constrained LLM outputs, and enterprise search',
        exampleBullet:
          'Grounded customer-support LLM responses in verified Confluence & Jira vector indices, cutting hallucinated policy answers by 89%.',
      },
      {
        verb: 'Evaluated',
        roleTags: ['ai', 'data', 'product'],
        bestFor: 'LLM-as-a-judge benchmarks, golden datasets, and regression harnesses',
        exampleBullet:
          'Evaluated 4 frontier models against a 450-case golden rubric dataset, balancing accuracy (+11%) and token cost (-42%).',
      },
      {
        verb: 'Automated',
        roleTags: ['rpa', 'ai', 'cloud', 'fullstack'],
        bestFor: 'End-to-end operational workflows, CI checks, and multi-system orchestration',
        exampleBullet:
          'Automated invoice triage across email, OCR, and SAP ERP using Python agents + UiPath fallback, saving 620 staff-hours/month.',
      },
      {
        verb: 'Synthesized',
        roleTags: ['ai', 'data', 'product'],
        bestFor: 'Combining multi-source documents, logs, or transcripts into structured insight',
        exampleBullet:
          'Synthesized multi-modal PDF specs, codebases, and call transcripts into interactive knowledge graphs with source citations.',
      },
      {
        verb: 'Fine-Tuned',
        roleTags: ['ai', 'data'],
        bestFor: 'Adapting models, rerankers, or embeddings for domain terminology',
        exampleBullet:
          'Fine-tuned domain-specific embedding and reranker models on 35K support tickets, improving top-3 recall by 19%.',
      },
      {
        verb: 'Vectorized',
        roleTags: ['ai', 'data'],
        bestFor: 'Chunking strategies, pgvector/Pinecone indexing, and semantic retrieval',
        exampleBullet:
          'Vectorized 900K+ technical manual pages with overlapping structural chunking and metadata filters for sub-150ms retrieval.',
      },
      {
        verb: 'Instrumented',
        roleTags: ['ai', 'cloud', 'fullstack'],
        bestFor: 'Prompt telemetry, token accounting, latency tracing, and drift alerts',
        exampleBullet:
          'Instrumented step-level trace logging and hallucination scoring across production agents, cutting silent tool-call errors by 64%.',
      },
      {
        verb: 'Calibrated',
        roleTags: ['ai', 'data'],
        bestFor: 'Confidence thresholds, human-in-the-loop (HITL) routing, and rubric scoring',
        exampleBullet:
          'Calibrated confidence-based human-in-the-loop escalation thresholds so 78% of clean claims auto-settle with 99.4% precision.',
      },
      {
        verb: 'Parsed',
        roleTags: ['ai', 'data', 'rpa'],
        bestFor: 'Extracting structured JSON from messy PDFs, tables, or scanned docs',
        exampleBullet:
          'Parsed unstructured multi-page bills of lading into strict JSON schemas with 97.6% field-level extraction accuracy.',
      },
      {
        verb: 'Benchmarked',
        roleTags: ['ai', 'cloud', 'data'],
        bestFor: 'Comparing latency, throughput, recall, or cost across architectures',
        exampleBullet:
          'Benchmarked semantic caching and prompt compression strategies across 10K live queries, reducing monthly LLM spend by 37%.',
      },
      {
        verb: 'Productionized',
        roleTags: ['ai', 'data', 'fullstack'],
        bestFor: 'Taking notebook prototypes to fault-tolerant production APIs',
        exampleBullet:
          'Productionized an experimental RAG notebook into a containerized FastAPI service with retries, rate limits, and PII redaction.',
      },
      {
        verb: 'Extracted',
        roleTags: ['data', 'ai', 'rpa'],
        bestFor: 'ETL/ELT ingestion, entity extraction, and unstructured document mining',
        exampleBullet:
          'Extracted and normalized vendor tax, line-item, and SLA terms across 45K PDF contracts into BigQuery.',
      },
      {
        verb: 'Ingested',
        roleTags: ['data', 'ai'],
        bestFor: 'Streaming Kafka/PubSub pipelines and batch warehouse loaders',
        exampleBullet:
          'Ingested 12M daily clickstream events into Snowflake via dbt incremental models with automated schema-drift checks.',
      },
      {
        verb: 'Distilled',
        roleTags: ['ai', 'data'],
        bestFor: 'Compressing heavy workflows into faster, cheaper specialized models',
        exampleBullet:
          'Distilled classification prompts into a low-latency 1.5B router model, cutting classification latency from 1.9s to 95ms.',
      },
      {
        verb: 'Curated',
        roleTags: ['ai', 'data', 'product'],
        bestFor: 'Building eval suites, training datasets, or canonical playbooks',
        exampleBullet:
          'Curated a 600-example adversarial edge-case test suite validating agent resilience against prompt injection and malformed inputs.',
      },
      {
        verb: 'Validated',
        roleTags: ['ai', 'data', 'fullstack'],
        bestFor: 'Guardrails, schema enforcement, data quality assertions, and A/B tests',
        exampleBullet:
          'Validated deterministic JSON outputs with Pydantic/Zod fallback repairs, eliminating downstream parser crashes.',
      },
      {
        verb: 'Simulated',
        roleTags: ['ai', 'cloud'],
        bestFor: 'Load testing, multi-turn user/agent evals, and disaster drills',
        exampleBullet:
          'Simulated 5,000 concurrent multi-turn agent sessions pre-launch to verify rate-limit backoff and failover stability.',
      },
      {
        verb: 'Indexed',
        roleTags: ['data', 'ai'],
        bestFor: 'Hybrid search, PostgreSQL GIN/HNSW tuning, and knowledge bases',
        exampleBullet:
          'Indexed 2.4M engineering docs with hybrid HNSW + full-text Postgres indexes, cutting p95 search latency to 68ms.',
      },
      {
        verb: 'Routed',
        roleTags: ['ai', 'cloud'],
        bestFor: 'Dynamic model routing, traffic splitting, and SLA queuing',
        exampleBullet:
          'Routed simple summarization traffic to fast lite models while reserving reasoning models for complex synthesis, cutting spend 44%.',
      },
      {
        verb: 'Monitored',
        roleTags: ['cloud', 'ai', 'data'],
        bestFor: 'SLO dashboards, drift detection, and anomaly alerting',
        exampleBullet:
          'Monitored production token burn, tool-failure rates, and p99 latency via Grafana + OpenTelemetry alerts.',
      },
    ],
  },
  {
    id: 'impact-efficiency',
    title: 'Quantitative Impact, Cost & Reliability',
    competencySummary:
      'High-urgency outcome verbs prized by ATS parsers and hiring managers to anchor the "Z (Measurable Result)" half of XYZ bullets.',
    formulaPattern: 'Impact Verb + Business/Engineering Metric + Timeframe/Baseline',
    harvardPrinciple: 'At least 50% of experience bullets should carry concrete numbers, percentages, dollar impact, or time saved.',
    verbs: [
      {
        verb: 'Accelerated',
        roleTags: ['fullstack', 'ai', 'product', 'cloud'],
        bestFor: 'Shipping velocity, onboarding time, release cycles, or query speed',
        exampleBullet:
          'Accelerated customer pilot onboarding from 6 weeks to 9 days by building reusable Terraform + connector templates.',
      },
      {
        verb: 'Reduced',
        roleTags: ['cloud', 'fullstack', 'rpa', 'ai'],
        bestFor: 'Latency, cloud spend, incident volume, manual hours, or error rates',
        exampleBullet:
          'Reduced cloud inference spend by $6,800/month via semantic response caching and batched embedding jobs.',
      },
      {
        verb: 'Eliminated',
        roleTags: ['rpa', 'cloud', 'fullstack'],
        bestFor: 'Removing manual toil, single points of failure, or recurring bugs',
        exampleBullet:
          'Eliminated 100% of manual CSV reconciliation steps across finance ops, saving 28 hours every week.',
      },
      {
        verb: 'Slashed',
        roleTags: ['cloud', 'data', 'ai'],
        bestFor: 'Dramatic >=40% reductions in build time, query time, or cost',
        exampleBullet:
          'Slashed CI/CD test suite duration from 34 minutes to 6 minutes using parallel matrix runners and layer caching.',
      },
      {
        verb: 'Boosted',
        roleTags: ['ai', 'product', 'fullstack'],
        bestFor: 'Retrieval precision, conversion, test coverage, or throughput',
        exampleBullet:
          'Boosted automated claim straight-through processing rate from 54% to 86% across regional insurance lines.',
      },
      {
        verb: 'Saved',
        roleTags: ['rpa', 'cloud', 'leadership'],
        bestFor: 'Direct budget savings or engineering hours reclaimed',
        exampleBullet:
          'Saved $145K annually by retiring redundant RPA bot licenses in favor of serverless Python event workers.',
      },
      {
        verb: 'Cut',
        roleTags: ['fullstack', 'cloud', 'ai'],
        bestFor: 'Crisp, scannable reductions in latency, cold starts, or MTTR',
        exampleBullet:
          'Cut API p99 response time by 63% (890ms → 325ms) via Redis read-through caching and query index optimization.',
      },
      {
        verb: 'Maximized',
        roleTags: ['cloud', 'product', 'leadership'],
        bestFor: 'Resource utilization, GPU occupancy, or SLA uptime',
        exampleBullet:
          'Maximized batch inference GPU utilization from 38% to 81% using dynamic request micro-batching.',
      },
      {
        verb: 'Recovered',
        roleTags: ['cloud', 'rpa', 'fullstack'],
        bestFor: 'Failed jobs, lost revenue, stalled pilots, or incident postmortems',
        exampleBullet:
          'Recovered $310K in stalled enterprise renewals by resolving cross-region SSO timeout bugs ahead of Q4 audits.',
      },
      {
        verb: 'Stabilized',
        roleTags: ['cloud', 'fullstack', 'rpa'],
        bestFor: 'Taming flaky bots, high-churn clusters, or incident-prone services',
        exampleBullet:
          'Stabilized brittle legacy RPA invoice bots, raising unattended run completion rate from 71% to 98.5%.',
      },
      {
        verb: 'Mitigated',
        roleTags: ['cloud', 'ai', 'leadership'],
        bestFor: 'Security vulnerabilities, prompt-injection risks, or SLA breach exposure',
        exampleBullet:
          'Mitigated prompt-injection and PII leakage risks across 5 customer copilots through schema sandboxing and redaction middleware.',
      },
      {
        verb: 'Prevented',
        roleTags: ['cloud', 'ai', 'fullstack'],
        bestFor: 'Catching regressions, outages, or compliance violations pre-prod',
        exampleBullet:
          'Prevented 20+ breaking schema changes via automated contract tests and canary deployment health checks.',
      },
      {
        verb: 'Outperformed',
        roleTags: ['ai', 'data', 'product'],
        bestFor: 'Beating baseline SLAs, vendor benchmarks, or prior models',
        exampleBullet:
          'Outperformed third-party vendor OCR accuracy by 12 percentage points on handwritten logistics manifests.',
      },
      {
        verb: 'Compressed',
        roleTags: ['fullstack', 'cloud', 'product'],
        bestFor: 'Shortening timelines, payloads, token prompts, or deployment windows',
        exampleBullet:
          'Compressed enterprise PoC delivery timeline from 8 weeks to 14 days via pre-built connector kits.',
      },
      {
        verb: 'Streamlined',
        roleTags: ['rpa', 'product', 'fullstack'],
        bestFor: 'Removing handoffs and approval friction across workflows',
        exampleBullet:
          'Streamlined multi-step vendor onboarding from 9 manual email handoffs to a single self-serve validation portal.',
      },
      {
        verb: 'Reclaimed',
        roleTags: ['rpa', 'ai', 'cloud'],
        bestFor: 'Returning wasted developer, analyst, or compute capacity',
        exampleBullet:
          'Reclaimed 90+ engineering hours per sprint by automating release changelog generation and smoke verification.',
      },
      {
        verb: 'Protected',
        roleTags: ['cloud', 'leadership'],
        bestFor: 'Revenue retention, uptime SLAs, and regulated customer data',
        exampleBullet:
          'Protected 99.99% uptime SLA during 5x Black Friday traffic surges through predictive autoscaling.',
      },
      {
        verb: 'Lifted',
        roleTags: ['product', 'ai', 'fullstack'],
        bestFor: 'Activation, completion rates, CSAT, or search relevance',
        exampleBullet:
          'Lifted customer self-service resolution rate by 31 points after shipping citation-backed AI answers.',
      },
      {
        verb: 'Expanded',
        roleTags: ['leadership', 'product', 'cloud'],
        bestFor: 'Regional availability, enterprise coverage, or platform adoption',
        exampleBullet:
          'Expanded multi-region disaster recovery coverage across US-East, EU-Central, and APAC with RPO < 5 minutes.',
      },
      {
        verb: 'Doubled',
        roleTags: ['ai', 'fullstack', 'product'],
        bestFor: 'Concrete 2x throughput, velocity, or adoption wins',
        exampleBullet:
          'Doubled weekly shipping cadence across a 10-engineer squad by introducing feature flags and trunk-based CI checks.',
      },
    ],
  },
  {
    id: 'research-strategy',
    title: 'Research, Diagnostics & Analytical Strategy',
    competencySummary:
      'Demonstrates structured root-cause analysis, trade-off rigor, and evidence-based architecture decisions (WEF top core skill).',
    formulaPattern: 'Analytical Verb + Investigation/Dataset + Strategic Decision or Fix',
    harvardPrinciple: 'Show WHY you chose an architecture or model—not just that you ran a command.',
    verbs: [
      {
        verb: 'Diagnosed',
        roleTags: ['cloud', 'fullstack', 'ai', 'data'],
        bestFor: 'Latency bottlenecks, distributed bugs, or model failure modes',
        exampleBullet:
          'Diagnosed tail-latency spikes in Postgres vector queries caused by unindexed JSONB filters, restoring p95 under 85ms.',
      },
      {
        verb: 'Audited',
        roleTags: ['cloud', 'ai', 'leadership'],
        bestFor: 'Security posture, IAM permissions, cost anomalies, or ATS compliance',
        exampleBullet:
          'Audited 45 IAM roles and S3 bucket policies prior to ISO 27001 certification, closing 11 over-privileged service accounts.',
      },
      {
        verb: 'Investigated',
        roleTags: ['cloud', 'fullstack', 'data'],
        bestFor: 'Post-incidents, customer escalation traces, and anomalous drift',
        exampleBullet:
          'Investigated recurring overnight batch failures and eliminated silent memory OOM kills through streaming chunk reads.',
      },
      {
        verb: 'Formulated',
        roleTags: ['ai', 'product', 'leadership'],
        bestFor: 'Evaluation rubrics, rollout roadmaps, and pricing/cost models',
        exampleBullet:
          'Formulated an 8-metric AI readiness & ROI scorecard adopted by sales engineering for enterprise qualification.',
      },
      {
        verb: 'Modeled',
        roleTags: ['data', 'ai', 'cloud'],
        bestFor: 'Capacity forecasting, unit economics, and relational schemas',
        exampleBullet:
          'Modeled token usage and infra cost curves across 3 tiers of customer load, keeping gross margin above 76%.',
      },
      {
        verb: 'Forecasted',
        roleTags: ['cloud', 'data', 'product'],
        bestFor: 'Cloud capacity planning, FinOps budgets, and sprint predictability',
        exampleBullet:
          'Forecasted Q4 Kubernetes compute growth 6 weeks ahead, locking 1-year Savings Plans that trimmed AWS bills 24%.',
      },
      {
        verb: 'Mapped',
        roleTags: ['rpa', 'product', 'ai'],
        bestFor: 'Value-stream mapping, customer workflows, and RPA discovery',
        exampleBullet:
          'Mapped 19 end-to-end finance workflows to identify high-ROI automation candidates before writing code.',
      },
      {
        verb: 'Quantified',
        roleTags: ['product', 'data', 'leadership'],
        bestFor: 'Translating fuzzy pain points into dollar/hour business cases',
        exampleBullet:
          'Quantified $280K in annual exception-handling waste across claims intake to win executive sponsorship.',
      },
      {
        verb: 'Profiled',
        roleTags: ['fullstack', 'data', 'ai'],
        bestFor: 'CPU/memory flamegraphs, slow SQL queries, and browser bundle bloat',
        exampleBullet:
          'Profiled Python API workers under load, removing redundant serialization steps to boost RPS by 2.4x.',
      },
      {
        verb: 'Triaged',
        roleTags: ['cloud', 'fullstack', 'ai'],
        bestFor: 'On-call production escalations and customer-reported regressions',
        exampleBullet:
          'Triaged and resolved 95%+ of P1/P2 enterprise escalation tickets within SLA during weekly forward-deployed rotations.',
      },
      {
        verb: 'Assessed',
        roleTags: ['ai', 'cloud', 'leadership'],
        bestFor: 'Build-vs-buy vendor evaluations and migration feasibility checks',
        exampleBullet:
          'Assessed 5 vector database vendors against hybrid-filtering, RBAC, and latency benchmarks for regulated deployment.',
      },
      {
        verb: 'Deconstructed',
        roleTags: ['ai', 'product', 'rpa'],
        bestFor: 'Breaking complex legacy processes into testable microservices/agents',
        exampleBullet:
          'Deconstructed a monolithic 40-step RPA macro into 5 modular, retry-safe API steps.',
      },
      {
        verb: 'Discovered',
        roleTags: ['data', 'cloud', 'fullstack'],
        bestFor: 'Uncovering hidden bottlenecks, unmonitored cost leaks, or root causes',
        exampleBullet:
          'Discovered $3,900/month in orphaned NAT Gateway & unattached EBS volume spend during FinOps audit.',
      },
      {
        verb: 'Prioritized',
        roleTags: ['product', 'leadership'],
        bestFor: 'Backlog trade-offs under tight deadlines (Impact/Speed/RICE)',
        exampleBullet:
          'Prioritized customer reliability fixes over low-ROI UI requests, raising enterprise NPS from 34 to 58.',
      },
      {
        verb: 'Verified',
        roleTags: ['ai', 'cloud', 'fullstack'],
        bestFor: 'Security controls, backup restores, and ground-truth accuracy',
        exampleBullet:
          'Verified disaster recovery RTO/RPO targets quarterly via automated chaos-failover drills.',
      },
      {
        verb: 'Pinpointed',
        roleTags: ['fullstack', 'cloud', 'data'],
        bestFor: 'Isolating exact failure lines or conversion drop-offs',
        exampleBullet:
          'Pinpointed an N+1 ORM query causing 6-second dashboard loads and reduced it to a single indexed join (140ms).',
      },
    ],
  },
  {
    id: 'stakeholder-gtm',
    title: 'Stakeholder Alignment, Customer & GTM Influence',
    competencySummary:
      'Critical for Forward Deployed Engineers (FDE), Solutions Architects, Senior Engineers, and Product Leaders working directly with executives and clients.',
    formulaPattern: 'Influence Verb + Audience/Customer Tier + Commercial or Delivery Win',
    harvardPrinciple: 'Avoid vague "worked closely with teams"; name the decision, consensus, or revenue impact.',
    verbs: [
      {
        verb: 'Partnered',
        roleTags: ['ai', 'product', 'leadership', 'fullstack'],
        bestFor: 'Co-building directly with enterprise customers, Security, or Sales',
        exampleBullet:
          'Partnered with CTOs and VP Operations at 5 Fortune 500 pilots to scope and deploy custom AI workflows within 30 days.',
      },
      {
        verb: 'Negotiated',
        roleTags: ['leadership', 'product', 'cloud'],
        bestFor: 'API SLAs, scope trade-offs, security exceptions, or vendor pricing',
        exampleBullet:
          'Negotiated phased API schema contracts with 3 external partners, unblocking mobile release 3 weeks ahead of schedule.',
      },
      {
        verb: 'Influenced',
        roleTags: ['leadership', 'product', 'ai'],
        bestFor: 'Shaping product direction or executive buy-in without direct authority',
        exampleBullet:
          'Influenced VPs across Product and Compliance to adopt human-in-the-loop evals as a mandatory pre-GA gate.',
      },
      {
        verb: 'Presented',
        roleTags: ['ai', 'product', 'leadership'],
        bestFor: 'Executive architecture reviews, customer demos, and board readouts',
        exampleBullet:
          'Presented live AI architecture demos and ROI models to C-suite buyers, contributing to $1.2M in expansion ARR.',
      },
      {
        verb: 'Advised',
        roleTags: ['ai', 'cloud', 'leadership'],
        bestFor: 'Customer engineering advisory and technical pre/post-sales trust',
        exampleBullet:
          'Advised enterprise architecture boards on data residency, private VPC peering, and EU GDPR model isolation.',
      },
      {
        verb: 'Facilitated',
        roleTags: ['product', 'leadership', 'rpa'],
        bestFor: 'Design sprints, blameless postmortems, and discovery workshops',
        exampleBullet:
          'Facilitated weekly discovery workshops translating customer compliance bottlenecks into concrete sprint specs.',
      },
      {
        verb: 'Translated',
        roleTags: ['ai', 'product', 'rpa'],
        bestFor: 'Converting ambiguous business pain into clean engineering specs',
        exampleBullet:
          'Translated ambiguous logistics SLA complaints into deterministic retry state machines and executive dashboards.',
      },
      {
        verb: 'Liaised',
        roleTags: ['cloud', 'product', 'leadership'],
        bestFor: 'Bridging InfoSec, Legal, Customer Success, and Core Engineering',
        exampleBullet:
          'Liaised between InfoSec auditors and backend engineers to close 100% of SOC 2 Type II evidence requests on time.',
      },
      {
        verb: 'Co-authored',
        roleTags: ['ai', 'product', 'leadership'],
        bestFor: 'RFCs, architecture blueprints, whitepapers, or enterprise RFPs',
        exampleBullet:
          'Co-authored technical security & AI architecture responses for 8 enterprise RFPs, winning 5 six-figure contracts.',
      },
      {
        verb: 'Consulted',
        roleTags: ['ai', 'rpa', 'cloud'],
        bestFor: 'Forward-deployed discovery & customer workflow modernization',
        exampleBullet:
          'Consulted directly with clinical operations leads to deploy HIPAA-compliant intake triage without disrupting EHR workflows.',
      },
      {
        verb: 'Unblocked',
        roleTags: ['ai', 'fullstack', 'product'],
        bestFor: 'Resolving stalled integrations, approvals, or customer escalations',
        exampleBullet:
          'Unblocked 4 stalled enterprise deployments by shipping a custom SAML/OIDC identity mapper in 48 hours.',
      },
      {
        verb: 'Reconciled',
        roleTags: ['product', 'data', 'leadership'],
        bestFor: 'Resolving conflicting metrics, SLAs, or cross-team priorities',
        exampleBullet:
          'Reconciled conflicting Finance and Product attribution definitions into one single-source-of-truth dbt model.',
      },
      {
        verb: 'Persuaded',
        roleTags: ['leadership', 'product'],
        bestFor: 'Winning adoption of better engineering practices or scope cuts',
        exampleBullet:
          'Persuaded leadership to retire 3 low-adoption legacy widgets, freeing 2 engineers for core AI search.',
      },
      {
        verb: 'Delivered',
        roleTags: ['ai', 'fullstack', 'rpa', 'product'],
        bestFor: 'Closing commitments on time and within customer expectations',
        exampleBullet:
          'Delivered 6 custom enterprise workflow integrations on schedule with >92% end-user weekly adoption.',
      },
    ],
  },
  {
    id: 'mentorship-enablement',
    title: 'Mentorship, Documentation & Team Enablement',
    competencySummary:
      'Proves multiplier impact—turning individual knowledge into scalable playbooks, runbooks, and stronger engineers.',
    formulaPattern: 'Enablement Verb + Team/Artifact + Ramp Time or Quality Lift',
    harvardPrinciple: 'Hiring panels distinguish mid-level ICs from senior/staff engineers by how much they multiply teammates.',
    verbs: [
      {
        verb: 'Mentored',
        roleTags: ['leadership', 'fullstack', 'ai'],
        bestFor: '1:1 technical coaching, code review guidance, and career growth',
        exampleBullet:
          'Mentored 5 junior and mid-level engineers across TypeScript architecture and testing, with 2 promoted to Senior.',
      },
      {
        verb: 'Coached',
        roleTags: ['leadership', 'product'],
        bestFor: 'On-call composure, STAR storytelling, and incident triage',
        exampleBullet:
          'Coached 12 RPA developers transitioning into Python + LLM automation workflows via weekly hands-on build labs.',
      },
      {
        verb: 'Onboarded',
        roleTags: ['leadership', 'fullstack', 'ai'],
        bestFor: 'Accelerating new hire time-to-first-PR and customer ramp',
        exampleBullet:
          'Onboarded 8 new hires with a reproducible Docker devcontainer & seed setup, cutting first-PR time from 9 days to 1 day.',
      },
      {
        verb: 'Upskilled',
        roleTags: ['leadership', 'ai', 'rpa'],
        bestFor: 'Running internal AI/cloud workshops and leveling up teams',
        exampleBullet:
          'Upskilled a 15-person support engineering org on RAG debugging traces, cutting escalations to core ML by 48%.',
      },
      {
        verb: 'Authored',
        roleTags: ['fullstack', 'cloud', 'ai'],
        bestFor: 'ADRs (Architecture Decision Records), RFCs, and API SDK guides',
        exampleBullet:
          'Authored 18 Architecture Decision Records (ADRs) and runbooks adopted as the engineering org onboarding standard.',
      },
      {
        verb: 'Documented',
        roleTags: ['fullstack', 'cloud', 'rpa'],
        bestFor: 'Runbooks, disaster recovery drills, and API reference contracts',
        exampleBullet:
          'Documented production incident runbooks and failover checklists, trimming new on-call engineer ramp time by 50%.',
      },
      {
        verb: 'Trained',
        roleTags: ['rpa', 'ai', 'leadership'],
        bestFor: 'Customer admin training, operator handoffs, or model training',
        exampleBullet:
          'Trained 40+ operations analysts to audit and override AI-extracted invoice exceptions in under 15 minutes.',
      },
      {
        verb: 'Empowered',
        roleTags: ['product', 'fullstack', 'ai'],
        bestFor: 'Giving non-technical teams self-serve tooling without engineering bottlenecks',
        exampleBullet:
          'Empowered Customer Success managers with a self-serve feature-flag & tenant diagnostics portal, eliminating 60+ monthly Jira tickets.',
      },
      {
        verb: 'Conducted',
        roleTags: ['leadership', 'cloud', 'product'],
        bestFor: 'Technical interviews, blameless postmortems, and architecture reviews',
        exampleBullet:
          'Conducted 45+ structured system-design and debugging interviews using calibrated scoring rubrics.',
      },
      {
        verb: 'Systematized',
        roleTags: ['leadership', 'rpa', 'fullstack'],
        bestFor: 'Turning tribal knowledge into repeatable templates & checklists',
        exampleBullet:
          'Systematized customer PoC handoffs with standardized Git templates and CI smoke tests across 10+ pilots.',
      },
      {
        verb: 'Reviewed',
        roleTags: ['fullstack', 'cloud', 'ai'],
        bestFor: 'High-leverage PR reviews, security reviews, and Terraform plans',
        exampleBullet:
          'Reviewed 300+ production PRs with emphasis on idempotency, observability, and backward-compatible DB migrations.',
      },
      {
        verb: 'Guided',
        roleTags: ['leadership', 'ai', 'product'],
        bestFor: 'Steering cross-functional teams or enterprise customers through ambiguity',
        exampleBullet:
          'Guided 3 regulated healthcare teams from manual spreadsheet intake to auditable AI workflow orchestration.',
      },
    ],
  },
  {
    id: 'execution-modernization',
    title: 'Process Optimization, Modernization & Delivery',
    competencySummary:
      'Turns maintenance and legacy migration work into high-value modernization stories for ATS and hiring panels.',
    formulaPattern: 'Modernization Verb + Legacy Bottleneck + Speed/Quality Gain',
    harvardPrinciple: 'Never write "Maintained legacy app"—show how you modernized, simplified, or hardened it.',
    verbs: [
      {
        verb: 'Modernized',
        roleTags: ['rpa', 'fullstack', 'cloud'],
        bestFor: 'Upgrading legacy frameworks, UI macros, or monolithic backends',
        exampleBullet:
          'Modernized 14 legacy .NET + RPA desktop integrations into cloud-native REST webhooks with 99.9% reliability.',
      },
      {
        verb: 'Redesigned',
        roleTags: ['fullstack', 'product', 'data'],
        bestFor: 'Overhauling slow UX flows, schemas, or fragile pipelines',
        exampleBullet:
          'Redesigned the multi-step onboarding wizard, lifting enterprise workspace completion rates from 46% to 84%.',
      },
      {
        verb: 'Simplified',
        roleTags: ['fullstack', 'cloud', 'product'],
        bestFor: 'Reducing configuration complexity, steps, or infrastructure sprawl',
        exampleBullet:
          'Simplified 12-file YAML deployment manifests into a 40-line reusable Helm chart used across 9 services.',
      },
      {
        verb: 'Expedited',
        roleTags: ['product', 'cloud', 'ai'],
        bestFor: 'Accelerating security sign-offs, releases, or customer launches',
        exampleBullet:
          'Expedited customer procurement sign-off by automating SOC 2 audit evidence exports directly from CI.',
      },
      {
        verb: 'Upgraded',
        roleTags: ['fullstack', 'cloud', 'rpa'],
        bestFor: 'Major runtime, database, SDK, or cloud security migrations',
        exampleBullet:
          'Upgraded PostgreSQL 12 → 16 with pgvector and logical replication, doubling complex analytical query throughput.',
      },
      {
        verb: 'Tuned',
        roleTags: ['data', 'cloud', 'ai'],
        bestFor: 'JVM/Python memory, Postgres indexes, or LLM prompt latency',
        exampleBullet:
          'Tuned connection pooling, HNSW ef_search parameters, and streaming chunk boundaries, cutting p95 time-to-first-token 52%.',
      },
      {
        verb: 'Debottlenecked',
        roleTags: ['fullstack', 'cloud', 'rpa'],
        bestFor: 'Removing sequential queue backlogs or approval logjams',
        exampleBullet:
          'Debottlenecked end-of-month invoice batching using partitioned async workers, finishing in 18 mins instead of 6 hours.',
      },
      {
        verb: 'Centralized',
        roleTags: ['cloud', 'data', 'rpa'],
        bestFor: 'Unifying logs, secrets, metrics, or reusable components',
        exampleBullet:
          'Centralized secret rotation and OAuth token vaults into cloud KMS, eliminating plaintext env configs across 16 repos.',
      },
      {
        verb: 'Refined',
        roleTags: ['ai', 'product', 'fullstack'],
        bestFor: 'Iterating prompts, ranking algorithms, or UI ergonomics with data',
        exampleBullet:
          'Refined hybrid retrieval weights and re-ranking cutoffs based on user feedback clicks, lifting MRR@5 by 16%.',
      },
      {
        verb: 'Re-engineered',
        roleTags: ['fullstack', 'rpa', 'cloud'],
        bestFor: 'Complete architectural rewrites that fix systemic fragility',
        exampleBullet:
          'Re-engineered brittle Selenium browser scrapers into resilient GraphQL + retry-queue collectors, cutting failures 94%.',
      },
    ],
  },
  {
    id: 'interview-communication',
    title: 'Precision Communication & STAR Interview Verbs',
    competencySummary:
      'High-clarity spoken verbs that replace "we did" / "I tried" with crisp individual ownership during live behavioral and technical interviews.',
    formulaPattern: 'I + Ownership Verb + Decision/Trade-Off + Measurable Outcome',
    harvardPrinciple: 'Interviewers score individual agency ("I architected", "I escalated")—never hide behind passive "we".',
    verbs: [
      {
        verb: 'Decided',
        roleTags: ['leadership', 'fullstack', 'ai'],
        bestFor: 'Explaining high-stakes architectural or product trade-offs aloud',
        exampleBullet:
          'Decided to trade eventual consistency for sub-100ms checkout writes via idempotent outbox events, preventing double charges.',
      },
      {
        verb: 'Escalated',
        roleTags: ['leadership', 'cloud', 'product'],
        bestFor: 'Behavioral questions on risk management and tough stakeholder calls',
        exampleBullet:
          'Escalated data-residency gaps 3 weeks before launch and led a 4-day VPC isolation sprint that saved the enterprise deal.',
      },
      {
        verb: 'Proposed',
        roleTags: ['ai', 'fullstack', 'product'],
        bestFor: 'Pitching cleaner technical solutions or cost-saving alternatives',
        exampleBullet:
          'Proposed replacing bespoke microservices with an event-driven modular monolith, cutting infra overhead 45%.',
      },
      {
        verb: 'Resolved',
        roleTags: ['cloud', 'fullstack', 'rpa'],
        bestFor: 'Conflict resolution, production outages, or customer escalations',
        exampleBullet:
          'Resolved a multi-team deadlock over schema ownership by introducing backward-compatible contract versioning.',
      },
      {
        verb: 'Balanced',
        roleTags: ['product', 'ai', 'leadership'],
        bestFor: 'Navigating competing constraints (latency vs accuracy, speed vs quality)',
        exampleBullet:
          'Balanced sub-second response latency against accuracy by routing 80% of queries via deterministic rules + small models.',
      },
      {
        verb: 'Pivoted',
        roleTags: ['ai', 'product', 'leadership'],
        bestFor: 'Course-correcting cleanly when initial metrics or assumptions failed',
        exampleBullet:
          'Pivoted from zero-shot prompting to deterministic rule extraction + LLM fallback after evals showed 18% drift.',
      },
      {
        verb: 'Adapted',
        roleTags: ['rpa', 'ai', 'cloud'],
        bestFor: 'Demonstrating resilience across changing requirements or tech stacks',
        exampleBullet:
          'Adapted 6 years of deterministic RPA reliability engineering into stateful Python AI agent workflows.',
      },
      {
        verb: 'De-risked',
        roleTags: ['cloud', 'ai', 'leadership'],
        bestFor: 'Rolling out risky migrations or AI features safely',
        exampleBullet:
          'De-risked customer migration by running shadow-mode dual-writes for 14 days with automated parity diffs.',
      },
      {
        verb: 'Confronted',
        roleTags: ['leadership', 'product'],
        bestFor: 'Addressing recurring technical debt or misaligned expectations tactfully',
        exampleBullet:
          'Confronted chronic Friday deployment failures by instituting automated smoke gates and canary rollbacks.',
      },
      {
        verb: 'Demonstrated',
        roleTags: ['ai', 'fullstack', 'product'],
        bestFor: 'Proving feasibility through working prototypes and benchmarks',
        exampleBullet:
          'Demonstrated a working RAG + SAP API prototype in 72 hours, converting a skeptical prospect into a paid pilot.',
      },
    ],
  },
  {
    id: 'financial-commercial',
    title: 'Financial, Fiscal Control & Commercial ROI',
    competencySummary:
      'Captures FinOps, budget accountability, unit economics, procurement, and commercial client conversion from Yale, UPenn, Ted Rogers (2025), and WMU.',
    formulaPattern: 'Commercial/Financial Verb + Budget/Pipeline Scope + $ / % Margin ROI',
    harvardPrinciple: 'Connect engineering or program decisions directly to P&L, cost avoidance, or ARR impact.',
    verbs: [
      {
        verb: 'Budgeted',
        roleTags: ['leadership', 'cloud', 'product'],
        bestFor: 'Annual infra capacity, vendor contracts, and project resource allocation',
        exampleBullet:
          'Budgeted $1.4M annual cloud and LLM inference allocation across 6 product lines with <3% quarterly variance.',
      },
      {
        verb: 'Allocated',
        roleTags: ['leadership', 'product', 'cloud'],
        bestFor: 'Distributing compute budgets, engineering headcount, or sprint bandwidth',
        exampleBullet:
          'Allocated 30% of Q3 engineering bandwidth to reliability debt, cutting P1 incidents by 52%.',
      },
      {
        verb: 'Procured',
        roleTags: ['leadership', 'cloud', 'product'],
        bestFor: 'Enterprise SaaS, API, vector DB, or hardware vendor selection',
        exampleBullet:
          'Procured enterprise vector-search and observability contracts, negotiating $62K first-year volume discounts.',
      },
      {
        verb: 'Appraised',
        roleTags: ['leadership', 'product', 'data'],
        bestFor: 'Evaluating build-vs-buy TCO, vendor SLAs, or model ROI',
        exampleBullet:
          'Appraised total cost of ownership across 3 cloud LLM providers, selecting a hybrid router saving $5,100/month.',
      },
      {
        verb: 'Calculated',
        roleTags: ['data', 'cloud', 'product'],
        bestFor: 'Token economics, payback periods, and automation FTE savings',
        exampleBullet:
          'Calculated per-claim inference unit economics ($0.014 vs. $2.40 manual review) to unlock pilot expansion.',
      },
      {
        verb: 'Capitalized',
        roleTags: ['leadership', 'product', 'ai'],
        bestFor: 'Turning idle capacity or market shifts into measurable growth',
        exampleBullet:
          'Capitalized on unstructured claims backlogs by shipping an IDP pipeline generating $480K new contract revenue.',
      },
      {
        verb: 'Pitched',
        roleTags: ['product', 'ai', 'leadership'],
        bestFor: 'Forward-deployed technical pre-sales, executive sponsorship, and demos',
        exampleBullet:
          'Pitched custom RAG & SAP integration architecture to 7 Fortune 500 VP sponsors, closing 4 enterprise pilots.',
      },
      {
        verb: 'Converted',
        roleTags: ['product', 'ai', 'leadership'],
        bestFor: 'Turning PoCs into paid annual contracts or trial users into retained customers',
        exampleBullet:
          'Converted 75% of 30-day forward-deployed customer trials into multi-year enterprise subscriptions.',
      },
      {
        verb: 'Upsold',
        roleTags: ['product', 'leadership'],
        bestFor: 'Expanding existing customer accounts via technical adoption wins',
        exampleBullet:
          'Upsold 3 regional accounts onto enterprise RBAC & observability tiers after proving 4x throughput gains.',
      },
      {
        verb: 'Closed',
        roleTags: ['leadership', 'product'],
        bestFor: 'Finishing commercial pilots, procurement reviews, or audit remediation tracks',
        exampleBullet:
          'Closed all 18 enterprise InfoSec questionnaire blockers within 5 business days to secure Q4 contract signature.',
      },
      {
        verb: 'Prospected',
        roleTags: ['product', 'leadership'],
        bestFor: 'Outbound partner sourcing and pilot pipeline discovery',
        exampleBullet:
          'Prospected 25 high-fit logistics automation accounts with tailored technical benchmarks, booking 11 executive demos.',
      },
      {
        verb: 'Yielded',
        roleTags: ['data', 'cloud', 'leadership'],
        bestFor: 'Summarizing hard ROI returns from optimization or reliability investments',
        exampleBullet:
          'Yielded 3.8x annual ROI within 5 months of deploying automated vendor-invoice exception routing.',
      },
    ],
  },
  {
    id: 'operations-governance',
    title: 'Operations, Administration & Program Governance',
    competencySummary:
      'High-rigor execution verbs from Yale OCS, UPenn, MIT CAPD, and Yana Parker for compliance, vendor ops, scheduling, and incident triage.',
    formulaPattern: 'Governance Verb + Operational Process/Policy + Audit, Speed, or SLA Outcome',
    harvardPrinciple: 'Elevate administrative or support tasks into structured operational excellence.',
    verbs: [
      {
        verb: 'Administered',
        roleTags: ['cloud', 'leadership', 'rpa'],
        bestFor: 'IAM tenants, enterprise SSO, databases, or multi-region clusters',
        exampleBullet:
          'Administered Okta SAML/SCIM provisioning and RBAC policies across 1,200+ internal and customer users.',
      },
      {
        verb: 'Delegated',
        roleTags: ['leadership', 'product'],
        bestFor: 'Scaling team output across regional shifts and on-call rotations',
        exampleBullet:
          'Delegated tier-1 bot monitoring to automated runbooks and regional leads, reclaiming 12 hrs/week for core architecture.',
      },
      {
        verb: 'Arbitrated',
        roleTags: ['leadership', 'product'],
        bestFor: 'Resolving cross-team architectural disputes or vendor SLA disagreements',
        exampleBullet:
          'Arbitrated API contract ownership boundaries between Core Data and Product squads ahead of v2 launch.',
      },
      {
        verb: 'Mediated',
        roleTags: ['leadership', 'product'],
        bestFor: 'Aligning competing security, timeline, and customer stakeholder priorities',
        exampleBullet:
          'Mediated release-freeze tradeoffs between QA and Sales leads, shipping zero-defect enterprise patches on schedule.',
      },
      {
        verb: 'Moderated',
        roleTags: ['leadership', 'product'],
        bestFor: 'Architecture review boards, sprint retrospectives, and customer advisory panels',
        exampleBullet:
          'Moderated bi-weekly blameless postmortems across 4 engineering pods, driving repeat-incident rates down 46%.',
      },
      {
        verb: 'Catalogued',
        roleTags: ['data', 'cloud', 'rpa'],
        bestFor: 'API inventories, data dictionaries, legacy bots, and compliance assets',
        exampleBullet:
          'Catalogued 140+ shadow spreadsheets and legacy macros to prioritize enterprise API migration sequence.',
      },
      {
        verb: 'Compiled',
        roleTags: ['data', 'leadership', 'cloud'],
        bestFor: 'SOC 2 audit evidence, latency telemetry reports, and quarterly KPIs',
        exampleBullet:
          'Compiled automated weekly SLA and compliance evidence packets for ISO 27001 external auditors.',
      },
      {
        verb: 'Rectified',
        roleTags: ['cloud', 'fullstack', 'rpa'],
        bestFor: 'Fixing data corruption, billing discrepancies, or security misconfigurations',
        exampleBullet:
          'Rectified 14K mismatched webhook ledger records via an idempotent Python reconciliation script.',
      },
      {
        verb: 'Salvaged',
        roleTags: ['leadership', 'ai', 'fullstack'],
        bestFor: 'Rescuing failing enterprise pilots, slipped sprints, or churn-risk accounts',
        exampleBullet:
          'Salvaged an at-risk $250K enterprise deployment by redesigning slow batch imports into real-time streaming.',
      },
      {
        verb: 'Regulated',
        roleTags: ['cloud', 'ai', 'leadership'],
        bestFor: 'Rate limits, PII access governance, and AI output guardrails',
        exampleBullet:
          'Regulated third-party API burst consumption using token-bucket Redis limiters, preventing 429 outages.',
      },
      {
        verb: 'Tailored',
        roleTags: ['ai', 'product', 'rpa'],
        bestFor: 'Adapting workflows, prompts, and integrations to vertical customer needs',
        exampleBullet:
          'Tailored core document-extraction agents for healthcare HIPAA & EU banking schemas across 6 customers.',
      },
      {
        verb: 'Dispatched',
        roleTags: ['cloud', 'rpa', 'fullstack'],
        bestFor: 'Async workers, webhook event buses, and incident escalation routing',
        exampleBullet:
          'Dispatched 80K+ asynchronous document-parsing jobs daily via Redis queues with zero dropped messages.',
      },
    ],
  },
];

// ============================================================================
// 2. WEAK VERBS & PASSIVE OPENERS -> STRONG HARVARD OCS UPGRADE PAIRS
// ============================================================================
export const WEAK_VERB_REPLACEMENTS: WeakVerbReplacement[] = [
  {
    id: 'responsible-for',
    weakPhrase: 'responsible for',
    whyAvoid: 'Reads like a passive job description copy-paste; tells recruiters duties instead of outcomes.',
    strongAlternatives: ['Spearheaded', 'Owned', 'Directed', 'Architected', 'Governed'],
    beforeExample: 'Responsible for managing CI/CD pipelines and backend microservices.',
    afterExample: 'Architected and owned CI/CD pipelines across 12 microservices, cutting deploy failure rates by 68%.',
  },
  {
    id: 'worked-on',
    weakPhrase: 'worked on',
    whyAvoid: 'Vague and hides your exact technical contribution from both ATS parsers and hiring panels.',
    strongAlternatives: ['Engineered', 'Built', 'Implemented', 'Designed', 'Delivered'],
    beforeExample: 'Worked on an AI chatbot using Python and RAG.',
    afterExample: 'Engineered a Python + pgvector RAG assistant serving 1,400 daily queries at 93% grounded citation accuracy.',
  },
  {
    id: 'helped-with',
    weakPhrase: 'helped',
    whyAvoid: 'Signals junior assistant positioning rather than ownership over technical or business wins.',
    strongAlternatives: ['Partnered', 'Accelerated', 'Collaborated', 'Co-authored', 'Enabled'],
    beforeExample: 'Helped the team reduce cloud costs and improve API speed.',
    afterExample: 'Partnered with platform engineers to add Redis caching and right-size ECS tasks, slashing AWS spend 31%.',
  },
  {
    id: 'assisted-with',
    weakPhrase: 'assisted',
    whyAvoid: 'Downplays your actual execution weight in interviews and ATS screening.',
    strongAlternatives: ['Supported', 'Co-built', 'Executed', 'Streamlined', 'Unblocked'],
    beforeExample: 'Assisted in migrating legacy bots to Python.',
    afterExample: 'Executed migration of 28 legacy UiPath bots to containerized Python workers, cutting license cost $42K/yr.',
  },
  {
    id: 'handled',
    weakPhrase: 'handled',
    whyAvoid: 'Generic filler verb that carries zero technical or business signal.',
    strongAlternatives: ['Resolved', 'Triaged', 'Orchestrated', 'Governed', 'Administered'],
    beforeExample: 'Handled production customer escalations and incident tickets.',
    afterExample: 'Triaged and resolved 97% of P1 enterprise escalations within SLA, publishing runbooks that cut repeats 40%.',
  },
  {
    id: 'dealt-with',
    weakPhrase: 'dealt with',
    whyAvoid: 'Informal phrasing that signals reactive firefighting rather than structured engineering.',
    strongAlternatives: ['Resolved', 'Mitigated', 'Diagnosed', 'Reconciled', 'Remediated'],
    beforeExample: 'Dealt with flaky third-party APIs and timeouts.',
    afterExample: 'Diagnosed partner webhook timeouts and engineered exponential backoff + dead-letter replay, reaching 99.9% sync reliability.',
  },
  {
    id: 'duties-included',
    weakPhrase: 'duties included',
    whyAvoid: 'HR job-spec boilerplate that wastes high-value top-of-resume space.',
    strongAlternatives: ['Delivered', 'Directed', 'Scaled', 'Built', 'Automated'],
    beforeExample: 'Duties included writing SQL queries and creating dashboards.',
    afterExample: 'Built automated dbt + Snowflake KPI models powering weekly executive revenue reviews across 4 regions.',
  },
  {
    id: 'involved-in',
    weakPhrase: 'involved in',
    whyAvoid: 'Passive phrasing raises immediate doubts about what you personally built.',
    strongAlternatives: ['Engineered', 'Architected', 'Led', 'Implemented', 'Drove'],
    beforeExample: 'Involved in designing the customer portal.',
    afterExample: 'Designed and shipped the React + TypeScript self-serve onboarding portal, lifting activation by 29%.',
  },
  {
    id: 'participated-in',
    weakPhrase: 'participated in',
    whyAvoid: 'Sounds like passive attendance rather than active contribution.',
    strongAlternatives: ['Contributed', 'Co-authored', 'Facilitated', 'Conducted', 'Evaluated'],
    beforeExample: 'Participated in architecture reviews and hiring.',
    afterExample: 'Conducted 35+ structured technical interviews and co-authored 9 Architecture Decision Records.',
  },
  {
    id: 'tasked-with',
    weakPhrase: 'tasked with',
    whyAvoid: 'Passive voice; replace immediately with what you built and achieved.',
    strongAlternatives: ['Chartered to', 'Spearheaded', 'Delivered', 'Engineered', 'Launched'],
    beforeExample: 'Tasked with building automated QA regression tests.',
    afterExample: 'Launched an automated Playwright regression suite integrated into GitHub Actions, catching 94% of UI breaks pre-merge.',
  },
  {
    id: 'in-charge-of',
    weakPhrase: 'in charge of',
    whyAvoid: 'Wordy and informal; executive resumes use crisp ownership verbs.',
    strongAlternatives: ['Directed', 'Owned', 'Headed', 'Governed', 'Managed'],
    beforeExample: 'In charge of a 4-person automation team.',
    afterExample: 'Directed a 4-engineer automation squad delivering 18 production workflows generating $340K annual savings.',
  },
  {
    id: 'was-part-of',
    weakPhrase: 'was part of',
    whyAvoid: 'Hides your concrete slice of ownership in team projects.',
    strongAlternatives: ['Anchored', 'Collaborated with', 'Engineered module for', 'Partnered'],
    beforeExample: 'Was part of the cloud migration team.',
    afterExample: 'Anchored IAM, VPC peering, and Terraform module delivery for a zero-downtime AWS production migration.',
  },
  {
    id: 'used-for',
    weakPhrase: 'used ',
    whyAvoid: 'Starting bullets with "Used Python to..." focuses on the tool instead of the engineering outcome.',
    strongAlternatives: ['Built with', 'Engineered via', 'Automated using', 'Architected on'],
    beforeExample: 'Used Python and FastAPI to make an API.',
    afterExample: 'Engineered a rate-limited FastAPI document extraction service sustaining 1,200 req/min at <120ms p95.',
  },
  {
    id: 'tried-to',
    weakPhrase: 'tried to',
    whyAvoid: 'Signals uncertainty or unfinished execution in resumes and interviews.',
    strongAlternatives: ['Pivoted to', 'Prototyped', 'Evaluated', 'Tested', 'Validated'],
    beforeExample: 'Tried to reduce LLM hallucinations with longer prompts.',
    afterExample: 'Evaluated prompt expansion vs. hybrid RAG retrieval and pivoted to citation verification, cutting errors by 82%.',
  },
];

// ============================================================================
// 3. CORPORATE & AI CLICHÉ BLOCKLIST (BAN IN RESUMES, COVER LETTERS & LINKEDIN)
// ============================================================================
export const CLICHE_BLOCKLIST: ClicheEntry[] = [
  {
    id: 'hardworking',
    phrase: 'hardworking',
    whyAvoid: 'Subjective self-praise ignored by ATS and hiring managers; show throughput metrics instead.',
    groundedReplacementHint: 'Replace with volume, sprint velocity, or ownership scope.',
    rewriteExample: 'Shipped 14 production workflow releases in 6 months while maintaining 99.95% uptime.',
  },
  {
    id: 'go-getter',
    phrase: 'go-getter',
    whyAvoid: 'Robotic buzzword flagged as low-signal fluff across US/EU/APAC screening.',
    groundedReplacementHint: 'Show an initiative you launched proactively without being asked.',
    rewriteExample: 'Initiated automated cost anomaly alerts that reclaimed $4,200/month in idle compute.',
  },
  {
    id: 'passionate-self-starter',
    phrase: 'passionate self-starter',
    whyAvoid: 'Top AI-generated cover letter cliché; proves zero technical credibility.',
    groundedReplacementHint: 'Show a tangible artifact, open-source project, or 0-to-1 build.',
    rewriteExample: 'Built and deployed an open-source multi-agent eval harness tested against 400 production traces.',
  },
  {
    id: 'self-starter',
    phrase: 'self-starter',
    whyAvoid: 'Generic filler adjective; demonstrate autonomy through shipped outcomes.',
    groundedReplacementHint: 'Cite solo or 0-to-1 delivery under ambiguity.',
    rewriteExample: 'Scoped and shipped a customer diagnostics portal independently within 10 days of pilot kickoff.',
  },
  {
    id: 'think-outside-the-box',
    phrase: 'think outside the box',
    whyAvoid: 'Dated corporate jargon; explain the creative technical trade-off you actually made.',
    groundedReplacementHint: 'Describe an unconventional architecture or simplification win.',
    rewriteExample: 'Replaced costly GPU reranking with deterministic BM25 pre-filtering, cutting latency 64% with equal recall.',
  },
  {
    id: 'synergy',
    phrase: 'synergy',
    whyAvoid: 'Hollow buzzword with zero ATS keyword value.',
    groundedReplacementHint: 'Name the cross-functional teams aligned and the shared KPI moved.',
    rewriteExample: 'Aligned Security, Product, and Field Engineering to cut enterprise pilot security review from 4 weeks to 5 days.',
  },
  {
    id: 'team-player',
    phrase: 'team player',
    whyAvoid: 'Empty claim; every candidate writes it. Prove collaboration cleanly.',
    groundedReplacementHint: 'Show mentoring, cross-team RFCs, or shared on-call enablement.',
    rewriteExample: 'Co-authored shared API standards with 3 sibling squads and mentored 4 junior engineers.',
  },
  {
    id: 'results-driven',
    phrase: 'results-driven',
    whyAvoid: 'Opening a summary with "Results-driven professional" tells rather than shows results.',
    groundedReplacementHint: 'Lead directly with your role, years, core stack, and top quantified outcome.',
    rewriteExample: 'Senior AI & Automation Engineer (6+ YOE) who reduced claims latency 54% via Python + FastAPI + RAG.',
  },
  {
    id: 'detail-oriented',
    phrase: 'detail-oriented',
    whyAvoid: 'Overused cliché; prove rigor via testing, QA metrics, or zero-defect audits.',
    groundedReplacementHint: 'Cite test coverage, schema checks, or audit pass rates.',
    rewriteExample: 'Enforced 90% automated integration test coverage and strict JSON schema validation across financial APIs.',
  },
  {
    id: 'hit-the-ground-running',
    phrase: 'hit the ground running',
    whyAvoid: 'Classic cover letter boilerplate that recruiters skim past immediately.',
    groundedReplacementHint: 'Prove rapid ramp-up with an example from your first 30–60 days at a previous job.',
    rewriteExample: 'Shipped 3 customer-facing workflow fixes within my first 30 days by automating local sandbox onboarding.',
  },
  {
    id: 'proven-track-record',
    phrase: 'proven track record',
    whyAvoid: 'Redundant filler—let your quantified bullets be the proof.',
    groundedReplacementHint: 'Replace with the concrete track record number itself.',
    rewriteExample: 'Delivered 11 consecutive enterprise workflow launches on schedule with >98% SLA reliability.',
  },
  {
    id: 'fast-learner',
    phrase: 'fast learner',
    whyAvoid: 'Unverifiable adjective; demonstrate rapid adaptation with a concrete pivot.',
    groundedReplacementHint: 'Highlight a real transition (e.g., RPA → LLM agents in production).',
    rewriteExample: 'Transitioned production workflows from legacy RPA scripts to Python LangGraph agents within 8 weeks.',
  },
  {
    id: 'wear-many-hats',
    phrase: 'wear many hats',
    whyAvoid: 'Colloquial phrase; name the actual disciplines you owned.',
    groundedReplacementHint: 'List specific end-to-end responsibilities.',
    rewriteExample: 'Owned backend API design, Terraform infra, and forward-deployed customer discovery across 6 pilots.',
  },
  {
    id: 'best-in-class',
    phrase: 'best-in-class',
    whyAvoid: 'Marketing fluff rather than engineering substance.',
    groundedReplacementHint: 'Cite concrete SLA, percentile latency, or accuracy benchmark.',
    rewriteExample: 'Engineered sub-120ms p95 search achieving 94% precision on domain evaluation benchmarks.',
  },
  {
    id: 'rockstar',
    phrase: 'rockstar',
    whyAvoid: 'Unprofessional hype word filtered negatively in executive & EU/APAC recruiting.',
    groundedReplacementHint: 'Use standard institutional role titles and concrete impact.',
    rewriteExample: 'Principal Automation Architect · Cloud & Applied AI Systems.',
  },
  {
    id: 'ninja',
    phrase: 'ninja',
    whyAvoid: 'Dated tech cliché that fails ATS title normalization.',
    groundedReplacementHint: 'Use recognized O*NET / industry titles.',
    rewriteExample: 'Senior Full-Stack & Applied AI Engineer.',
  },
  {
    id: 'dynamic-professional',
    phrase: 'dynamic professional',
    whyAvoid: 'Empty opener that carries zero searchable ATS keywords.',
    groundedReplacementHint: 'State your exact domain, stack, and measurable impact.',
    rewriteExample: 'Cloud & Security Systems Engineer (8 YOE) specializing in Zero Trust, Kubernetes, and Terraform.',
  },
];

// ============================================================================
// 4. AUTHORITATIVE INSTITUTIONAL STANDARDS
// ============================================================================
export const INSTITUTIONAL_LEXICON_AUTHORITIES = [
  {
    id: 'harvard-ocs',
    name: 'Harvard Office of Career Services (OCS)',
    shortName: 'Harvard OCS',
    focus: 'Action-verb bullet structure, quantified results, zero personal pronouns, single-column ATS scannability.',
    goldenRule: 'Every bullet = Strong Action Verb + Specific Task/Tech + Quantified Result or Strategic Scope.',
  },
  {
    id: 'onet',
    name: 'O*NET Occupational Taxonomy (U.S. Dept. of Labor)',
    shortName: 'O*NET',
    focus: 'Normalized occupational titles, core task verbs, and cross-industry skill classifications.',
    goldenRule: 'Use standard searchable job titles ("Software Developer", "AI Engineer", "Cloud Architect") so ATS normalization succeeds.',
  },
  {
    id: 'wef-2025',
    name: 'World Economic Forum (WEF) Future of Jobs 2025',
    shortName: 'WEF 2025',
    focus: 'Analytical thinking, AI & Big Data, Networks & Cybersecurity, Technological Literacy, Resilience & Agility.',
    goldenRule: 'Publish verified 2025 WEF data cleanly; explicitly separate 2027–2030 strategic projections (2027 report is biennial/unpublished).',
  },
  {
    id: 'ieee-acm-iso',
    name: 'IEEE / ACM / ISO Industry Standards',
    shortName: 'IEEE/ACM/ISO',
    focus: 'System architecture, fault tolerance, observability, Zero Trust, ISO 27001, SOC 2, and GDPR compliance vocabulary.',
    goldenRule: 'Anchor technical bullets in verifiable architectural properties: idempotency, latency p95/p99, RBAC, and SLA uptime.',
  },
  {
    id: 'shrm-pmi',
    name: 'SHRM / PMI Global Competency Frameworks',
    shortName: 'SHRM/PMI',
    focus: 'Stakeholder alignment, risk mitigation, cross-functional governance, program delivery, and commercial ROI.',
    goldenRule: 'Translate technical execution into stakeholder value: hours reclaimed, budget saved, cycle time compressed.',
  },
  {
    id: 'ivy-career-centers',
    name: 'Yale OCS · UPenn Career Services · MIT CAPD · Yana Parker',
    shortName: 'Yale/UPenn/MIT',
    focus: '350+ functional & accomplishment action verbs spanning Leadership, Technical, Research, Financial, Teaching, Creative, Helping & Organizing.',
    goldenRule: 'Replace passive helper phrasing with high-agency accomplishment verbs tuned to your functional contribution.',
  },
  {
    id: 'wmu-haworth',
    name: 'WMU Haworth College of Business (Management & IT Lexicon)',
    shortName: 'WMU Business/IT',
    focus: 'Enterprise Management Terms (ROA/ROE/ROI, Cost Avoidance, Change Management) & IT Terms (SDLC, BSS/OSS, EDI, Root Cause Analysis).',
    goldenRule: 'Pair hard IT & Management process keywords with concrete numbers; never rely on bare trait adjectives alone.',
  },
  {
    id: 'recruiter-panels',
    name: 'Ted Rogers (2025) · Goldman Sachs Panel · PwC Toolkit',
    shortName: 'Goldman/PwC/TRSM',
    focus: '6–7s recruiter scan speed, strict 1-page discipline (<10 YOE), zero photos, SPAG proofreading, Skills-Based CV pivots, and two-way STAR interviews.',
    goldenRule: 'Action Verb (speaks to skill) + Task (what & how) + Outcome — verified by zero typos and zero wasted layout space.',
  },
];

// ============================================================================
// 5. ROLE-SPECIFIC ATS & INSTITUTIONAL KEYWORD PACKS (6 CORE TRACKS)
// ============================================================================
export const ROLE_KEYWORD_PACKS: RoleKeywordPack[] = [
  {
    id: 'ai-fde',
    roleTitle: 'Applied AI / Forward Deployed Engineer (FDE)',
    matchPatterns: ['fde', 'forward deployed', 'ai engineer', 'applied ai', 'llm', 'agent', 'rag', 'genai'],
    synonyms: ['Forward Deployed Software Engineer', 'Solutions AI Engineer', 'Agentic AI Engineer'],
    powerVerbs: [
      'Architected',
      'Grounded',
      'Evaluated',
      'Orchestrated',
      'Partnered',
      'Productionized',
      'Instrumented',
      'Calibrated',
      'Synthesized',
      'Unblocked',
    ],
    coreTechnical: [
      { term: 'Python', institution: 'O*NET', whyItMatters: 'Primary backend language for AI orchestration and data pipelines.' },
      { term: 'TypeScript', institution: 'IEEE/ACM/ISO', whyItMatters: 'End-to-end type safety across FDE customer portals and tool schemas.' },
      { term: 'RAG (Retrieval-Augmented Generation)', institution: 'WEF 2025', whyItMatters: 'Top enterprise pattern for grounding LLM responses in private docs.' },
      { term: 'AI Agents & Tool Calling', institution: 'WEF 2025', whyItMatters: 'Core capability for autonomous multi-step workflow execution.' },
      { term: 'FastAPI', institution: 'IEEE/ACM/ISO', whyItMatters: 'High-throughput async Python serving layer for LLM/ML APIs.' },
      { term: 'Vector Databases (pgvector)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Hybrid semantic + keyword retrieval infrastructure.' },
      { term: 'Prompt & Eval Engineering', institution: 'Harvard OCS', whyItMatters: 'Proves systematic regression testing beyond ad-hoc prompting.' },
      { term: 'REST / GraphQL APIs', institution: 'O*NET', whyItMatters: 'Required for integrating customer ERPs, CRMs, and internal data stores.' },
    ],
    architectureSystems: [
      { term: 'LLM Evaluation & Golden Rubrics', institution: 'IEEE/ACM/ISO', whyItMatters: 'Separates production AI engineers from hobbyists.' },
      { term: 'Structured JSON / Schema Guardrails', institution: 'IEEE/ACM/ISO', whyItMatters: 'Prevents downstream parser breaks via Zod/Pydantic contracts.' },
      { term: 'Human-in-the-Loop (HITL) Routing', institution: 'SHRM/PMI', whyItMatters: 'Crucial for enterprise trust and calibrated automation.' },
      { term: 'OpenTelemetry & Trace Observability', institution: 'IEEE/ACM/ISO', whyItMatters: 'Enables latency, token-cost, and tool-failure debugging.' },
      { term: 'Multi-Tenant Isolation & RBAC', institution: 'IEEE/ACM/ISO', whyItMatters: 'Mandatory security check for enterprise B2B deployments.' },
      { term: 'Docker & CI/CD Pipelines', institution: 'O*NET', whyItMatters: 'Reproducible customer sandbox and production deployments.' },
    ],
    impactDelivery: [
      { term: 'Customer Pilot-to-Production', institution: 'SHRM/PMI', whyItMatters: 'Primary KPI of Forward Deployed Engineers.' },
      { term: 'Latency Optimization (p95/p99)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Signals real-world performance engineering rigor.' },
      { term: 'Hallucination Reduction', institution: 'WEF 2025', whyItMatters: 'Direct measure of trustworthy AI engineering.' },
      { term: 'Stakeholder Discovery Workshops', institution: 'SHRM/PMI', whyItMatters: 'Demonstrates field-facing product & architecture ownership.' },
    ],
    complianceGovernance: [
      { term: 'PII Redaction & Data Privacy', institution: 'IEEE/ACM/ISO', whyItMatters: 'Non-negotiable in healthcare, fintech, and EU deployments.' },
      { term: 'SOC 2 / GDPR / ISO 27001', institution: 'IEEE/ACM/ISO', whyItMatters: 'High-weightage compliance tokens in enterprise FDE JDs.' },
      { term: 'Token Cost / FinOps Governance', institution: 'SHRM/PMI', whyItMatters: 'Shows awareness of unit economics at scale.' },
    ],
  },
  {
    id: 'rpa-ai',
    roleTitle: 'RPA to AI Automation Architect',
    matchPatterns: ['rpa', 'uipath', 'automation anywhere', 'blue prism', 'power automate', 'intelligent automation'],
    synonyms: ['Intelligent Automation Architect', 'Agentic Process Automation Engineer', 'AI Workflow Architect'],
    powerVerbs: [
      'Transformed',
      'Automated',
      'Migrated',
      'Re-engineered',
      'Stabilized',
      'Eliminated',
      'Orchestrated',
      'Integrated',
      'Consolidated',
      'Deconstructed',
    ],
    coreTechnical: [
      { term: 'Intelligent Document Processing (IDP)', institution: 'WEF 2025', whyItMatters: 'Bridges legacy OCR/templates with multimodal LLM extraction.' },
      { term: 'Python & FastAPI', institution: 'O*NET', whyItMatters: 'Primary stack replacing fragile UI-bot scripts with API workers.' },
      { term: 'UiPath / Power Automate / Blue Prism', institution: 'O*NET', whyItMatters: 'Core enterprise RPA foundation for hybrid transitions.' },
      { term: 'API-First Workflow Orchestration', institution: 'IEEE/ACM/ISO', whyItMatters: 'Signals shift away from brittle selector-based scraping.' },
      { term: 'LLM Classification & Exception Routing', institution: 'WEF 2025', whyItMatters: 'Handles unstructured edge cases that broke traditional bots.' },
      { term: 'Webhook & Event Queues (Redis/Kafka)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Replaces scheduled polling loops with real-time triggers.' },
    ],
    architectureSystems: [
      { term: 'Unattended Bot Reliability & Retry Queues', institution: 'IEEE/ACM/ISO', whyItMatters: 'Proves idempotency and dead-letter exception handling.' },
      { term: 'ERP / CRM Integrations (SAP, Salesforce)', institution: 'O*NET', whyItMatters: 'High-value enterprise automation surface.' },
      { term: 'Center of Excellence (CoE) Governance', institution: 'SHRM/PMI', whyItMatters: 'Signals senior architecture leadership across business units.' },
      { term: 'Straight-Through Processing (STP)', institution: 'SHRM/PMI', whyItMatters: 'Exact KPI finance & insurance hiring managers scan for.' },
    ],
    impactDelivery: [
      { term: 'Hours Saved / FTE Reclaimed', institution: 'Harvard OCS', whyItMatters: 'Standard business value metric for automation resumes.' },
      { term: 'License Cost Consolidation', institution: 'SHRM/PMI', whyItMatters: 'Quantifies ROI of migrating bots to serverless/Python.' },
      { term: 'Exception Handling Reduction', institution: 'Harvard OCS', whyItMatters: 'Shows tangible operational reliability gains.' },
    ],
    complianceGovernance: [
      { term: 'Audit Trail & Bot Access Control', institution: 'IEEE/ACM/ISO', whyItMatters: 'Critical for SOX, banking, and healthcare automation.' },
      { term: 'Human-in-the-Loop Approval Gates', institution: 'SHRM/PMI', whyItMatters: 'Balances speed with financial safety controls.' },
    ],
  },
  {
    id: 'cloud-sre',
    roleTitle: 'Cloud, DevOps, SRE & Network Security Engineer',
    matchPatterns: ['cloud', 'devops', 'sre', 'kubernetes', 'aws', 'azure', 'gcp', 'security', 'network', 'sd-wan', 'infra'],
    synonyms: ['Platform Engineer', 'Site Reliability Engineer', 'Cloud Security Architect'],
    powerVerbs: [
      'Provisioned',
      'Hardened',
      'Automated',
      'Containerized',
      'Audited',
      'Stabilized',
      'Mitigated',
      'Configured',
      'Reduced',
      'Centralized',
    ],
    coreTechnical: [
      { term: 'AWS / Azure / GCP', institution: 'O*NET', whyItMatters: 'Primary hyperscaler ATS filter tokens.' },
      { term: 'Terraform / Infrastructure as Code (IaC)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Mandatory for reproducible multi-environment provisioning.' },
      { term: 'Kubernetes & Docker', institution: 'IEEE/ACM/ISO', whyItMatters: 'Container orchestration & autoscaling standard.' },
      { term: 'CI/CD (GitHub Actions / GitLab CI)', institution: 'O*NET', whyItMatters: 'Automated build, security scanning, and canary rollout pipelines.' },
      { term: 'Linux & Networking (DNS/TLS/BGP/SD-WAN)', institution: 'O*NET', whyItMatters: 'Core infrastructure troubleshooting foundation.' },
      { term: 'Zero Trust / IAM / KMS', institution: 'WEF 2025', whyItMatters: 'Fastest-growing security skill category per WEF 2025.' },
    ],
    architectureSystems: [
      { term: 'Observability (OpenTelemetry, Prometheus, Grafana)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Proves proactive SLO monitoring over reactive firefighting.' },
      { term: 'Multi-Region Disaster Recovery (RTO/RPO)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Demonstrates senior resilience architecture.' },
      { term: 'Canary & Blue-Green Deployments', institution: 'IEEE/ACM/ISO', whyItMatters: 'Zero-downtime release safety mechanism.' },
    ],
    impactDelivery: [
      { term: 'MTTR & Incident Reduction', institution: 'Harvard OCS', whyItMatters: 'Canonical SRE impact metric.' },
      { term: 'FinOps / Cloud Spend Optimization', institution: 'SHRM/PMI', whyItMatters: 'High-ROI executive signal on every infra resume.' },
      { term: 'SLA / 99.99% Uptime Availability', institution: 'IEEE/ACM/ISO', whyItMatters: 'Concrete reliability proof.' },
    ],
    complianceGovernance: [
      { term: 'ISO 27001 / SOC 2 Type II / HIPAA', institution: 'IEEE/ACM/ISO', whyItMatters: 'Required compliance tokens for regulated cloud roles.' },
      { term: 'Least-Privilege IAM & Secret Rotation', institution: 'IEEE/ACM/ISO', whyItMatters: 'Core audit readiness control.' },
    ],
  },
  {
    id: 'fullstack',
    roleTitle: 'Full-Stack / Backend Software Engineer',
    matchPatterns: ['full stack', 'fullstack', 'software engineer', 'backend', 'frontend', 'react', 'node', 'typescript', 'java'],
    synonyms: ['Senior Software Engineer', 'Product Engineer', 'Distributed Backend Engineer'],
    powerVerbs: [
      'Architected',
      'Engineered',
      'Built',
      'Refactored',
      'Shipped',
      'Scaled',
      'Decoupled',
      'Debugged',
      'Tuned',
      'Cut',
    ],
    coreTechnical: [
      { term: 'TypeScript & JavaScript (ES2022+)', institution: 'O*NET', whyItMatters: 'Industry standard across modern React and Node/Express stacks.' },
      { term: 'React / Next.js', institution: 'O*NET', whyItMatters: 'Primary frontend ATS requirement.' },
      { term: 'Node.js / Python / Go / Java', institution: 'O*NET', whyItMatters: 'Core server runtime ecosystems.' },
      { term: 'PostgreSQL / SQL / Redis', institution: 'IEEE/ACM/ISO', whyItMatters: 'Relational data modeling, indexing, and distributed caching.' },
      { term: 'REST / GraphQL / WebSockets', institution: 'IEEE/ACM/ISO', whyItMatters: 'Real-time and contract-driven API architecture.' },
      { term: 'Automated Testing (Playwright / Vitest / Jest)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Proves production quality ownership.' },
    ],
    architectureSystems: [
      { term: 'Event-Driven Microservices & Queues', institution: 'IEEE/ACM/ISO', whyItMatters: 'Decouples heavy tasks from latency-sensitive HTTP paths.' },
      { term: 'Database Indexing & Query Optimization', institution: 'IEEE/ACM/ISO', whyItMatters: 'Direct fix for N+1 and p95 latency bottlenecks.' },
      { term: 'OAuth 2.1 / JWT / RBAC Security', institution: 'IEEE/ACM/ISO', whyItMatters: 'Essential multi-tenant authentication & authorization design.' },
    ],
    impactDelivery: [
      { term: 'API Latency (p95/p99) & Core Web Vitals', institution: 'Harvard OCS', whyItMatters: 'Quantifies frontend & backend speed wins.' },
      { term: 'Deployment Frequency & CI Reliability', institution: 'SHRM/PMI', whyItMatters: 'DORA engineering velocity metric.' },
    ],
    complianceGovernance: [
      { term: 'WCAG Accessibility & Security Headers', institution: 'IEEE/ACM/ISO', whyItMatters: 'Signals senior frontend craft and enterprise compliance.' },
      { term: 'GDPR / Data Encryption in Transit & Rest', institution: 'IEEE/ACM/ISO', whyItMatters: 'Required across SaaS B2B products.' },
    ],
  },
  {
    id: 'data-ml',
    roleTitle: 'Data Engineer / ML & Analytics Architect',
    matchPatterns: ['data', 'machine learning', 'ml ', 'analytics', 'snowflake', 'dbt', 'spark', 'etl', 'airflow'],
    synonyms: ['Analytics Engineer', 'Data Platform Engineer', 'MLOps Engineer'],
    powerVerbs: [
      'Ingested',
      'Modeled',
      'Extracted',
      'Indexed',
      'Benchmarked',
      'Validated',
      'Tuned',
      'Compressed',
      'Forecasted',
      'Unified',
    ],
    coreTechnical: [
      { term: 'SQL & Data Modeling (Dimensional/Star)', institution: 'O*NET', whyItMatters: 'Non-negotiable foundation for all data & analytics engineering roles.' },
      { term: 'Python (Pandas, PySpark, Polars)', institution: 'O*NET', whyItMatters: 'Distributed transformation & feature engineering.' },
      { term: 'dbt / Airflow / Dagster', institution: 'IEEE/ACM/ISO', whyItMatters: 'Modern declarative orchestration & lineage testing.' },
      { term: 'Snowflake / BigQuery / Redshift / Databricks', institution: 'O*NET', whyItMatters: 'Cloud warehouse & lakehouse core platforms.' },
      { term: 'Streaming ETL (Kafka / PubSub / CDC)', institution: 'IEEE/ACM/ISO', whyItMatters: 'Real-time event ingestion and incremental freshness.' },
    ],
    architectureSystems: [
      { term: 'Data Quality Contracts & Schema Evolution', institution: 'IEEE/ACM/ISO', whyItMatters: 'Prevents silent broken downstream dashboards and ML features.' },
      { term: 'Feature Stores & Model Registry (MLflow)', institution: 'WEF 2025', whyItMatters: 'Reproducible training-to-serving parity.' },
      { term: 'Partitioning & Warehouse Compute Optimization', institution: 'SHRM/PMI', whyItMatters: 'Cuts Snowflake/BigQuery credit burn directly.' },
    ],
    impactDelivery: [
      { term: 'Pipeline SLA Freshness & Runtime Reduction', institution: 'Harvard OCS', whyItMatters: 'Quantifies warehouse reliability and cost control.' },
      { term: 'Decision Latency & Forecast Accuracy', institution: 'SHRM/PMI', whyItMatters: 'Connects data pipelines directly to revenue/ops KPIs.' },
    ],
    complianceGovernance: [
      { term: 'Data Lineage, Masking & PII Governance', institution: 'IEEE/ACM/ISO', whyItMatters: 'Critical for GDPR, HIPAA, and AI training hygiene.' },
    ],
  },
  {
    id: 'product-tpm',
    roleTitle: 'Technical Product / Program Manager',
    matchPatterns: ['product manager', 'program manager', 'tpm', 'scrum', 'agile', 'delivery manager', 'architect'],
    synonyms: ['Technical Program Manager', 'AI Product Manager', 'Engineering Delivery Lead'],
    powerVerbs: [
      'Spearheaded',
      'Aligned',
      'Prioritized',
      'Negotiated',
      'Quantified',
      'Launched',
      'Expedited',
      'Governed',
      'Influenced',
      'Steered',
    ],
    coreTechnical: [
      { term: 'Product Strategy & PRDs / RFCs', institution: 'SHRM/PMI', whyItMatters: 'Bridges customer insight with crisp engineering specifications.' },
      { term: 'A/B Testing & Telemetry Funnels', institution: 'WEF 2025', whyItMatters: 'Evidence-driven iteration over opinion-based roadmaps.' },
      { term: 'System Architecture & API Literacy', institution: 'IEEE/ACM/ISO', whyItMatters: 'Essential for credible TPM trade-offs with staff engineers.' },
      { term: 'Agile / Kanban / DORA Metrics', institution: 'SHRM/PMI', whyItMatters: 'Standard execution governance framework.' },
    ],
    architectureSystems: [
      { term: 'Cross-Functional Dependency Mapping', institution: 'SHRM/PMI', whyItMatters: 'Prevents multi-team launch blockers.' },
      { term: 'Go-to-Market (GTM) & Enterprise Pilot Launch', institution: 'SHRM/PMI', whyItMatters: 'Connects engineering shipping to commercial ARR.' },
    ],
    impactDelivery: [
      { term: 'ARR / Conversion / Retention Lift', institution: 'Harvard OCS', whyItMatters: 'Top-line product business proof.' },
      { term: 'Cycle Time & On-Time Delivery Rate', institution: 'SHRM/PMI', whyItMatters: 'Core TPM execution KPI.' },
    ],
    complianceGovernance: [
      { term: 'Risk Register & SOC 2 / AI Ethics Governance', institution: 'SHRM/PMI', whyItMatters: 'Shows responsible executive program control.' },
    ],
  },
];

// ============================================================================
// 6. REGIONAL ATS MARKET PLAYBOOKS (INDIA, EU/GERMANY, US/UK, APAC, MENA)
// ============================================================================
export const REGIONAL_ATS_PLAYBOOKS: RegionalAtsPlaybook[] = [
  {
    id: 'india',
    regionLabel: 'India (Naukri Resdex / LinkedIn / Instahyre)',
    portals: 'Naukri Resdex, LinkedIn India, Instahyre, Cutshort',
    cvLengthTarget: '1–2 clean pages (475–650 words concise)',
    keyParsersRules: [
      'Naukri Resdex weights exact skill-tag frequency in Summary + Core Skills + Latest Role.',
      'Recruiters filter heavily by Notice Period ("Immediate Joiner" / "15–30 Days" / "Buyout Option").',
      'Keep current & target location clearly stated in Contact Header.',
    ],
    availabilityTokens: ['Immediate Joiner', 'Serving Notice Period', 'Notice Period: 30 Days', 'Open to Relocation'],
    formatMandates: ['Single-column DOCX/PDF', 'No tables or multi-column sidebars', 'Exact tool names + versions'],
  },
  {
    id: 'eu-dach',
    regionLabel: 'EU & Germany (StepStone / Xing / Workday)',
    portals: 'StepStone, Xing, LinkedIn EU, Workday, Personio',
    cvLengthTarget: '1–2 pages (500–600 words dynamic; clean EU CV)',
    keyParsersRules: [
      'Specify EU Work Authorization / EU Blue Card eligibility & language level (e.g., "English C1, German A2/B1").',
      'Reverse chronological MM/YYYY dates with city & country for every role.',
      'Quantified reliability, GDPR/ISO 27001 awareness, and structured engineering tone outperform hype.',
    ],
    availabilityTokens: ['EU Blue Card Eligible', 'Open to Relocation', 'English C1/Fluent', 'GDPR Compliant Systems'],
    formatMandates: ['Clean single-column EU layout', 'No decorative icons/tables', 'MM/YYYY date formatting'],
  },
  {
    id: 'us-uk',
    regionLabel: 'US & UK (Workday / Greenhouse / Lever)',
    portals: 'Greenhouse, Lever, Workday, Ashby, LinkedIn',
    cvLengthTarget: '1 page (<10 YOE) or 2 pages max (475–650 words)',
    keyParsersRules: [
      'Harvard OCS Action-Verb + Quantified Outcome structure is the gold standard.',
      'Zero personal photos, age, marital status, or full street address (City, State/Country only).',
      'Match exact Job Description phrasing naturally in Top Summary and Latest 5–6 bullets.',
    ],
    availabilityTokens: ['Authorized to Work', 'Open to Hybrid/Remote/Relocation', 'H-1B Transfer / Visa Sponsorship Ready'],
    formatMandates: ['Harvard Classic single-column', 'Standard section headings ("Experience", "Education", "Skills")'],
  },
  {
    id: 'apac',
    regionLabel: 'Singapore & APAC (MyCareersFuture / LinkedIn)',
    portals: 'MyCareersFuture, LinkedIn APAC, Seek Australia',
    cvLengthTarget: '2 pages concise (500–620 words)',
    keyParsersRules: [
      'Highlight regional multi-country stakeholder impact and enterprise scale.',
      'State visa/Employment Pass readiness or remote-first availability clearly.',
      'Include cloud certifications and compliance standards (MAS TRM / ISO 27001 where relevant).',
    ],
    availabilityTokens: ['EP Sponsorship Ready', 'Open to Relocation (SG / APAC)', 'Cross-Regional Delivery'],
    formatMandates: ['Single-column ATS-safe PDF/DOCX', 'Zero graphics or skill rating bars'],
  },
  {
    id: 'mena',
    regionLabel: 'UAE & MENA (Bayt / GulfTalent / LinkedIn)',
    portals: 'Bayt, GulfTalent, LinkedIn UAE/KSA',
    cvLengthTarget: '1–2 pages (500–620 words)',
    keyParsersRules: [
      'Highlight enterprise vendor management, cloud modernization, and stakeholder ROI.',
      'Clarify relocation readiness to Dubai / Abu Dhabi / Riyadh and notice period cleanly.',
    ],
    availabilityTokens: ['Open to Relocation (UAE/KSA)', 'Immediate / 30-Day Mobilization', 'Enterprise Transformation'],
    formatMandates: ['Clean executive typography', 'Clear chronological dates', 'Quantified cost & SLA wins'],
  },
];

// ============================================================================
// 7. UNIFIED WRITING PLAYBOOKS & RULES (ALL DOCUMENTS SYNTHESIZED)
// ============================================================================
export const UNIFIED_CONTENT_PLAYBOOKS: WritingFrameworkGuide[] = [
  {
    id: 'harvard-bullet',
    title: 'Harvard OCS Action-Verb Bullet Formula',
    targetUseCase: 'Resume Experience Bullets, LinkedIn Experience, Project Highlights',
    lengthOrScoreTarget: '1–2 crisp lines per bullet · >=50% quantified',
    coreFormula: 'Strong Action Verb + Technical Mechanism / Scope + Quantified Result (%, $, hrs, p95)',
    checklistRules: [
      'Never start with "Responsible for", "Worked on", "Helped", or personal pronouns ("I", "My").',
      'Lead every bullet with a high-impact verb from Leadership, Architecture, AI/Data, or Impact categories.',
      'Where exact numbers are missing in history, use honest conservative qualifiers ("~30%", "over 15", "approximately") rather than inventing fake metrics.',
    ],
  },
  {
    id: 'dynamic-static-cv',
    title: 'Dynamic (JD-Tailored) vs. Static (Portal) Resume Rules',
    targetUseCase: 'Job Applications vs. Naukri / LinkedIn / StepStone Master Profile',
    lengthOrScoreTarget: 'Dynamic: 500–600w (hard cap 475–650w) · Static: <=590w',
    coreFormula: '8-Step Order: Contact -> Summary (40-50w) -> Experience (<=350w) -> Skills (<=50w) -> Education (<=50w) -> Certs -> Optional',
    checklistRules: [
      'Summary ends with clear relocation/availability signal ("Open to relocation.").',
      'Latest role carries 5–6 outcome bullets; earlier roles compressed to 3–4 crisp lines (15–20+ YOE compressed into Early Career summary).',
      'Single-column only: zero tables, zero skill progress bars, zero icons, zero URLs embedded mid-bullet.',
    ],
  },
  {
    id: 'xyz-cover-letter',
    title: 'XYZ Cover Letter Method',
    targetUseCase: 'Cover Letters, Hiring Manager Cold Emails & InMails',
    lengthOrScoreTarget: '220–250 words strictly',
    coreFormula: 'Accomplished [X] as measured by [Z], by doing [Y] + Relocation line',
    checklistRules: [
      '2-sentence opening connecting your core domain directly to the company problem.',
      '2–3 sharp XYZ bullets proving impact without repeating your entire resume.',
      'Zero robotic clichés ("hardworking", "go-getter", "hit the ground running", "passionate self-starter").',
    ],
  },
  {
    id: 'star-interview',
    title: 'STAR / CAR Spoken Answer Blueprint',
    targetUseCase: 'Real-Time Scenario Simulations & 6-Question Mock Interviews',
    lengthOrScoreTarget: '90–120 seconds spoken (~180–240 words)',
    coreFormula: 'Situation (15%) + Task (10%) + Action with Trade-Offs (55%) + Quantified Result (20%)',
    checklistRules: [
      'Switch from "we" to strong individual ownership verbs ("I architected", "I diagnosed", "I escalated").',
      'State at least one concrete engineering or stakeholder trade-off you navigated.',
      'Close cleanly with the measurable outcome (uptime, latency, revenue protected, or hours reclaimed).',
    ],
  },
  {
    id: 'linkedin-70-20-10',
    title: '12-Step LinkedIn Audit & 70-20-10 Content System',
    targetUseCase: 'LinkedIn Headline, About Section (150–200w) & Weekly Posts',
    lengthOrScoreTarget: 'Headline <=210 chars · About 150–200w · Posts 200–300w',
    coreFormula: 'Headline = [Target Role] | [3–4 Core Stack Tokens] | [Quantified Value] · Posts = 70% Expertise / 20% Engagement / 10% Wins',
    checklistRules: [
      'First 2 lines of About and Posts act as a high-clarity hook before "See more".',
      'Embed primary ATS role synonyms in Headline, Skills, and Featured Projects.',
      'Use respectful, value-first 3-sentence recruiter outreach notes under 290 chars for connection invites.',
    ],
  },
  {
    id: 'goldman-scan-6s',
    title: '6-Second Recruiter Scan & Goldman Sachs Panel Standard',
    targetUseCase: 'Final Resume Pass Before Submitting to Top Banks, Consulting & Tier-1 Tech',
    lengthOrScoreTarget: '6–7s initial review · 1 page (<10 YOE) · 0 typos',
    coreFormula: 'Action Verb (speaks to skill) + Task (what did you do & how) + Outcome (Ted Rogers 2025)',
    checklistRules: [
      'Goldman Sachs Rule: Personality comes through context and leadership—never rely on decorative color or photos.',
      'Goldman Sachs Rule: Quantify ALL work—even retail, support, freelance, or volunteer projects—into measurable impact.',
      'Never finalize overnight: have at least 2 peers/mentors scan for typos and make sure key facts pop within 6–7 seconds.',
    ],
  },
  {
    id: 'skills-based-pivot-cv',
    title: 'PwC Skills-Based Pivot CV, Reflective Cover Letter & SPAG Guide',
    targetUseCase: 'Career Switchers (e.g., RPA -> AI, Ops -> TPM), Early Career & Cover Letters',
    lengthOrScoreTarget: '11pt clean font · Max 2 A4 pages · 3–4 paragraph Cover Letter',
    coreFormula: 'Skills-Based CV Sections + Reflective (Not Descriptive) Cover Letter + SPAG Audit',
    checklistRules: [
      'Use crisp 11pt Arial, Calibri, or Times New Roman and professional Firstname.Lastname@domain email.',
      'PwC Skills-Based CV Strategy: Group bullets under transferable skill headers when pivoting domains so recruiters see proof immediately.',
      'Keep cover letters to 3–4 reflective paragraphs showing WHY past wins make you valuable, matching CV typography, with strict SPAG (Spelling, Punctuation, Grammar) verification.',
    ],
  },
];

// ============================================================================
// 7B. COMPLETE 16-PDF FUNCTIONAL ACTION VERB DIRECTORY (~360+ UNIQUE VERBS)
// ============================================================================
export const PDF_EXTENDED_VERB_GROUPS: PdfExtendedVerbGroup[] = [
  {
    id: 'pdf-leadership-mgmt',
    title: 'Leadership, Management & Accomplishment Verbs',
    sources: 'Harvard OCS · Yale OCS · UPenn · MIT CAPD · WMU Management · Yana Parker',
    verbs: [
      'Accelerated', 'Accomplished', 'Achieved', 'Acquired', 'Administered', 'Advanced', 'Aligned',
      'Anchored', 'Anticipated', 'Appointed', 'Approved', 'Assigned', 'Attained', 'Authorized',
      'Awarded', 'Blocked', 'Centralized', 'Certified', 'Chaired', 'Championed', 'Changed',
      'Chartered', 'Completed', 'Complied', 'Conceived', 'Conducted', 'Consolidated', 'Contracted',
      'Controlled', 'Converted', 'Coordinated', 'Decided', 'Decreased', 'Delegated', 'Delivered',
      'Designated', 'Determined', 'Developed', 'Directed', 'Doubled', 'Drove', 'Effected',
      'Eliminated', 'Emphasized', 'Empowered', 'Energized', 'Enforced', 'Enhanced', 'Enlisted',
      'Ensured', 'Established', 'Evaluated', 'Exceeded', 'Excelled', 'Executed', 'Expanded',
      'Expedited', 'Facilitated', 'Finalized', 'Formalized', 'Formed', 'Founded', 'Fulfilled',
      'Gained', 'Generated', 'Governed', 'Guided', 'Handled', 'Headed', 'Hired', 'Hosted',
      'Improved', 'Incorporated', 'Increased', 'Initiated', 'Innovated', 'Inspected', 'Instituted',
      'Integrated', 'Introduced', 'Launched', 'Led', 'Managed', 'Mastered', 'Maximized',
      'Merged', 'Mobilized', 'Modernized', 'Motivated', 'Navigated', 'Ordered', 'Organized',
      'Originated', 'Outpaced', 'Outperformed', 'Outsourced', 'Overcame', 'Overhauled', 'Oversaw',
      'Owned', 'Partnered', 'Piloted', 'Pioneered', 'Planned', 'Positioned', 'Presided',
      'Prioritized', 'Produced', 'Promoted', 'Protected', 'Qualified', 'Recommended', 'Recognized',
      'Recommended', 'Recruited', 'Redefined', 'Redesigned', 'Reduced', 'Reorganized', 'Replaced',
      'Resolved', 'Restored', 'Restructured', 'Reviewed', 'Revitalized', 'Revolutionized', 'Salvaged',
      'Satisfied', 'Saved', 'Scaled', 'Scheduled', 'Secured', 'Selected', 'Spearheaded',
      'Sponsored', 'Staffed', 'Standardized', 'Steered', 'Stimulated', 'Strategized', 'Streamlined',
      'Strengthened', 'Structured', 'Succeeded', 'Supervised', 'Surpassed', 'Sustained', 'Systematized',
      'Terminated', 'Transformed', 'Unified', 'Upgraded', 'Utilized', 'Won',
    ],
  },
  {
    id: 'pdf-technical-systems',
    title: 'Technical, Engineering, AI & Automation Verbs',
    sources: 'MIT CAPD · Yale OCS · UPenn · WMU IT Keywords · Harvard OCS',
    verbs: [
      'Adapted', 'Architected', 'Assembled', 'Automated', 'Benchmarked', 'Built', 'Calculated',
      'Calibrated', 'Coded', 'Computed', 'Configured', 'Conserved', 'Constructed', 'Containerized',
      'Converted', 'Debugged', 'Decoupled', 'Deployed', 'Designed', 'Devised', 'Diagnosed',
      'Disassembled', 'Distilled', 'Engineered', 'Extracted', 'Fabricated', 'Fine-Tuned', 'Grounded',
      'Hardened', 'Implemented', 'Indexed', 'Ingested', 'Installed', 'Instrumented', 'Integrated',
      'Maintained', 'Manufactured', 'Migrated', 'Modeled', 'Modularized', 'Operated', 'Optimized',
      'Orchestrated', 'Overhauled', 'Parsed', 'Pinpointed', 'Productionized', 'Profiled', 'Programmed',
      'Provisioned', 'Rebuilt', 'Reclaimed', 'Rectified', 'Re-engineered', 'Refactored', 'Refined',
      'Regulated', 'Remodeled', 'Repaired', 'Restored', 'Routed', 'Serviced', 'Shipped',
      'Simplified', 'Simulated', 'Solved', 'Specialized', 'Stabilized', 'Standardized', 'Synthesized',
      'Systematized', 'Tested', 'Troubleshot', 'Tuned', 'Uncovered', 'Upgraded', 'Validated',
      'Vectorized', 'Verified',
    ],
  },
  {
    id: 'pdf-research-data',
    title: 'Research, Analysis & Investigation Verbs',
    sources: 'Yale OCS · UPenn · MIT CAPD · Ted Rogers 2025 · Yana Parker',
    verbs: [
      'Analyzed', 'Assessed', 'Audited', 'Catalogued', 'Cited', 'Clarified', 'Classified',
      'Co-authored', 'Collected', 'Compared', 'Compiled', 'Conducted', 'Correlated', 'Critiqued',
      'Deconstructed', 'Detected', 'Diagnosed', 'Discovered', 'Dissected', 'Documented', 'Estimated',
      'Evaluated', 'Examined', 'Experimented', 'Explored', 'Extracted', 'Extrapolated', 'Formulated',
      'Gathered', 'Identified', 'Inspected', 'Interpreted', 'Interviewed', 'Investigated', 'Located',
      'Mapped', 'Measured', 'Monitored', 'Observed', 'Pinpointed', 'Predicted', 'Proved',
      'Quantified', 'Questioned', 'Researched', 'Retrieved', 'Reviewed', 'Scrutinized', 'Searched',
      'Solved', 'Studied', 'Summarized', 'Surveyed', 'Systemized', 'Tested', 'Tracked',
      'Triaged', 'Uncovered',
    ],
  },
  {
    id: 'pdf-communication-gtm',
    title: 'Communication, Sales, Consulting & Stakeholder Verbs',
    sources: 'Yale OCS · UPenn · Ted Rogers 2025 · WMU Management · MIT CAPD',
    verbs: [
      'Addressed', 'Advertised', 'Advised', 'Advocated', 'Amplified', 'Arbitrated', 'Arranged',
      'Articulated', 'Authored', 'Bridged', 'Briefed', 'Broadened', 'Canvassed', 'Cautioned',
      'Challenged', 'Clarified', 'Closed', 'Collaborated', 'Combined', 'Communicated', 'Composed',
      'Condensed', 'Conferred', 'Confronted', 'Consulted', 'Contacted', 'Contributed', 'Converted',
      'Conveyed', 'Convinced', 'Cooperated', 'Corresponded', 'Counseled', 'Debated', 'Defined',
      'Demonstrated', 'Described', 'Discussed', 'Drafted', 'Edited', 'Elicited', 'Enabled',
      'Enlisted', 'Explained', 'Expressed', 'Familiarized', 'Formulated', 'Framed', 'Forged',
      'Influenced', 'Informed', 'Inspired', 'Interacted', 'Interpreted', 'Interviewed', 'Involved',
      'Judged', 'Lectured', 'Liaised', 'Listened', 'Lobbied', 'Marketed', 'Mediated',
      'Moderated', 'Negotiated', 'Outlined', 'Participated', 'Persuaded', 'Pitched', 'Presented',
      'Promoted', 'Proposed', 'Prospected', 'Publicized', 'Published', 'Reconciled', 'Recruited',
      'Referred', 'Reinforced', 'Reported', 'Represented', 'Resolved', 'Responded', 'Reviewed',
      'Solicited', 'Specified', 'Spoke', 'Summarized', 'Synthesized', 'Tailored', 'Translated',
      'Upsold', 'Wrote',
    ],
  },
  {
    id: 'pdf-financial-ops-teaching',
    title: 'Financial, Operations, Creative, Teaching & Service Verbs',
    sources: 'Yale OCS · UPenn · MIT CAPD · Yana Parker · Ted Rogers 2025',
    verbs: [
      'Accentuated', 'Accompanied', 'Acted', 'Abstracted', 'Adjusted', 'Aided', 'Allocated',
      'Amended', 'Applied', 'Appraised', 'Assisted', 'Attended', 'Audited', 'Balanced',
      'Bought', 'Brainstormed', 'Budgeted', 'Capitalized', 'Categorized', 'Charted', 'Checked',
      'Classified', 'Coached', 'Collated', 'Conceptualized', 'Constructed', 'Corrected', 'Created',
      'Cultivated', 'Customized', 'Demystified', 'Devoted', 'Diagrammed', 'Dispatched', 'Displayed',
      'Distributed', 'Drew', 'Earned', 'Educated', 'Enabled', 'Encouraged', 'Entertained',
      'Equipped', 'Executed', 'Exhibited', 'Explained', 'Fashioned', 'Figured', 'Filed',
      'Financed', 'Focused', 'Forecasted', 'Fostered', 'Furnished', 'Furthered', 'Graded',
      'Guided', 'Helped', 'Illustrated', 'Imagined', 'Improvised', 'Individualized', 'Instilled',
      'Instructed', 'Invented', 'Issued', 'Logged', 'Mentored', 'Modified', 'Monitored',
      'Obtained', 'Onboarded', 'Originated', 'Painted', 'Performed', 'Photographed', 'Played',
      'Plotted', 'Prepared', 'Prevented', 'Processed', 'Procured', 'Projected', 'Provided',
      'Purchased', 'Recorded', 'Recovered', 'Registered', 'Rehabilitated', 'Rendered', 'Reserved',
      'Revamped', 'Revised', 'Routed', 'Screened', 'Served', 'Set up', 'Settled',
      'Shaped', 'Sold', 'Submitted', 'Supplied', 'Supported', 'Tabulated', 'Targeted',
      'Taught', 'Trained', 'Transmitted', 'Treated', 'Tutored', 'Updated', 'Upskilled',
      'Visualized', 'Volunteered', 'Yielded',
    ],
  },
];

// ============================================================================
// 7C. WMU HAWORTH MANAGEMENT & IT PROCESS KEYWORDS (TERMS & PROCESSES)
// ============================================================================
export const DOMAIN_PROCESS_KEYWORD_BANKS: DomainProcessBank[] = [
  {
    id: 'wmu-management',
    title: 'Management, Strategy & Commercial Operations Terms',
    sourceLabel: 'WMU Haworth College of Business · Management Resume Keywords',
    advisoryNote:
      'Use concrete process terms (ROA/ROE/ROI, Cost Avoidance, Change Management, P&L) rather than generic personality adjectives.',
    terms: [
      'Assessment and Selection', 'Asset Management', 'Benchmarking', 'Budgeting and Fiscal Control',
      'Business Reengineering', 'Business Restructuring', 'Capital Budget', 'Change Management',
      'Contract Negotiations', 'Corporate Communications', 'Cost Avoidance', 'Customer Retention',
      'Dispute Arbitration', 'Engineering Management', 'Executive Leadership', 'Incentive Structures',
      'Leadership Development', 'Margin Improvement', 'Matrix Management', 'Mergers & Acquisitions (M&A)',
      'Multi-Site Operations', 'Operating Budget', 'Organizational Development', 'Organizational Effectiveness',
      'Performance Appraisal & Management', 'Process Improvement', 'Process Reengineering', 'Procurement',
      'Profit and Loss (P&L)', 'Program Design', 'Project Management', 'Quality Control / Assurance',
      'ROA / ROE / ROI', 'Regulatory Affairs & Compliance', 'Resource Planning', 'Risk Mitigation',
      'Strategic Management & Planning', 'Succession Planning', 'Training & Development',
      'Vendor Management', 'Workflow Reviews', 'Workforce Planning',
    ],
    overusedTraitWarnings: [
      'Go getter', 'Hardworking', 'Passionate', 'Self-starter', 'Results oriented',
      'Team player', 'High energy', 'Quick learner',
    ],
  },
  {
    id: 'wmu-it',
    title: 'Information Technology, Systems & Security Terms',
    sourceLabel: 'WMU Haworth College of Business · IT Resume Keywords',
    advisoryNote:
      'Include exact ATS-indexed system terms where supported by real hands-on delivery.',
    terms: [
      'Application Development', 'Architecture', 'Artificial Intelligence (AI)', 'Business Analytics',
      'Business Continuity', 'Business Support Systems (BSS)', 'B2B / B2C Systems',
      'Business Transformation', 'Capital Budgets', 'Certificate Authority (CA)', 'Change Management',
      'Competitive Intelligence', 'Component Development', 'Data Controller',
      'Data Mining & Warehousing', 'Database Administration', 'Database Integration',
      'Delivery Systems', 'Electronic Data Interchange (EDI)', 'Encryption', 'Enterprise Systems',
      'Fault Analysis', 'Geographic Information System (GIS)', 'Information Security',
      'Infrastructure Development', 'Intellectual Property Rights (IPR)', 'Knowledge Management',
      'LAN / WAN', 'Management Information System (MIS)', 'Multiplatform Integration',
      'Needs Assessment', 'Network Administration', 'Operations Support Systems (OSS)',
      'Privacy Policy', 'Process Re-engineering', 'Product Launch & Testing',
      'Program Management', 'Quality Assurance (QA)', 'Root Cause Analysis',
      'Software Configuration', 'Solutions Delivery', 'Structured Query Language (SQL)',
      'Systems Administration & Configuration', 'Systems Deployment & Design',
      'Systems Development Life Cycle (SDLC)', 'Technical Documentation', 'Turnkey Solutions',
      'Unix / Linux', 'Vendor Management', 'Voice over Internet Protocol (VoIP)',
    ],
    overusedTraitWarnings: [
      'Technical', 'Specialist', 'Task oriented', 'Hardworking', 'Go getter',
    ],
  },
];

// ============================================================================
// 7D. RECRUITER PANEL & EMPLOYABILITY BENCHMARKS (TRSM 2025 · GOLDMAN · PWC)
// ============================================================================
export const RECRUITER_FIELD_BENCHMARKS: RecruiterFieldBenchmark[] = [
  {
    id: 'trsm-2025',
    source: 'Ted Rogers School Business Career Hub (Strive to Thrive, July 2025)',
    headlineMetric: '6–7 Seconds Initial Recruiter Review',
    summary:
      'Recruiters spend 6–7 seconds on first resume scan (Indeed 2025). Every bullet must immediately answer skill + execution + impact.',
    actionableRules: [
      'Formula: Action Verb (speaks to the skill) + Task (what did you do & how did you do it) + Outcome.',
      'Target 1 clean page if <10 years of experience so top accomplishments fit above the fold.',
      'Tailor sales/BD, operations, marketing, finance, or project verbs to mirror the exact hiring track.',
    ],
  },
  {
    id: 'goldman-panel',
    source: 'Goldman Sachs Recruiters Panel Transcript',
    headlineMetric: 'Context & Leadership > Decorative Color · Zero Photos',
    summary:
      'Recruiters want scannable context, ownership, and mistake-free polish rather than visual flair or headshots.',
    actionableRules: [
      'Skip headshots/photos on resumes—reclaim scarce space for achievements, projects, and leadership.',
      'Quantify all past work—including retail, customer ops, campus clubs, or volunteering—into measurable scale.',
      'Never finish a resume the night before; run 2+ peer/mentor reviews to guarantee zero typos.',
    ],
  },
  {
    id: 'pwc-toolkit',
    source: 'PwC Employability Skills Toolkit',
    headlineMetric: '11pt Clean Typography · Reflective Cover Letter · STAR Two-Way Dialogue',
    summary:
      'Hiring teams look for clear formatting, evidence-backed achievements, SPAG accuracy, and conversational confidence.',
    actionableRules: [
      'Use crisp 11pt Arial, Calibri, or Times New Roman and professional Firstname.Lastname@domain contact emails.',
      'For career switchers, consider a Skills-Based CV grouping transferable wins under target competencies.',
      'Cover letters: 3–4 reflective paragraphs matching CV style, proving company research, with strict SPAG checks.',
      'Interviews are two-way conversations—ask clarifying questions rather than guessing if a prompt is unclear.',
    ],
  },
];

// ============================================================================
// 8. DETERMINISTIC MATCHERS & REAL-TIME LEXICON AUDIT ENGINE
// ============================================================================

const ALL_STRONG_VERBS_MAP: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const group of PDF_EXTENDED_VERB_GROUPS) {
    for (const v of group.verbs) {
      m.set(v.toLowerCase(), group.title);
    }
  }
  for (const cat of ACTION_VERB_CATEGORIES) {
    for (const v of cat.verbs) {
      m.set(v.verb.toLowerCase(), cat.title);
    }
  }
  return m;
})();

const ALL_DOMAIN_PROCESS_TERMS: string[] = Array.from(
  new Set(DOMAIN_PROCESS_KEYWORD_BANKS.flatMap((bank) => bank.terms))
);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function matchRoleKeywordPack(targetRole?: string): RoleKeywordPack {
  const q = (targetRole || '').toLowerCase();
  if (!q.trim()) return ROLE_KEYWORD_PACKS[0];

  for (const pack of ROLE_KEYWORD_PACKS) {
    if (pack.matchPatterns.some((pat) => q.includes(pat))) {
      return pack;
    }
  }
  if (/manager|product|program|scrum|lead/i.test(q)) {
    return ROLE_KEYWORD_PACKS.find((p) => p.id === 'product-tpm') || ROLE_KEYWORD_PACKS[0];
  }
  if (/data|ml|machine|analytics|bi/i.test(q)) {
    return ROLE_KEYWORD_PACKS.find((p) => p.id === 'data-ml') || ROLE_KEYWORD_PACKS[0];
  }
  if (/cloud|sre|devops|security|network|infra/i.test(q)) {
    return ROLE_KEYWORD_PACKS.find((p) => p.id === 'cloud-sre') || ROLE_KEYWORD_PACKS[0];
  }
  if (/front|back|full|software|developer|react|node/i.test(q)) {
    return ROLE_KEYWORD_PACKS.find((p) => p.id === 'fullstack') || ROLE_KEYWORD_PACKS[0];
  }
  return ROLE_KEYWORD_PACKS[0];
}

export function matchRegionalPlaybook(regionHint?: string): RegionalAtsPlaybook {
  const q = (regionHint || '').toLowerCase();
  if (q.includes('eu') || q.includes('germany') || q.includes('dach') || q.includes('stepstone')) {
    return REGIONAL_ATS_PLAYBOOKS[1];
  }
  if (q.includes('us') || q.includes('uk') || q.includes('workday') || q.includes('greenhouse')) {
    return REGIONAL_ATS_PLAYBOOKS[2];
  }
  if (q.includes('singapore') || q.includes('apac') || q.includes('australia')) {
    return REGIONAL_ATS_PLAYBOOKS[3];
  }
  if (q.includes('uae') || q.includes('mena') || q.includes('dubai') || q.includes('saudi')) {
    return REGIONAL_ATS_PLAYBOOKS[4];
  }
  return REGIONAL_ATS_PLAYBOOKS[0];
}

/**
 * Analyzes any career text (resume, cover letter, portfolio case study, LinkedIn copy,
 * or live interview answer) instantaneously with zero API calls.
 */
export function analyzeCareerTextWithLexicon(
  text: string,
  targetRole?: string
): LexiconTextAuditResult {
  const raw = (text || '').trim();
  const pack = matchRoleKeywordPack(targetRole);
  const allPackKeywords: RoleKeywordItem[] = [
    ...pack.coreTechnical,
    ...pack.architectureSystems,
    ...pack.impactDelivery,
    ...pack.complianceGovernance,
  ];

  if (!raw) {
    return {
      wordCount: 0,
      lineCount: 0,
      quantifiedLineCount: 0,
      metricRatioPct: 0,
      strongVerbsFound: [],
      weakOpenersFound: [],
      clichesFound: [],
      matchedRolePackId: pack.id,
      matchedRolePackTitle: pack.roleTitle,
      matchedRoleKeywords: [],
      missingRoleKeywords: allPackKeywords,
      recommendedPowerVerbs: pack.powerVerbs,
      communicationScore: 0,
      topFixes: ['Add resume, summary, or draft text to run a live Action Verb, Cliché, and ATS Keyword audit.'],
    };
  }

  const lower = raw.toLowerCase();
  const words = raw.split(/\s+/).filter(Boolean);
  const lines = raw
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 14);

  const metricRegex = /(\d+\s*%|\$\s*\d+|€\s*\d+|₹\s*\d+|\d+\s*[kKmMbB]\+?|\d+x\b|\d+\+\s*(?:years|yrs|hrs|hours|ms|sec|min|days|users|clients|services|bots|pipelines))/i;
  const quantifiedLineCount = lines.filter((l) => metricRegex.test(l)).length;
  const metricRatioPct = lines.length > 0 ? Math.round((quantifiedLineCount / lines.length) * 100) : 0;

  // Detect strong Harvard OCS verbs
  const strongSeen = new Set<string>();
  const strongVerbsFound: { verb: string; category: string }[] = [];
  for (const [verbLower, catTitle] of ALL_STRONG_VERBS_MAP.entries()) {
    const rx = new RegExp(`\\b${escapeRegex(verbLower)}\\b`, 'i');
    if (rx.test(raw) && !strongSeen.has(verbLower)) {
      strongSeen.add(verbLower);
      const displayVerb = verbLower.charAt(0).toUpperCase() + verbLower.slice(1);
      strongVerbsFound.push({ verb: displayVerb, category: catTitle });
    }
  }

  // Detect weak/passive verbs & phrases
  const weakOpenersFound: WeakVerbReplacement[] = [];
  for (const w of WEAK_VERB_REPLACEMENTS) {
    const needle = w.weakPhrase.trim();
    const rx = new RegExp(`(?:^|[\\s•\\-*.;:])${escapeRegex(needle)}(?:\\b|\\s)`, 'i');
    if (rx.test(lower)) {
      weakOpenersFound.push(w);
    }
  }

  // Detect AI & corporate clichés
  const clichesFound: ClicheEntry[] = [];
  for (const c of CLICHE_BLOCKLIST) {
    const rx = new RegExp(`\\b${escapeRegex(c.phrase)}\\b`, 'i');
    if (rx.test(lower)) {
      clichesFound.push(c);
    }
  }

  // Detect Role Pack Keywords
  const matchedRoleKeywords: RoleKeywordItem[] = [];
  const missingRoleKeywords: RoleKeywordItem[] = [];
  for (const item of allPackKeywords) {
    // Check base term or parenthetical tokens cleanly
    const cleanTokens = item.term
      .split(/[/(),]/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const matched = cleanTokens.some((tok) => {
      const rx = new RegExp(`\\b${escapeRegex(tok)}\\b`, 'i');
      return rx.test(raw);
    });
    if (matched) matchedRoleKeywords.push(item);
    else missingRoleKeywords.push(item);
  }

  // Detect WMU Management & IT Process Terms
  const processKeywordsFound: string[] = [];
  for (const term of ALL_DOMAIN_PROCESS_TERMS) {
    const cleanTokens = term
      .split(/[/(),&]/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3);
    if (cleanTokens.some((tok) => new RegExp(`\\b${escapeRegex(tok)}\\b`, 'i').test(raw))) {
      processKeywordsFound.push(term);
    }
  }

  // Heuristic communication readiness score (0-100)
  const verbScore = Math.min(35, strongVerbsFound.length * 4);
  const metricScore = Math.min(30, Math.round(metricRatioPct * 0.55));
  const keywordScore =
    allPackKeywords.length > 0
      ? Math.min(
          35,
          Math.round((matchedRoleKeywords.length / Math.min(allPackKeywords.length, 14)) * 32) +
            Math.min(5, processKeywordsFound.length)
        )
      : 20;
  const penalty = weakOpenersFound.length * 6 + clichesFound.length * 7;
  const communicationScore = Math.max(12, Math.min(100, verbScore + metricScore + keywordScore - penalty));

  const topFixes: string[] = [];
  if (weakOpenersFound.length > 0) {
    const firstWeak = weakOpenersFound[0];
    topFixes.push(
      `Replace passive "${firstWeak.weakPhrase.trim()}" with stronger verbs like ${firstWeak.strongAlternatives.slice(0, 3).join(', ')}.`
    );
  }
  if (clichesFound.length > 0) {
    topFixes.push(
      `Remove AI/corporate clichés (${clichesFound.slice(0, 2).map((c) => `"${c.phrase}"`).join(', ')}) and replace with measurable outcomes (Goldman Sachs & Ted Rogers 2025 standard).`
    );
  }
  if (metricRatioPct < 40 && lines.length >= 2) {
    topFixes.push(
      `Only ${metricRatioPct}% of statements show quantified metrics—add %, $, latency (ms), or hours saved to >=50% of bullets (Ted Rogers Action Verb + Task + Outcome).`
    );
  }
  if (strongVerbsFound.length < 4 && words.length >= 25) {
    topFixes.push(
      `Increase Action Verb diversity using high-signal ${pack.roleTitle} verbs: ${pack.powerVerbs.slice(0, 4).join(', ')}.`
    );
  }
  if (missingRoleKeywords.length > 0) {
    topFixes.push(
      `If supported by your real work, weave in ${pack.roleTitle} keywords: ${missingRoleKeywords.slice(0, 3).map((k) => k.term).join(', ')}.`
    );
  }
  if (topFixes.length === 0) {
    topFixes.push(
      'Strong Harvard/Yale/MIT/UPenn action verbs, zero cliché risk, and solid quantified metric density detected (6–7s recruiter scan ready).'
    );
  }

  return {
    wordCount: words.length,
    lineCount: lines.length,
    quantifiedLineCount,
    metricRatioPct,
    strongVerbsFound,
    weakOpenersFound,
    clichesFound,
    matchedRolePackId: pack.id,
    matchedRolePackTitle: pack.roleTitle,
    matchedRoleKeywords,
    missingRoleKeywords,
    recommendedPowerVerbs: pack.powerVerbs,
    communicationScore,
    topFixes,
    processKeywordsFound,
  };
}

/**
 * Generates compact, authoritative prompt grounding for server-side Gemini calls
 * so resumes, cover letters, LinkedIn copy, outreach, portfolio case studies,
 * and interview evaluations all adhere to the exact same researched lexicon across all 16 documents.
 */
export function buildAiPromptLexiconContext(options: {
  targetRole?: string;
  regionHint?: string;
  includeRegionalRules?: boolean;
}): string {
  const pack = matchRoleKeywordPack(options.targetRole);
  const regional = matchRegionalPlaybook(options.regionHint);
  const bannedCliches = CLICHE_BLOCKLIST.slice(0, 12)
    .map((c) => `"${c.phrase}"`)
    .join(', ');
  const weakAvoid = WEAK_VERB_REPLACEMENTS.slice(0, 8)
    .map((w) => `"${w.weakPhrase.trim()}"`)
    .join(', ');
  const topTech = pack.coreTechnical
    .slice(0, 6)
    .map((k) => `${k.term} (${k.institution})`)
    .join(', ');
  const topArch = pack.architectureSystems
    .slice(0, 5)
    .map((k) => `${k.term} (${k.institution})`)
    .join(', ');
  const itProcessTerms = DOMAIN_PROCESS_KEYWORD_BANKS[1].terms.slice(0, 10).join(', ');
  const mgmtProcessTerms = DOMAIN_PROCESS_KEYWORD_BANKS[0].terms.slice(0, 8).join(', ');

  const lines = [
    `AUTHORITATIVE WRITING & KEYWORD STANDARDS (16-Document Consolidated Career Lexicon):`,
    `- University Career Centers (Harvard OCS · Yale OCS · UPenn · MIT CAPD · Ted Rogers 2025): Open bullets with high-agency accomplishment verbs for ${pack.roleTitle}: ${pack.powerVerbs.join(', ')}. Formula: Action Verb (speaks to skill) + Task (what & how) + Quantified Outcome.`,
    `- Goldman Sachs & PwC Quality Gates: Zero photos; context & leadership over decorative styling; 11pt crisp clean structure; strict SPAG (spelling/punctuation/grammar); 3–4 paragraph reflective cover letters; quantify ALL work including retail/volunteer/ops; consider Skills-Based grouping for domain switchers.`,
    `- Banned Weak/Passive Openers: NEVER start bullets with ${weakAvoid}.`,
    `- Banned AI/Corporate Clichés & Empty Trait Adjectives: NEVER use ${bannedCliches}. Replace bare adjectives ("go-getter", "hardworking", "self-starter") with measurable delivery.`,
    `- Institutional Role Keywords (${pack.roleTitle}): Core Tech [${topTech}]; Systems & Architecture [${topArch}].`,
    `- WMU Haworth IT & Management Process Lexicon (use where genuine): IT [${itProcessTerms}]; Management [${mgmtProcessTerms}].`,
  ];

  if (options.includeRegionalRules && options.regionHint) {
    lines.push(
      `- Regional ATS Rules (${regional.regionLabel}): Target ${regional.cvLengthTarget}; Availability tokens [${regional.availabilityTokens.join(', ')}]; Format [${regional.formatMandates.join(', ')}].`
    );
  }

  return lines.join('\n');
}
