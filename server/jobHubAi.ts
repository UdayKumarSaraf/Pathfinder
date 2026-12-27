import type { Express, Request, Response } from 'express';
import type { GoogleGenAI } from '@google/genai';

interface JobHubAiDeps {
  getAiClient: () => GoogleGenAI;
  extractErrorDetails: (err: unknown) => { status: number; message: string };
}

function safeHttpUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

const VALID_SOURCES = new Set(['linkedin', 'naukri', 'email', 'manual', 'other']);
const VALID_STAGES = new Set([
  'alert',
  'saved',
  'applied',
  'viewed',
  'interview',
  'offer',
  'rejected',
  'archived',
]);
const VALID_WORK_MODES = new Set(['remote', 'hybrid', 'onsite', 'unknown']);

export function registerJobHubAiRoutes(app: Express, deps: JobHubAiDeps): void {
  // Parse pasted LinkedIn/Naukri job text, alert emails, or Gmail inbox batches into structured jobs
  app.post('/api/ai/parse-jobs', async (req: Request, res: Response) => {
    try {
      const { rawText, sourceHint, targetRoles, resumeSkills, items } = req.body ?? {};
      const cleanRaw = typeof rawText === 'string' ? rawText.trim() : '';
      const batchItems = Array.isArray(items)
        ? items.slice(0, 20).map((it: Record<string, unknown>) => ({
            subject: String(it?.subject || '').slice(0, 240),
            from: String(it?.from || '').slice(0, 200),
            date: String(it?.date || '').slice(0, 80),
            body: String(it?.body || '').slice(0, 2600),
          }))
        : [];

      if (!cleanRaw && batchItems.length === 0) {
        return res.status(400).json({
          error: 'Please paste job text, an alert email, or pass fetched Gmail messages to parse.',
        });
      }

      const rolesList = Array.isArray(targetRoles)
        ? targetRoles.map((r) => String(r || '').trim()).filter(Boolean).slice(0, 12)
        : [];
      const skillsList = Array.isArray(resumeSkills)
        ? resumeSkills.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 40)
        : [];

      const contentBlock =
        batchItems.length > 0
          ? JSON.stringify(batchItems, null, 2).slice(0, 28000)
          : cleanRaw.slice(0, 20000);

      const prompt = `Extract real job listings, application confirmations, recruiter outreach messages, and interview invitations from the text/emails below.

Source hint: ${String(sourceHint || 'auto-detect (linkedin, naukri, email, manual, other)').slice(0, 60)}
Candidate Target Roles: ${rolesList.join(', ') || 'Not specified'}
Candidate Resume Skills: ${skillsList.join(', ') || 'Not specified'}

RULES:
1. Extract ONLY real jobs, applications, or recruiter messages explicitly present in the input. NEVER invent jobs, companies, salaries, or URLs.
2. Detect "source" accurately: "linkedin" (if linkedin.com / LinkedIn / Easy Apply / InMail), "naukri" (if naukri.com / Naukri / NVites / Resdex), "email" (generic recruiter email), or "other".
3. Detect "stage" accurately:
   - "applied" for application confirmation / "Your application was sent" / "Successfully applied"
   - "viewed" for "Your application was viewed" / "Recruiter viewed your profile" / "Shortlisted" / "Recruiter contacted"
   - "interview" for interview invite / scheduling / assessment / screening call
   - "offer" for offer letters
   - "rejected" for "unfortunately" / "moving forward with other candidates"
   - "alert" for job alert digests / recommended jobs
   - "saved" if it is a single pasted job description ready to apply
4. Extract real URLs only if verbatim in the text; otherwise return "".
5. Use ISO date YYYY-MM-DD for postedAt when a date is provided (infer from email Date header if available); otherwise "".
6. Extract up to 12 concrete required/mentioned skills per job.
7. Pick the closest "suggestedRoleBucket" from the Candidate Target Roles list if strongly relevant; otherwise "".
8. Skip marketing newsletters, security codes, login alerts, or unrelated notifications.

INPUT:
"""
${contentBlock}
"""`;

      const ai = deps.getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a precise structured data extractor for LinkedIn and Naukri job emails and listings. Never fabricate data. Always return valid JSON matching the schema.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              jobs: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    company: { type: 'string' },
                    source: { type: 'string' },
                    stage: { type: 'string' },
                    location: { type: 'string' },
                    workMode: { type: 'string' },
                    salary: { type: 'string' },
                    postedAt: { type: 'string' },
                    url: { type: 'string' },
                    requiredSkills: { type: 'array', items: { type: 'string' } },
                    descriptionSnippet: { type: 'string' },
                    suggestedRoleBucket: { type: 'string' },
                    recruiterName: { type: 'string' },
                    emailSubject: { type: 'string' },
                  },
                  required: [
                    'title',
                    'company',
                    'source',
                    'stage',
                    'location',
                    'workMode',
                    'salary',
                    'postedAt',
                    'url',
                    'requiredSkills',
                    'descriptionSnippet',
                    'suggestedRoleBucket',
                    'recruiterName',
                    'emailSubject',
                  ],
                },
              },
              skippedCount: { type: 'integer' },
            },
            required: ['jobs', 'skippedCount'],
          },
        },
      });

      const rawOutput = (interaction.output_text || '{"jobs":[],"skippedCount":0}').trim();
      let parsed: { jobs?: Record<string, unknown>[]; skippedCount?: number } = {
        jobs: [],
        skippedCount: 0,
      };
      try {
        parsed = JSON.parse(rawOutput);
      } catch {
        const start = rawOutput.indexOf('{');
        const end = rawOutput.lastIndexOf('}');
        if (start >= 0 && end > start) {
          parsed = JSON.parse(rawOutput.slice(start, end + 1));
        }
      }

      const rawJobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
      const sanitizedJobs = rawJobs
        .slice(0, 40)
        .map((j) => {
          const title = String(j?.title || '').trim().slice(0, 160);
          const company = String(j?.company || '').trim().slice(0, 140) || 'Unknown Company';
          if (!title) return null;
          const srcRaw = String(j?.source || sourceHint || 'other').toLowerCase().trim();
          const source = VALID_SOURCES.has(srcRaw)
            ? srcRaw
            : srcRaw.includes('linkedin')
              ? 'linkedin'
              : srcRaw.includes('naukri')
                ? 'naukri'
                : 'other';
          const stageRaw = String(j?.stage || 'saved').toLowerCase().trim();
          const stage = VALID_STAGES.has(stageRaw) ? stageRaw : 'saved';
          const wmRaw = String(j?.workMode || 'unknown').toLowerCase().trim();
          const workMode = VALID_WORK_MODES.has(wmRaw) ? wmRaw : 'unknown';
          const postedRaw = String(j?.postedAt || '').trim();
          const postedAt = /^\d{4}-\d{2}-\d{2}/.test(postedRaw)
            ? postedRaw.slice(0, 10)
            : new Date().toISOString().slice(0, 10);
          const skills = Array.isArray(j?.requiredSkills)
            ? j.requiredSkills
                .map((s) => String(s || '').trim().slice(0, 50))
                .filter(Boolean)
                .slice(0, 14)
            : [];

          return {
            title,
            company,
            source,
            stage,
            location: String(j?.location || '').trim().slice(0, 120),
            workMode,
            salary: String(j?.salary || '').trim().slice(0, 100),
            postedAt,
            url: safeHttpUrl(j?.url),
            requiredSkills: skills,
            descriptionSnippet: String(j?.descriptionSnippet || '').trim().slice(0, 600),
            suggestedRoleBucket: String(j?.suggestedRoleBucket || '').trim().slice(0, 100),
            recruiterName: String(j?.recruiterName || '').trim().slice(0, 100),
            emailSubject: String(j?.emailSubject || '').trim().slice(0, 200),
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item));

      return res.json({
        jobs: sanitizedJobs,
        skippedCount: Number.isFinite(parsed.skippedCount) ? Number(parsed.skippedCount) : 0,
      });
    } catch (err: unknown) {
      const { status, message } = deps.extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });
}
