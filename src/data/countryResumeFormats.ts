import { ResumeTemplateStyle } from '../types';

export type CountryRegion =
  | 'Global'
  | 'North America'
  | 'Europe'
  | 'Asia-Pacific'
  | 'Middle East'
  | 'Latin America'
  | 'Africa';

export type PhotoNorm = 'never' | 'optional' | 'traditional' | 'required';

export interface InstitutionalSourceLink {
  label: string;
  url: string;
}

export interface CountryResumeFormat {
  id: string;
  name: string;
  shortName: string;
  institution: string;
  category: 'University & Global' | 'Regional & Country Standard' | 'Executive & Technical';
  compatibleCountries: string[];
  baseTemplateStyle: ResumeTemplateStyle;
  paperSize: 'Letter' | 'A4';
  pageLength: string;
  headerAlign: 'center' | 'left';
  fontStyle: 'serif' | 'sans';
  photoDefault: PhotoNorm;
  summaryHeading: string;
  skillsHeading: string;
  experienceHeading: string;
  educationHeading: string;
  projectsHeading: string;
  tagline: string;
  structureNotes: string;
  sectionOrder: string[];
  formattingRules: string[];
  sources: InstitutionalSourceLink[];
}

export interface CountryResumeProfile {
  code: string;
  name: string;
  region: CountryRegion;
  documentTerm: string;
  recommendedLength: string;
  paperSize: 'Letter' | 'A4';
  photoNorm: PhotoNorm;
  photoLabel: string;
  photoNote: string;
  personalDataRule: string;
  languageAndSpelling: string;
  dateFormat: string;
  defaultFormatId: string;
  recommendedFormatIds: string[];
  sectionOrder: string[];
  doRules: string[];
  avoidRules: string[];
  atsTips: string;
  sources: InstitutionalSourceLink[];
}

export const PHOTO_NORM_LABELS: Record<PhotoNorm, string> = {
  never: 'No photo (strictly omit)',
  optional: 'Optional (commonly omitted)',
  traditional: 'Traditionally expected',
  required: 'Standard / expected locally',
};

