import JSZip from 'jszip';
import { JobSource, JobWorkMode, TrackedJobItem } from '../types';
import { sanitizeHttpUrl } from './jobTrackerEngine';

const VALID_SOURCES: JobSource[] = ['linkedin', 'naukri', 'email', 'manual'];
const VALID_WORK_MODES: JobWorkMode[] = ['remote', 'hybrid', 'onsite', 'unknown'];

const COMMON_SKILL_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'SQL', regex: /\bsql\b/i },
  { label: 'Python', regex: /\bpython\b/i },
  { label: 'JavaScript', regex: /\bjavascript\b/i },
  { label: 'TypeScript', regex: /\btypescript\b/i },
  { label: 'React', regex: /\breact(\.js|js)?\b/i },
  { label: 'Node.js', regex: /\bnode(\.js|js)?\b/i },
  { label: 'Java', regex: /\bjava\b(?!script)/i },
  { label: 'AWS', regex: /\baws\b|amazon web services/i },
  { label: 'Azure', regex: /\bazure\b/i },
  { label: 'GCP', regex: /\bgcp\b|google cloud/i },
  { label: 'Docker', regex: /\bdocker\b/i },
  { label: 'Kubernetes', regex: /\bkubernetes|\bk8s\b/i },
  { label: 'Power BI', regex: /\bpower\s*bi\b/i },
  { label: 'Tableau', regex: /\btableau\b/i },
  { label: 'Excel', regex: /\bexcel\b/i },
  { label: 'Agile', regex: /\bagile\b|\bscrum\b/i },
  { label: 'Product Management', regex: /\bproduct\s+management|\bprd\b|\broadmap\b/i },
  { label: 'Stakeholder Management', regex: /\bstakeholder/i },
  { label: 'REST API', regex: /\brest\s*api|\bgraphql\b/i },
  { label: 'Git', regex: /\bgit(hub|lab)?\b/i },
  { label: 'CI/CD', regex: /\bci\/cd\b|\bgithub actions\b|\bjenkins\b/i },
  { label: 'Machine Learning', regex: /\bmachine learning\b|\bml\b/i },
  { label: 'Generative AI', regex: /\bgen(erative)?\s*ai\b|\bllm\b/i },
  { label: 'Salesforce', regex: /\bsalesforce\b/i },
  { label: 'Jira', regex: /\bjira\b/i },
  { label: 'UiPath', regex: /\buipath\b|\brpa\b/i },
  { label: 'Figma', regex: /\bfigma\b/i },
];

export function sanitizeOrigin(rawOrigin: string): string {
  const safe = sanitizeHttpUrl(rawOrigin);
  if (!safe) return 'https://pathfinder.app';
  try {
    return new URL(safe).origin;
  } catch {
    return 'https://pathfinder.app';
  }
}

function clamp(raw: string | null, maxLen: number): string {
  if (!raw) return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function inferSourceFromUrl(url: string): JobSource {
  const low = url.toLowerCase();
  if (low.includes('linkedin.com')) return 'linkedin';
  if (low.includes('naukri.com')) return 'naukri';
  return 'manual';
}

function inferWorkMode(raw: string | null, text: string): JobWorkMode {
  const candidate = (raw || '').toLowerCase();
  if (VALID_WORK_MODES.includes(candidate as JobWorkMode)) {
    return candidate as JobWorkMode;
  }
  const low = text.toLowerCase();
  if (/\bremote\b|\bwfh\b|\bwork from home\b/.test(low)) return 'remote';
  if (/\bhybrid\b/.test(low)) return 'hybrid';
  if (/\bon-?site\b|\bin[- ]office\b|\bwork from office\b/.test(low)) return 'onsite';
  return 'unknown';
}

export function extractSkillsFromSnippet(text: string): string[] {
  const found: string[] = [];
  for (const entry of COMMON_SKILL_PATTERNS) {
    if (entry.regex.test(text)) {
      found.push(entry.label);
    }
    if (found.length >= 12) break;
  }
  return found;
}

export function parseClippedJobFromSearchParams(
  search: string
): Omit<TrackedJobItem, 'id' | 'createdAt' | 'updatedAt'> | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (params.get('clip') !== '1') return null;

  const title = clamp(params.get('title'), 140);
  const url = sanitizeHttpUrl(params.get('url') || '');
  if (!title && !url) return null;

  const company = clamp(params.get('company'), 100) || 'Unknown Company';
  const location = clamp(params.get('location'), 100);
  const salary = clamp(params.get('salary'), 80) || undefined;
  const snippet = clamp(params.get('snippet'), 1500);
  const rawSource = (params.get('source') || '').toLowerCase() as JobSource;
  const source: JobSource = VALID_SOURCES.includes(rawSource)
    ? rawSource
    : inferSourceFromUrl(url);
  const workMode = inferWorkMode(params.get('workMode'), `${title} ${location} ${snippet}`);
  const explicitSkills = clamp(params.get('skills'), 400)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12);
  const requiredSkills =
    explicitSkills.length > 0
      ? explicitSkills
      : extractSkillsFromSnippet(`${title} ${snippet}`);

  return {
    title: title || 'Clipped Job Opportunity',
    company,
    source,
    stage: 'saved',
    location,
    workMode,
    salary,
    url: url || undefined,
    postedAt: new Date().toISOString().slice(0, 10),
    requiredSkills,
    descriptionSnippet: snippet,
    notes: url ? 'Clipped via 1-Click Job Clipper.' : '',
    roleBucket: '',
  };
}

