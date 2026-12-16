import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  Plus,
  Check,
  Edit3,
  Trash2,
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  Sparkles,
  Search,
  RotateCcw,
  Download,
  Pin,
  ShieldAlert,
  Lightbulb,
  Target,
  Wrench,
  BookOpen,
  SlidersHorizontal,
  X,
  Copy,
} from 'lucide-react';
import {
  BlindSpot,
  BrainDumpEntry,
  BrainDumpMode,
  COACH_TONE_META,
  CoachTone,
  DOMAIN_META,
  DomainPreset,
  FRAMEWORK_META,
  TaskItem,
  WorkspaceProfile,
} from '../types';
import {
  DeadlineSuggestionResponse,
  reframeBrainDumpWithAI,
  ReframeBrainDumpResponse,
  suggestDeadlineWithAI,
} from '../services/aiClient';
import { downloadTextFile, uid } from '../utils/workspaceHelpers';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { ResumeInterlinkStrip } from './ResumeInterlinkStrip';
import { LexiconCoachBar } from './LexiconCoachBar';

interface BrainDumpViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onNavigateMatrix: () => void;
}

interface StagedTask {
  key: string;
  selected: boolean;
  title: string;
  description: string;
  impact: number;
  speed: number;
  urgent: boolean;
  important: boolean;
  ruleTier: 'big' | 'medium' | 'small';
  effort: string;
  category: string;
  committed: boolean;
}

