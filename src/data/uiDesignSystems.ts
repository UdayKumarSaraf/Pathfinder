import { UiDesignStyle } from '../types';

export interface CuratedUiDesignSystem {
  id: UiDesignStyle;
  name: string;
  sourceNumbers: string;
  tagline: string;
  rationale: string;
  bestFor: string;
  previewSurface: {
    lightBg: string;
    lightCard: string;
    lightBorder: string;
    darkBg: string;
    darkCard: string;
    darkBorder: string;
  };
}

/**
 * Curated UI/UX Design Systems synthesized from the Top 22 UI/UX Designs (2024):
 * - Foundational styles (#5 Responsive, #6 Grid-Based, #10 Card-Based, #12 Dark Mode)
 *   are woven as baseline architecture across every theme below.
 * - Heavy storytelling/marketing-only styles (#4 Parallax, #8 Fullscreen, #18 Retro-Futuristic,
 *   #19 Art Deco) are intentionally avoided on dense productivity & ATS surfaces to protect
 *   4.5:1 WCAG AA readability, tabular alignment, and zero-distraction speed.
 */
export const CURATED_UI_DESIGN_SYSTEMS: CuratedUiDesignSystem[] = [
  {
    id: 'bento-flat',
    name: 'Precision Card Bento',
    sourceNumbers: '#1 Flat · #2 Material · #5 Responsive · #6 Grid · #10 Card-Based',
    tagline: 'Crisp 1px borders, clean Material depth discipline, and fastest visual scanning.',
    rationale:
      'Combines Flat clarity with structured Bento cards and subtle Material elevation for zero-latency reading across ATS tables, matrices, and daily tasks.',
    bestFor: 'Default everyday career sprints, ATS resume editing, and analytics',
    previewSurface: {
      lightBg: '#f8fafc',
      lightCard: '#ffffff',
      lightBorder: '#e2e8f0',
      darkBg: '#0B0F19',
      darkCard: '#111827',
      darkBorder: '#1e293b',
    },
  },
  {
    id: 'glass',
    name: 'Glass Morphism',
    sourceNumbers: '#17 Glass Morphism · #12 Dark Mode · #5 Responsive',
    tagline: 'Frosted translucent cards, luminous specular rims, and atmospheric multi-layer depth.',
    rationale:
      'Luminous frosted-glass layers with crisp inner top highlights keep high WCAG contrast on dense forms while giving Mind Maps, Audio, and Portfolios a refined modern edge.',
    bestFor: 'Ideal fit: Mind Map exploration, Mindset Audio, and Portfolio curation',
    previewSurface: {
      lightBg: '#eef3ff',
      lightCard: 'rgba(255,255,255,0.72)',
      lightBorder: 'rgba(255,255,255,0.9)',
      darkBg: '#070a17',
      darkCard: 'rgba(15,23,42,0.65)',
      darkBorder: 'rgba(148,163,184,0.28)',
    },
  },
  {
    id: 'neomorphism',
    name: 'Neomorphism (Soft UI)',
    sourceNumbers: '#13 Neomorphism (Soft UI) · #10 Card-Based',
    tagline: 'Extruded matte hardware cards paired with soft-inset recessed inputs and progress tracks.',
    rationale:
      'Matches authentic Soft UI depth: gentle dual-direction highlights on panels and recessed inner wells on inputs reduce harsh contrast fatigue during deep-work sessions.',
    bestFor: 'Ideal fit: Calm Mindset Audio decks, focus blocks, and extended study',
    previewSurface: {
      lightBg: '#e7eaef',
      lightCard: '#ebf0f5',
      lightBorder: '#ffffff',
      darkBg: '#151a25',
      darkCard: '#1b2130',
      darkBorder: '#283044',
    },
  },
  {
    id: 'skeuomorphic',
    name: 'Modern Skeuomorphic',
    sourceNumbers: '#3 Skeuomorphic Design · #10 Card-Based',
    tagline: 'Tactile top-lit gradients, physical bevelled buttons, and clean gauge/card surfaces.',
    rationale:
      'Applies modern clean Skeuomorphism—crisp surface gradients, subtle top specular rims, and recessed slots without heavy 2010 textures—for tangible controls and progress dials.',
    bestFor: 'Ideal fit: Interactive controls, readiness meters, and audio/practice decks',
    previewSurface: {
      lightBg: '#e2eaf4',
      lightCard: '#f7faff',
      lightBorder: '#cfdbe8',
      darkBg: '#101622',
      darkCard: '#1a2333',
      darkBorder: '#2d3a52',
    },
  },
  {
    id: 'minimal-vintage',
    name: 'Minimal Retro & Vintage Paper',
    sourceNumbers: '#11 Retro/Vintage · #20 Minimal Vintage · #9 Typography-Centric',
    tagline: 'Classic Lora serif display headers, ink-framed buttons, and soothing archival paper.',
    rationale:
      'Adapts Retro/Vintage editorial charm cleanly for productivity—pairing crisp serif headlines and ink-bordered controls with warm ivory/espresso paper instead of bright marketing tints.',
    bestFor: 'Editorial fit: Cover letters, journaling brain dumps, and Lexicon reading',
    previewSurface: {
      lightBg: '#f6f1e6',
      lightCard: '#fdfaf2',
      lightBorder: '#cfc3ad',
      darkBg: '#161310',
      darkCard: '#201c17',
      darkBorder: '#3b3228',
    },
  },
  {
    id: 'brutalism',
    name: 'Neo-Brutalism',
    sourceNumbers: '#14 Brutalism · #9 Typography-Centric',
    tagline: 'Sharp ink outlines, hard offset shadows, and bold unvarnished clarity.',
    rationale:
      'Strips away soft decorative gradients in favor of crisp ink edges, 3px hard shadows, and high-authority typography built for decisive execution.',
    bestFor: 'High-accountability sprint planning, priority triage, and critical audits',
    previewSurface: {
      lightBg: '#fafaf7',
      lightCard: '#ffffff',
      lightBorder: '#0f172a',
      darkBg: '#09090b',
      darkCard: '#141418',
      darkBorder: '#e2e8f0',
    },
  },
  {
    id: 'asymmetrical',
    name: 'Asymmetrical Editorial',
    sourceNumbers: '#15 Asymmetrical Layouts · #9 Typography-Centric · #22 Color Blocking',
    tagline: 'Directional diagonal corner tension paired with crisp editorial color-blocked rules.',
    rationale:
      'Breaks uniform box monotony using distinctive diagonal border geometry and sharp top-rule emphasis while keeping dense grids 100% aligned.',
    bestFor: 'Portfolio storytelling, LinkedIn content drafting, and creative projects',
    previewSurface: {
      lightBg: '#f6f7fb',
      lightCard: '#ffffff',
      lightBorder: '#cbd5e1',
      darkBg: '#0c101b',
      darkCard: '#131a29',
      darkBorder: '#2d3748',
    },
  },
  {
    id: 'monochrome',
    name: 'Monochromatic Ink',
    sourceNumbers: '#21 Monochromatic Design · #9 Typography-Centric',
    tagline: 'Pure tonal obsidian and slate hierarchy with zero visual color distraction.',
    rationale:
      'Channels every ounce of attention onto words, numbers, and ATS keyword accuracy—ideal for proofreading resumes and cover letters.',
    bestFor: 'Resume proofreading, SPAG audits, and distraction-free writing',
    previewSurface: {
      lightBg: '#f4f4f5',
      lightCard: '#ffffff',
      lightBorder: '#d4d4d8',
      darkBg: '#09090b',
      darkCard: '#121215',
      darkBorder: '#27272a',
    },
  },
];

export const UI_DESIGN_STYLE_META: Record<UiDesignStyle, CuratedUiDesignSystem> =
  CURATED_UI_DESIGN_SYSTEMS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<UiDesignStyle, CuratedUiDesignSystem>
  );