/**
 * Generates a self-contained browser bookmarklet that extracts job details from
 * JSON-LD JobPosting schema, OpenGraph tags, LinkedIn/Naukri/Greenhouse/Lever/Workday
 * selectors, or selected page text, then opens PathFinder Studio /jobs?clip=1.
 */
export function buildJobClipperBookmarklet(appOrigin: string): string {
  const targetOrigin = sanitizeOrigin(appOrigin);
  const code = `(function(){try{var d=document,u=location.href,h=location.hostname.toLowerCase(),t="",c="",l="",sal="",sn="";var ld=d.querySelectorAll('script[type="application/ld+json"]');for(var i=0;i<ld.length;i++){try{var p=JSON.parse(ld[i].textContent||"");var arr=Array.isArray(p)?p:(p["@graph"]||[p]);for(var j=0;j<arr.length;j++){var x=arr[j];if(x&&String(x["@type"]||"").toLowerCase().indexOf("jobposting")>-1){t=t||x.title||"";c=c||(x.hiringOrganization&&x.hiringOrganization.name)||"";var jl=Array.isArray(x.jobLocation)?x.jobLocation[0]:x.jobLocation;var ad=jl&&jl.address;l=l||(ad?[ad.addressLocality,ad.addressRegion,ad.addressCountry].filter(Boolean).join(", "):"");var bs=x.baseSalary&&x.baseSalary.value;if(bs){sal=typeof bs==="object"?[bs.minValue,bs.maxValue].filter(Boolean).join("-"):String(bs);}if(x.description){var tmp=d.createElement("div");tmp.innerHTML=String(x.description).slice(0,2500);sn=sn||(tmp.textContent||"").replace(/\\s+/g," ").trim();}}}}catch(e){}}var sel=String(window.getSelection?window.getSelection():"").trim();if(!t){var h1=d.querySelector("h1");t=(h1&&h1.textContent||"").trim()||((d.querySelector('meta[property="og:title"]')||{}).content||"").trim()||d.title;}if(!c){var co=d.querySelector(".job-details-jobs-unified-top-card__company-name,.topcard__org-name-link,.styles_jd-header-comp-name__MvqAI,[data-test='employer-name'],.company-name");c=(co&&co.textContent||"").trim()||h.replace(/^www\\./,"").split(".")[0];}if(!l){var lo=d.querySelector(".job-details-jobs-unified-top-card__primary-description-container,.topcard__flavor--bullet,.styles_jhc__location__W_pVs,.location");l=(lo&&lo.textContent||"").trim();}if(!sn){sn=sel||((d.querySelector(".jobs-description__content,.styles_job-desc-container__txpYf,#jobDescriptionText,.description,main")||{}).textContent||"").replace(/\\s+/g," ").trim();}var src=h.indexOf("linkedin.com")>-1?"linkedin":(h.indexOf("naukri.com")>-1?"naukri":"manual");var q=new URLSearchParams({clip:"1",title:(t||"").slice(0,140),company:(c||"").slice(0,100),location:(l||"").slice(0,100),salary:(sal||"").slice(0,80),source:src,url:u,snippet:(sn||"").slice(0,1200)});window.open(${JSON.stringify(targetOrigin)}+"/jobs?"+q.toString(),"_blank","noopener");}catch(err){}})();`;
  return `javascript:${code}`;
}

export const SUPPORTED_CLIPPER_BOARDS = [
  'LinkedIn',
  'Naukri',
  'Greenhouse',
  'Lever',
  'Workday',
  'Indeed',
  'Instahyre',
  'Cutshort',
  'Wellfound',
  'Foundit',
] as const;

