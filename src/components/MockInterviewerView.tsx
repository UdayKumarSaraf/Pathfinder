import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Mic,
  MicOff,
  Play,
  Send,
  Loader2,
  Award,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Download,
  Trash2,
  ArrowLeft,
  Sparkles,
  MessageSquare,
  Wind,
  X,
  Pause,
  Volume2,
  VolumeX,
  Radio,
  Clock,
  AlertTriangle,
  Activity,
  Briefcase,
} from 'lucide-react';
import {
  InterviewDifficulty,
  InterviewQA,
  InterviewReport,
  InterviewTrack,
  JobHandoffPayload,
  ScenarioSignalScores,
  ScenarioTurn,
  WorkspaceProfile,
} from '../types';
import {
  generateInterviewReportWithAI,
  nextInterviewStepWithAI,
  nextScenarioStepWithAI,
} from '../services/aiClient';
import { downloadTextFile, uid } from '../utils/workspaceHelpers';
import { MindsetAmbienceEngine, splitScriptForSpeech } from '../utils/mindsetAudioEngine';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { InterlinkStripItem, ResumeInterlinkStrip } from './ResumeInterlinkStrip';
import { LexiconCoachBar } from './LexiconCoachBar';
import {
  SpeechDeliveryCoachBar,
  SpeechDeliverySummaryCard,
} from './SpeechDeliveryCoachBar';
import { summarizeSessionDelivery } from '../utils/speechDeliveryCoach';

interface MockInterviewerViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onOpenMindset?: () => void;
  jobHandoff?: JobHandoffPayload | null;
  onConsumeJobHandoff?: () => void;
}

const TOTAL_QUESTIONS = 6;
const TOTAL_SCENARIO_TURNS = 5;
const TURN_TARGET_SECONDS = 90;

const TRACK_OPTIONS: {
  id: InterviewTrack;
  label: string;
  subtitle: string;
  focus: string;
}[] = [
  {
    id: 'recruiter',
    label: 'Recruiter & Career Gap Screen',
    subtitle: '15–20 min phone screen',
    focus: 'Role transition story, career gap framing, immediate availability, visa & salary.',
  },
  {
    id: 'technical',
    label: 'Technical Scenario Deep-Dive',
    subtitle: 'System & architecture round',
    focus: 'Production trade-offs, debugging, RPA-to-AI architecture, and measurable reliability.',
  },
  {
    id: 'behavioral',
    label: 'Behavioral & Leadership Panel',
    subtitle: 'STAR / CAR panel',
    focus: 'Ownership under ambiguity, stakeholder conflict, delivery pressure, and mentorship.',
  },
  {
    id: 'mixed',
    label: 'Full Mixed Loop',
    subtitle: 'End-to-end simulation',
    focus: 'Balances recruiter positioning, technical depth, and senior behavioral judgment.',
  },
];

interface ScenarioPreset {
  id: string;
  title: string;
  roleTag: string;
  brief: string;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'scen-p0-outage',
    title: 'P0 Production Outage & War Room Escalation',
    roleTag: 'Incident Command',
    brief:
      'At 09:42 AM, your core automation/API pipeline error rate spikes to 34% right after a scheduled release. Enterprise SLAs breach in 20 minutes, Support is flooded, and the VP of Engineering joins the bridge asking for root cause, immediate containment, and customer communication.',
  },
  {
    id: 'scen-ai-hallucination',
    title: 'AI Agent Hallucination & Latency Surge',
    roleTag: 'AI Systems',
    brief:
      'Your newly launched LLM document extraction agent started approving malformed invoices with 92% reported confidence while P95 latency jumped from 1.4s to 9.8s. Compliance threatens to shut down the rollout unless you present a concrete guardrail and rollback architecture live.',
  },
  {
    id: 'scen-rpa-migration',
    title: 'Legacy RPA to AI Migration Pushback',
    roleTag: 'Automation Strategy',
    brief:
      'You are pitching a phased migration from brittle attended RPA scripts to API + AI agent microservices. The Operations Director and CFO challenge the ROI, fear downtime on month-end billing, and ask how you guarantee zero disruption in 30 days.',
  },
  {
    id: 'scen-10x-traffic',
    title: '10x Traffic Surge System Design Defense',
    roleTag: 'Architecture',
    brief:
      'A major enterprise client is onboarding tomorrow, multiplying API traffic 10x. A Principal Architect walks you through live bottlenecks—database lock contention, unthrottled retries, and cold starts—demanding concrete trade-offs on caching, queues, and rate limiting.',
  },
  {
    id: 'scen-scope-conflict',
    title: 'Executive Deadline vs. Security Risk Conflict',
    roleTag: 'Leadership',
    brief:
      'Product Management pulls a client launch date forward by two weeks, but your security review uncovered missing RBAC validation and unverified audit trails. You must negotiate scope, protect production safety, and maintain executive trust in real time.',
  },
];