export const COUNTRY_RESUME_FORMATS: CountryResumeFormat[] = [
  {
    id: 'harvard-mcs',
    name: 'Harvard MCS / OCS Classic',
    shortName: 'Harvard Classic',
    institution: 'Harvard Office of Career Services',
    category: 'University & Global',
    compatibleCountries: ['global', 'us', 'ca', 'in', 'sg', 'gb', 'ie'],
    baseTemplateStyle: 'harvard-classic',
    paperSize: 'Letter',
    pageLength: '1 page (under 10 yrs) · 2 pages max (senior)',
    headerAlign: 'center',
    fontStyle: 'serif',
    photoDefault: 'never',
    summaryHeading: 'Professional Summary',
    skillsHeading: 'Skills & Technical Proficiencies',
    experienceHeading: 'Experience',
    educationHeading: 'Education',
    projectsHeading: 'Projects & Certifications',
    tagline: 'Single-column ATS-gold classic favored by US employers, Workday, and Greenhouse.',
    structureNotes:
      'Pure text hierarchy, reverse-chronological order, zero graphics or tables, action-verb bullets with quantified outcomes.',
    sectionOrder: [
      'Centered Name & Contact Line (no photo, no DOB)',
      'Professional Summary (optional for experienced hires)',
      'Experience (Action Verb + Scope + Metric)',
      'Education (Degree, Institution, Year)',
      'Skills, Certifications & Selected Projects',
    ],
    formattingRules: [
      'Lead every bullet with a strong ownership action verb (no "Responsible for").',
      'Keep to 1 clean page for early-to-mid career; 2 pages max for extensive history.',
      'Strictly omit photographs, date of birth, gender, marital status, and nationality.',
      'Use crisp serif or neutral sans-serif typography, 10–11pt body, 0.5–0.75 in margins.',
    ],
    sources: [
      { label: 'Harvard Career Services', url: 'https://careers.harvard.edu/' },
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    id: 'cambridge-uk-cv',
    name: 'Cambridge Careers UK CV',
    shortName: 'Cambridge UK CV',
    institution: 'University of Cambridge Careers Service',
    category: 'University & Global',
    compatibleCountries: ['gb', 'ie', 'au', 'nz', 'sg', 'za', 'eu'],
    baseTemplateStyle: 'harvard-classic',
    paperSize: 'A4',
    pageLength: '2 pages max (A4)',
    headerAlign: 'center',
    fontStyle: 'serif',
    photoDefault: 'never',
    summaryHeading: 'Personal Profile',
    skillsHeading: 'Core Skills & Competencies',
    experienceHeading: 'Relevant Experience',
    educationHeading: 'Education & Qualifications',
    projectsHeading: 'Selected Projects & Additional Information',
    tagline: 'Evidence-driven 2-page British CV using the CAR (Context, Action, Result) bullet model.',
    structureNotes:
      'Opens with a crisp 3–4 line Personal Profile, uses British English spelling, highlights academic/leadership contributions, and avoids personal bias markers.',
    sectionOrder: [
      'Name, Contact Info & LinkedIn (no photo, no DOB)',
      'Personal Profile (3–4 focused lines)',
      'Education & Qualifications (with module/honours detail)',
      'Relevant Work Experience (CAR bullets)',
      'Core Skills, Projects & References on request',
    ],
    formattingRules: [
      'Use British English spelling consistently (e.g., "organised", "programme", "analysed").',
      'Structure impact bullets using Context → Action → Result (CAR).',
      'Omit photo, date of birth, marital status, and nationality under equality law norms.',
      'Fit cleanly onto 2 A4 pages without dense wall-of-text paragraphs.',
    ],
    sources: [
      { label: 'Cambridge Careers Service', url: 'https://www.careers.cam.ac.uk/' },
      { label: 'UK National Careers Service', url: 'https://nationalcareers.service.gov.uk/careers-advice/cv-sections' },
    ],
  },
  {
    id: 'oxford-competency-cv',
    name: 'Oxford Careers Targeted CV',
    shortName: 'Oxford CV',
    institution: 'University of Oxford Careers Service',
    category: 'University & Global',
    compatibleCountries: ['gb', 'ie', 'eu', 'ch', 'sg', 'global'],
    baseTemplateStyle: 'modern-executive',
    paperSize: 'A4',
    pageLength: '2 pages (industry) · Uncapped (academic)',
    headerAlign: 'left',
    fontStyle: 'serif',
    photoDefault: 'never',
    summaryHeading: 'Executive Profile',
    skillsHeading: 'Skills & Technical Evidence',
    experienceHeading: 'Professional Experience',
    educationHeading: 'Education',
    projectsHeading: 'Publications, Projects & Achievements',
    tagline: 'Targeted UK competency and narrative-ready CV suited for research, policy, consulting, and leadership.',
    structureNotes:
      'Pairs reverse-chronological roles with concise evidence blocks; easily adapts between industry roles and academic/research track CVs.',
    sectionOrder: [
      'Header & Professional Links',
      'Executive Profile tailored to the role',
      'Key Competencies / Skills Evidence',
      'Professional & Research Experience',
      'Education, Publications & Certifications',
    ],
    formattingRules: [
      'Mirror the role criteria with concrete outcomes rather than generic trait adjectives.',
      'Translate academic or research terminology into clear commercial impact for industry roles.',
      'Use clean typography and consistent heading hierarchy on A4 paper.',
      'Exclude photo, age, and marital status for UK/Irish employers.',
    ],
    sources: [
      { label: 'Oxford Careers Service', url: 'https://www.careers.ox.ac.uk/cvs' },
      { label: 'UK National Careers Service', url: 'https://nationalcareers.service.gov.uk/careers-advice/cv-sections' },
    ],
  },
  {
    id: 'stanford-impact',
    name: 'Stanford CareerEd Impact Resume',
    shortName: 'Stanford Impact',
    institution: 'Stanford Career Education',
    category: 'University & Global',
    compatibleCountries: ['us', 'ca', 'sg', 'in', 'global'],
    baseTemplateStyle: 'technical-impact',
    paperSize: 'Letter',
    pageLength: '1 page strict (early/mid) · 2 pages max (exec)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'never',
    summaryHeading: 'Profile Summary',
    skillsHeading: 'Skills & Tools',
    experienceHeading: 'Experience',
    educationHeading: 'Education',
    projectsHeading: 'Leadership, Projects & Honors',
    tagline: 'High-density Silicon Valley format emphasizing scale, metrics ("how many, how often, how much"), and ownership.',
    structureNotes:
      'Clean sans-serif hierarchy favored across tech, product, startups, and VC-backed engineering teams.',
    sectionOrder: [
      'Compact Header (Name · City · Email · GitHub/LinkedIn)',
      'Profile Summary (2 sharp positioning lines)',
      'Experience (Action Verb + What + Quantified Scale)',
      'Projects & Leadership',
      'Education & Technical Skills',
    ],
    formattingRules: [
      'Quantify scope aggressively: answer "how many, how often, how much, what changed".',
      'Keep every line scannable within a 6-second recruiter pass.',
      'No photo, no street address (city/state only), no personal demographics.',
      'Prefer active voice and crisp present/past tense consistency.',
    ],
    sources: [
      { label: 'Stanford Career Education', url: 'https://careered.stanford.edu/' },
      { label: 'Harvard Career Services', url: 'https://careers.harvard.edu/' },
    ],
  },
  {
    id: 'europass-eu',
    name: 'Europass EU Standard CV',
    shortName: 'Europass (EU)',
    institution: 'European Union (Europass)',
    category: 'Regional & Country Standard',
    compatibleCountries: ['eu', 'de', 'nl', 'fr', 'ie', 'se', 'ch'],
    baseTemplateStyle: 'modern-executive',
    paperSize: 'A4',
    pageLength: '2 pages (1–3 pages accepted)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'optional',
    summaryHeading: 'About Me',
    skillsHeading: 'Digital & Core Skills',
    experienceHeading: 'Work Experience',
    educationHeading: 'Education & Training',
    projectsHeading: 'Language Skills (CEFR) & Projects',
    tagline: 'Cross-border European standard designed for EU mobility, public institutions, and multilingual roles.',
    structureNotes:
      'Includes clearly separated Work Experience, Education & Training, Digital Skills, and CEFR language proficiency cues (A1–C2).',
    sectionOrder: [
      'Personal Details (Name, Contact, Nationality/Location optional)',
      'About Me (concise cross-border profile)',
      'Work Experience (reverse-chronological, MM/YYYY)',
      'Education & Training',
      'Language Skills (CEFR A1–C2), Digital Skills & Projects',
    ],
    formattingRules: [
      'Include explicit language proficiency levels using CEFR (e.g., English C1, German B2).',
      'Format dates consistently using MM/YYYY across every role and degree.',
      'Keep structure clean and single-column so EURES and EU corporate ATS parsers read every field.',
      'Photo is optional—omit for international/remote tech roles unless culturally preferred.',
    ],
    sources: [
      { label: 'Official Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
    ],
  },
  {
    id: 'german-lebenslauf',
    name: 'German Tabular Lebenslauf',
    shortName: 'German Lebenslauf',
    institution: 'Make it in Germany (Federal Portal)',
    category: 'Regional & Country Standard',
    compatibleCountries: ['de', 'ch', 'eu'],
    baseTemplateStyle: 'modern-executive',
    paperSize: 'A4',
    pageLength: '2 pages exact (gap-free chronology)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'traditional',
    summaryHeading: 'Kurzprofil / Summary',
    skillsHeading: 'Kenntnisse & Skills',
    experienceHeading: 'Berufserfahrung / Experience',
    educationHeading: 'Ausbildung / Education',
    projectsHeading: 'Sprachen, Zertifikate & Projekte',
    tagline: 'Gap-free, structured tabular chronology following German federal guidance for skilled professionals.',
    structureNotes:
      'Emphasizes exact MM/YYYY dates with no unexplained employment gaps, clear technical & language proficiency (CEFR), and optional studio headshot.',
    sectionOrder: [
      'Personal Data (Contact, Work Permit/EU status; optional photo & DOB)',
      'Short Profile (2–3 precise lines)',
      'Professional Experience (MM/YYYY – MM/YYYY, gap-free)',
      'Education & Verified Qualifications',
      'Languages (CEFR), IT/Technical Skills & Certificates',
    ],
    formattingRules: [
      'Use exact MM/YYYY dates throughout; account cleanly for career breaks or study periods.',
      'Note work authorization or EU Blue Card eligibility concisely if relocating.',
      'Keep tone factual, precise, and free of exaggerated American marketing superlatives.',
      'A crisp business headshot is traditionally appreciated (optional under AGG anti-discrimination law).',
    ],
    sources: [
      { label: 'Make it in Germany (Official)', url: 'https://www.make-it-in-germany.com/en/working-in-germany/job/application/cv' },
      { label: 'Europass Standard', url: 'https://europass.europa.eu/en/create-europass-cv' },
    ],
  },
  {
    id: 'japan-rirekisho-shokumu',
    name: 'Japan Rirekisho / Shokumu Keirekisho',
    shortName: 'Japan Format',
    institution: 'Japanese MHLW Career Standards',
    category: 'Regional & Country Standard',
    compatibleCountries: ['jp'],
    baseTemplateStyle: 'harvard-classic',
    paperSize: 'A4',
    pageLength: '1–2 pages (Shokumu) + 1 sheet (Rirekisho)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'required',
    summaryHeading: 'Career Summary (Shokumu Yōyaku)',
    skillsHeading: 'Core Competencies & Languages (JLPT)',
    experienceHeading: 'Detailed Work History (Shokumu Keireki)',
    educationHeading: 'Education & Certifications',
    projectsHeading: 'Key Projects, Self-PR & Motivation',
    tagline: 'Structured career-history sheet aligned with Japanese hiring norms (JLPT level, consistent dates, Self-PR).',
    structureNotes:
      'Combines reverse-chronological project outcomes (Shokumu Keirekisho) with clear motivation/Self-PR cues and uniform date formatting.',
    sectionOrder: [
      'Header & Visa/Location Status (formal 30×40mm portrait on final local copy)',
      'Career Summary (3–4 structured lines)',
      'Work History by Company & Project (role, team size, metrics)',
      'Skills, Tools & Language Level (e.g., JLPT N2/N1, TOEIC)',
      'Education, Certifications & Self-PR / Motivation',
    ],
    formattingRules: [
      'Keep date style strictly uniform (all Western YYYY/MM or all Japanese era dates).',
      'List JLPT/English proficiency clearly—Japanese employers weigh language certifications heavily.',
      'Highlight team collaboration, process discipline, and continuous improvement.',
      'Prepare a formal business headshot if submitting the domestic Rirekisho form.',
    ],
    sources: [
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    id: 'anz-seek-cv',
    name: 'Australia & NZ (SEEK Standard CV)',
    shortName: 'ANZ SEEK CV',
    institution: 'SEEK Australia & New Zealand',
    category: 'Regional & Country Standard',
    compatibleCountries: ['au', 'nz', 'gb', 'za'],
    baseTemplateStyle: 'modern-executive',
    paperSize: 'A4',
    pageLength: '2–3 pages (A4)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'never',
    summaryHeading: 'Career Summary',
    skillsHeading: 'Key Skills & Technical Capabilities',
    experienceHeading: 'Employment History',
    educationHeading: 'Education & Qualifications',
    projectsHeading: 'Certifications, Projects & Referees',
    tagline: 'Balanced 2–3 page Australian & Kiwi format pairing achievement bullets with optional referee readiness.',
    structureNotes:
      'Blends concise US-style metrics with fuller UK-style role context; uses ANZ English spelling and omits personal demographics.',
    sectionOrder: [
      'Name, City/State, Phone, Email & Work Rights',
      'Career Summary (3–4 concise lines)',
      'Key Skills Matrix (plain text, ATS-clean)',
      'Employment History (brief scope + key achievements)',
      'Education, Certifications & Referees ("Available upon request")',
    ],
    formattingRules: [
      'Use Australian/NZ English spelling (e.g., "optimised", "programme", "organisation").',
      'State work rights concisely if relocating (e.g., "Permanent Resident" or visa subclass).',
      'Separate "Key Responsibilities" (1 line) from quantified "Key Achievements" bullets.',
      'Strictly omit photo, date of birth, age, and marital status.',
    ],
    sources: [
      { label: 'SEEK Career Advice', url: 'https://www.seek.com.au/career-advice/article/how-to-write-a-resume' },
    ],
  },
  {
    id: 'singapore-tafep',
    name: 'Singapore MyCareersFuture (TAFEP-Fair)',
    shortName: 'Singapore TAFEP',
    institution: 'MyCareersFuture / TAFEP Guidelines',
    category: 'Regional & Country Standard',
    compatibleCountries: ['sg', 'in', 'global'],
    baseTemplateStyle: 'modern-executive',
    paperSize: 'A4',
    pageLength: '1–2 pages (A4)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'never',
    summaryHeading: 'Executive Summary',
    skillsHeading: 'Core Competencies & Regional Expertise',
    experienceHeading: 'Professional Experience',
    educationHeading: 'Education',
    projectsHeading: 'Certifications, Languages & Key Projects',
    tagline: 'Merit-based, bias-free Singapore corporate resume aligned with TAFEP fair hiring guidelines.',
    structureNotes:
      'Emphasizes regional APAC scope, quantifiable delivery, cross-border stakeholder leadership, and strips out age, race, gender, and photo.',
    sectionOrder: [
      'Contact Header (no photo, no NRIC, no DOB/gender/race)',
      'Executive Summary (regional impact + target domain)',
      'Core Skills & Certifications',
      'Professional Experience (quantified APAC/global impact)',
      'Education & Spoken Languages',
    ],
    formattingRules: [
      'Follow TAFEP fair hiring standards: omit photo, age, gender, race, religion, and marital status.',
      'Highlight regional APAC exposure, scale, and English + additional business languages.',
      'Mirror keywords directly from the job listing for MyCareersFuture and corporate ATS scans.',
      'Keep crisp at 1 page (under 5 yrs) or 2 pages (experienced).',
    ],
    sources: [
      { label: 'MyCareersFuture (Official SG)', url: 'https://www.mycareersfuture.gov.sg/' },
    ],
  },
  {
    id: 'gulf-uae-executive',
    name: 'UAE & Gulf Regional Executive CV',
    shortName: 'UAE / Gulf CV',
    institution: 'Gulf Corporate Recruiting Standard',
    category: 'Regional & Country Standard',
    compatibleCountries: ['ae'],
    baseTemplateStyle: 'modern-executive',
    paperSize: 'A4',
    pageLength: '2–3 pages (A4)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'traditional',
    summaryHeading: 'Executive Profile',
    skillsHeading: 'Core Competencies & Industry Domains',
    experienceHeading: 'Career History & Achievements',
    educationHeading: 'Education & Accreditations',
    projectsHeading: 'Key Projects, Languages & Personal Details',
    tagline: 'Comprehensive 2–3 page MENA/Gulf CV incorporating visa status, notice period, and nationality cues.',
    structureNotes:
      'Tailored for Dubai, Abu Dhabi, Riyadh, and Doha employers where sponsorship type, regional market experience, and multilingual skills matter.',
    sectionOrder: [
      'Header with Contact, Location & Optional Headshot',
      'Executive Profile & Value Proposition',
      'Core Competencies (ATS keywords)',
      'Career History (scope + measurable KPIs)',
      'Education, Certifications, Languages & Visa/Notice Line',
    ],
    formattingRules: [
      'State current location, notice period, and visa/residency status clearly (placeholders if blank).',
      'Highlight GCC / international enterprise experience and budget or team scale.',
      'Keep formatting clean and single-column so Taleo/Workday parsers extract cleanly.',
      'A crisp formal business headshot is commonly included on local executive submissions.',
    ],
    sources: [
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    id: 'modern-executive',
    name: 'LinkedIn-Aligned Modern Executive',
    shortName: 'Modern Executive',
    institution: 'LinkedIn Recruiter Best Practices',
    category: 'Executive & Technical',
    compatibleCountries: ['global', 'us', 'ca', 'gb', 'sg', 'nl', 'se', 'in', 'ae', 'br'],
    baseTemplateStyle: 'modern-executive',
    paperSize: 'Letter',
    pageLength: '2 pages (leadership & senior IC)',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'never',
    summaryHeading: 'Executive Summary',
    skillsHeading: 'Strategic & Core Competencies',
    experienceHeading: 'Leadership & Career Experience',
    educationHeading: 'Education & Board Credentials',
    projectsHeading: 'Selected Initiatives & Certifications',
    tagline: 'Headline-driven, keyword-aligned layout synced with LinkedIn recruiter search filters.',
    structureNotes:
      'Bold positioning headline, concise executive narrative, scannable competency matrix, and revenue/efficiency outcomes.',
    sectionOrder: [
      'Left-Aligned Name, Target Headline & LinkedIn URL',
      'Executive Summary (value thesis + scope)',
      'Core Competencies',
      'Leadership Experience (business outcomes first)',
      'Education, Certifications & Selected Initiatives',
    ],
    formattingRules: [
      'Align job titles and core skills with your LinkedIn profile for seamless recruiter cross-checks.',
      'Keep the top third rich with role-defining keywords and headline business impact.',
      'Use crisp left-aligned sans-serif typography for modern executive polish.',
    ],
    sources: [
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    id: 'technical-impact',
    name: 'Technical Impact (Engineering & Data)',
    shortName: 'Technical Impact',
    institution: 'IEEE / ACM / Tech Recruiting Standard',
    category: 'Executive & Technical',
    compatibleCountries: ['global', 'us', 'ca', 'gb', 'de', 'nl', 'se', 'sg', 'in', 'au'],
    baseTemplateStyle: 'technical-impact',
    paperSize: 'Letter',
    pageLength: '1–2 pages',
    headerAlign: 'left',
    fontStyle: 'sans',
    photoDefault: 'never',
    summaryHeading: 'Technical Profile',
    skillsHeading: 'Technical Stack & Architecture Skills',
    experienceHeading: 'Engineering & Delivery Experience',
    educationHeading: 'Education',
    projectsHeading: 'Open Source, Systems Projects & Certifications',
    tagline: 'Skills-forward layout emphasizing systems architecture, tech stack specificity, and quantified reliability/latency wins.',
    structureNotes:
      'Places technical stack near the top for fast engineering manager scanning while preserving ATS plain-text fidelity.',
    sectionOrder: [
      'Header (Name, Contact, GitHub, Portfolio, LinkedIn)',
      'Technical Profile (2 sharp lines)',
      'Technical Stack & Architecture Skills (grouped cleanly)',
      'Engineering Experience (mechanism + quantified outcome)',
      'Education, Certifications & Featured Projects',
    ],
    formattingRules: [
      'Name exact tools, languages, cloud platforms, and scale metrics (RPS, latency, cost, SLA).',
      'Link live GitHub repositories, technical writing, or deployed projects cleanly.',
      'Avoid skill rating bars or graphical icons—ATS systems cannot parse them.',
    ],
    sources: [
      { label: 'Stanford Career Education', url: 'https://careered.stanford.edu/' },
      { label: 'Harvard Career Services', url: 'https://careers.harvard.edu/' },
    ],
  },
];

export const COUNTRY_RESUME_PROFILES: CountryResumeProfile[] = [
  {
    code: 'global',
    name: 'Global / Remote (International)',
    region: 'Global',
    documentTerm: 'Resume / CV',
    recommendedLength: '1–2 pages',
    paperSize: 'Letter',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Omit photos for global ATS portals and remote-first international teams.',
    personalDataRule: 'Name, email, phone, city/country, timezone, LinkedIn/portfolio only.',
    languageAndSpelling: 'Consistent English (US or UK, pick one and stick with it).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'harvard-mcs',
    recommendedFormatIds: ['harvard-mcs', 'modern-executive', 'technical-impact', 'stanford-impact'],
    sectionOrder: ['Contact Header', 'Summary', 'Core Skills', 'Experience', 'Education', 'Projects & Certs'],
    doRules: [
      'Specify timezone overlap and async/remote collaboration wins if applying globally.',
      'Quantify results in USD or percentages so reviewers worldwide immediately grasp scale.',
      'Use clean single-column formatting compatible with Workday, Greenhouse, and Lever.',
    ],
    avoidRules: [
      'Avoid photos, birth dates, marital status, or full street addresses.',
      'Avoid country-specific acronyms without brief universal context.',
    ],
    atsTips: 'Standard section titles ("Experience", "Education", "Skills") maximize parsing accuracy across global ATS platforms.',
    sources: [
      { label: 'Harvard Career Services', url: 'https://careers.harvard.edu/' },
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'us',
    name: 'United States',
    region: 'North America',
    documentTerm: 'Resume',
    recommendedLength: '1 page (<10 yrs) · 2 pages max',
    paperSize: 'Letter',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Never attach a photo—US employers routinely reject resumes with photos to comply with EEOC anti-discrimination law.',
    personalDataRule: 'Strictly omit DOB, age, gender, marital status, race, SSN, and nationality.',
    languageAndSpelling: 'US English (e.g., organized, analyze, program).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'harvard-mcs',
    recommendedFormatIds: ['harvard-mcs', 'stanford-impact', 'technical-impact', 'modern-executive'],
    sectionOrder: ['Centered/Left Contact Line', 'Summary', 'Experience', 'Skills', 'Education', 'Projects & Certs'],
    doRules: [
      'Lead every bullet with a strong action verb and quantify impact ($, %, time saved).',
      'List city & state only (skip full street address) and clean LinkedIn/GitHub URLs.',
      'Keep early-to-mid career resumes to a crisp single US Letter page.',
    ],
    avoidRules: [
      'Never include a headshot, age, DOB, marital status, or "References available upon request".',
      'Avoid multi-column graphic templates that break Workday, iCIMS, or Taleo.',
    ],
    atsTips: 'Match exact job-description phrases verbatim inside Skills and Experience bullets while staying 100% factual.',
    sources: [
      { label: 'Harvard Career Services', url: 'https://careers.harvard.edu/' },
      { label: 'Stanford Career Education', url: 'https://careered.stanford.edu/' },
    ],
  },
  {
    code: 'ca',
    name: 'Canada',
    region: 'North America',
    documentTerm: 'Resume',
    recommendedLength: '1–2 pages',
    paperSize: 'Letter',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Do not include a photo—Canadian human rights rules discourage personal identifiers.',
    personalDataRule: 'No SIN, age, DOB, marital status, or photo. City & province only.',
    languageAndSpelling: 'Canadian English (or French for Quebec / bilingual roles).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'harvard-mcs',
    recommendedFormatIds: ['harvard-mcs', 'modern-executive', 'stanford-impact', 'technical-impact'],
    sectionOrder: ['Contact Header', 'Professional Summary', 'Core Skills', 'Work Experience', 'Education', 'Certifications'],
    doRules: [
      'Highlight bilingual English/French proficiency when applying in Quebec or federal roles.',
      'Use crisp achievement-driven bullets with concrete scope and metrics.',
      'Include brief work eligibility only if applying from abroad.',
    ],
    avoidRules: [
      'Never include photos, Social Insurance Numbers, age, or family details.',
      'Avoid vague duty lists without outcomes.',
    ],
    atsTips: 'Follow Government of Canada Job Bank guidance: clean headings, reverse chronology, tailored keyword density.',
    sources: [
      { label: 'Job Bank Canada (Official)', url: 'https://www.jobbank.gc.ca/findajob/resources/write-good-resume' },
      { label: 'Harvard Career Services', url: 'https://careers.harvard.edu/' },
    ],
  },
  {
    code: 'gb',
    name: 'United Kingdom',
    region: 'Europe',
    documentTerm: 'CV',
    recommendedLength: '2 pages max (A4)',
    paperSize: 'A4',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Do not include a photo—UK Equality Act guidance strictly favors photo-free CVs.',
    personalDataRule: 'No DOB, age, gender, marital status, or nationality.',
    languageAndSpelling: 'British English (e.g., organised, programme, analysed).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'cambridge-uk-cv',
    recommendedFormatIds: ['cambridge-uk-cv', 'oxford-competency-cv', 'modern-executive', 'technical-impact'],
    sectionOrder: ['Name & Contact', 'Personal Profile', 'Core Skills', 'Relevant Experience', 'Education', 'Projects / References'],
    doRules: [
      'Open with a concise 3–4 line Personal Profile tailored to the target role.',
      'Use the CAR (Context, Action, Result) model for experience bullets.',
      'Use British English spelling and A4 page geometry.',
    ],
    avoidRules: [
      'Never attach a photo, DOB, marital status, or National Insurance number.',
      'Avoid exceeding 2 A4 pages for non-academic roles.',
    ],
    atsTips: 'UK employers frequently screen via Workday/Greenhouse and value evidenced competencies matching the Person Specification.',
    sources: [
      { label: 'Cambridge Careers Service', url: 'https://www.careers.cam.ac.uk/' },
      { label: 'Oxford Careers Service', url: 'https://www.careers.ox.ac.uk/cvs' },
      { label: 'UK National Careers Service', url: 'https://nationalcareers.service.gov.uk/careers-advice/cv-sections' },
    ],
  },
  {
    code: 'ie',
    name: 'Ireland',
    region: 'Europe',
    documentTerm: 'CV',
    recommendedLength: '2 pages max (A4)',
    paperSize: 'A4',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'No photo—Irish corporate CVs follow UK-style bias-free norms.',
    personalDataRule: 'Omit DOB, marital status, PPS number, and photo. Brief visa/Stamp note is helpful if relocating.',
    languageAndSpelling: 'Hiberno / British English.',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'cambridge-uk-cv',
    recommendedFormatIds: ['cambridge-uk-cv', 'oxford-competency-cv', 'europass-eu', 'technical-impact'],
    sectionOrder: ['Contact Header', 'Personal Statement', 'Key Skills', 'Experience', 'Education', 'Certifications'],
    doRules: [
      'Keep to exactly 2 crisp A4 pages with quantified impact.',
      'Clearly note work permit status (e.g., EU citizen / Stamp 1G / Critical Skills eligible) if international.',
    ],
    avoidRules: [
      'Never attach photos, age, or personal ID numbers.',
      'Avoid American spelling inconsistencies on local corporate roles.',
    ],
    atsTips: 'Dublin tech and pharma multinationals align heavily with clean single-column ATS layouts.',
    sources: [
      { label: 'Cambridge Careers Service', url: 'https://www.careers.cam.ac.uk/' },
      { label: 'Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
    ],
  },
  {
    code: 'eu',
    name: 'European Union (Cross-Border)',
    region: 'Europe',
    documentTerm: 'CV (Europass)',
    recommendedLength: '1–3 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'optional',
    photoLabel: PHOTO_NORM_LABELS.optional,
    photoNote: 'Optional across EU member states; follow local country norms if applying to one specific nation.',
    personalDataRule: 'Keep personal details minimal; include CEFR languages & EU work authorization if relevant.',
    languageAndSpelling: 'English or target member-state language.',
    dateFormat: 'MM/YYYY – MM/YYYY',
    defaultFormatId: 'europass-eu',
    recommendedFormatIds: ['europass-eu', 'german-lebenslauf', 'oxford-competency-cv', 'modern-executive'],
    sectionOrder: ['Personal Details', 'About Me', 'Work Experience', 'Education & Training', 'Language Skills (CEFR)', 'Digital Skills'],
    doRules: [
      'Rate every spoken language using CEFR levels (A1–C2).',
      'Use uniform MM/YYYY dates and A4 formatting.',
    ],
    avoidRules: [
      'Avoid overly dense multi-page academic lists on corporate roles.',
      'Avoid omitting language levels for multilingual European positions.',
    ],
    atsTips: 'Europass structures align cleanly with EURES and European institutional portals.',
    sources: [
      { label: 'Official Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
    ],
  },
  {
    code: 'de',
    name: 'Germany',
    region: 'Europe',
    documentTerm: 'Lebenslauf',
    recommendedLength: '2 pages exact (A4)',
    paperSize: 'A4',
    photoNorm: 'traditional',
    photoLabel: PHOTO_NORM_LABELS.traditional,
    photoNote: 'A professional studio headshot is traditionally customary (optional under AGG anti-discrimination law, especially at international tech firms).',
    personalDataRule: 'Commonly lists city, contact, languages (CEFR), and work permit; DOB/nationality optional.',
    languageAndSpelling: 'German (for domestic firms) or English (international/tech).',
    dateFormat: 'MM/YYYY – MM/YYYY (gap-free)',
    defaultFormatId: 'german-lebenslauf',
    recommendedFormatIds: ['german-lebenslauf', 'europass-eu', 'technical-impact', 'modern-executive'],
    sectionOrder: ['Personal Info & Optional Photo', 'Short Profile', 'Work Experience (MM/YYYY)', 'Education', 'Languages (CEFR) & IT Skills', 'Certificates'],
    doRules: [
      'Keep your timeline completely gap-free with exact MM/YYYY dates.',
      'Include CEFR language levels (especially German level, e.g., B1/B2/C1).',
      'Pair with a concise cover letter (Anschreiben) and certificates (Zeugnisse) when submitting locally.',
    ],
    avoidRules: [
      'Avoid unexplained timeline gaps or vague year-only dates.',
      'Avoid hyperbolic self-praise—German recruiters favor precise, factual proof.',
    ],
    atsTips: 'German SAP/Workday portals favor clean tabular layouts with clear headings and verified certifications.',
    sources: [
      { label: 'Make it in Germany (Official)', url: 'https://www.make-it-in-germany.com/en/working-in-germany/job/application/cv' },
      { label: 'Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
    ],
  },
  {
    code: 'nl',
    name: 'Netherlands',
    region: 'Europe',
    documentTerm: 'CV',
    recommendedLength: '2 pages max (A4)',
    paperSize: 'A4',
    photoNorm: 'optional',
    photoLabel: PHOTO_NORM_LABELS.optional,
    photoNote: 'Optional and increasingly omitted to reduce unconscious bias, though a clean headshot is still accepted.',
    personalDataRule: 'Name, email, phone, city, LinkedIn. DOB and marital status are generally omitted.',
    languageAndSpelling: 'Dutch or English (widely accepted in Amsterdam/Eindhoven/global firms).',
    dateFormat: 'MM/YYYY – MM/YYYY',
    defaultFormatId: 'europass-eu',
    recommendedFormatIds: ['europass-eu', 'modern-executive', 'technical-impact', 'cambridge-uk-cv'],
    sectionOrder: ['Contact Header', 'Direct Profile Summary', 'Work Experience', 'Education', 'Skills & Languages (CEFR)'],
    doRules: [
      'Keep wording direct, clear, egalitarian, and outcome-oriented.',
      'Highlight cross-functional teamwork and measurable results.',
    ],
    avoidRules: [
      'Avoid overly formal or boastful corporate buzzwords.',
      'Avoid exceeding 2 A4 pages.',
    ],
    atsTips: 'Always pair your Dutch CV with a crisp, tailored Motivatiebrief (cover letter).',
    sources: [
      { label: 'Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'fr',
    name: 'France',
    region: 'Europe',
    documentTerm: 'CV',
    recommendedLength: '1 page (early career) · 2 pages max',
    paperSize: 'A4',
    photoNorm: 'optional',
    photoLabel: PHOTO_NORM_LABELS.optional,
    photoNote: 'Common in traditional French industries, though optional by law and often omitted for global tech.',
    personalDataRule: 'Name, contact, city, LinkedIn; nationality/age optional and discouraged unless visa-relevant.',
    languageAndSpelling: 'French (or English for multinational/startup roles).',
    dateFormat: 'MM/YYYY – MM/YYYY',
    defaultFormatId: 'europass-eu',
    recommendedFormatIds: ['europass-eu', 'modern-executive', 'cambridge-uk-cv', 'technical-impact'],
    sectionOrder: ['Contact Header & Title', 'Profile Summary', 'Work Experience', 'Education (Diplômes)', 'Skills & Languages (CEFR)'],
    doRules: [
      'State your exact degree/institution clearly—French employers weigh educational credentials strongly.',
      'Keep layout clean, crisp, and formal with hard-skill clarity.',
    ],
    avoidRules: [
      'Avoid aggressive sales-style hyperbole in the summary.',
      'Avoid stretching early-career experience beyond 1 page.',
    ],
    atsTips: 'Pair with a crisp targeted Lettre de Motivation for traditional French employers.',
    sources: [
      { label: 'Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
    ],
  },
  {
    code: 'ch',
    name: 'Switzerland',
    region: 'Europe',
    documentTerm: 'CV / Lebenslauf',
    recommendedLength: '2 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'traditional',
    photoLabel: PHOTO_NORM_LABELS.traditional,
    photoNote: 'A clean, high-resolution business photo is customary at Swiss employers (often optional at US multinationals in Zurich/Geneva).',
    personalDataRule: 'Often includes nationality, work permit type (B/C/EU-EFTA), and languages; DOB optional.',
    languageAndSpelling: 'German (Zurich/Basel), French (Geneva/Lausanne), Italian (Ticino), or English (international).',
    dateFormat: 'MM/YYYY – MM/YYYY (exact)',
    defaultFormatId: 'german-lebenslauf',
    recommendedFormatIds: ['german-lebenslauf', 'europass-eu', 'oxford-competency-cv', 'modern-executive'],
    sectionOrder: ['Header & Permit/Language Note', 'Short Profile', 'Work Experience (MM/YYYY)', 'Education & Degrees', 'Languages (CEFR) & Core Skills'],
    doRules: [
      'Note your Swiss/EU-EFTA work permit eligibility concisely if applicable.',
      'Proofread meticulously—Swiss recruiters penalize minor formatting inconsistencies.',
    ],
    avoidRules: [
      'Avoid unexplained timeline gaps.',
      'Avoid sending a German CV to a French-speaking Geneva posting.',
    ],
    atsTips: 'Include region-appropriate language levels (CEFR) and verified technical certifications.',
    sources: [
      { label: 'Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
      { label: 'Make it in Germany (DACH Reference)', url: 'https://www.make-it-in-germany.com/en/working-in-germany/job/application/cv' },
    ],
  },
  {
    code: 'se',
    name: 'Sweden & Nordics',
    region: 'Europe',
    documentTerm: 'CV',
    recommendedLength: '1–2 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'optional',
    photoLabel: PHOTO_NORM_LABELS.optional,
    photoNote: 'Optional; many modern Nordic tech companies prefer clean, photo-free CVs.',
    personalDataRule: 'Contact info, city, LinkedIn only. Skip DOB/personnummer and marital status.',
    languageAndSpelling: 'English (widely used in tech/scale-ups) or local Nordic language.',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'modern-executive',
    recommendedFormatIds: ['modern-executive', 'europass-eu', 'technical-impact', 'cambridge-uk-cv'],
    sectionOrder: ['Header', 'Concise Profile', 'Experience (team + individual impact)', 'Skills & Languages', 'Education'],
    doRules: [
      'Balance measurable personal ownership with collaborative team outcomes.',
      'Keep layout airy, honest, and understated (minimal jargon).',
    ],
    avoidRules: [
      'Never include national personal identity numbers (personnummer).',
      'Avoid flashy self-promotion.',
    ],
    atsTips: 'Nordic startups and scale-ups heavily use Teamtailor and Greenhouse—use clean single-column text.',
    sources: [
      { label: 'Europass Portal', url: 'https://europass.europa.eu/en/create-europass-cv' },
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'au',
    name: 'Australia',
    region: 'Asia-Pacific',
    documentTerm: 'Resume / CV',
    recommendedLength: '2–3 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Do not include a photo—Australian anti-discrimination guidelines discourage photos.',
    personalDataRule: 'Omit DOB, age, gender, and marital status. Brief work rights note is helpful.',
    languageAndSpelling: 'Australian English (e.g., optimised, organisation, programme).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'anz-seek-cv',
    recommendedFormatIds: ['anz-seek-cv', 'cambridge-uk-cv', 'modern-executive', 'technical-impact'],
    sectionOrder: ['Header & Work Rights', 'Career Summary', 'Key Skills', 'Employment History', 'Education & Certs', 'Referees (upon request)'],
    doRules: [
      'Include a short scope line plus quantified achievement bullets under each role.',
      'Mention "Referees available upon request" cleanly at the bottom.',
    ],
    avoidRules: [
      'Never attach photos, date of birth, or personal demographic data.',
      'Avoid copying US-only phrasing like "Authorized to work in US".',
    ],
    atsTips: 'Aligned with SEEK Australia screening—clear plain-text skill lists and Australian spelling.',
    sources: [
      { label: 'SEEK Career Advice', url: 'https://www.seek.com.au/career-advice/article/how-to-write-a-resume' },
    ],
  },
  {
    code: 'nz',
    name: 'New Zealand',
    region: 'Asia-Pacific',
    documentTerm: 'CV',
    recommendedLength: '2–3 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Do not attach a photo—Kiwi hiring discourages photos and personal demographics.',
    personalDataRule: 'Name, phone, email, city, LinkedIn. No DOB, age, or marital status.',
    languageAndSpelling: 'New Zealand / British English.',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'anz-seek-cv',
    recommendedFormatIds: ['anz-seek-cv', 'cambridge-uk-cv', 'modern-executive', 'technical-impact'],
    sectionOrder: ['Contact & Work Rights', 'Personal Statement', 'Core Skills', 'Work History', 'Education', 'Interests & Referees'],
    doRules: [
      'Highlight collaboration, team culture fit, and community/leadership contributions.',
      'Include brief work-visa status if relocating from overseas.',
    ],
    avoidRules: [
      'Avoid photos, DOB, and overly aggressive sales phrasing.',
    ],
    atsTips: 'Clean A4 single-column structure performs well across SEEK NZ and Workday.',
    sources: [
      { label: 'SEEK Career Advice', url: 'https://www.seek.com.au/career-advice/article/how-to-write-a-resume' },
    ],
  },
  {
    code: 'sg',
    name: 'Singapore',
    region: 'Asia-Pacific',
    documentTerm: 'Resume / CV',
    recommendedLength: '1–2 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Omit photo, age, race, gender, and religion in line with TAFEP fair employment practices.',
    personalDataRule: 'No NRIC, DOB, marital status, race, or religion. Contact & work pass context only.',
    languageAndSpelling: 'Business English (UK or US—stay consistent).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'singapore-tafep',
    recommendedFormatIds: ['singapore-tafep', 'harvard-mcs', 'modern-executive', 'technical-impact'],
    sectionOrder: ['Header', 'Executive Summary', 'Core Competencies', 'Professional Experience', 'Education', 'Certifications & Languages'],
    doRules: [
      'Showcase regional APAC impact, scale, and cross-market leadership.',
      'Include relevant spoken business languages (e.g., English, Mandarin, Malay, Tamil).',
    ],
    avoidRules: [
      'Never include NRIC/FIN numbers, race, religion, age, or photos.',
    ],
    atsTips: 'Mirror keywords from MyCareersFuture and corporate JD requirements verbatim where truthful.',
    sources: [
      { label: 'MyCareersFuture (Official SG)', url: 'https://www.mycareersfuture.gov.sg/' },
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'in',
    name: 'India',
    region: 'Asia-Pacific',
    documentTerm: 'Resume / CV',
    recommendedLength: '1 page (fresher) · 2 pages (experienced)',
    paperSize: 'A4',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Multinationals, product companies, and GCCs prefer clean photo-free ATS resumes.',
    personalDataRule: 'Name, phone, email, city, LinkedIn/GitHub. Skip DOB, father’s name, marital status & passport on MNC apps.',
    languageAndSpelling: 'English (consistent US or UK spelling).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'harvard-mcs',
    recommendedFormatIds: ['harvard-mcs', 'technical-impact', 'stanford-impact', 'modern-executive'],
    sectionOrder: ['Header', 'Summary', 'Technical / Core Skills', 'Work Experience', 'Projects & Certs', 'Education'],
    doRules: [
      'Quantify engineering scale, business revenue, cost optimization, and team leadership.',
      'Highlight notice period / relocation readiness only if applying actively.',
    ],
    avoidRules: [
      'Avoid old-style "Declaration" lines, father’s name, full home address, or multi-column tables.',
      'Avoid exceeding 2 pages unless senior academic/research.',
    ],
    atsTips: 'Top Indian MNCs and GCCs run Workday, Naukri, Greenhouse, and Lever—keep text cleanly selectable and single-column.',
    sources: [
      { label: 'Harvard Career Services', url: 'https://careers.harvard.edu/' },
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'jp',
    name: 'Japan',
    region: 'Asia-Pacific',
    documentTerm: 'Rirekisho / Shokumu Keirekisho',
    recommendedLength: '1–2 pages (Shokumu) + 1 sheet (Rirekisho)',
    paperSize: 'A4',
    photoNorm: 'required',
    photoLabel: PHOTO_NORM_LABELS.required,
    photoNote: 'Formal 30×40mm business-attire portrait is standard on domestic Rirekisho submissions (optional at English-first global tech firms).',
    personalDataRule: 'Domestic forms expect DOB & address; English tech resumes omit them. Always list JLPT/language levels.',
    languageAndSpelling: 'Japanese (domestic) or crisp English (global tech/multinationals).',
    dateFormat: 'YYYY/MM – YYYY/MM (strictly uniform)',
    defaultFormatId: 'japan-rirekisho-shokumu',
    recommendedFormatIds: ['japan-rirekisho-shokumu', 'harvard-mcs', 'technical-impact', 'modern-executive'],
    sectionOrder: ['Header & Language Level (JLPT)', 'Career Summary', 'Work History by Project', 'Skills & Tools', 'Education & Certs', 'Self-PR / Motivation'],
    doRules: [
      'Keep date format strictly consistent across the entire document (all Western or all Imperial era).',
      'List exact JLPT / TOEIC scores and highlight team reliability & process quality.',
    ],
    avoidRules: [
      'Never mix Western years (2024) with Japanese era years (Reiwa 6).',
      'Avoid omitting motivation / Self-PR on domestic applications.',
    ],
    atsTips: 'For international roles in Tokyo, submit a clean English Harvard/Technical resume alongside your Shokumu summary.',
    sources: [
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'kr',
    name: 'South Korea',
    region: 'Asia-Pacific',
    documentTerm: 'Resume / Iryeokseo',
    recommendedLength: '1–2 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'traditional',
    photoLabel: PHOTO_NORM_LABELS.traditional,
    photoNote: 'Traditionally expected on domestic Korean application templates (often omitted at global tech companies).',
    personalDataRule: 'Keep minimal for global roles; specify Korean/English proficiency clearly.',
    languageAndSpelling: 'Korean (local chaebol/domestic) or English (multinationals).',
    dateFormat: 'YYYY.MM – YYYY.MM',
    defaultFormatId: 'harvard-mcs',
    recommendedFormatIds: ['harvard-mcs', 'technical-impact', 'modern-executive'],
    sectionOrder: ['Header & Contact', 'Summary', 'Education & Certifications', 'Work Experience', 'Skills & Languages'],
    doRules: [
      'Give prominent placement to university degrees and recognized certifications.',
      'Quantify delivery outcomes and technical depth concisely.',
    ],
    avoidRules: [
      'Avoid placing sensitive national ID numbers on emailed initial resumes.',
    ],
    atsTips: 'Global firms in Seoul strongly prefer clean single-column English ATS formats.',
    sources: [
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'ae',
    name: 'United Arab Emirates / Gulf',
    region: 'Middle East',
    documentTerm: 'CV',
    recommendedLength: '2–3 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'traditional',
    photoLabel: PHOTO_NORM_LABELS.traditional,
    photoNote: 'A formal professional headshot is widely accepted and commonly expected across Gulf corporate recruiting.',
    personalDataRule: 'Nationality, current location, notice period, and visa/residency status are standard.',
    languageAndSpelling: 'Business English (Arabic proficiency is a strong plus where applicable).',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'gulf-uae-executive',
    recommendedFormatIds: ['gulf-uae-executive', 'modern-executive', 'cambridge-uk-cv', 'harvard-mcs'],
    sectionOrder: ['Header & Optional Headshot', 'Executive Profile', 'Core Competencies', 'Career History', 'Education & Certs', 'Languages & Visa Status'],
    doRules: [
      'Clearly state visa status, nationality (optional placeholder), and notice period.',
      'Highlight regional GCC, enterprise, or multinational delivery scope and KPIs.',
    ],
    avoidRules: [
      'Avoid leaving location or relocation availability unclear.',
      'Avoid overly cramped 1-page layouts that hide senior achievements.',
    ],
    atsTips: 'Major Dubai/Abu Dhabi/Riyadh groups screen via Taleo/Workday—use plain headings and crisp keyword lists.',
    sources: [
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'br',
    name: 'Brazil',
    region: 'Latin America',
    documentTerm: 'Currículo',
    recommendedLength: '1–2 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'never',
    photoLabel: PHOTO_NORM_LABELS.never,
    photoNote: 'Do not attach a photo unless specifically requested for a client-facing role.',
    personalDataRule: 'Never put CPF, RG, or tax ID numbers on your CV under LGPD data privacy law.',
    languageAndSpelling: 'Portuguese (domestic) or English (global remote/MNC).',
    dateFormat: 'MM/YYYY – MM/YYYY',
    defaultFormatId: 'modern-executive',
    recommendedFormatIds: ['modern-executive', 'harvard-mcs', 'technical-impact'],
    sectionOrder: ['Header (City/State + LinkedIn)', 'Summary / Objective', 'Experience', 'Education', 'Skills & Languages'],
    doRules: [
      'Highlight English proficiency level for international/tech employers.',
      'Focus on delivery outcomes, adaptability, and cross-team collaboration.',
    ],
    avoidRules: [
      'Never include CPF/RG numbers, full street address, or unnecessary personal details.',
    ],
    atsTips: 'Gupy and Greenhouse portals parse clean, single-column text and exact skill keywords best.',
    sources: [
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
  {
    code: 'za',
    name: 'South Africa',
    region: 'Africa',
    documentTerm: 'CV',
    recommendedLength: '2–3 pages (A4)',
    paperSize: 'A4',
    photoNorm: 'optional',
    photoLabel: PHOTO_NORM_LABELS.optional,
    photoNote: 'No longer expected for corporate ATS screening; clean photo-free CVs are preferred.',
    personalDataRule: 'Omit national ID numbers on initial applications (POPIA privacy best practice); specify work rights if relocating.',
    languageAndSpelling: 'South African / British English.',
    dateFormat: 'MMM YYYY – MMM YYYY',
    defaultFormatId: 'anz-seek-cv',
    recommendedFormatIds: ['anz-seek-cv', 'cambridge-uk-cv', 'modern-executive', 'technical-impact'],
    sectionOrder: ['Contact Header', 'Professional Summary', 'Core Skills', 'Employment History', 'Education & Certs', 'Referees (upon request)'],
    doRules: [
      'Summarize scope clearly and lead with measurable achievements.',
      'State "References available upon request" cleanly at the bottom.',
    ],
    avoidRules: [
      'Avoid placing ID numbers or unnecessary personal details on public uploads.',
    ],
    atsTips: 'British English spelling and clear reverse-chronological headings keep parsing clean.',
    sources: [
      { label: 'Cambridge Careers Service', url: 'https://www.careers.cam.ac.uk/' },
      { label: 'LinkedIn Career Guidance', url: 'https://www.linkedin.com/pulse/topics/career/' },
    ],
  },
];

export const COUNTRY_REGIONS: CountryRegion[] = [
  'Global',
  'North America',
  'Europe',
  'Asia-Pacific',
  'Middle East',
  'Latin America',
  'Africa',
];

export function getCountryResumeProfile(codeOrName?: string): CountryResumeProfile {
  if (!codeOrName) return COUNTRY_RESUME_PROFILES[0];
  const lower = codeOrName.trim().toLowerCase();
  return (
    COUNTRY_RESUME_PROFILES.find(
      (c) => c.code.toLowerCase() === lower || c.name.toLowerCase() === lower
    ) ||
    COUNTRY_RESUME_PROFILES.find((c) => lower.includes(c.name.toLowerCase())) ||
    COUNTRY_RESUME_PROFILES[0]
  );
}

export function getCountryResumeFormat(formatId?: string): CountryResumeFormat {
  if (!formatId) return COUNTRY_RESUME_FORMATS[0];
  return (
    COUNTRY_RESUME_FORMATS.find((f) => f.id === formatId) ||
    COUNTRY_RESUME_FORMATS.find((f) => f.baseTemplateStyle === formatId) ||
    COUNTRY_RESUME_FORMATS[0]
  );
}

export function getFormatsForCountry(countryCode: string): {
  recommended: CountryResumeFormat[];
  others: CountryResumeFormat[];
} {
  const country = getCountryResumeProfile(countryCode);
  const recSet = new Set(country.recommendedFormatIds);
  const recommended = country.recommendedFormatIds
    .map((id) => COUNTRY_RESUME_FORMATS.find((f) => f.id === id))
    .filter((f): f is CountryResumeFormat => Boolean(f));
  const others = COUNTRY_RESUME_FORMATS.filter((f) => !recSet.has(f.id));
  return { recommended, others };
}

export function buildCountryFormatSummaryForPrompt(
  country: CountryResumeProfile,
  format: CountryResumeFormat
): string {
  return [
    `Target Country / Location: ${country.name} (${country.region})`,
    `Document Convention: ${country.documentTerm} | Paper: ${format.paperSize} | Length: ${country.recommendedLength}`,
    `Selected Institutional / Country Format: ${format.name} (${format.institution})`,
    `Language & Spelling: ${country.languageAndSpelling}`,
    `Date Format: ${country.dateFormat}`,
    `Photo Rule: ${country.photoLabel} — ${country.photoNote}`,
    `Personal Data Rule: ${country.personalDataRule}`,
    `Required Section Order: ${format.sectionOrder.join(' -> ')}`,
    `Formatting Rules: ${format.formattingRules.join(' ')}`,
    `Country Do Rules: ${country.doRules.join(' ')}`,
    `Country Avoid Rules: ${country.avoidRules.join(' ')}`,
  ].join('\n');
}