/**
 * Generates a real, load-unpacked-ready Chrome / Edge Manifest V3 extension ZIP
 * pointing to the current PathFinder Studio origin with minimal permissions.
 */
export async function buildClipperExtensionZipBlob(appOrigin: string): Promise<Blob> {
  const targetOrigin = sanitizeOrigin(appOrigin);
  const zip = new JSZip();

  const manifest = {
    manifest_version: 3,
    name: 'PathFinder Studio — 1-Click Job Clipper',
    version: '1.0.0',
    description:
      'Clip job listings from LinkedIn, Naukri, Greenhouse, Lever, Workday, Indeed & more directly into PathFinder Studio Jobs Hub.',
    permissions: ['activeTab', 'scripting'],
    action: {
      default_title: 'Clip Job to PathFinder Studio',
      default_popup: 'popup.html',
    },
  };

  const popupHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>PathFinder Job Clipper</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    body { width: 320px; margin: 0; padding: 14px; background: #0f172a; color: #f1f5f9; }
    h1 { font-size: 14px; margin: 0 0 4px; font-weight: 700; }
    p.sub { font-size: 11px; color: #94a3b8; margin: 0 0 12px; }
    label { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #94a3b8; margin: 8px 0 3px; }
    input, textarea { width: 100%; border-radius: 6px; border: 1px solid #334155; background: #1e293b; color: #f8fafc; font-size: 12px; padding: 6px 8px; }
    textarea { min-height: 60px; resize: vertical; }
    button { margin-top: 12px; width: 100%; border: 0; border-radius: 8px; padding: 9px; font-size: 12px; font-weight: 600; color: #fff; background: #4f46e5; cursor: pointer; }
    button:hover { background: #4338ca; }
    button:disabled { opacity: .5; cursor: not-allowed; }
    .status { font-size: 11px; color: #94a3b8; margin-top: 8px; min-height: 14px; }
  </style>
</head>
<body>
  <h1>PathFinder Job Clipper</h1>
  <p class="sub">Review extracted fields and save directly to /jobs.</p>

  <label for="title">Job Title</label>
  <input id="title" type="text" placeholder="Extracting..." />

  <label for="company">Company</label>
  <input id="company" type="text" placeholder="Company name" />

  <label for="location">Location</label>
  <input id="location" type="text" placeholder="City / Remote" />

  <label for="salary">Salary (optional)</label>
  <input id="salary" type="text" placeholder="e.g., 18-24 LPA or $120k" />

  <label for="snippet">Job Description Excerpt</label>
  <textarea id="snippet" placeholder="Extracted description snippet..."></textarea>

  <button id="saveBtn" type="button">Save to PathFinder Jobs Hub</button>
  <div id="status" class="status"></div>

  <script src="popup.js"></script>
</body>
</html>
`;

  const popupJs = `const APP_ORIGIN = ${JSON.stringify(targetOrigin)};

const titleEl = document.getElementById('title');
const companyEl = document.getElementById('company');
const locationEl = document.getElementById('location');
const salaryEl = document.getElementById('salary');
const snippetEl = document.getElementById('snippet');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');

let currentUrl = '';
let currentSource = 'manual';

function safeUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function extractJobData() {
  const d = document;
  const host = location.hostname.toLowerCase();
  let title = '';
  let company = '';
  let loc = '';
  let salary = '';
  let snippet = '';

  const scripts = d.querySelectorAll('script[type="application/ld+json"]');
  for (const s of scripts) {
    try {
      const parsed = JSON.parse(s.textContent || '');
      const list = Array.isArray(parsed) ? parsed : (parsed['@graph'] || [parsed]);
      for (const item of list) {
        if (item && String(item['@type'] || '').toLowerCase().includes('jobposting')) {
          title = title || item.title || '';
          company = company || (item.hiringOrganization && item.hiringOrganization.name) || '';
          const jl = Array.isArray(item.jobLocation) ? item.jobLocation[0] : item.jobLocation;
          const ad = jl && jl.address;
          if (ad && !loc) {
            loc = [ad.addressLocality, ad.addressRegion, ad.addressCountry].filter(Boolean).join(', ');
          }
          const bs = item.baseSalary && item.baseSalary.value;
          if (bs && !salary) {
            salary = typeof bs === 'object' ? [bs.minValue, bs.maxValue].filter(Boolean).join('-') : String(bs);
          }
          if (item.description && !snippet) {
            const temp = d.createElement('div');
            temp.textContent = '';
            const rawText = String(item.description).replace(/<[^>]+>/g, ' ');
            snippet = rawText.replace(/\\s+/g, ' ').trim().slice(0, 1200);
          }
        }
      }
    } catch {}
  }

  const sel = String(window.getSelection ? window.getSelection() : '').trim();
  if (!title) {
    const h1 = d.querySelector('h1');
    title = (h1 && h1.textContent || '').trim() || d.title || '';
  }
  if (!company) {
    const cNode = d.querySelector('.job-details-jobs-unified-top-card__company-name, .topcard__org-name-link, .styles_jd-header-comp-name__MvqAI, .company-name');
    company = (cNode && cNode.textContent || '').trim() || host.replace(/^www\\./, '').split('.')[0];
  }
  if (!loc) {
    const lNode = d.querySelector('.job-details-jobs-unified-top-card__primary-description-container, .topcard__flavor--bullet, .styles_jhc__location__W_pVs, .location');
    loc = (lNode && lNode.textContent || '').trim();
  }
  if (!snippet) {
    const descNode = d.querySelector('.jobs-description__content, .styles_job-desc-container__txpYf, #jobDescriptionText, main');
    snippet = sel || (descNode && descNode.textContent || '').replace(/\\s+/g, ' ').trim();
  }

  const source = host.includes('linkedin.com')
    ? 'linkedin'
    : host.includes('naukri.com')
    ? 'naukri'
    : 'manual';

  return {
    title: title.slice(0, 140),
    company: company.slice(0, 100),
    location: loc.slice(0, 100),
    salary: salary.slice(0, 80),
    snippet: snippet.slice(0, 1200),
    url: location.href,
    source,
  };
}

chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
  const tab = tabs && tabs[0];
  if (!tab || !tab.id || !safeUrl(tab.url || '')) {
    statusEl.textContent = 'Open any http/https job listing tab to clip.';
    saveBtn.disabled = true;
    return;
  }
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractJobData,
    });
    const data = res && res.result;
    if (data) {
      titleEl.value = data.title || '';
      companyEl.value = data.company || '';
      locationEl.value = data.location || '';
      salaryEl.value = data.salary || '';
      snippetEl.value = data.snippet || '';
      currentUrl = safeUrl(data.url);
      currentSource = data.source || 'manual';
      statusEl.textContent = 'Ready — click Save to import into PathFinder Studio.';
    }
  } catch (err) {
    statusEl.textContent = 'Could not read this page. Try another job board tab.';
  }
});

saveBtn.addEventListener('click', () => {
  const params = new URLSearchParams({
    clip: '1',
    title: titleEl.value.trim().slice(0, 140),
    company: companyEl.value.trim().slice(0, 100),
    location: locationEl.value.trim().slice(0, 100),
    salary: salaryEl.value.trim().slice(0, 80),
    source: currentSource,
    url: currentUrl,
    snippet: snippetEl.value.trim().slice(0, 1200),
  });
  chrome.tabs.create({ url: APP_ORIGIN + '/jobs?' + params.toString() });
  window.close();
});
`;

  const readmeTxt = `PathFinder Studio — 1-Click Job Clipper (Chrome / Edge Extension)
================================================================

Target App Origin: ${targetOrigin}
Supported Boards: LinkedIn, Naukri, Greenhouse, Lever, Workday, Indeed, Instahyre, Cutshort, Wellfound, Foundit.

Install in 4 Steps (Load Unpacked — No Chrome Store Needed):
1. Unzip this folder to a permanent location on your computer.
2. Open Chrome (chrome://extensions) or Edge (edge://extensions).
3. Turn ON "Developer mode" (top-right toggle).
4. Click "Load unpacked" and select this unzipped folder.

How to Use:
- Open any job listing in your browser.
- Click the "PathFinder Job Clipper" icon in your toolbar.
- Review the auto-extracted Role, Company, Location & Description.
- Click "Save to PathFinder Jobs Hub" — it opens /jobs, saves the role, calculates your Resume Skill Match %, and preps 1-click Tailor Resume / ATS Scan / Outreach / Mock Interview!

Privacy & Security:
- Uses only minimal permissions ("activeTab" and "scripting") on click.
- Never tracks browsing history or sends background data anywhere.
`;

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('popup.html', popupHtml);
  zip.file('popup.js', popupJs);
  zip.file('README.txt', readmeTxt);

  return zip.generateAsync({ type: 'blob' });
}