// Minimal Web Speech API structural interfaces for strict TypeScript compilation
interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MockInterviewerView({
  profile,
  onUpdateProfile,
  onOpenMindset,
  jobHandoff,
  onConsumeJobHandoff,
}: MockInterviewerViewProps) {
  const isGuided = profile.preferences.experienceLevel === 'beginner';

  // Top-level interview format switcher
  const [interviewFormat, setInterviewFormat] = useState<'scenario' | 'structured'>('scenario');

  // 60-Second Pre-Interview Calm Reset overlay state
  const [calmOpen, setCalmOpen] = useState(false);
  const [calmSeconds, setCalmSeconds] = useState(60);
  const [calmBreathTick, setCalmBreathTick] = useState(0);
  const [calmRunning, setCalmRunning] = useState(false);
  const [calmMuted, setCalmMuted] = useState(false);
  const calmAmbienceRef = useRef<MindsetAmbienceEngine | null>(null);
  const calmSessionIdRef = useRef(0);

  const stopCalmReset = () => {
    calmSessionIdRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    calmAmbienceRef.current?.stop();
    setCalmRunning(false);
  };

  const closeCalmReset = () => {
    stopCalmReset();
    setCalmOpen(false);
  };

  const startCalmReset = () => {
    stopVoice();
    setCalmOpen(true);
    setCalmSeconds(60);
    setCalmBreathTick(0);
    setCalmMuted(false);

    if (!calmAmbienceRef.current) {
      calmAmbienceRef.current = new MindsetAmbienceEngine();
    }
    const preset =
      profile.mindset?.preferredPreset &&
      profile.mindset.preferredPreset !== 'local-file' &&
      profile.mindset.preferredPreset !== 'silent'
        ? profile.mindset.preferredPreset
        : 'ambient-pad';
    const ambVol = profile.mindset?.ambienceVolume ?? 0.35;
    calmAmbienceRef.current.start(preset, ambVol);

    const script =
      profile.mindset?.calmResetScript ||
      'Drop your shoulders and rest both feet flat on the floor. Inhale slowly for four seconds, hold gently, and breathe out for six seconds. You have earned your seat in this interview. Speak clearly, pause comfortably, and take one question at a time.';

    const sessionId = calmSessionIdRef.current + 1;
    calmSessionIdRef.current = sessionId;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const chunks = splitScriptForSpeech(script);
      const rate = profile.mindset?.speakingRate ?? 0.9;
      const vol = profile.mindset?.voiceVolume ?? 0.9;
      const preferredLang = profile.mindset?.preferredLanguage || 'en-US';
      const langPrefix = preferredLang.split('-')[0].toLowerCase();
      const voices = window.speechSynthesis.getVoices();
      const matchingVoice =
        voices.find((v) => v.lang.toLowerCase() === preferredLang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        null;

      const speakIdx = (idx: number) => {
        if (calmSessionIdRef.current !== sessionId || idx >= chunks.length) return;
        const u = new SpeechSynthesisUtterance(chunks[idx]);
        u.lang = preferredLang;
        if (matchingVoice) u.voice = matchingVoice;
        u.rate = rate;
        u.volume = vol;
        u.onend = () => {
          if (calmSessionIdRef.current !== sessionId) return;
          window.setTimeout(() => speakIdx(idx + 1), 450);
        };
        window.speechSynthesis.speak(u);
      };
      speakIdx(0);
    }

    setCalmRunning(true);
  };

  useEffect(() => {
    if (!calmOpen || !calmRunning) return;
    const timer = window.setInterval(() => {
      setCalmBreathTick((t) => (t + 1) % 12);
      setCalmSeconds((s) => {
        if (s <= 1) {
          stopCalmReset();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [calmOpen, calmRunning]);

  useEffect(() => {
    return () => {
      calmSessionIdRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      calmAmbienceRef.current?.dispose();
    };
  }, []);

  const [mode, setMode] = useState<'setup' | 'session' | 'scenario-live' | 'report'>('setup');
  const [setupMobilePane, setSetupMobilePane] = useState<'configure' | 'reports'>('configure');
  const [liveMobilePane, setLiveMobilePane] = useState<'prompt' | 'signals'>('prompt');
  const [track, setTrack] = useState<InterviewTrack>('recruiter');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>(
    isGuided ? 'beginner' : 'senior'
  );

  // Structured session state
  const [history, setHistory] = useState<InterviewQA[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [currentIsFollowUp, setCurrentIsFollowUp] = useState(false);
  const [interviewerReaction, setInterviewerReaction] = useState('');
  const [depthCheckNote, setDepthCheckNote] = useState('');
  const [focusTip, setFocusTip] = useState('');
  const [answerDraft, setAnswerDraft] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sessionLoading, setSessionLoading] = useState(false);
  const [scoringLoading, setScoringLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  // Real-time Scenario Simulator state
  const [selectedPresetId, setSelectedPresetId] = useState<string>(SCENARIO_PRESETS[0].id);
  const [useCustomScenario, setUseCustomScenario] = useState(false);
  const [customScenarioTitle, setCustomScenarioTitle] = useState('');
  const [customScenarioBrief, setCustomScenarioBrief] = useState('');
  const [activeHandoffBanner, setActiveHandoffBanner] = useState<JobHandoffPayload | null>(null);

  useEffect(() => {
    if (!jobHandoff || jobHandoff.target !== 'interview') return;
    setMode('setup');
    setInterviewFormat('scenario');
    setUseCustomScenario(true);
    setCustomScenarioTitle(
      jobHandoff.company
        ? `${jobHandoff.title} — ${jobHandoff.company}`
        : jobHandoff.title
    );
    const briefLines = [
      `Target Role: ${jobHandoff.title}`,
      jobHandoff.company ? `Company: ${jobHandoff.company}` : '',
      jobHandoff.location ? `Location: ${jobHandoff.location}` : '',
      jobHandoff.requiredSkills.length > 0
        ? `Core Skills Tested: ${jobHandoff.requiredSkills.join(', ')}`
        : '',
      '',
      `Interview Context & Job Description:\n${jobHandoff.descriptionText}`,
    ]
      .filter(Boolean)
      .join('\n');
    setCustomScenarioBrief(briefLines);
    setActiveHandoffBanner(jobHandoff);
    onConsumeJobHandoff?.();
  }, [jobHandoff?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const [activeScenarioTitle, setActiveScenarioTitle] = useState('');
  const [activeScenarioBrief, setActiveScenarioBrief] = useState('');
  const [scenarioTurns, setScenarioTurns] = useState<ScenarioTurn[]>([]);
  const [currentTurn, setCurrentTurn] = useState<ScenarioTurn | null>(null);
  const [liveSignals, setLiveSignals] = useState<ScenarioSignalScores>({
    decisionClarity: 70,
    technicalDepth: 70,
    stakeholderComposure: 70,
    tradeoffRigor: 70,
  });
  const [scenarioCoachingTip, setScenarioCoachingTip] = useState('');
  const [scenarioElapsedSec, setScenarioElapsedSec] = useState(0);
  const [turnRemainingSec, setTurnRemainingSec] = useState(TURN_TARGET_SECONDS);
  const [speakPrompts, setSpeakPrompts] = useState(false);

  // Report state
  const [activeReport, setActiveReport] = useState<InterviewReport | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Web Speech API state
  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // Live Speech Delivery Coach timing & session transcript history
  const [turnElapsedSec, setTurnElapsedSec] = useState(0);
  const [sessionSpeechLog, setSessionSpeechLog] = useState<{ text: string; elapsedSec: number }[]>([]);
  const turnStartMsRef = useRef<number | null>(null);

  useEffect(() => {
    if (mode !== 'scenario-live' && mode !== 'session') {
      turnStartMsRef.current = null;
      setTurnElapsedSec(0);
      return;
    }
    if (!answerDraft.trim() && !isListening) {
      turnStartMsRef.current = null;
      setTurnElapsedSec(0);
      return;
    }
    if (turnStartMsRef.current === null) {
      turnStartMsRef.current = Date.now();
    }
    const id = window.setInterval(() => {
      if (turnStartMsRef.current !== null) {
        setTurnElapsedSec(Math.max(1, Math.round((Date.now() - turnStartMsRef.current) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, answerDraft.length > 0, isListening]); // eslint-disable-line react-hooks/exhaustive-deps

  const sessionDeliveryMetrics = useMemo(
    () => summarizeSessionDelivery(sessionSpeechLog),
    [sessionSpeechLog]
  );

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  // Live timer for real-time scenario simulator
  useEffect(() => {
    if (mode !== 'scenario-live' || sessionLoading || scoringLoading) return;
    const id = window.setInterval(() => {
      setScenarioElapsedSec((s) => s + 1);
      setTurnRemainingSec((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, sessionLoading, scoringLoading]);

  const speakPromptIfEnabled = (text: string) => {
    if (!speakPrompts || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.98;
    window.speechSynthesis.speak(u);
  };

  const stopVoice = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
    setInterimTranscript('');
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      stopVoice();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalChunk += piece;
          } else {
            interimChunk += piece;
          }
        }
        if (finalChunk.trim()) {
          setAnswerDraft((prev) =>
            prev ? `${prev.trimEnd()} ${finalChunk.trim()}` : finalChunk.trim()
          );
        }
        setInterimTranscript(interimChunk);
      };

      recognition.onerror = () => stopVoice();
      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      stopVoice();
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      // ignore
    }
  };

  // ==================== REAL-TIME SCENARIO HANDLERS ====================
  const handleStartRealTimeScenario = async () => {
    const preset =
      SCENARIO_PRESETS.find((p) => p.id === selectedPresetId) || SCENARIO_PRESETS[0];
    const title = useCustomScenario
      ? customScenarioTitle.trim() || 'Custom Live Engineering Scenario'
      : preset.title;
    const brief = useCustomScenario
      ? customScenarioBrief.trim() || preset.brief
      : preset.brief;

    setError(null);
    setSessionLoading(true);
    setActiveScenarioTitle(title);
    setActiveScenarioBrief(brief);
    setScenarioTurns([]);
    setSessionSpeechLog([]);
    setCurrentTurn(null);
    setAnswerDraft('');
    setScenarioElapsedSec(0);
    setTurnRemainingSec(TURN_TARGET_SECONDS);
    setLiveSignals({
      decisionClarity: 70,
      technicalDepth: 70,
      stakeholderComposure: 70,
      tradeoffRigor: 70,
    });

    try {
      const step = await nextScenarioStepWithAI({
        scenarioTitle: title,
        scenarioBrief: brief,
        difficulty,
        turnNumber: 1,
        totalTurns: TOTAL_SCENARIO_TURNS,
        turns: [],
        profile,
      });

      const firstTurn: ScenarioTurn = {
        id: uid('st'),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        elapsedSec: 0,
        injectAlert: step.injectAlert,
        stakeholderRole: step.stakeholderRole,
        prompt: step.nextPrompt,
      };
      setCurrentTurn(firstTurn);
      setScenarioCoachingTip(step.coachingTip || '');
      if (step.signals) setLiveSignals(step.signals);
      setMode('scenario-live');
      speakPromptIfEnabled(`${step.stakeholderRole} says: ${step.nextPrompt}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start real-time scenario.');
    } finally {
      setSessionLoading(false);
    }
  };

  const finalizeScenarioReport = async (completedTurns: ScenarioTurn[]) => {
    stopVoice();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setScoringLoading(true);
    setError(null);
    try {
      const qaHistory: InterviewQA[] = completedTurns.map((t) => ({
        question: `[${t.stakeholderRole} — ${t.injectAlert}] ${t.prompt}`,
        answer: t.userResponse || '',
      }));
      const result = await generateInterviewReportWithAI({
        track: 'scenario',
        difficulty,
        history: qaHistory,
        profile,
      });
      const report: InterviewReport = {
        id: uid('ir'),
        createdAt: new Date().toISOString(),
        track: 'scenario',
        difficulty,
        scenarioTitle: activeScenarioTitle,
        ...result,
      };
      onUpdateProfile((prev) => ({
        ...prev,
        interviewReports: [report, ...(prev.interviewReports || [])],
        updatedAt: new Date().toISOString(),
      }));
      setActiveReport(report);
      setMode('report');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate scenario debrief report.');
    } finally {
      setScoringLoading(false);
    }
  };

  const handleSubmitScenarioTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = answerDraft.trim();
    if (!cleaned || !currentTurn) return;
    setSessionSpeechLog((prev) => [
      ...prev,
      { text: cleaned, elapsedSec: Math.max(1, turnElapsedSec || 30) },
    ]);
    turnStartMsRef.current = null;
    setTurnElapsedSec(0);
    stopVoice();

    const completedTurn: ScenarioTurn = {
      ...currentTurn,
      elapsedSec: scenarioElapsedSec,
      userResponse: cleaned,
    };

    const nextHistory = [...scenarioTurns, completedTurn];
    setScenarioTurns(nextHistory);
    setAnswerDraft('');

    if (nextHistory.length >= TOTAL_SCENARIO_TURNS) {
      await finalizeScenarioReport(nextHistory);
      return;
    }

    setSessionLoading(true);
    setError(null);
    try {
      const step = await nextScenarioStepWithAI({
        scenarioTitle: activeScenarioTitle,
        scenarioBrief: activeScenarioBrief,
        difficulty,
        turnNumber: nextHistory.length + 1,
        totalTurns: TOTAL_SCENARIO_TURNS,
        turns: nextHistory.map((t) => ({
          injectAlert: t.injectAlert,
          stakeholderRole: t.stakeholderRole,
          prompt: t.prompt,
          userResponse: t.userResponse,
        })),
        profile,
      });

      // Attach live feedback + signals onto the just-answered turn
      const updatedWithFeedback = nextHistory.map((t, idx) =>
        idx === nextHistory.length - 1
          ? { ...t, liveFeedback: step.liveFeedback, signals: step.signals }
          : t
      );
      setScenarioTurns(updatedWithFeedback);
      if (step.signals) setLiveSignals(step.signals);
      setScenarioCoachingTip(step.coachingTip || '');

      const nextTurn: ScenarioTurn = {
        id: uid('st'),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        elapsedSec: scenarioElapsedSec,
        injectAlert: step.injectAlert,
        stakeholderRole: step.stakeholderRole,
        prompt: step.nextPrompt,
      };
      setCurrentTurn(nextTurn);
      setTurnRemainingSec(TURN_TARGET_SECONDS);
      speakPromptIfEnabled(`${step.stakeholderRole}: ${step.nextPrompt}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to advance live scenario.');
    } finally {
      setSessionLoading(false);
    }
  };

  // ==================== STRUCTURED 6-QUESTION HANDLERS ====================
  const handleStartSession = async () => {
    setError(null);
    setSessionLoading(true);
    setHistory([]);
    setSessionSpeechLog([]);
    setAnswerDraft('');
    setInterviewerReaction('');
    setDepthCheckNote('');
    setFocusTip('');
    setCurrentQuestion('');
    try {
      const step = await nextInterviewStepWithAI({
        track,
        difficulty,
        history: [],
        questionNumber: 1,
        totalQuestions: TOTAL_QUESTIONS,
        profile,
      });
      setCurrentQuestion(step.nextQuestion);
      setCurrentIsFollowUp(Boolean(step.isFollowUp));
      setInterviewerReaction(step.interviewerReaction || '');
      setFocusTip(step.focusTip || '');
      setMode('session');
      speakPromptIfEnabled(step.nextQuestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start mock interview.');
    } finally {
      setSessionLoading(false);
    }
  };

  const finalizeReport = async (completedHistory: InterviewQA[]) => {
    stopVoice();
    setScoringLoading(true);
    setError(null);
    try {
      const result = await generateInterviewReportWithAI({
        track,
        difficulty,
        history: completedHistory,
        profile,
      });
      const report: InterviewReport = {
        id: uid('ir'),
        createdAt: new Date().toISOString(),
        track,
        difficulty,
        ...result,
      };
      onUpdateProfile((prev) => ({
        ...prev,
        interviewReports: [report, ...(prev.interviewReports || [])],
        updatedAt: new Date().toISOString(),
      }));
      setActiveReport(report);
      setMode('report');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to score interview report.');
    } finally {
      setScoringLoading(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedAnswer = answerDraft.trim();
    if (!cleanedAnswer || !currentQuestion) return;
    setSessionSpeechLog((prev) => [
      ...prev,
      { text: cleanedAnswer, elapsedSec: Math.max(1, turnElapsedSec || 30) },
    ]);
    turnStartMsRef.current = null;
    setTurnElapsedSec(0);
    stopVoice();

    const updatedHistory: InterviewQA[] = [
      ...history,
      { question: currentQuestion, answer: cleanedAnswer, isFollowUp: currentIsFollowUp },
    ];
    setHistory(updatedHistory);
    setAnswerDraft('');

    if (updatedHistory.length >= TOTAL_QUESTIONS) {
      await finalizeReport(updatedHistory);
      return;
    }

    setSessionLoading(true);
    setError(null);
    try {
      const step = await nextInterviewStepWithAI({
        track,
        difficulty,
        history: updatedHistory,
        questionNumber: updatedHistory.length + 1,
        totalQuestions: TOTAL_QUESTIONS,
        profile,
      });
      setInterviewerReaction(step.interviewerReaction || '');
      setDepthCheckNote(step.depthCheckNote || '');
      setCurrentQuestion(step.nextQuestion);
      setCurrentIsFollowUp(Boolean(step.isFollowUp));
      setFocusTip(step.focusTip || '');
      speakPromptIfEnabled(step.nextQuestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load next interview question.');
    } finally {
      setSessionLoading(false);
    }
  };

  const handleDeleteReport = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      interviewReports: (prev.interviewReports || []).filter((r) => r.id !== id),
      updatedAt: new Date().toISOString(),
    }));
    if (activeReport?.id === id) {
      setActiveReport(null);
      setMode('setup');
    }
  };

  const getTrackLabel = (rep: InterviewReport) => {
    if (rep.track === 'scenario') {
      return rep.scenarioTitle
        ? `Real-Time Scenario: ${rep.scenarioTitle}`
        : 'Real-Time Scenario Interview';
    }
    return TRACK_OPTIONS.find((t) => t.id === rep.track)?.label || rep.track;
  };

  const downloadReportMarkdown = (report: InterviewReport) => {
    const trackLabel = getTrackLabel(report);
    const lines = [
      `# Interview Readiness Report — ${trackLabel}`,
      '',
      `- **Score:** ${report.readinessScore}/100`,
      `- **Hiring Committee Verdict:** ${report.committeeVerdict}`,
      `- **Difficulty:** ${report.difficulty}`,
      `- **Date:** ${new Date(report.createdAt).toLocaleDateString()}`,
      '',
      '## Executive Summary',
      report.executiveSummary,
      '',
      '## Strengths',
      ...report.strengths.map((s) => `- ${s}`),
      '',
      '## Blind Spots & Communication Critique',
      ...report.blindSpotsCritique.map((b) => `- ${b}`),
      '',
      '## STAR / CAR Story Rewrites',
      ...report.starRewrites.flatMap((sr, i) => [
        `### Q${i + 1}: ${sr.question}`,
        `- **Critique:** ${sr.critique}`,
        `- **Situation:** ${sr.situation}`,
        `- **Task:** ${sr.task}`,
        `- **Action:** ${sr.action}`,
        `- **Result:** ${sr.result}`,
        '',
        '**Polished Spoken Script:**',
        sr.polishedScript,
        '',
      ]),
    ];
    downloadTextFile(
      `interview-report-${report.readinessScore}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
  };

  const currentQNum = Math.min(TOTAL_QUESTIONS, history.length + 1);
  const currentScenarioTurnNum = Math.min(TOTAL_SCENARIO_TURNS, scenarioTurns.length + 1);

  return (
    <div className="space-y-6 cq-panel">
      {activeHandoffBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-amber-900 dark:text-amber-200">
            <Briefcase className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="truncate">
              Loaded from Jobs Hub: <strong>{activeHandoffBanner.title}</strong>
              {activeHandoffBanner.company ? ` at ${activeHandoffBanner.company}` : ''} — custom live scenario is pre-configured below.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveHandoffBanner(null)}
            aria-label="Dismiss loaded job banner"
            className="p-1 rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
            Real-Time Scenario Interviews & STAR Coach
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Train under live escalating stakeholder scenarios with real-time pressure timers and signal scoring, or run a structured 6-question STAR mock interview.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={startCalmReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold accent-soft-bg accent-text border accent-border rounded-lg transition-colors whitespace-nowrap"
          >
            <Wind className="w-3.5 h-3.5 shrink-0" />
            60-Second Calm Reset
          </button>
          {mode !== 'setup' && (
            <button
              type="button"
              onClick={() => {
                stopVoice();
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                setMode('setup');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Interview Setup
            </button>
          )}
        </div>
      </div>

      {/* Resume-Linked Interview Prep Suggestions (Setup Mode Only, Optional & User-Controlled) */}
      {mode === 'setup' &&
        (() => {
          const dismissed = new Set(interlinkBundle.settings.dismissedSuggestionIds);
          const ia = interlinkBundle.interviewAutofill;
          const interviewItems: InterlinkStripItem[] = [];

          if (ia.scenarioTitle && !dismissed.has('interview-resume-scenario')) {
            const loaded =
              useCustomScenario &&
              customScenarioTitle.trim() === ia.scenarioTitle.trim();
            interviewItems.push({
              id: 'interview-resume-scenario',
              title: ia.scenarioTitle,
              detail: ia.scenarioBrief,
              meta: `Target Role: ${ia.targetRole || profile.targetRole || 'Career Role'} · Live Defense Drill`,
              applied: loaded,
              actionLabel: 'Load Custom Scenario',
              onApply: () => {
                setUseCustomScenario(true);
                setCustomScenarioTitle(ia.scenarioTitle);
                setCustomScenarioBrief(ia.scenarioBrief);
              },
            });
          }

          ia.focusQuestions.slice(0, 3).forEach((q, idx) => {
            const qId = `interview-focus-q-${idx}`;
            if (dismissed.has(qId)) return;
            const title = `Resume Drill #${idx + 1}: ${ia.targetRole || 'Target Role'}`;
            interviewItems.push({
              id: qId,
              title,
              detail: q,
              meta: 'Derived from your resume metrics & skill gaps',
              applied: useCustomScenario && customScenarioBrief.trim() === q.trim(),
              actionLabel: 'Practice This Drill',
              onApply: () => {
                setUseCustomScenario(true);
                setCustomScenarioTitle(title);
                setCustomScenarioBrief(q);
              },
            });
          });

          return (
            <ResumeInterlinkStrip
              profile={profile}
              bundle={interlinkBundle}
              onUpdateProfile={onUpdateProfile}
              featureLabel="Interview"
              subtitle="Practice live defense scenarios grounded in your resume claims and skill gaps, or pick any preset below"
              items={interviewItems}
            />
          );
        })()}

      {/* 60-Second Pre-Interview Calm Reset Modal */}
      {calmOpen && (
        <ModalPortal onEscape={closeCalmReset}>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="60-Second Pre-Interview Calm Reset"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeCalmReset();
            }}
          >
            <div className="w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl">
              <div className="shrink-0 sticky top-0 z-10 px-5 sm:px-6 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold accent-text">
                  <Wind className="w-4 h-4 shrink-0" />
                  60-Second Pre-Interview Calm Reset
                </div>
                <button
                  type="button"
                  onClick={closeCalmReset}
                  aria-label="Close calm reset"
                  className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4 text-center">
                <div className="relative w-40 h-40 mx-auto flex items-center justify-center">
                  <div
                    className="absolute inset-2 rounded-full accent-soft-bg border accent-border transition-transform ease-in-out"
                    style={{
                      transform: `scale(${
                        !calmRunning ? 1 : calmBreathTick < 6 ? 1.22 : 0.92
                      })`,
                      transitionDuration: calmRunning ? '3000ms' : '400ms',
                    }}
                  />
                  <div className="relative z-10 w-28 h-28 rounded-full bg-white dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center">
                    <span className="font-display text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                      00:{String(calmSeconds).padStart(2, '0')}
                    </span>
                    <span className="text-[11px] font-medium accent-text mt-0.5">
                      {calmSeconds === 0
                        ? 'Grounded & Ready'
                        : !calmRunning
                          ? 'Paused'
                          : calmBreathTick < 4
                            ? 'Inhale (4s)'
                            : calmBreathTick < 6
                              ? 'Hold (2s)'
                              : 'Exhale (6s)'}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {profile.mindset?.calmResetScript ||
                    'Drop your shoulders, breathe in for 4 seconds, hold gently, and exhale for 6 seconds. Speak calmly and clearly—you have earned this seat.'}
                </p>
              </div>

              <div className="shrink-0 sticky bottom-0 z-10 px-5 sm:px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col items-center gap-2.5">
                <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      if (calmRunning) {
                        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                          window.speechSynthesis.pause();
                        }
                        calmAmbienceRef.current?.pause();
                        setCalmRunning(false);
                      } else if (calmSeconds === 0) {
                        startCalmReset();
                      } else {
                        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                          window.speechSynthesis.resume();
                        }
                        calmAmbienceRef.current?.resume();
                        setCalmRunning(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    {calmRunning ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        {calmSeconds === 0 ? 'Restart 60s' : 'Resume'}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !calmMuted;
                      setCalmMuted(nextMuted);
                      calmAmbienceRef.current?.setVolume(
                        nextMuted ? 0 : (profile.mindset?.ambienceVolume ?? 0.35)
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {calmMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {calmMuted ? 'Unmute Pad' : 'Mute Pad'}
                  </button>

                  <button
                    type="button"
                    onClick={closeCalmReset}
                    className="px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    I&apos;m Ready
                  </button>
                </div>

                {onOpenMindset && (
                  <button
                    type="button"
                    onClick={() => {
                      closeCalmReset();
                      onOpenMindset();
                    }}
                    className="text-xs font-medium accent-text hover:underline"
                  >
                    Open Full Mindset &amp; 2-Min Visualization Studio →
                  </button>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ================= MODE 1: SETUP & HISTORY ================= */}
      {mode === 'setup' && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Interview setup panels"
            className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={setupMobilePane === 'configure'}
              onClick={() => setSetupMobilePane('configure')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                setupMobilePane === 'configure'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Interview Setup
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMobilePane === 'reports'}
              onClick={() => setSetupMobilePane('reports')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                setupMobilePane === 'reports'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Saved Reports ({(profile.interviewReports || []).length})
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div
              className={`lg:col-span-7 min-w-0 space-y-5 ${
                setupMobilePane === 'configure' ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* Format Switcher */}
              <div className="auto-grid-sm gap-3">
              <button
                type="button"
                onClick={() => setInterviewFormat('scenario')}
                className={`p-4 rounded-xl border text-left transition-colors ${
                  interviewFormat === 'scenario'
                    ? 'accent-border accent-soft-bg'
                    : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Radio className="w-4 h-4 accent-text" />
                  Real-Time Scenario Simulator
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Live countdown clock, dynamic stakeholder escalations, and real-time 4-axis signal scoring.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setInterviewFormat('structured')}
                className={`p-4 rounded-xl border text-left transition-colors ${
                  interviewFormat === 'structured'
                    ? 'accent-border accent-soft-bg'
                    : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <MessageSquare className="w-4 h-4 accent-text" />
                  Structured 6-Question Interview
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Adaptive Recruiter, Technical, Behavioral, or Mixed rounds with STAR story rewrites.
                </p>
              </button>
            </div>

            {/* REAL-TIME SCENARIO SETUP */}
            {interviewFormat === 'scenario' ? (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      1. Choose Live Scenario Simulation
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Each turn injects a realistic twist based on how you responded under time pressure.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUseCustomScenario((v) => !v)}
                    className="text-xs font-medium accent-text hover:underline whitespace-nowrap shrink-0"
                  >
                    {useCustomScenario ? 'Use Preset Scenarios' : '+ Custom Scenario'}
                  </button>
                </div>

                {useCustomScenario ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Scenario Title
                      </label>
                      <input
                        type="text"
                        value={customScenarioTitle}
                        onChange={(e) => setCustomScenarioTitle(e.target.value)}
                        placeholder="e.g. Live Migration Cutover Failure at Enterprise Bank"
                        className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Situation Brief & Stakeholders
                      </label>
                      <textarea
                        rows={3}
                        value={customScenarioBrief}
                        onChange={(e) => setCustomScenarioBrief(e.target.value)}
                        placeholder="Describe the live situation, metrics at risk, and who is questioning you..."
                        className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {SCENARIO_PRESETS.map((sc) => {
                      const active = selectedPresetId === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setSelectedPresetId(sc.id)}
                          className={`w-full p-3.5 rounded-xl border text-left transition-colors ${
                            active
                              ? 'accent-border accent-soft-bg'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {sc.title}
                            </span>
                            <span className="text-[11px] font-mono-num accent-text shrink-0">
                              {sc.roleTag}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                            {sc.brief}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Intensity + Auto-Speak Controls */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setDifficulty('beginner')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                        difficulty === 'beginner'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Guided Pressure
                    </button>
                    <button
                      type="button"
                      onClick={() => setDifficulty('senior')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                        difficulty === 'senior'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Bar-Raiser Pressure
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={speakPrompts}
                      onChange={(e) => setSpeakPrompts(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                    Speak stakeholder prompts aloud
                  </label>
                </div>

                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

                <button
                  type="button"
                  disabled={sessionLoading}
                  onClick={handleStartRealTimeScenario}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white accent-bg rounded-xl transition-colors disabled:opacity-50"
                >
                  {sessionLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Launching Live Scenario Bridge…
                    </>
                  ) : (
                    <>
                      <Radio className="w-4 h-4" />
                      Start Real-Time Scenario Simulation (5 Live Turns)
                    </>
                  )}
                </button>
              </div>
            ) : (
              /* STRUCTURED 6-QUESTION SETUP */
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    1. Choose Structured Interview Track
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Synced with {profile.currentRole} → {profile.targetRole} ({profile.yearsExperience}).
                  </p>
                </div>

                <div className="auto-grid-sm gap-3">
                  {TRACK_OPTIONS.map((t) => {
                    const selected = track === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTrack(t.id)}
                        className={`p-3.5 rounded-xl border text-left transition-colors ${
                          selected
                            ? 'accent-border accent-soft-bg'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {t.label}
                        </div>
                        <div className="text-[11px] font-mono-num accent-text mt-0.5">
                          {t.subtitle}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                          {t.focus}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setDifficulty('beginner')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                        difficulty === 'beginner'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Beginner / Warm-Up
                    </button>
                    <button
                      type="button"
                      onClick={() => setDifficulty('senior')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                        difficulty === 'senior'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Senior / Bar-Raiser
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={speakPrompts}
                      onChange={(e) => setSpeakPrompts(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                    Read questions aloud
                  </label>
                </div>

                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

                <button
                  type="button"
                  disabled={sessionLoading}
                  onClick={handleStartSession}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white accent-bg rounded-xl transition-colors disabled:opacity-50"
                >
                  {sessionLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Preparing Opening Question…
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      Start 6-Question Mock Interview
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Saved Interview Reports */}
          <div
            className={`lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit ${
              setupMobilePane === 'reports' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Award className="w-4 h-4 accent-text" />
                Saved Interview Reports
              </h2>
              <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                {(profile.interviewReports || []).length} saved
              </span>
            </div>

            {(profile.interviewReports || []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Completed Real-Time Scenario debriefs and STAR mock interview reports are saved here so you can track readiness over time.
              </p>
            ) : (
              <div className="space-y-3">
                {profile.interviewReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {getTrackLabel(rep)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                          {rep.committeeVerdict} · {rep.difficulty === 'senior' ? 'Senior' : 'Warm-Up'} ·{' '}
                          {new Date(rep.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div
                        className={`font-display text-xl font-bold font-mono-num shrink-0 ${
                          rep.readinessScore >= 75
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : rep.readinessScore >= 55
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {rep.readinessScore}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {rep.executiveSummary}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveReport(rep);
                          setMode('report');
                        }}
                        className="text-xs font-semibold accent-text hover:underline"
                      >
                        Open Report & STAR Scripts →
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReport(rep.id)}
                        aria-label="Delete interview report"
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* ================= MODE 2A: LIVE REAL-TIME SCENARIO SIMULATOR ================= */}
      {mode === 'scenario-live' && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Live scenario panels"
            className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={liveMobilePane === 'prompt'}
              onClick={() => setLiveMobilePane('prompt')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                liveMobilePane === 'prompt'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Live Escalation
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={liveMobilePane === 'signals'}
              onClick={() => setLiveMobilePane('signals')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                liveMobilePane === 'signals'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Signals &amp; Brief
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div
              className={`lg:col-span-8 min-w-0 space-y-4 ${
                liveMobilePane === 'prompt' ? 'block' : 'hidden lg:block'
              }`}
            >
            {/* Live Telemetry & Timer Bar */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold accent-text">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  <span>LIVE SCENARIO · Turn {currentScenarioTurnNum} of {TOTAL_SCENARIO_TURNS}</span>
                </div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                  {activeScenarioTitle}
                </h2>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">Elapsed</div>
                  <div className="text-sm font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    {formatClock(scenarioElapsedSec)}
                  </div>
                </div>
                <div className="text-right pl-3 border-l border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 flex items-center gap-1 justify-end">
                    <Clock className="w-3 h-3" />
                    Turn Clock
                  </div>
                  <div
                    className={`text-sm font-mono-num font-bold ${
                      turnRemainingSec <= 20
                        ? 'text-rose-600 dark:text-rose-400'
                        : turnRemainingSec <= 45
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatClock(turnRemainingSec)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={scenarioTurns.length < 1 || scoringLoading || sessionLoading}
                  onClick={() => finalizeScenarioReport(scenarioTurns)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5" />
                  End & Debrief
                </button>
              </div>
            </div>

            {/* Prior Live Turns */}
            {scenarioTurns.length > 0 && (
              <div className="space-y-3">
                {scenarioTurns.map((t, idx) => (
                  <div
                    key={t.id}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500">
                      <span>
                        Turn {idx + 1} · {t.stakeholderRole}
                      </span>
                      <span>{t.timestamp}</span>
                    </div>
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      Alert: {t.injectAlert}
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t.prompt}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg">
                      {t.userResponse}
                    </p>
                    {t.liveFeedback && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-300">
                        Live Evaluator Note: {t.liveFeedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Active Live Escalation Card */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              {scoringLoading ? (
                <div className="py-10 text-center space-y-3">
                  <Loader2 className="w-7 h-7 animate-spin accent-text mx-auto" />
                  <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Generating Full Scenario Debrief & STAR Scripts…
                  </div>
                </div>
              ) : sessionLoading || !currentTurn ? (
                <div className="py-8 text-center space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin accent-text mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Evaluating your response and injecting the next live stakeholder escalation…
                  </p>
                </div>
              ) : (
                <>
                  {/* Incoming Escalation Banner */}
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-mono-num uppercase tracking-wide font-semibold text-amber-800 dark:text-amber-300">
                        Incoming Live Event · {currentTurn.stakeholderRole}
                      </div>
                      <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                        {currentTurn.injectAlert}
                      </p>
                    </div>
                  </div>

                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {currentTurn.prompt}
                  </h3>

                  {scenarioCoachingTip && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 accent-soft-bg px-3 py-2 rounded-lg">
                      <strong className="accent-text">Live Signal Hint:</strong> {scenarioCoachingTip}{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        (PwC Two-Way STAR: clarify ambiguous constraints first, then state &quot;I + verb&quot; + metric.)
                      </span>
                    </p>
                  )}

                  <form onSubmit={handleSubmitScenarioTurn} className="space-y-3">
                    <textarea
                      rows={5}
                      value={answerDraft + (interimTranscript ? ` ${interimTranscript}` : '')}
                      onChange={(e) => {
                        setInterimTranscript('');
                        setAnswerDraft(e.target.value);
                      }}
                      placeholder="Respond directly to the stakeholder as you would live on a call — clarify if needed, then state your immediate action, trade-off, and verification metric..."
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 leading-relaxed resize-y accent-ring"
                    />
                    <LexiconCoachBar
                      text={answerDraft}
                      targetRole={profile.targetRole}
                      contextLabel="Live STAR Ownership Verbs & Domain Terms"
                      compact
                      onInsertToken={(tok) =>
                        setAnswerDraft((prev) => (prev.trim() ? `${prev.trim()} I ${tok.toLowerCase()} ` : `I ${tok.toLowerCase()} `))
                      }
                    />
                    <SpeechDeliveryCoachBar
                      text={answerDraft + (interimTranscript ? ` ${interimTranscript}` : '')}
                      elapsedSeconds={turnElapsedSec}
                      isListening={isListening}
                      compact
                    />

                    {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {speechSupported ? (
                        <button
                          type="button"
                          onClick={toggleVoiceInput}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap ${
                            isListening
                              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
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
                              <Mic className="w-3.5 h-3.5" />
                              Respond by Voice
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Type your response above.</span>
                      )}

                      <button
                        type="submit"
                        disabled={!answerDraft.trim() || sessionLoading || scoringLoading}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white accent-bg rounded-xl disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="w-4 h-4" />
                        {currentScenarioTurnNum >= TOTAL_SCENARIO_TURNS
                          ? 'Submit Final Response & Debrief'
                          : 'Send Live Response'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>

          {/* Right Column: Live 4-Axis Signal Meter + Scenario Brief */}
          <div
            className={`lg:col-span-4 min-w-0 space-y-4 ${
              liveMobilePane === 'signals' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 accent-text" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Live Interview Signal Meter
                </h3>
              </div>

              {(
                [
                  { label: 'Decision Clarity', val: liveSignals.decisionClarity },
                  { label: 'Technical Depth', val: liveSignals.technicalDepth },
                  { label: 'Stakeholder Composure', val: liveSignals.stakeholderComposure },
                  { label: 'Trade-off Rigor', val: liveSignals.tradeoffRigor },
                ] as const
              ).map((sig) => (
                <div key={sig.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{sig.label}</span>
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      {sig.val}/100
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        sig.val >= 75
                          ? 'bg-emerald-500'
                          : sig.val >= 55
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, sig.val))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-500">
                Scenario Context Brief
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeScenarioBrief}
              </p>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ================= MODE 2B: INTERACTIVE 6-QUESTION SIMULATOR ================= */}
      {mode === 'session' && (
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 flex-1 min-w-[200px]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {TRACK_OPTIONS.find((t) => t.id === track)?.label} ·{' '}
                  {difficulty === 'senior' ? 'Senior / Bar-Raiser' : 'Beginner / Warm-Up'}
                </span>
                <span className="font-mono-num text-slate-500 dark:text-slate-400">
                  Question {currentQNum} of {TOTAL_QUESTIONS}
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full accent-bg transition-all duration-300"
                  style={{ width: `${(currentQNum / TOTAL_QUESTIONS) * 100}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              disabled={history.length < 2 || scoringLoading || sessionLoading}
              onClick={() => finalizeReport(history)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              {scoringLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Scoring…
                </>
              ) : (
                <>
                  <Award className="w-3.5 h-3.5" />
                  Finish & Score Now
                </>
              )}
            </button>
          </div>

          {history.length > 0 && (
            <div className="space-y-3">
              {history.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 opacity-85"
                >
                  <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                    Q{idx + 1}
                    {item.isFollowUp ? ' · Follow-Up Probe' : ''}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.question}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            {scoringLoading ? (
              <div className="py-10 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin accent-text mx-auto" />
                <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Compiling Your Hire Readiness Report & STAR Story Rewrites…
                </div>
              </div>
            ) : sessionLoading ? (
              <div className="py-8 text-center space-y-2">
                <Loader2 className="w-6 h-6 animate-spin accent-text mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Interviewer is reviewing your answer and preparing Question {currentQNum}…
                </p>
              </div>
            ) : (
              <>
                {interviewerReaction && (
                  <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Interviewer Reaction
                    </div>
                    <p>{interviewerReaction}</p>
                    {depthCheckNote && (
                      <p className="text-[11px] accent-text font-medium">{depthCheckNote}</p>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-mono-num accent-text">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>
                      Question {currentQNum} of {TOTAL_QUESTIONS}
                      {currentIsFollowUp ? ' · Adaptive Follow-Up' : ''}
                    </span>
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {currentQuestion}
                  </h2>
                </div>

                {focusTip && (
                  <div className="text-xs text-slate-600 dark:text-slate-300 accent-soft-bg p-3 rounded-lg space-y-1">
                    <div>
                      <span className="font-semibold accent-text">Coach Tip: </span>
                      {focusTip}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      PwC STAR Two-Way Standard: Ask clarifying questions if scope is ambiguous, keep Situation/Task brief, and anchor Action/Result with &quot;I + active verb&quot; and numeric outcomes.
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmitAnswer} className="space-y-3 pt-1">
                  <textarea
                    rows={5}
                    value={answerDraft + (interimTranscript ? ` ${interimTranscript}` : '')}
                    onChange={(e) => {
                      setInterimTranscript('');
                      setAnswerDraft(e.target.value);
                    }}
                    placeholder="Type your response or click Speak Answer to dictate aloud using your microphone..."
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 leading-relaxed resize-y accent-ring"
                  />
                  <LexiconCoachBar
                    text={answerDraft}
                    targetRole={profile.targetRole}
                    contextLabel="STAR Action Verb, Domain Keyword & Metric Check"
                    compact
                    onInsertToken={(tok) =>
                      setAnswerDraft((prev) => (prev.trim() ? `${prev.trim()} I ${tok.toLowerCase()} ` : `I ${tok.toLowerCase()} `))
                    }
                  />
                  <SpeechDeliveryCoachBar
                    text={answerDraft + (interimTranscript ? ` ${interimTranscript}` : '')}
                    elapsedSeconds={turnElapsedSec}
                    isListening={isListening}
                    compact={false}
                  />

                  {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      {speechSupported ? (
                        <button
                          type="button"
                          onClick={toggleVoiceInput}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                            isListening
                              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isListening ? (
                            <>
                              <MicOff className="w-3.5 h-3.5" />
                              Stop Dictation
                            </>
                          ) : (
                            <>
                              <Mic className="w-3.5 h-3.5" />
                              Speak Answer (Voice)
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Voice dictation unavailable in this browser — type your answer above.
                        </span>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={!answerDraft.trim() || sessionLoading || scoringLoading}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white accent-bg rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="w-4 h-4" />
                      {currentQNum >= TOTAL_QUESTIONS
                        ? 'Submit Final Answer & Score'
                        : 'Submit Answer'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= MODE 3: READINESS REPORT & STAR STORY TRANSFORMER ================= */}
      {mode === 'report' && activeReport && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-5">
                <div className="text-center">
                  <div
                    className={`font-display text-4xl font-bold font-mono-num ${
                      activeReport.readinessScore >= 75
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : activeReport.readinessScore >= 55
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {activeReport.readinessScore}
                    <span className="text-lg text-slate-400">/100</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    Hire Readiness
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-mono-num accent-text font-semibold">
                    {activeReport.committeeVerdict} · {getTrackLabel(activeReport)}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
                    {activeReport.executiveSummary}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadReportMarkdown(activeReport)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .md
                </button>
                <button
                  type="button"
                  onClick={() => setMode('setup')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  New Session
                </button>
              </div>
            </div>

            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full ${
                  activeReport.readinessScore >= 75
                    ? 'bg-emerald-500'
                    : activeReport.readinessScore >= 55
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                }`}
                style={{ width: `${activeReport.readinessScore}%` }}
              />
            </div>
          </div>

          {sessionDeliveryMetrics && (
            <SpeechDeliverySummaryCard metrics={sessionDeliveryMetrics} />
          )}

          <div className="auto-grid gap-6">
            <div className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                What Landed Well
              </h3>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {activeReport.strengths.map((s, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {s}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Blind Spots & Communication Critique
              </h3>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {activeReport.blindSpotsCritique.map((c, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {c}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              STAR / CAR Story Transformer
            </h2>
            {activeReport.starRewrites.map((sr, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                    Question {idx + 1}
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {sr.question}
                  </h3>
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Critique: {sr.critique}
                  </p>
                </div>

                <div className="auto-grid-sm gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                      Situation
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{sr.situation}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Task</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{sr.task}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Action</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{sr.action}</p>
                  </div>
                  <div className="p-3 rounded-lg accent-soft-bg border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold accent-text mb-1">Quantified Result</div>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{sr.result}</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Polished Spoken Script (Rehearse Aloud)
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(`star-${idx}`, sr.polishedScript)}
                      className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                    >
                      {copiedKey === `star-${idx}` ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === `star-${idx}` ? 'Copied' : 'Copy Script'}
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed italic">
                    “{sr.polishedScript}”
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