const THOUGHT_MODES: {
  id: BrainDumpMode;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  placeholder: string;
  hint: string;
}[] = [
  {
    id: 'unblock',
    label: 'Unblock a Bottleneck',
    shortLabel: 'Unblock',
    icon: <ShieldAlert className="w-3.5 h-3.5" />,
    placeholder:
      'Dump whatever is making you feel stuck, overwhelmed, or uncertain right now. Mention deadlines, fears, or conflicting priorities...',
    hint: 'Cuts through noise, exposes hidden assumptions, and isolates your highest-leverage next move.',
  },
  {
    id: 'career-pivot',
    label: 'Career & Interview Strategy',
    shortLabel: 'Career',
    icon: <Target className="w-3.5 h-3.5" />,
    placeholder:
      'Share recruiter feedback, role transition doubts, resume framing questions, or interview prep worries...',
    hint: 'Reframes career gaps or role transitions into confident, market-ready positioning and actions.',
  },
  {
    id: 'project-breakdown',
    label: 'Project Idea Breakdown',
    shortLabel: 'Project',
    icon: <Wrench className="w-3.5 h-3.5" />,
    placeholder:
      'Describe a messy product, feature, or portfolio project idea—even if half-baked. Include stack or time limits...',
    hint: 'Decomposes broad ideas into an MVP scope, architectural risks, and shippable milestones.',
  },
  {
    id: 'skill-sprint',
    label: 'Skill & Study Sprint',
    shortLabel: 'Skill Sprint',
    icon: <BookOpen className="w-3.5 h-3.5" />,
    placeholder:
      'List technologies or concepts you feel behind on and how many hours per week you can realistically study...',
    hint: 'Separates Must-Know fundamentals from distractions so you build mastery without burnout.',
  },
];

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function BrainDumpView({
  profile,
  onUpdateProfile,
  onNavigateMatrix,
}: BrainDumpViewProps) {
  const [thoughtMode, setThoughtMode] = useState<BrainDumpMode>('unblock');
  const [rawInput, setRawInput] = useState('');
  const [isReframing, setIsReframing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Active inspection state (either freshly generated or loaded from Reframe Log)
  const [activeRawSnapshot, setActiveRawSnapshot] = useState<string>('');
  const [activeResult, setActiveResult] = useState<ReframeBrainDumpResponse | null>(null);
  const [activeModeLabel, setActiveModeLabel] = useState<BrainDumpMode>('unblock');
  const [stagedTasks, setStagedTasks] = useState<StagedTask[]>([]);
  const [savedBlindSpotIndices, setSavedBlindSpotIndices] = useState<Set<number>>(new Set());
  const [dismissedBlindSpotIndices, setDismissedBlindSpotIndices] = useState<Set<number>>(new Set());
  const [convertedBlindSpotIndices, setConvertedBlindSpotIndices] = useState<Set<number>>(new Set());
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [appliedStatementToast, setAppliedStatementToast] = useState(false);

  // Voice capture
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // Objective statement & constraints editing
  const [editingProblem, setEditingProblem] = useState(false);
  const [problemDraft, setProblemDraft] = useState(profile.refinedProblemStatement);
  const [constraintsDraft, setConstraintsDraft] = useState(
    profile.constraints || profile.background || ''
  );
  const problemTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Dynamic header controls (Deadline popover + section jump routing)
  const [deadlinePopoverOpen, setDeadlinePopoverOpen] = useState(false);
  const [customDeadlineDraft, setCustomDeadlineDraft] = useState(profile.targetDeadline || '');
  const [suggestingDeadline, setSuggestingDeadline] = useState(false);
  const [deadlineSuggestion, setDeadlineSuggestion] =
    useState<DeadlineSuggestionResponse | null>(null);
  const [deadlineSuggestError, setDeadlineSuggestError] = useState<string | null>(null);
  const [highlightedSection, setHighlightedSection] = useState<'risks' | 'logs' | null>(null);
  const deadlineMenuRef = useRef<HTMLDivElement | null>(null);
  const blindSpotsSectionRef = useRef<HTMLElement | null>(null);
  const reframeLogSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setEditingProblem(false);
    setProblemDraft(profile.refinedProblemStatement || '');
    setConstraintsDraft(profile.constraints || profile.background || '');
    setCustomDeadlineDraft(profile.targetDeadline || '');
    setDeadlinePopoverOpen(false);
    setDeadlineSuggestion(null);
    setDeadlineSuggestError(null);
  }, [profile.id]);

  // Close deadline popover on outside click
  useEffect(() => {
    if (!deadlinePopoverOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (deadlineMenuRef.current && !deadlineMenuRef.current.contains(e.target as Node)) {
        setDeadlinePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [deadlinePopoverOpen]);

  // Support deep-link hashes (#open-risks, #reframe-log) on initial load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash;
    if (hash === '#open-risks' && blindSpotsSectionRef.current) {
      setBlindSpotFilter('open');
      blindSpotsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (hash === '#reframe-log' && reframeLogSectionRef.current) {
      reframeLogSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Blind spot ledger filters & creation
  const [blindSpotFilter, setBlindSpotFilter] = useState<'all' | 'open' | 'addressed'>('all');
  const [showAddBlindSpot, setShowAddBlindSpot] = useState(false);
  const [newBsTitle, setNewBsTitle] = useState('');
  const [newBsDetail, setNewBsDetail] = useState('');
  const [newBsMitigation, setNewBsMitigation] = useState('');
  const [convertedLedgerBsId, setConvertedLedgerBsId] = useState<string | null>(null);

  // Reframe Log search, expansion & delete
  const [logSearch, setLogSearch] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);

  // Stop voice recognition cleanly on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const currentModeConfig =
    THOUGHT_MODES.find((m) => m.id === thoughtMode) ?? THOUGHT_MODES[0];

  const starterPrompts = useMemo(() => {
    const role = profile.targetRole || 'my target role';
    const topSkills = profile.skills.slice(0, 3).join(', ') || 'my core skills';
    const cleanDeadline = profile.targetDeadline?.trim();
    switch (thoughtMode) {
      case 'career-pivot':
        return [
          `I am worried recruiters will overlook my transition into ${role} despite my experience in ${topSkills}. How do I sharpen my positioning this week?`,
          cleanDeadline
            ? `I have multiple applications out for ${role} with deadline ${cleanDeadline}, but I am unsure where to focus my daily energy for fastest callbacks.`
            : `I have multiple applications out for ${role}, and I am unsure where to focus my daily energy for fastest callbacks.`,
        ];
      case 'project-breakdown':
        return [
          `I want to build a standout portfolio project using ${topSkills} that directly proves readiness for ${role}, but I keep over-scoping features and never shipping.`,
          `Help me slice a production-ready MVP I can finish in 5 days with clean architecture, tests, and a recruiter-friendly README.`,
        ];
      case 'skill-sprint':
        return [
          cleanDeadline
            ? `There are too many tools to learn for ${role}. Help me separate the 20% Must-Know skills from distractions within ${cleanDeadline}.`
            : `There are too many tools to learn for ${role}. Help me separate the 20% Must-Know skills from distractions.`,
          `I keep watching tutorials without retaining concepts. Turn my study plan around ${topSkills} into daily hands-on practice blocks.`,
        ];
      case 'unblock':
      default:
        return [
          cleanDeadline
            ? `I feel pulled in too many directions trying to balance daily execution, skill gaps in ${topSkills}, and hitting my ${cleanDeadline} target for ${role}.`
            : `I feel pulled in too many directions trying to balance daily execution, skill gaps in ${topSkills}, and moving toward ${role}.`,
          `My energy drops halfway through the week because everything feels equally urgent. Help me cut busywork and lock in my top 3 levers.`,
        ];
    }
  }, [thoughtMode, profile.targetRole, profile.skills, profile.targetDeadline]);

  const wordCount = useMemo(() => {
    const trimmed = rawInput.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [rawInput]);

  const toggleVoiceCapture = () => {
    setVoiceError(null);
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError('Voice dictation is not supported in this browser.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        let added = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            added += event.results[i][0].transcript + ' ';
          }
        }
        if (added.trim()) {
          setRawInput((prev) => `${prev.trim()} ${added.trim()}`.trim());
        }
      };
      rec.onerror = (ev) => {
        setVoiceError(`Voice capture stopped (${ev.error}).`);
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setVoiceError('Unable to access microphone. Check browser permissions.');
      setIsListening(false);
    }
  };

  const hydrateResultIntoStaging = (
    rawText: string,
    result: ReframeBrainDumpResponse,
    mode: BrainDumpMode
  ) => {
    setActiveRawSnapshot(rawText);
    setActiveResult(result);
    setActiveModeLabel(mode);
    setSavedBlindSpotIndices(new Set());
    setDismissedBlindSpotIndices(new Set());
    setConvertedBlindSpotIndices(new Set());
    setStagedTasks(
      (result.suggestedTasks || []).map((t, idx) => ({
        key: `${idx}_${Date.now()}`,
        selected: true,
        title: t.title,
        description: t.description,
        impact: Math.max(1, Math.min(10, Math.round(t.impact || 7))),
        speed: Math.max(1, Math.min(10, Math.round(t.speed || 7))),
        urgent: Boolean(t.urgent),
        important: Boolean(t.important),
        ruleTier:
          t.ruleTier === 'big' || t.ruleTier === 'medium' || t.ruleTier === 'small'
            ? t.ruleTier
            : 'medium',
        effort: t.effort || '1h',
        category: t.category || 'Brain Dump',
        committed: false,
      }))
    );
  };

  const runReframe = async () => {
    if (!rawInput.trim() || isReframing) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }

    setError(null);
    setIsReframing(true);
    setAnalysisStep(1);
    const stepTimer1 = window.setTimeout(() => setAnalysisStep(2), 1100);
    const stepTimer2 = window.setTimeout(() => setAnalysisStep(3), 2300);

    const submittedText = rawInput.trim();
    const submittedMode = thoughtMode;

    try {
      const result = await reframeBrainDumpWithAI(submittedText, profile, submittedMode);
      hydrateResultIntoStaging(submittedText, result, submittedMode);

      const historyEntry: BrainDumpEntry = {
        id: uid('bd'),
        createdAt: new Date().toISOString(),
        mode: submittedMode,
        rawText: submittedText,
        reframedSummary: result.reframedSummary,
        coachingNote: result.coachingNote,
        blindSpots: (result.blindSpots || []).map((b) => ({
          id: uid('bs'),
          title: b.title,
          detail: b.detail,
          mitigation: b.mitigation,
        })),
        suggestedTasks: result.suggestedTasks || [],
      };

      onUpdateProfile((prev) => ({
        ...prev,
        brainDumpHistory: [historyEntry, ...prev.brainDumpHistory],
        updatedAt: new Date().toISOString(),
      }));
      setRawInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reframe thoughts right now.');
    } finally {
      window.clearTimeout(stepTimer1);
      window.clearTimeout(stepTimer2);
      setIsReframing(false);
      setAnalysisStep(0);
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    runReframe();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      runReframe();
    }
  };

  const handleToggleStagedTask = (key: string) => {
    setStagedTasks((prev) =>
      prev.map((t) => (t.key === key && !t.committed ? { ...t, selected: !t.selected } : t))
    );
  };

  const handleAdjustStagedScore = (key: string, field: 'impact' | 'speed', delta: number) => {
    setStagedTasks((prev) =>
      prev.map((t) =>
        t.key === key && !t.committed
          ? { ...t, [field]: Math.max(1, Math.min(10, t[field] + delta)) }
          : t
      )
    );
  };

  const commitSelectedTasks = (pinToToday: boolean) => {
    const toCommit = stagedTasks.filter((t) => t.selected && !t.committed);
    if (toCommit.length === 0) return;

    const created: TaskItem[] = toCommit.map((t) => ({
      id: uid('task'),
      title: t.title,
      description: t.description,
      impact: t.impact,
      speed: t.speed,
      urgent: t.urgent,
      important: t.important,
      ruleTier: t.ruleTier,
      effort: t.effort,
      category: t.category,
      phaseIndex: 0,
      completed: false,
      pinnedToday: pinToToday,
      createdAt: new Date().toISOString(),
    }));

    onUpdateProfile((prev) => ({
      ...prev,
      tasks: [...created, ...prev.tasks],
      updatedAt: new Date().toISOString(),
    }));

    const committedKeys = new Set(toCommit.map((t) => t.key));
    setStagedTasks((prev) =>
      prev.map((t) => (committedKeys.has(t.key) ? { ...t, committed: true } : t))
    );
  };

  const handleSaveBlindSpot = (
    bs: { title: string; detail: string; mitigation: string },
    idx: number
  ) => {
    if (savedBlindSpotIndices.has(idx)) return;
    const item: BlindSpot = {
      id: uid('bs'),
      title: bs.title,
      detail: bs.detail,
      mitigation: bs.mitigation,
      addressed: false,
    };
    onUpdateProfile((prev) => ({
      ...prev,
      blindSpots: [item, ...prev.blindSpots],
      updatedAt: new Date().toISOString(),
    }));
    setSavedBlindSpotIndices((prev) => new Set(prev).add(idx));
  };

  const handleConvertBlindSpotToTask = (
    bs: { title: string; detail: string; mitigation: string },
    idx?: number,
    ledgerId?: string
  ) => {
    const newTask: TaskItem = {
      id: uid('task'),
      title: `Mitigate: ${bs.title}`,
      description: bs.mitigation || bs.detail || 'Counter-move from Brain Dump blind spot.',
      impact: 9,
      speed: 8,
      urgent: true,
      important: true,
      ruleTier: 'medium',
      effort: '45m',
      category: 'Risk Mitigation',
      phaseIndex: 0,
      completed: false,
      pinnedToday: false,
      createdAt: new Date().toISOString(),
    };
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      updatedAt: new Date().toISOString(),
    }));
    if (typeof idx === 'number') {
      setConvertedBlindSpotIndices((prev) => new Set(prev).add(idx));
    }
    if (ledgerId) {
      setConvertedLedgerBsId(ledgerId);
      window.setTimeout(() => setConvertedLedgerBsId(null), 2000);
    }
  };

  const handleApplyReframeAsStatement = () => {
    if (!activeResult?.reframedSummary) return;
    onUpdateProfile((prev) => ({
      ...prev,
      refinedProblemStatement: activeResult.reframedSummary,
      updatedAt: new Date().toISOString(),
    }));
    setAppliedStatementToast(true);
    window.setTimeout(() => setAppliedStatementToast(false), 2400);
  };

  const handleCopySummary = async () => {
    if (!activeResult) return;
    try {
      await navigator.clipboard.writeText(
        `Reframed Clarity:\n${activeResult.reframedSummary}\n\nCoach Perspective:\n${activeResult.coachingNote}`
      );
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleToggleBlindSpot = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      blindSpots: prev.blindSpots.map((b) =>
        b.id === id ? { ...b, addressed: !b.addressed } : b
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleDeleteBlindSpot = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      blindSpots: prev.blindSpots.filter((b) => b.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleManualBlindSpot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBsTitle.trim()) return;
    const item: BlindSpot = {
      id: uid('bs'),
      title: newBsTitle.trim(),
      detail: newBsDetail.trim(),
      mitigation: newBsMitigation.trim(),
      addressed: false,
    };
    onUpdateProfile((prev) => ({
      ...prev,
      blindSpots: [item, ...prev.blindSpots],
      updatedAt: new Date().toISOString(),
    }));
    setNewBsTitle('');
    setNewBsDetail('');
    setNewBsMitigation('');
    setShowAddBlindSpot(false);
  };

  const openProblemEditor = (startBlank = false) => {
    setProblemDraft(startBlank ? '' : profile.refinedProblemStatement || '');
    setConstraintsDraft(profile.constraints || profile.background || '');
    setEditingProblem(true);
    window.setTimeout(() => {
      problemTextareaRef.current?.focus();
    }, 0);
  };

  const saveProblemStatement = () => {
    const trimmedStatement = problemDraft.trim();
    const trimmedConstraints = constraintsDraft.trim();
    onUpdateProfile((prev) => ({
      ...prev,
      refinedProblemStatement: trimmedStatement,
      constraints: trimmedConstraints,
      background: trimmedConstraints ? prev.background : '',
      updatedAt: new Date().toISOString(),
    }));
    setEditingProblem(false);
  };

  const handleClearProblemStatement = (openEditorAfter = false) => {
    setProblemDraft('');
    onUpdateProfile((prev) => ({
      ...prev,
      refinedProblemStatement: '',
      updatedAt: new Date().toISOString(),
    }));
    if (openEditorAfter) {
      setConstraintsDraft(profile.constraints || profile.background || '');
      setEditingProblem(true);
      window.setTimeout(() => {
        problemTextareaRef.current?.focus();
      }, 0);
    } else {
      setEditingProblem(false);
    }
  };

  const handleClearAllHeaderContext = () => {
    setProblemDraft('');
    setConstraintsDraft('');
    onUpdateProfile((prev) => ({
      ...prev,
      refinedProblemStatement: '',
      constraints: '',
      background: '',
      updatedAt: new Date().toISOString(),
    }));
    setEditingProblem(true);
    window.setTimeout(() => {
      problemTextareaRef.current?.focus();
    }, 0);
  };

  const handleChangeDomain = (nextDomain: DomainPreset) => {
    onUpdateProfile((prev) => ({
      ...prev,
      domain: nextDomain,
      updatedAt: new Date().toISOString(),
    }));
    const modeByDomain: Record<DomainPreset, BrainDumpMode> = {
      career: 'career-pivot',
      product: 'project-breakdown',
      skill: 'skill-sprint',
      custom: 'unblock',
    };
    setThoughtMode(modeByDomain[nextDomain]);
  };

  const handleChangeCoachTone = (nextTone: CoachTone) => {
    onUpdateProfile((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        coachTone: nextTone,
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleUpdateDeadline = (nextDeadline: string) => {
    const clean = nextDeadline.trim();
    onUpdateProfile((prev) => ({
      ...prev,
      targetDeadline: clean,
      updatedAt: new Date().toISOString(),
    }));
    setCustomDeadlineDraft(clean);
    setDeadlinePopoverOpen(false);
  };

  const handleSuggestDeadline = async () => {
    setSuggestingDeadline(true);
    setDeadlineSuggestError(null);
    try {
      const result = await suggestDeadlineWithAI({
        domain: profile.domain,
        currentRole: profile.currentRole,
        targetRole: profile.targetRole,
        yearsExperience: profile.yearsExperience,
        skills: profile.skills,
        rawProblem: profile.refinedProblemStatement || profile.rawProblem,
        constraints: profile.constraints || profile.background,
        experienceLevel: profile.preferences.experienceLevel,
      });
      setDeadlineSuggestion(result);
    } catch (err: unknown) {
      setDeadlineSuggestError(
        err instanceof Error ? err.message : 'Unable to suggest a deadline right now.'
      );
    } finally {
      setSuggestingDeadline(false);
    }
  };

  const jumpToSection = (section: 'risks' | 'logs') => {
    if (section === 'risks') {
      setBlindSpotFilter('open');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `${window.location.pathname}#open-risks`);
      }
      blindSpotsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `${window.location.pathname}#reframe-log`);
      }
      reframeLogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setHighlightedSection(section);
    window.setTimeout(() => {
      setHighlightedSection((curr) => (curr === section ? null : curr));
    }, 1600);
  };

  const handleDeleteReframeEntry = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      brainDumpHistory: prev.brainDumpHistory.filter((entry) => entry.id !== id),
      updatedAt: new Date().toISOString(),
    }));
    if (expandedHistoryId === id) {
      setExpandedHistoryId(null);
    }
  };

  const handleClearAllReframeLogs = () => {
    onUpdateProfile((prev) => ({
      ...prev,
      brainDumpHistory: [],
      updatedAt: new Date().toISOString(),
    }));
    setExpandedHistoryId(null);
    setConfirmClearLogs(false);
  };

  const handleLoadEntryIntoStudio = (entry: BrainDumpEntry) => {
    hydrateResultIntoStaging(
      entry.rawText,
      {
        reframedSummary: entry.reframedSummary,
        coachingNote: entry.coachingNote,
        blindSpots: entry.blindSpots.map((b) => ({
          title: b.title,
          detail: b.detail,
          mitigation: b.mitigation,
        })),
        suggestedTasks: entry.suggestedTasks || [],
      },
      entry.mode || 'unblock'
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExportLogsMarkdown = () => {
    const lines: string[] = [
      `# ${profile.name} — Brain Dump & Reframe Log`,
      '',
      ...profile.brainDumpHistory.flatMap((entry, idx) => [
        `## Session ${profile.brainDumpHistory.length - idx} (${new Date(entry.createdAt).toLocaleString()})`,
        `**Original Thought:** ${entry.rawText}`,
        '',
        `**Reframed Clarity:** ${entry.reframedSummary}`,
        '',
        `**Coach Perspective:** ${entry.coachingNote}`,
        '',
        ...(entry.blindSpots.length > 0
          ? [
              '**Blind Spots Detected:**',
              ...entry.blindSpots.map((b) => `- **${b.title}**: ${b.detail} _Mitigation: ${b.mitigation}_`),
              '',
            ]
          : []),
        '---',
        '',
      ]),
    ];
    downloadTextFile('reframe-log.md', lines.join('\n'), 'text/markdown;charset=utf-8');
  };

  const openBlindSpotsCount = profile.blindSpots.filter((b) => !b.addressed).length;
  const filteredBlindSpots = useMemo(() => {
    return profile.blindSpots.filter((b) => {
      if (blindSpotFilter === 'open') return !b.addressed;
      if (blindSpotFilter === 'addressed') return b.addressed;
      return true;
    });
  }, [profile.blindSpots, blindSpotFilter]);

  const filteredHistory = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return profile.brainDumpHistory;
    return profile.brainDumpHistory.filter(
      (entry) =>
        entry.rawText.toLowerCase().includes(q) ||
        entry.reframedSummary.toLowerCase().includes(q) ||
        entry.coachingNote.toLowerCase().includes(q)
    );
  }, [profile.brainDumpHistory, logSearch]);

  const selectedUncommittedCount = stagedTasks.filter((t) => t.selected && !t.committed).length;
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  return (
    <div className="space-y-8">
      {/* Resume-Linked Career Reframing Prompts (User Controlled) */}
      <ResumeInterlinkStrip
        profile={profile}
        bundle={interlinkBundle}
        onUpdateProfile={onUpdateProfile}
        featureLabel="Brain Dump"
        subtitle="Load a resume-personalized thought starter or type anything custom below."
        items={interlinkBundle.suggestedBrainDumpPrompts.map((item) => ({
          id: item.id,
          title: item.label,
          detail: item.prompt,
          actionLabel: 'Use Starter Prompt',
          dismissible: false,
          onApply: () => {
            setThoughtMode(item.mode);
            setRawInput(item.prompt);
          },
        }))}
      />

      {/* ==================== 1. NORTH STAR COMMAND HEADER ==================== */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold accent-text whitespace-nowrap">North Star Objective</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>

            {/* Dynamic Domain Selector */}
            <label className="inline-flex items-center gap-1">
              <span className="sr-only">Workspace Domain</span>
              <select
                aria-label="Workspace Domain"
                value={profile.domain}
                onChange={(e) => handleChangeDomain(e.target.value as DomainPreset)}
                className="px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 cursor-pointer accent-ring"
              >
                {(Object.keys(DOMAIN_META) as DomainPreset[]).map((d) => (
                  <option key={d} value={d}>
                    {DOMAIN_META[d].label}
                  </option>
                ))}
              </select>
            </label>

            {/* Dynamic Deadline Picker + Custom Input */}
            <div ref={deadlineMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setCustomDeadlineDraft(profile.targetDeadline || '');
                  setDeadlinePopoverOpen((open) => !open);
                }}
                aria-expanded={deadlinePopoverOpen}
                className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-mono-num font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
              >
                <span className="text-slate-400 font-sans font-normal">Deadline:</span>
                <span>{profile.targetDeadline || 'Set deadline'}</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {deadlinePopoverOpen && (
                <div className="absolute left-0 mt-1.5 w-72 max-w-[calc(100vw-2rem)] p-3 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 shadow-lg z-30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Target Deadline
                    </div>
                    <button
                      type="button"
                      onClick={handleSuggestDeadline}
                      disabled={suggestingDeadline}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text hover:underline disabled:opacity-50"
                    >
                      {suggestingDeadline ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      <span>{suggestingDeadline ? 'Estimating...' : 'AI Suggest'}</span>
                    </button>
                  </div>

                  {deadlineSuggestError && (
                    <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-[11px] text-red-700 dark:text-red-300">
                      {deadlineSuggestError}
                    </div>
                  )}

                  {deadlineSuggestion && (
                    <div className="p-2.5 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/60 space-y-2">
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        {deadlineSuggestion.rationale}
                      </p>
                      <div className="space-y-1">
                        {deadlineSuggestion.options.map((opt) => (
                          <button
                            key={`${opt.pace}-${opt.timeframe}`}
                            type="button"
                            onClick={() => handleUpdateDeadline(opt.timeframe)}
                            className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 text-left transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {opt.pace}: <span className="font-mono-num">{opt.timeframe}</span>
                              </span>
                              <span className="font-mono-num text-[10px] text-slate-400">
                                {opt.weeklyHours}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                              {opt.summary}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {['7 days', '1–4 weeks', '30 days', '60 days', '90 days', '6 months', 'Ongoing'].map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleUpdateDeadline(preset)}
                          className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                            profile.targetDeadline === preset
                              ? 'accent-soft-bg accent-text accent-border'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleUpdateDeadline(customDeadlineDraft);
                    }}
                    className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800"
                  >
                    <input
                      type="text"
                      value={customDeadlineDraft}
                      onChange={(e) => setCustomDeadlineDraft(e.target.value)}
                      placeholder="Custom (e.g. 2 weeks, July 1)"
                      className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 text-xs font-semibold text-white accent-bg rounded-md shrink-0"
                    >
                      {customDeadlineDraft.trim() ? 'Set' : 'Clear'}
                    </button>
                  </form>
                  {profile.targetDeadline?.trim() && (
                    <button
                      type="button"
                      onClick={() => handleUpdateDeadline('')}
                      className="w-full py-1 text-[11px] font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 text-center rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      Remove target deadline
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Dynamic AI Coach Lens Selector */}
            <label className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600">
              <span className="text-slate-400">Lens:</span>
              <select
                aria-label="AI Coach Lens"
                value={profile.preferences.coachTone}
                onChange={(e) => handleChangeCoachTone(e.target.value as CoachTone)}
                className="text-xs font-medium bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                {(Object.keys(COACH_TONE_META) as CoachTone[]).map((tone) => (
                  <option
                    key={tone}
                    value={tone}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {COACH_TONE_META[tone].shortLabel}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => jumpToSection('risks')}
              title="Jump to Open Blind Spots & Risk Mitigations"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
            >
              <span>{openBlindSpotsCount} open risks</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => jumpToSection('logs')}
              title="Jump to Reframe Log History"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              <span>{profile.brainDumpHistory.length} reframes</span>
            </button>
            {!editingProblem && (
              <div className="flex items-center gap-2 font-sans pl-1 border-l border-slate-200 dark:border-slate-800">
                {profile.refinedProblemStatement?.trim() ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openProblemEditor(false)}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClearProblemStatement(true)}
                      title="Clear statement and write your own"
                      className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => openProblemEditor(true)}
                    className="inline-flex items-center gap-1 font-semibold accent-text hover:underline whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Statement
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {editingProblem ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Your North Star Statement
                </label>
                {problemDraft.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setProblemDraft('');
                      problemTextareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    <X className="w-3 h-3" />
                    Clear Text
                  </button>
                )}
              </div>
              <textarea
                ref={problemTextareaRef}
                rows={3}
                value={problemDraft}
                onChange={(e) => setProblemDraft(e.target.value)}
                placeholder="Write your own goal, career transition objective, or project problem statement..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Active Constraints & Context <span className="font-normal text-slate-400">(optional)</span>
                </label>
                {constraintsDraft.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConstraintsDraft('')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <X className="w-3 h-3" />
                    Clear Constraints
                  </button>
                )}
              </div>
              <input
                type="text"
                value={constraintsDraft}
                onChange={(e) => setConstraintsDraft(e.target.value)}
                placeholder="e.g., 2 hours/day available, 30-day notice period, budget $0, targeting remote roles..."
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={saveProblemStatement}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                >
                  Save Statement
                </button>
                <button
                  type="button"
                  onClick={() => handleClearProblemStatement(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Statement
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProblem(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
              {(problemDraft.trim() || constraintsDraft.trim()) && (
                <button
                  type="button"
                  onClick={handleClearAllHeaderContext}
                  className="text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  Reset Statement & Constraints
                </button>
              )}
            </div>
          </div>
        ) : profile.refinedProblemStatement?.trim() ? (
          <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug text-balance">
            {profile.refinedProblemStatement}
          </h1>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No North Star objective set yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add your own personalized goal or problem statement, or synthesize a brain dump below and promote it here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openProblemEditor(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Your Statement
            </button>
          </div>
        )}

        {!editingProblem && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800/80">
            {profile.constraints || profile.background ? (
              <p className="min-w-0 flex-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Active Constraints:{' '}
                </span>
                {profile.constraints || profile.background}
              </p>
            ) : (
              <p className="text-slate-400 dark:text-slate-500 italic">
                No active constraints set. Add your timeline, availability, or personal context anytime.
              </p>
            )}
            <button
              type="button"
              onClick={() => openProblemEditor(false)}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
            >
              {profile.constraints || profile.background ? 'Edit / Clear Constraints' : '+ Add Constraints'}
            </button>
          </div>
        )}
      </section>

      {/* ==================== 2. SPLIT INTERACTIVE REFRAMER STUDIO ==================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 cols): Capture Canvas */}
        <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Thought Capture Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pick a framing mode, speak or type freely, then synthesize.
              </p>
            </div>

            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceCapture}
                title={isListening ? 'Stop voice dictation' : 'Dictate brain dump by voice'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  isListening
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Stop Mic
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 accent-text" />
                    Dictate
                  </>
                )}
              </button>
            )}
          </div>

          {/* Framing Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            {THOUGHT_MODES.map((m) => {
              const active = thoughtMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setThoughtMode(m.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span className={active ? 'accent-text' : 'text-slate-400'}>{m.icon}</span>
                  <span className="truncate">{m.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {currentModeConfig.hint}
          </p>

          <form onSubmit={handleSubmitForm} className="space-y-3">
            <div className="relative">
              <textarea
                rows={7}
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder={currentModeConfig.placeholder}
                className="w-full px-3.5 py-3 text-sm leading-relaxed rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring resize-y"
              />
              {rawInput && (
                <button
                  type="button"
                  onClick={() => setRawInput('')}
                  aria-label="Clear editor"
                  className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <LexiconCoachBar
              text={rawInput}
              targetRole={profile.targetRole}
              contextLabel="Role Keywords & Framing Verbs"
              compact
              onInsertToken={(tok) =>
                setRawInput((prev) => (prev.trim() ? `${prev.trim()} ${tok}` : tok))
              }
            />

            {/* Quick Tailored Prompts */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Quick starters for {currentModeConfig.shortLabel}:
              </span>
              <div className="space-y-1.5">
                {starterPrompts.map((promptText, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setRawInput(promptText)}
                    className="w-full text-left px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 text-[11px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors line-clamp-2"
                  >
                    “{promptText}”
                  </button>
                ))}
              </div>
            </div>

            {voiceError && (
              <p className="text-xs text-amber-700 dark:text-amber-300">{voiceError}</p>
            )}

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Live Pipeline Stepper while analyzing */}
            {isReframing && (
              <div className="p-3 rounded-xl accent-soft-bg border accent-border space-y-2 text-xs">
                {[
                  { n: 1, text: 'Analyzing constraints & separating signal from noise' },
                  { n: 2, text: 'Detecting hidden blind spots & counter-moves' },
                  {
                    n: 3,
                    text: `Scoring tasks for ${FRAMEWORK_META[profile.preferences.prioritizationFramework].shortLabel}`,
                  },
                ].map((st) => {
                  const done = analysisStep > st.n;
                  const current = analysisStep === st.n;
                  return (
                    <div
                      key={st.n}
                      className={`flex items-center gap-2 ${
                        current
                          ? 'font-semibold accent-text'
                          : done
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {done ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : current ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 text-center font-mono-num">{st.n}</span>
                      )}
                      <span>{st.text}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] font-mono-num text-slate-400">
                {wordCount} words · Ctrl+Enter
              </span>
              <button
                type="submit"
                disabled={!rawInput.trim() || isReframing}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white accent-bg rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {isReframing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Synthesizing…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Reframe &amp; Stage Actions
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* RIGHT COLUMN (7 cols): Live Strategic Output & Task Staging Deck */}
        <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6">
          {!activeResult ? (
            <div className="py-10 space-y-6">
              <div className="text-center max-w-md mx-auto space-y-2">
                <Lightbulb className="w-7 h-7 accent-text mx-auto" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Your Strategic Reframe Deck Awaits
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Paste or dictate raw thoughts on the left. PathFinder converts scattered mental
                  load into a crisp before/after clarity diff, actionable blind spots, and a
                  calibratable task staging cart.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {[
                  {
                    step: '01',
                    title: 'Clarity Diff',
                    desc: 'Compare raw stress vs. objective reframed statement and update your North Star in 1 click.',
                  },
                  {
                    step: '02',
                    title: 'Blind-Spot Triage',
                    desc: 'Save hidden constraints to your Risk Ledger or convert any blind spot directly into a task.',
                  },
                  {
                    step: '03',
                    title: 'Task Staging Cart',
                    desc: 'Fine-tune Impact & Speed scores inline before committing selected tasks to your Matrix.',
                  },
                ].map((c) => (
                  <div
                    key={c.step}
                    className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1"
                  >
                    <div className="font-mono-num text-[11px] font-semibold accent-text">
                      {c.step}
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {c.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {c.desc}
                    </p>
                  </div>
                ))}
              </div>

              {profile.brainDumpHistory.length > 0 && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => handleLoadEntryIntoStudio(profile.brainDumpHistory[0])}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold accent-text hover:underline"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Inspect most recent reframe session
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Deck Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Strategic Reframe Output
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {THOUGHT_MODES.find((m) => m.id === activeModeLabel)?.label || 'Reframe'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyReframeAsStatement}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border accent-border accent-soft-bg accent-text whitespace-nowrap"
                  >
                    {appliedStatementToast ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Updated North Star
                      </>
                    ) : (
                      'Set as North Star'
                    )}
                  </button>
                </div>
              </div>

              {/* Before vs. After Diff */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Before · Raw Thought
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {activeRawSnapshot}
                  </p>
                </div>

                <div className="p-4 rounded-xl accent-soft-bg border accent-border space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider accent-text">
                    After · Reframed Clarity
                  </div>
                  <p className="text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed font-medium">
                    {activeResult.reframedSummary}
                  </p>
                </div>
              </div>

              {/* Coach Perspective */}
              <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {COACH_TONE_META[profile.preferences.coachTone].label} Perspective
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeResult.coachingNote}
                </p>
              </div>

              {/* Interactive Blind-Spot Triage */}
              {activeResult.blindSpots?.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Blind-Spot Triage ({activeResult.blindSpots.length})
                  </h3>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {activeResult.blindSpots.map((bs, idx) => {
                      if (dismissedBlindSpotIndices.has(idx)) return null;
                      const saved = savedBlindSpotIndices.has(idx);
                      const converted = convertedBlindSpotIndices.has(idx);
                      return (
                        <div key={idx} className="p-3.5 space-y-2 bg-white dark:bg-[#111827]">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {bs.title}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                {bs.detail}
                              </p>
                              <p className="text-xs text-slate-700 dark:text-slate-300 pt-0.5">
                                <span className="font-semibold">Counter-move: </span>
                                {bs.mitigation}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={saved}
                                onClick={() => handleSaveBlindSpot(bs, idx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                              >
                                {saved ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    Saved
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3 h-3" />
                                    Track Risk
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={converted}
                                onClick={() => handleConvertBlindSpotToTask(bs, idx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                              >
                                {converted ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    Task Created
                                  </>
                                ) : (
                                  'Make Task'
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDismissedBlindSpotIndices((prev) => new Set(prev).add(idx))
                                }
                                title="Dismiss blind spot"
                                aria-label="Dismiss blind spot"
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Interactive Task Staging Cart */}
              {stagedTasks.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5 accent-text" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Task Staging Cart ({stagedTasks.length})
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={selectedUncommittedCount === 0}
                        onClick={() => commitSelectedTasks(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-40 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Commit Selected ({selectedUncommittedCount})
                      </button>
                      <button
                        type="button"
                        disabled={selectedUncommittedCount === 0}
                        onClick={() => commitSelectedTasks(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Pin className="w-3 h-3" />
                        Commit &amp; Pin Today
                      </button>
                      <button
                        type="button"
                        onClick={onNavigateMatrix}
                        className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline whitespace-nowrap"
                      >
                        Matrix
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {stagedTasks.map((task) => (
                      <div
                        key={task.key}
                        className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          task.committed
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'bg-white dark:bg-[#111827]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={task.committed}
                            onClick={() => handleToggleStagedTask(task.key)}
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              task.committed
                                ? 'bg-emerald-600 border-transparent text-white'
                                : task.selected
                                  ? 'accent-bg border-transparent text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {(task.selected || task.committed) && <Check className="w-3 h-3" />}
                          </button>

                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                              {task.title}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">
                              {task.description}
                            </p>
                            <div className="text-[11px] font-mono-num text-slate-400 flex items-center gap-2">
                              <span>{task.effort}</span>
                              <span>·</span>
                              <span>{task.category}</span>
                              {task.committed && (
                                <>
                                  <span>·</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                    Added to Matrix
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Inline Impact & Speed Calibration */}
                        <div className="flex items-center gap-3 shrink-0 pl-6 sm:pl-0">
                          <div className="flex items-center gap-1 text-[11px] font-mono-num">
                            <span className="text-slate-500">Imp</span>
                            <button
                              type="button"
                              disabled={task.committed}
                              onClick={() => handleAdjustStagedScore(task.key, 'impact', -1)}
                              className="w-5 h-5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="w-4 text-center font-semibold text-slate-900 dark:text-slate-100">
                              {task.impact}
                            </span>
                            <button
                              type="button"
                              disabled={task.committed}
                              onClick={() => handleAdjustStagedScore(task.key, 'impact', 1)}
                              className="w-5 h-5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>

                          <div className="flex items-center gap-1 text-[11px] font-mono-num">
                            <span className="text-slate-500">Spd</span>
                            <button
                              type="button"
                              disabled={task.committed}
                              onClick={() => handleAdjustStagedScore(task.key, 'speed', -1)}
                              className="w-5 h-5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="w-4 text-center font-semibold text-slate-900 dark:text-slate-100">
                              {task.speed}
                            </span>
                            <button
                              type="button"
                              disabled={task.committed}
                              onClick={() => handleAdjustStagedScore(task.key, 'speed', 1)}
                              className="w-5 h-5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* ==================== 3. ACTIVE BLIND SPOTS & RISK LEDGER ==================== */}
      <section
        id="open-risks"
        ref={blindSpotsSectionRef}
        className={`space-y-4 scroll-mt-20 rounded-xl transition-all duration-300 ${
          highlightedSection === 'risks' ? 'ring-2 ring-amber-400/80 ring-offset-4 dark:ring-offset-[#0B0F19]' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Active Blind Spots &amp; Risk Mitigations
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
              {openBlindSpotsCount} open · {profile.blindSpots.length - openBlindSpotsCount} addressed
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'addressed', label: 'Addressed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBlindSpotFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    blindSpotFilter === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAddBlindSpot((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Risk
            </button>
          </div>
        </div>

        {showAddBlindSpot && (
          <form
            onSubmit={handleManualBlindSpot}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3"
          >
            <input
              type="text"
              required
              value={newBsTitle}
              onChange={(e) => setNewBsTitle(e.target.value)}
              placeholder="Blind spot or risk title"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={newBsDetail}
                onChange={(e) => setNewBsDetail(e.target.value)}
                placeholder="Why this could slow you down"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
              <input
                type="text"
                value={newBsMitigation}
                onChange={(e) => setNewBsMitigation(e.target.value)}
                placeholder="Concrete mitigation step"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddBlindSpot(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
              >
                Save Risk
              </button>
            </div>
          </form>
        )}

        {filteredBlindSpots.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No blind spots match this filter. Reframe a brain dump above or log one manually.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredBlindSpots.map((bs) => (
              <div
                key={bs.id}
                className={`p-4 sm:p-5 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                  bs.addressed
                    ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-slate-900/40 opacity-75'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleBlindSpot(bs.id)}
                      className="flex items-start gap-2.5 text-left group"
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          bs.addressed
                            ? 'accent-bg border-transparent text-white'
                            : 'border-slate-300 dark:border-slate-600 group-hover:border-slate-400'
                        }`}
                      >
                        {bs.addressed && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        className={`text-sm font-semibold leading-snug ${
                          bs.addressed
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {bs.title}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteBlindSpot(bs.id)}
                      aria-label={`Delete blind spot ${bs.title}`}
                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {bs.detail && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed pl-6">
                      {bs.detail}
                    </p>
                  )}
                  {bs.mitigation && (
                    <p className="mt-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed pl-6 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Counter-move:{' '}
                      </span>
                      {bs.mitigation}
                    </p>
                  )}
                </div>

                <div className="pl-6 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">
                    {bs.addressed ? 'Resolved' : 'Active risk'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleConvertBlindSpotToTask(bs, undefined, bs.id)}
                    className="inline-flex items-center gap-1 font-medium accent-text hover:underline"
                  >
                    {convertedLedgerBsId === bs.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Sent to Priority Matrix
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        Convert to Matrix Task
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ==================== 4. SEARCHABLE & DELETEABLE REFRAME LOG ==================== */}
      <section
        id="reframe-log"
        ref={reframeLogSectionRef}
        className={`space-y-3 scroll-mt-20 rounded-xl transition-all duration-300 ${
          highlightedSection === 'logs' ? 'ring-2 ring-indigo-400/80 ring-offset-4 dark:ring-offset-[#0B0F19]' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Reframe Log ({profile.brainDumpHistory.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Re-open past reframes into the studio, export as Markdown, or delete entries anytime.
            </p>
          </div>

          {profile.brainDumpHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter logs..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring w-44"
                />
              </div>

              <button
                type="button"
                onClick={handleExportLogsMarkdown}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export MD
              </button>

              {profile.brainDumpHistory.length > 1 && (
                <div className="flex items-center gap-1.5">
                  {confirmClearLogs ? (
                    <>
                      <button
                        type="button"
                        onClick={handleClearAllReframeLogs}
                        className="px-2.5 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap"
                      >
                        Confirm Clear All
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearLogs(false)}
                        className="px-2 py-1.5 text-xs text-slate-600 dark:text-slate-400"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearLogs(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear All
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {profile.brainDumpHistory.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs text-slate-500 dark:text-slate-400">
            No reframe sessions saved yet. Synthesize your first thought in the Capture Studio above.
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs text-slate-500 dark:text-slate-400">
            No reframe logs matched “{logSearch}”.
          </div>
        ) : (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
            {filteredHistory.map((entry) => {
              const expanded = expandedHistoryId === entry.id;
              return (
                <div key={entry.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(expanded ? null : entry.id)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entry.reframedSummary}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                          {new Date(entry.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {entry.mode ? ` · ${THOUGHT_MODES.find((m) => m.id === entry.mode)?.shortLabel || entry.mode}` : ''}
                          {' · '}
                          {entry.blindSpots.length} risks · {entry.suggestedTasks.length} tasks
                        </p>
                      </div>
                      {expanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadEntryIntoStudio(entry)}
                        title="Open this reframe in the Studio Deck"
                        className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReframeEntry(entry.id)}
                        title="Delete this reframe log"
                        aria-label={`Delete reframe log from ${new Date(entry.createdAt).toLocaleDateString()}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Original thought:{' '}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">{entry.rawText}</span>
                      </div>
                      <div>
                        <span className="font-semibold accent-text">Coach perspective: </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {entry.coachingNote}
                        </span>
                      </div>
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRawInput(entry.rawText);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore Raw Thought to Editor
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReframeEntry(entry.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Log Entry
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
