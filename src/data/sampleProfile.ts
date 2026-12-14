import { WorkspaceProfile } from '../types';
import { autoLayoutMindMap } from '../utils/workspaceHelpers';

export function createSampleProfile(): WorkspaceProfile {
  const now = '2026-12-10T09:00:00.000Z';

  const mindMapNodes = autoLayoutMindMap([
    {
      id: 'mm_root',
      parentId: null,
      label: 'RPA to AI Career Sprint',
      notes:
        '5.7 YOE Software Engineer (4.3 YOE Attended RPA) turning a 4-month career gap into an Applied AI / Intelligent Automation offer in 1–4 weeks across India (immediate joiner) & Germany/EU visa-sponsored roles.',
      x: 0,
      y: 0,
      depth: 0,
      importance: 'must-know',
    },
    {
      id: 'mm_pos',
      parentId: 'mm_root',
      label: 'Positioning & Gap Framing',
      notes:
        'Frame Attended RPA experience as human-in-the-loop workflow orchestration and the 4-month gap as focused AI engineering upskilling + immediate availability.',
      x: 0,
      y: 0,
      depth: 1,
      importance: 'must-know',
      whyImportant: 'Stops ATS and recruiters from auto-rejecting on legacy RPA titles or the 4-month gap.',
    },
    {
      id: 'mm_pos_1',
      parentId: 'mm_pos',
      label: 'ATS Resume Rewrite',
      notes:
        'Lead with Immediate Joiner (India) / EU Blue Card eligible, Python, LLM Agent Orchestration, REST APIs, and SLA telemetry.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'must-know',
      whyImportant: 'Highest leverage Day 1 bottleneck across Naukri Resdex and StepStone parsers.',
    },
    {
      id: 'mm_pos_2',
      parentId: 'mm_pos',
      label: 'Confident 4-Month Gap Script',
      notes:
        '15-second forward-looking narrative: completed hands-on LLM agent projects and now immediately available to ship on Day 1.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'must-know',
      whyImportant: 'Asked in nearly 100% of recruiter screens; crisp confidence converts screens to tech rounds.',
    },
    {
      id: 'mm_proof',
      parentId: 'mm_root',
      label: 'Fast Portfolio Proof (AI Agents)',
      notes: 'Ship 2 concrete GitHub repos proving production AI agent reliability within 10 days.',
      x: 0,
      y: 0,
      depth: 1,
      importance: 'must-know',
      whyImportant: 'Verifiable production-style code bridges RPA experience into Applied AI engineering.',
    },
    {
      id: 'mm_proof_1',
      parentId: 'mm_proof',
      label: 'Human-in-Loop AI Agent',
      notes:
        'Modernize Attended RPA workflow into FastAPI + structured LLM extraction with fallback queue and accuracy benchmark.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'must-know',
      whyImportant: 'Demonstrates structured outputs, tool calling, and guardrails for Applied AI roles.',
    },
    {
      id: 'mm_proof_2',
      parentId: 'mm_proof',
      label: '2-Min Architecture Loom',
      notes:
        'Walk through latency, token cost per 1,000 docs, retry safety, and audit logging for hiring managers.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'recommended',
      whyImportant: 'Doubles response rates on hiring manager DMs by showing engineering rigor visually.',
    },
    {
      id: 'mm_portals',
      parentId: 'mm_root',
      label: 'India & StepStone Portals',
      notes:
        'Dual-track daily execution: fast India Immediate Joiner interviews + Germany/EU visa-sponsored roles on StepStone & LinkedIn.',
      x: 0,
      y: 0,
      depth: 1,
      importance: 'recommended',
      whyImportant: 'Parallel domestic + overseas funnels balance 1–4 week speed with EU relocation upside.',
    },
    {
      id: 'mm_portals_1',
      parentId: 'mm_portals',
      label: 'India Immediate Joiner Funnel',
      notes:
        'Naukri (9 AM daily refresh with Immediate Joiner tag), LinkedIn India, and direct hiring manager DMs.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'must-know',
      whyImportant: 'Fastest path to offers within 1–3 weeks for immediate joiners.',
    },
    {
      id: 'mm_portals_2',
      parentId: 'mm_portals',
      label: 'Germany / EU Visa Track',
      notes:
        'StepStone.de & LinkedIn EU English-speaking roles sponsoring EU Blue Card / Skilled Worker Visa.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'optional',
      whyImportant: 'High upside long-term track, though visa sponsorship loops often take 4–6 weeks.',
    },
    {
      id: 'mm_int',
      parentId: 'mm_root',
      label: 'Interview & System Design Prep',
      notes: 'Translate 4.3 YOE Attended RPA war stories into sharp AI reliability STAR answers.',
      x: 0,
      y: 0,
      depth: 1,
      importance: 'must-know',
      whyImportant: 'Core filter for senior-level compensation and final-round conversion.',
    },
    {
      id: 'mm_int_1',
      parentId: 'mm_int',
      label: 'RAG, Guardrails & Evals',
      notes: 'Practice RAG chunking, tool-calling guardrails, eval harnesses, and exception queues.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'must-know',
      whyImportant: 'Top must-know pillar for every modern Applied AI & Automation technical screen.',
    },
    {
      id: 'mm_int_2',
      parentId: 'mm_int',
      label: 'Python & FastAPI Async Patterns',
      notes: 'Async API endpoints, structured JSON validation, and idempotent retry logic.',
      x: 0,
      y: 0,
      depth: 2,
      importance: 'recommended',
      whyImportant: 'Most frequent live-coding format for Applied AI / Automation Engineer loops.',
    },
  ]);

  return {
    id: 'sample_rpa_to_ai_sprint',
    name: 'RPA to AI Career Sprint (Sample)',
    isSample: true,
    domain: 'career',
    currentRole: 'Software Engineer (Attended RPA)',
    targetRole: 'Intelligent Automation / AI Agent Engineer',
    yearsExperience: '5.7 years total (4.3 years Attended RPA)',
    skills: [
      'Python',
      'Attended RPA (UiPath / Automation Anywhere)',
      'LLM Agent Workflows',
      'FastAPI & REST APIs',
      'SQL & Document AI',
      'Exception Handling & SLA Orchestration',
      'Git / CI-CD',
    ],
    constraints:
      '4-month career gap; Immediate Joiner for India roles (1–4 week target); seeking visa sponsorship (EU Blue Card) for Germany/Europe via StepStone & LinkedIn.',
    rawProblem:
      'I am a Software Engineer with 5.7 years total experience (4.3 years in Attended RPA), currently on a 4-month career gap. I want to land an Intelligent Automation / AI Agent Engineer role in 1–4 weeks in India as an immediate joiner or overseas in Europe/Germany with visa sponsorship via StepStone and LinkedIn.',
    background:
      '5.7 YOE Software Engineer (4.3 YOE Attended RPA, Python, REST APIs, SQL). Currently on a 4-month career gap (available immediately in India; open to Germany/EU visa sponsorship via StepStone & LinkedIn).',
    targetDeadline: '1–4 weeks',
    refinedProblemStatement:
      'Convert 5.7 years of software engineering (4.3 years in human-in-the-loop Attended RPA) and immediate joining availability into an Intelligent Automation or AI Agent Engineer offer within 1–4 weeks by reframing the 4-month career gap as an intentional AI architecture upskilling sprint, shipping one production LLM workflow repo, and executing parallel daily outreach across Naukri, LinkedIn, and StepStone.',
    preferences: {
      coachTone: 'strategist',
      prioritizationFramework: 'impact-speed',
      experienceLevel: 'beginner',
      accentTheme: 'indigo',
      colorMode: 'light',
      defaultView: 'brain-dump',
      impactWeight: 3,
      speedWeight: 2,
    },
    blindSpots: [
      {
        id: 'bs_1',
        title: 'Recruiter Pigeonholing as "Legacy Attended RPA Support"',
        detail:
          'ATS parsers frequently bucket Attended RPA resumes under IT operations unless Python, REST API orchestration, and human-in-the-loop AI agent reliability lead the top third of page one.',
        mitigation:
          'Reframe Attended RPA as "Human-in-the-Loop Automation & Workflow Engineering" and lead bullets with throughput, Python services, and error-rate reductions.',
        addressed: false,
      },
      {
        id: 'bs_2',
        title: 'Defensive Framing of the 4-Month Career Gap',
        detail:
          'Over-explaining or apologizing for a 4-month gap signals hesitation in recruiter screens, even though immediate availability is a huge asset for India hiring managers.',
        mitigation:
          'Deliver a crisp 15-second pitch: intentional AI transition sprint + shipped GitHub proof + Immediate Joiner ready to contribute in Week 1.',
        addressed: false,
      },
      {
        id: 'bs_3',
        title: 'StepStone / Germany ATS Format vs. India Naukri Format',
        detail:
          'German StepStone recruiters expect clean chronological CVs with explicit EU Blue Card / English-speaking role fit and GDPR awareness, while Naukri Resdex rewards dense keyword headers and 9 AM IST daily refreshes.',
        mitigation:
          'Maintain two tailored resume variants—one optimized for India Immediate Joiner portals and one concise European CV for StepStone & EU LinkedIn.',
        addressed: false,
      },
      {
        id: 'bs_4',
        title: 'Toy Demo Syndrome in AI Portfolios',
        detail:
          'Simple ChatGPT wrapper demos fail senior screens; engineering managers want deterministic guardrails, retry queues, and cost/accuracy benchmarks—your exact RPA superpower.',
        mitigation:
          'Publish one hybrid Attended-RPA-to-AI document triage repo with JSON schema validation, fallback queues, and a 20-case evaluation table.',
        addressed: false,
      },
      {
        id: 'bs_5',
        title: 'Visa Sponsorship Lead Time vs. 1–4 Week Goal',
        detail:
          'EU visa-sponsored loops often take 4–6 weeks from screen to signed contract, which can create cashflow or momentum anxiety if pursued alone.',
        mitigation:
          'Run a 60/40 split: close fast 1–3 week India immediate-joiner offers first for leverage while advancing StepStone/EU loops in parallel.',
        addressed: true,
      },
    ],
    brainDumpHistory: [
      {
        id: 'bd_initial',
        createdAt: now,
        rawText:
          'I have a 4-month career gap and 4.3 years in Attended RPA. Worried recruiters on Naukri and StepStone will reject me for AI Automation roles before I even get a technical round.',
        reframedSummary:
          'Attended RPA is literally the enterprise predecessor to Human-in-the-Loop AI Agents, and your immediate-joiner status is a major hiring advantage in India. Pair a 15-second gap narrative with one verifiable Python + LLM orchestration repo and region-tuned ATS keywords.',
        coachingNote:
          'Stop apologizing for the 4-month gap—frame it as a deliberate R&D sprint with a live GitHub repo to show for it, and make "Immediate Joiner" impossible to miss on Naukri and LinkedIn.',
        blindSpots: [
          {
            id: 'bd_bs_1',
            title: 'Missing "Immediate Joiner" & "Human-in-the-Loop" tokens',
            detail: 'Recruiters filter specifically for immediate availability in India and HITL orchestration for enterprise AI.',
            mitigation: 'Place both terms prominently in your resume headline and Naukri summary.',
          },
        ],
        suggestedTasks: [],
      },
    ],
    tasks: [
      {
        id: 't_1',
        title: 'Create India (Immediate Joiner) & EU (StepStone) ATS resume variants',
        description:
          'Lead with 5.7 YOE SWE, Human-in-the-Loop Automation, Python/FastAPI, and quantified RPA-to-AI throughput gains. Keep single-column ATS-safe formatting.',
        impact: 10,
        speed: 9,
        urgent: true,
        important: true,
        ruleTier: 'big',
        effort: '2h',
        category: 'Positioning',
        phaseIndex: 0,
        completed: true,
        pinnedToday: true,
        createdAt: now,
      },
      {
        id: 't_2',
        title: 'Update Naukri & LinkedIn with Immediate Joiner + AI Agent keywords',
        description:
          'Highlight zero notice period, Python, LLM Orchestration, Document AI, and schedule a daily 9:00 AM IST Naukri profile refresh.',
        impact: 9,
        speed: 10,
        urgent: true,
        important: true,
        ruleTier: 'medium',
        effort: '45m',
        category: 'India Portals',
        phaseIndex: 0,
        completed: false,
        pinnedToday: true,
        createdAt: now,
      },
      {
        id: 't_3',
        title: 'Ship Hybrid Attended-RPA-to-AI Triage Agent repository on GitHub',
        description:
          'FastAPI + structured LLM extraction with human-in-the-loop approval fallback, retry queue, and 20-document accuracy/cost benchmark in README.',
        impact: 10,
        speed: 6,
        urgent: true,
        important: true,
        ruleTier: 'big',
        effort: '2 days',
        category: 'Portfolio',
        phaseIndex: 0,
        completed: false,
        pinnedToday: true,
        createdAt: now,
      },
      {
        id: 't_4',
        title: 'Apply to 15 visa-sponsoring roles on StepStone & LinkedIn EU',
        description:
          'Target English-speaking Intelligent Automation & AI Workflow roles in Germany/Netherlands with EU Blue Card eligibility noted in cover letter.',
        impact: 9,
        speed: 8,
        urgent: true,
        important: true,
        ruleTier: 'medium',
        effort: '90m',
        category: 'Overseas',
        phaseIndex: 1,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
      {
        id: 't_5',
        title: 'Record 2-minute Loom walkthrough of Agentic Architecture & Evals',
        description:
          'Show live trace, deterministic fallback handling, and token cost per 1,000 runs. Pin to LinkedIn Featured section.',
        impact: 8,
        speed: 8,
        urgent: false,
        important: true,
        ruleTier: 'medium',
        effort: '45m',
        category: 'Portfolio',
        phaseIndex: 1,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
      {
        id: 't_6',
        title: 'Run Recruiter & Career Gap Mock Interview in Tab 7',
        description:
          'Rehearse the 4-month career gap narrative and Attended-RPA-to-AI transition until Hire Readiness Score exceeds 85/100.',
        impact: 9,
        speed: 9,
        urgent: false,
        important: true,
        ruleTier: 'small',
        effort: '30m',
        category: 'Interviews',
        phaseIndex: 1,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
      {
        id: 't_7',
        title: 'Drill 5 Applied AI System Design scenarios (RAG, Guardrails, Evals)',
        description:
          'Whiteboard multi-step document pipelines, latency/cost trade-offs, GDPR PII redaction, and human escalation queues.',
        impact: 9,
        speed: 5,
        urgent: false,
        important: true,
        ruleTier: 'medium',
        effort: '3h',
        category: 'Interviews',
        phaseIndex: 2,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
      {
        id: 't_8',
        title: 'Send 10 concise LinkedIn notes (<300 chars) to AI Automation managers',
        description:
          'Use Tab 6 Outreach Generator to reference their workflow stack + attach your new GitHub repo link.',
        impact: 8,
        speed: 9,
        urgent: false,
        important: true,
        ruleTier: 'small',
        effort: '40m',
        category: 'Outreach',
        phaseIndex: 1,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
      {
        id: 't_9',
        title: 'Export standalone HTML portfolio and deploy free on GitHub Pages',
        description:
          'Use Tab 6 Portfolio Website Builder to publish 3 RPA-to-AI case studies with a live URL for resumes and StepStone.',
        impact: 7,
        speed: 9,
        urgent: false,
        important: false,
        ruleTier: 'small',
        effort: '30m',
        category: 'Portfolio',
        phaseIndex: 1,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
      {
        id: 't_10',
        title: 'Benchmark India CTC & Germany EU Blue Card salary floors',
        description:
          'Verify current EU Blue Card minimum salary threshold and Bengaluru senior automation ranges before HR screens.',
        impact: 6,
        speed: 9,
        urgent: false,
        important: false,
        ruleTier: 'small',
        effort: '25m',
        category: 'Negotiation',
        phaseIndex: 3,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
      {
        id: 't_11',
        title: 'Archive repetitive legacy RPA tool badges cluttering LinkedIn',
        description:
          'Keep enterprise architecture and Python wins front-and-center so recruiter search snippets align with AI roles.',
        impact: 4,
        speed: 10,
        urgent: false,
        important: false,
        ruleTier: 'small',
        effort: '15m',
        category: 'Positioning',
        phaseIndex: 0,
        completed: false,
        pinnedToday: false,
        createdAt: now,
      },
    ],
    mindMapNodes,
    roadmapPhases: [
      {
        id: 'phase_1',
        title: 'Reposition, ATS Tune & Ship Proof',
        timeframe: 'Week 1 (Days 1–7)',
        objective:
          'Eliminate legacy RPA pigeonholing, turn immediate-joiner availability into a strength, and publish 1 flagship AI Agent repo.',
        milestones: [
          {
            id: 'm1_1',
            title: 'Scan resume in Tab 6 ATS Vault until match score >= 82%',
            estimatedTime: '45m',
            completed: true,
            importance: 'must-know',
            whyImportant: 'Unlocks recruiter callbacks across Naukri Resdex, LinkedIn, and StepStone.',
          },
          {
            id: 'm1_2',
            title: 'Refresh Naukri (Immediate Joiner) & LinkedIn headlines',
            estimatedTime: '30m',
            completed: true,
            importance: 'must-know',
            whyImportant: 'Immediate Joiner is the #1 search filter for rapid India hiring.',
          },
          {
            id: 'm1_3',
            title: 'Publish Human-in-the-Loop AI Document Triage repo with benchmarks',
            estimatedTime: '6h',
            completed: false,
            importance: 'must-know',
            whyImportant: 'Proves core AI engineering pillars: structured JSON, tool calling, guardrails, and evals.',
          },
          {
            id: 'm1_4',
            title: 'Submit first 25 tailored applications (15 India, 10 StepStone/EU)',
            estimatedTime: '2h',
            completed: false,
            importance: 'recommended',
            whyImportant: 'Builds initial top-of-funnel momentum across both markets.',
          },
        ],
      },
      {
        id: 'phase_2',
        title: 'High-Velocity Outreach & Screening Loops',
        timeframe: 'Week 2 (Days 8–14)',
        objective:
          'Convert daily outreach and live portfolio links into 6–10 recruiter & hiring manager screens.',
        milestones: [
          {
            id: 'm2_1',
            title: 'Deploy standalone HTML portfolio on GitHub Pages / Cloudflare Pages',
            estimatedTime: '30m',
            completed: false,
            importance: 'optional',
            whyImportant: 'Strong polish for StepStone & LinkedIn Featured links once core repo is shipped.',
          },
          {
            id: 'm2_2',
            title: 'Send 20 tailored Hiring Manager DMs with 2-min Loom demo',
            estimatedTime: '90m',
            completed: false,
            importance: 'recommended',
            whyImportant: 'Bypasses crowded portal queues with direct proof of work.',
          },
          {
            id: 'm2_3',
            title: 'Pass 4+ recruiter screens using calibrated 4-month gap STAR script',
            estimatedTime: '2h',
            completed: false,
            importance: 'must-know',
            whyImportant: 'Converts HR screens reliably into technical interview loops.',
          },
        ],
      },
      {
        id: 'phase_3',
        title: 'Technical Deep-Dives & System Design',
        timeframe: 'Week 3 (Days 15–21)',
        objective:
          'Clear live Python/FastAPI coding and Applied AI System Design rounds with strong architectural storytelling.',
        milestones: [
          {
            id: 'm3_1',
            title: 'Complete Technical Deep-Dive Mock Interview in Tab 7 (Score >= 85)',
            estimatedTime: '45m',
            completed: false,
            importance: 'must-know',
            whyImportant: 'Eliminates rambling and sharpens RAG, guardrails, and reliability trade-offs.',
          },
          {
            id: 'm3_2',
            title: 'Pass 3+ technical loops or take-home workflow assessments',
            estimatedTime: '5h',
            completed: false,
            importance: 'must-know',
            whyImportant: 'Direct gatekeeper to final offers.',
          },
          {
            id: 'm3_3',
            title: 'Prepare 6 quantified STAR stories bridging Attended RPA to AI Agents',
            estimatedTime: '1h',
            completed: false,
            importance: 'recommended',
            whyImportant: 'Anchors behavioral rounds in concrete production ownership.',
          },
        ],
      },
      {
        id: 'phase_4',
        title: 'Final Rounds, Visa Verification & Offer Close',
        timeframe: 'Week 4 (Days 22–28)',
        objective:
          'Stack final rounds together to negotiate strong compensation, title, and joining or relocation terms.',
        milestones: [
          {
            id: 'm4_1',
            title: 'Align 2–3 final-round interviews within the same week',
            estimatedTime: '3h',
            completed: false,
            importance: 'recommended',
            whyImportant: 'Creates natural offer leverage without delaying joining.',
          },
          {
            id: 'm4_2',
            title: 'Confirm EU Blue Card sponsorship timeline or India joining bonus in writing',
            estimatedTime: '45m',
            completed: false,
            importance: 'must-know',
            whyImportant: 'Protects against verbal visa or compensation misunderstandings.',
          },
          {
            id: 'm4_3',
            title: 'Negotiate final offer and confirm onboarding start date',
            estimatedTime: '1h',
            completed: false,
            importance: 'optional',
            whyImportant: 'Finalizes total compensation and smooth Day 1 ramp.',
          },
        ],
      },
    ],
    customRoadmapMeta: {
      targetRole: 'Intelligent Automation / AI Agent Engineer',
      currentSkills: ['Python', 'Attended RPA', 'SQL', 'REST APIs'],
      targetSkills: ['LLM Orchestration', 'RAG & Evals', 'FastAPI', 'Guardrails'],
      experienceLevel: 'Senior (5+ yrs)',
      timeline: '1–4 weeks',
      generatedAt: now,
    },
    tracker: {
      title: 'Job Portals & Application Pipeline (India + StepStone / EU)',
      columns: [
        { key: 'portal', label: 'Job Portal', type: 'text' },
        { key: 'company', label: 'Company / Market', type: 'text' },
        { key: 'role', label: 'Target Role', type: 'text' },
        { key: 'applied', label: 'Apps', type: 'metric' },
        { key: 'status', label: 'Status', type: 'status' },
        { key: 'nextStep', label: 'Next Step', type: 'text' },
      ],
      rows: [
        {
          id: 'row_1',
          values: {
            portal: 'LinkedIn',
            company: 'Series B SaaS (Bengaluru / Remote)',
            role: 'Intelligent Automation / AI Agent Eng',
            applied: '14',
            status: 'Interviewing',
            nextStep: 'Prepare Python + LLM guardrails round on Thursday',
          },
        },
        {
          id: 'row_2',
          values: {
            portal: 'Naukri',
            company: 'India GCCs (Immediate Joiner)',
            role: 'Senior AI Automation Engineer',
            applied: '22',
            status: 'Screening',
            nextStep: 'Daily 9 AM IST refresh + reply to 3 HR callbacks',
          },
        },
        {
          id: 'row_3',
          values: {
            portal: 'StepStone',
            company: 'Munich / Berlin Tech (Visa Sponsored)',
            role: 'AI Workflow & RPA Modernization Eng',
            applied: '9',
            status: 'Applied',
            nextStep: 'Follow up with EU Blue Card cover note + portfolio link',
          },
        },
        {
          id: 'row_4',
          values: {
            portal: 'LinkedIn',
            company: 'Amsterdam / Dublin FinTech (EU Visa)',
            role: 'Applied AI Solutions Engineer',
            applied: '8',
            status: 'Active',
            nextStep: 'Send <300 char LinkedIn note to Engineering Manager',
          },
        },
        {
          id: 'row_5',
          values: {
            portal: 'Other',
            company: 'Instahyre & Wellfound (India Remote)',
            role: 'Founding AI Workflow Engineer',
            applied: '11',
            status: 'Queued',
            nextStep: 'Attach 2-minute Loom walkthrough to top 5 startups',
          },
        },
      ],
    },
    atsVault: {
      role: 'Intelligent Automation / AI Agent Engineer',
      region: 'India (Naukri / LinkedIn) & Germany (StepStone)',
      coreTechnical: [
        { term: 'Python', priority: 'high', why: 'Primary runtime for AI agents, APIs, and modern automation.' },
        { term: 'LLM Orchestration', priority: 'high', why: 'Bridges legacy RPA bots to modern agentic workflows.' },
        { term: 'FastAPI', priority: 'high', why: 'Standard async microservice framework for AI tool endpoints.' },
        { term: 'LangGraph', priority: 'high', why: 'Top recruiter keyword for stateful multi-step AI agents.' },
        { term: 'REST APIs', priority: 'high', why: 'Proves backend integration beyond brittle UI clicking.' },
        { term: 'Document AI / OCR', priority: 'high', why: 'Directly connects RPA document workflows to vision LLMs.' },
        { term: 'SQL', priority: 'medium', why: 'Essential for enterprise telemetry, queues, and audit logs.' },
        { term: 'Docker', priority: 'medium', why: 'Expected for reproducible cloud and enterprise deployments.' },
      ],
      architectureFrameworks: [
        { term: 'Human-in-the-Loop (HITL)', priority: 'high', why: 'Reframes Attended RPA directly into modern AI governance.' },
        { term: 'RAG (Retrieval-Augmented Generation)', priority: 'high', why: 'Core pattern for grounding enterprise LLM answers.' },
        { term: 'Structured JSON Outputs', priority: 'high', why: 'Demonstrates deterministic schema reliability.' },
        { term: 'Exception Handling & Retry Queues', priority: 'high', why: 'High-value production reliability signal.' },
        { term: 'Evaluation Harness (Evals)', priority: 'high', why: 'Separates senior AI engineers from toy demo builders.' },
        { term: 'CI/CD Pipelines', priority: 'medium', why: 'Signals engineering rigor over manual bot publishing.' },
      ],
      businessImpact: [
        { term: 'Reduced manual handling time', priority: 'high', why: 'Quantifies automation ROI clearly for hiring managers.' },
        { term: 'Automated end-to-end workflows', priority: 'high', why: 'Shows full lifecycle ownership.' },
        { term: 'Improved SLA compliance', priority: 'high', why: 'Enterprise reliability metric valued by GCCs and EU firms.' },
        { term: 'Architected fault-tolerant', priority: 'medium', why: 'Positions you at Senior Engineer scope.' },
        { term: 'Cross-functional stakeholder alignment', priority: 'medium', why: 'Crucial for business-facing automation roles.' },
      ],
      complianceRegional: [
        { term: 'Immediate Joiner', priority: 'high', why: 'Top Naukri Resdex recruiter filter in India for 1–4 week hiring.' },
        { term: 'GDPR Compliance', priority: 'high', why: 'Mandatory privacy signal for Germany/EU StepStone AI roles.' },
        { term: 'EU Blue Card Eligible', priority: 'high', why: 'Clarifies visa pathway cleanly for German HR teams.' },
        { term: 'PII Redaction & Audit Logging', priority: 'high', why: 'Required for regulated enterprise AI workflows.' },
        { term: 'ISO 27001 / SOC 2', priority: 'medium', why: 'Strong enterprise governance signal across India & EU.' },
      ],
      regionTips: [
        'India (Naukri): Put "Immediate Joiner" and your top 4 technical keywords in the resume headline and refresh your profile daily at 9:00 AM IST.',
        'Germany (StepStone): Use a clean single-column chronological CV, keep bullets metric-driven, and explicitly note English-speaking role fit + EU Blue Card eligibility.',
        'Global ATS Parsers: Avoid tables, text boxes, and skill progress bars that break Workday and Greenhouse text extraction.',
      ],
    },
    savedResumeText:
      'Software Engineer with 5.7 years of experience including 4.3 years building enterprise Attended RPA workflows (UiPath, Automation Anywhere) and Python automation scripts. Experienced with SQL, REST APIs, exception handling, and reducing manual handling time for finance and operations teams. Currently an Immediate Joiner after a 4-month focused AI upskilling sprint building Python FastAPI document triage agents.',
    savedRepoKit: null,
    savedPortfolio: null,
    interviewReports: [
      {
        id: 'rep_sample_1',
        createdAt: now,
        track: 'recruiter',
        difficulty: 'beginner',
        readinessScore: 78,
        committeeVerdict: 'Lean Hire — Strong Potential, Sharpen Metrics',
        executiveSummary:
          'You communicate your enterprise Attended RPA background clearly and bring immediate joining availability. Tightening your 4-month career gap explanation into a confident 15-second value statement and quantifying throughput numbers will push you into Strong Hire territory.',
        strengths: [
          'Clear, honest articulation of 5.7 YOE software engineering and 4.3 YOE enterprise automation reliability.',
          'Immediate Joiner availability positioned proactively for India timelines.',
          'Strong practical understanding of why Attended RPA skills transfer to Human-in-the-Loop AI Agents.',
        ],
        blindSpotsCritique: [
          'Spent slightly too long justifying the 4-month career gap instead of pivoting quickly to what you built during it.',
          'Omitted concrete throughput numbers (e.g., hours saved per month, error rate drop, SLA %) in project descriptions.',
          'Did not proactively clarify EU Blue Card eligibility smoothly when discussing overseas relocation.',
        ],
        starRewrites: [
          {
            question: 'Tell me about your recent 4-month career gap and why you are pivoting from Attended RPA to AI Automation.',
            originalAnswer:
              'I took a 4-month break after my last RPA role because I wanted to upskill in AI and find a better engineering job instead of just maintaining old bots.',
            critique:
              'Phrasing like "just maintaining old bots" undersells your 4.3 years of enterprise production work and sounds reactive rather than strategic.',
            situation:
              'After 5.7 years in software engineering—including 4.3 years running mission-critical Attended RPA automations—I saw enterprise teams hitting brittle UI limits that LLMs and APIs solve cleanly.',
            task:
              'I set aside a focused 4-month sabbatical to upgrade my production stack from traditional RPA to Python-based Agentic AI orchestration and become an Immediate Joiner.',
            action:
              'Built and benchmarked a Human-in-the-Loop FastAPI + LLM document triage agent with deterministic JSON validation, retry queues, and PII redaction—directly applying my enterprise SLA discipline.',
            result:
              'Achieved [94%+] structured extraction accuracy at [60%] lower maintenance overhead than legacy UI selectors, and I am now ready to ship immediately from Day 1.',
            polishedScript:
              '"Over 5.7 years in software engineering—including 4.3 years architecting human-in-the-loop Attended RPA workflows—I saw firsthand where brittle UI bots break and where LLM agents shine. I took a deliberate 4-month transition sprint to ship production Python and FastAPI agent workflows with deterministic fallbacks and evals. Now I am immediately available to bring both enterprise SLA rigor and modern AI automation straight to your team."',
          },
        ],
      },
    ],
    mindset: {
      affirmations: [
        {
          id: 'aff_1',
          category: 'Experience Anchor',
          text: 'My 5.7 years of software engineering and 4.3 years running enterprise Attended RPA workflows give me real production instincts that cannot be faked.',
          favorite: true,
        },
        {
          id: 'aff_2',
          category: 'Gap Resilience',
          text: 'My 4-month career gap was an intentional upgrade sprint, and my immediate availability is a genuine advantage for teams that need impact right away.',
          favorite: true,
        },
        {
          id: 'aff_3',
          category: 'Clarity Under Pressure',
          text: 'When an interviewer asks a tough question, I can pause for two quiet seconds, breathe out, and answer with clear structure and calm honesty.',
          favorite: false,
        },
        {
          id: 'aff_4',
          category: 'Bridge Builder',
          text: 'I do not need to erase my RPA past to succeed in AI; my deep experience with human-in-the-loop reliability makes my AI systems stronger.',
          favorite: true,
        },
        {
          id: 'aff_5',
          category: 'Steady Momentum',
          text: 'Every tailored application, clean repository commit, and mock interview brings me closer to the right role in India or Europe—one calm step at a time.',
          favorite: false,
        },
      ],
      visualizationTitle: 'Calm Authority: Walking Into Your AI Automation Interview',
      visualizationMilestone:
        'Explaining the RPA-to-AI transition and 4-month gap calmly in a live hiring manager interview and receiving a strong offer',
      visualizationScript: `Settle your shoulders down and let your jaw soften. Take one slow breath in through your nose for four counts... hold gently... and breathe out slowly for six counts.

Picture yourself five minutes before your next Intelligent Automation interview. Your notes are tidy, your GitHub demo is ready, and your mind is quiet. You are not trying to prove your worth from scratch. You are bringing 5.7 years of real engineering judgment into a conversation among peers.

Now see the call begin. The hiring manager smiles and asks about your transition from Attended RPA and your recent four-month break. You feel a steady breath in your chest. Your voice comes out unhurried, clear, and grounded. You explain how years of building reliable, human-in-the-loop workflows taught you where traditional automation breaks—and how you used the past four months to build deterministic Python and LLM agent pipelines with real guardrails.

Notice how the interviewer nods and leans in. When a deep technical follow-up arrives, you do not rush. You take a calm two-second pause, break the system into clean layers—orchestration, fallback queues, evaluation metrics—and walk through the trade-offs with quiet confidence.

Feel the lightness as the interview closes. You know you spoke clearly, owned your story without apology, and showed up as an immediate contributor. Later that week, picture opening the email with your offer in hand—feeling proud, steady, and deeply ready for this next chapter. Take one final slow breath in... and exhale gently.`,
      visualizationFavorite: true,
      savedVisualizations: [],
      calmResetScript: `Pause everything for sixty seconds. Unclench your shoulders and rest both feet flat on the floor. Breathe in slowly for four seconds... hold gently... and exhale longer for six seconds. Let the second breath soften your neck and quiet any racing thoughts. Remind yourself of two facts: you have 5.7 years of real engineering delivery behind you, and you do not have to speak fast to sound senior. Take one last steady inhale... exhale slowly... and step into this interview calm, curious, and ready.`,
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
