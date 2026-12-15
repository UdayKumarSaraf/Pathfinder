import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Sparkles,
  Loader2,
  Star,
  Plus,
  Trash2,
  Volume2,
  Music,
  Upload,
  Clock,
  BookmarkPlus,
  Headphones,
  Check,
  Edit3,
} from 'lucide-react';
import {
  MindsetAffirmation,
  MindsetStudioState,
  SoundscapePreset,
  WorkspaceProfile,
} from '../types';
import { generateMindsetSessionWithAI } from '../services/aiClient';
import { MindsetAmbienceEngine, splitScriptForSpeech } from '../utils/mindsetAudioEngine';
import { uid } from '../utils/workspaceHelpers';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { InterlinkStripItem, ResumeInterlinkStrip } from './ResumeInterlinkStrip';

interface MindsetStudioViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
}

type AudioTrackSource = 'affirmations' | 'favorites' | 'visualization' | 'calm-reset';

const SOUNDSCAPE_PRESETS: { id: SoundscapePreset; label: string; desc: string }[] = [
  { id: 'ambient-pad', label: 'Warm Ambient Pad', desc: 'Slow-blooming Cmaj9 harmonic drone' },
  { id: 'rain', label: 'Gentle Rain / Pink Noise', desc: 'Soft filtered pink-noise rainfall' },
  { id: 'binaural', label: 'Calm Binaural Focus', desc: '10 Hz Alpha stereo tone (best with headphones)' },
  { id: 'local-file', label: 'Local Audio File', desc: 'Play your own .mp3 / .wav from disk' },
  { id: 'silent', label: 'Voice Only', desc: 'No background soundscape' },
];

const TIMER_OPTIONS: (1 | 3 | 5)[] = [1, 3, 5];

function formatTimer(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getDefaultMindset(profile: WorkspaceProfile): MindsetStudioState {
  return (
    profile.mindset ?? {
      affirmations: [],
      visualizationTitle: '',
      visualizationMilestone: '',
      visualizationScript: '',
      visualizationFavorite: false,
      savedVisualizations: [],
      calmResetScript: '',
      preferredPreset: 'ambient-pad',
      speakingRate: 0.9,
      voiceVolume: 0.9,
      ambienceVolume: 0.35,
      sessionMinutes: 3,
    }
  );
}

export function MindsetStudioView({ profile, onUpdateProfile }: MindsetStudioViewProps) {
  const mindset = getDefaultMindset(profile);
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  // Generator state
  const [milestoneFocus, setMilestoneFocus] = useState(mindset.visualizationMilestone || '');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Affirmations editing & custom add
  const [filterFavorites, setFilterFavorites] = useState(false);
  const [customAffText, setCustomAffText] = useState('');
  const [customAffCategory, setCustomAffCategory] = useState('Personal Anchor');
  const [editingAffId, setEditingAffId] = useState<string | null>(null);
  const [editingAffText, setEditingAffText] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Audio player state
  const [trackSource, setTrackSource] = useState<AudioTrackSource>('visualization');
  const [playState, setPlayState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [localFileUrl, setLocalFileUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(mindset.sessionMinutes * 60);
  const [breathTick, setBreathTick] = useState<number>(0); // 0..11s cycle: 0-3 Inhale, 4-5 Hold, 6-11 Exhale
  const [activeChunkText, setActiveChunkText] = useState<string>('');

  const ambienceRef = useRef<MindsetAmbienceEngine | null>(null);
  const speechQueueRef = useRef<string[]>([]);
  const speechIdxRef = useRef<number>(0);
  const playbackSessionIdRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const updateMindset = useCallback(
    (updater: (prev: MindsetStudioState) => MindsetStudioState) => {
      onUpdateProfile((prev) => ({
        ...prev,
        mindset: updater(getDefaultMindset(prev)),
        updatedAt: new Date().toISOString(),
      }));
    },
    [onUpdateProfile]
  );

  // Keep milestone input synced when switching workspaces
  useEffect(() => {
    setMilestoneFocus(mindset.visualizationMilestone || '');
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep countdown reset when timer preset changes while idle
  useEffect(() => {
    if (playState === 'idle') {
      setSecondsLeft(mindset.sessionMinutes * 60);
    }
  }, [mindset.sessionMinutes, playState]);

  // Initialize Web Audio ambience engine & dispose on unmount
  useEffect(() => {
    const engine = new MindsetAmbienceEngine();
    ambienceRef.current = engine;
    return () => {
      playbackSessionIdRef.current += 1;
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
      engine.dispose();
    };
  }, [speechSupported]);

  // Revoke local audio object URL on change/unmount
  useEffect(() => {
    return () => {
      if (localFileUrl) {
        URL.revokeObjectURL(localFileUrl);
      }
    };
  }, [localFileUrl]);

  // Load browser speechSynthesis voices
  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length === 0) return;
      const sorted = [...list].sort((a, b) => {
        const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
        const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
        if (aEn !== bEn) return aEn - bEn;
        return a.name.localeCompare(b.name);
      });
      setVoices(sorted);
      setSelectedVoiceUri((curr) => {
        if (curr && sorted.some((v) => v.voiceURI === curr)) return curr;
        const preferred =
          sorted.find(
            (v) =>
              v.lang.toLowerCase().startsWith('en') &&
              /natural|samantha|google us english|aria|serena|daniel|karen/i.test(v.name)
          ) || sorted[0];
        return preferred?.voiceURI || '';
      });
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [speechSupported]);

  // Live background ambience volume adjustment
  useEffect(() => {
    ambienceRef.current?.setVolume(mindset.ambienceVolume);
  }, [mindset.ambienceVolume]);

  const stopSession = useCallback(() => {
    playbackSessionIdRef.current += 1;
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    ambienceRef.current?.stop();
    setPlayState('idle');
    setActiveChunkText('');
    setBreathTick(0);
    setSecondsLeft(mindset.sessionMinutes * 60);
  }, [mindset.sessionMinutes, speechSupported]);

  // Session countdown timer + breathing circle pacing (1s tick while playing)
  useEffect(() => {
    if (playState !== 'playing') return;
    const interval = window.setInterval(() => {
      setBreathTick((t) => (t + 1) % 12);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          stopSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [playState, stopSession]);

  const buildNarrationText = useCallback(
    (source: AudioTrackSource): string => {
      if (source === 'calm-reset') {
        return mindset.calmResetScript;
      }
      if (source === 'visualization') {
        return mindset.visualizationScript;
      }
      const list =
        source === 'favorites'
          ? mindset.affirmations.filter((a) => a.favorite)
          : mindset.affirmations;
      const items = list.length > 0 ? list : mindset.affirmations;
      return items.map((a) => a.text).join(' ... ');
    },
    [mindset.affirmations, mindset.calmResetScript, mindset.visualizationScript]
  );

  const speakChunkAt = useCallback(
    (index: number, sessionId: number) => {
      if (!speechSupported || playbackSessionIdRef.current !== sessionId) return;
      const queue = speechQueueRef.current;
      if (index >= queue.length) {
        setActiveChunkText('Narration complete — resting with background soundscape until timer ends.');
        return;
      }

      const chunk = queue[index];
      speechIdxRef.current = index;
      setActiveChunkText(chunk);

      const utterance = new SpeechSynthesisUtterance(chunk);
      const chosenVoice = voices.find((v) => v.voiceURI === selectedVoiceUri);
      if (chosenVoice) utterance.voice = chosenVoice;
      utterance.rate = mindset.speakingRate;
      utterance.volume = mindset.voiceVolume;
      utterance.pitch = 0.98;

      utterance.onend = () => {
        if (playbackSessionIdRef.current !== sessionId) return;
        window.setTimeout(() => {
          if (playbackSessionIdRef.current === sessionId) {
            speakChunkAt(index + 1, sessionId);
          }
        }, 550);
      };

      utterance.onerror = () => {
        // Ignore cancellation errors on stop/restart
      };

      window.speechSynthesis.speak(utterance);
    },
    [mindset.speakingRate, mindset.voiceVolume, selectedVoiceUri, speechSupported, voices]
  );

  const startPlayback = useCallback(
    (overrideText?: string, overrideMinutes?: 1 | 3 | 5) => {
      const sessionId = playbackSessionIdRef.current + 1;
      playbackSessionIdRef.current = sessionId;

      if (speechSupported) {
        window.speechSynthesis.cancel();
      }

      const minutes = overrideMinutes ?? mindset.sessionMinutes;
      setSecondsLeft(minutes * 60);
      setBreathTick(0);

      // Start Web Audio background soundscape
      ambienceRef.current?.start(
        mindset.preferredPreset,
        mindset.ambienceVolume,
        localFileUrl
      );

      // Start chunked browser SpeechSynthesis narration
      const fullText = overrideText ?? buildNarrationText(trackSource);
      const chunks = splitScriptForSpeech(fullText);
      speechQueueRef.current = chunks;
      speechIdxRef.current = 0;

      setPlayState('playing');
      if (speechSupported && chunks.length > 0 && mindset.voiceVolume > 0) {
        speakChunkAt(0, sessionId);
      } else {
        setActiveChunkText(chunks[0] || '');
      }
    },
    [
      buildNarrationText,
      localFileUrl,
      mindset.ambienceVolume,
      mindset.preferredPreset,
      mindset.sessionMinutes,
      mindset.voiceVolume,
      speakChunkAt,
      speechSupported,
      trackSource,
    ]
  );

  const handleTogglePlayPause = () => {
    if (playState === 'idle') {
      startPlayback();
      return;
    }
    if (playState === 'playing') {
      if (speechSupported) window.speechSynthesis.pause();
      ambienceRef.current?.pause();
      setPlayState('paused');
    } else {
      if (speechSupported) window.speechSynthesis.resume();
      ambienceRef.current?.resume();
      setPlayState('playing');
    }
  };

  const handlePresetChange = (preset: SoundscapePreset) => {
    updateMindset((prev) => ({ ...prev, preferredPreset: preset }));
    if (playState === 'playing') {
      ambienceRef.current?.start(preset, mindset.ambienceVolume, localFileUrl);
    }
  };

  const handleLocalFilePick = (file: File) => {
    if (localFileUrl) URL.revokeObjectURL(localFileUrl);
    const url = URL.createObjectURL(file);
    setLocalFileUrl(url);
    setLocalFileName(file.name);
    updateMindset((prev) => ({ ...prev, preferredPreset: 'local-file' }));
    if (playState === 'playing') {
      ambienceRef.current?.start('local-file', mindset.ambienceVolume, url);
    }
  };

  const handleGenerateMindset = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setGenError(null);
    try {
      const res = await generateMindsetSessionWithAI({
        milestoneFocus: milestoneFocus.trim(),
        profile,
      });
      updateMindset((prev) => {
        const preservedCustom = prev.affirmations.filter((a) => a.custom);
        const generatedAffs: MindsetAffirmation[] = (res.affirmations || []).map((a) => ({
          id: uid('aff'),
          text: a.text,
          category: a.category || 'Confidence',
          favorite: false,
        }));
        return {
          ...prev,
          affirmations: [...generatedAffs, ...preservedCustom],
          visualizationTitle: res.visualizationTitle || prev.visualizationTitle,
          visualizationMilestone: milestoneFocus.trim() || prev.visualizationMilestone,
          visualizationScript: res.visualizationScript || prev.visualizationScript,
          visualizationFavorite: false,
          calmResetScript: res.calmResetScript || prev.calmResetScript,
        };
      });
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate personalized mindset session.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddCustomAffirmation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customAffText.trim()) return;
    const item: MindsetAffirmation = {
      id: uid('aff'),
      text: customAffText.trim(),
      category: customAffCategory.trim() || 'Custom',
      favorite: true,
      custom: true,
    };
    updateMindset((prev) => ({
      ...prev,
      affirmations: [item, ...prev.affirmations],
    }));
    setCustomAffText('');
  };

  const handleSaveVisualizationSnapshot = () => {
    updateMindset((prev) => ({
      ...prev,
      visualizationFavorite: true,
      savedVisualizations: [
        {
          id: uid('vis'),
          title: prev.visualizationTitle || 'Saved Visualization',
          milestoneFocus: prev.visualizationMilestone,
          script: prev.visualizationScript,
          favorite: true,
          createdAt: new Date().toISOString(),
        },
        ...prev.savedVisualizations,
      ],
    }));
    setSavedNotice('Saved to Favorites');
    window.setTimeout(() => setSavedNotice(null), 2000);
  };

  // Breathing circle phase (0-3 Inhale, 4-5 Hold, 6-11 Exhale)
  const breathPhase = useMemo(() => {
    if (playState !== 'playing') {
      return { label: playState === 'paused' ? 'Paused' : 'Ready to breathe', scale: 1 };
    }
    if (breathTick < 4) {
      return { label: 'Inhale slowly (4s)', scale: 1.24 };
    }
    if (breathTick < 6) {
      return { label: 'Hold gently (2s)', scale: 1.24 };
    }
    return { label: 'Exhale longer (6s)', scale: 0.92 };
  }, [playState, breathTick]);

  const displayedAffirmations = filterFavorites
    ? mindset.affirmations.filter((a) => a.favorite)
    : mindset.affirmations;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Mindset, Affirmations & Visualization Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Grounded confidence scripts paired with browser voice narration and synthesized peaceful soundscapes — 100% free and offline-ready.
          </p>
        </div>

        {/* Quick 60-Second Calm Reset Button */}
        <button
          type="button"
          onClick={() => {
            setTrackSource('calm-reset');
            updateMindset((prev) => ({ ...prev, sessionMinutes: 1 }));
            startPlayback(mindset.calmResetScript, 1);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-xl transition-colors whitespace-nowrap self-start lg:self-auto"
        >
          <Headphones className="w-4 h-4" />
          Start 60-Second Calm Reset
        </button>
      </div>

      {/* Resume-Linked Mindset & Confidence Suggestions (Optional & User-Controlled) */}
      {(() => {
        const dismissed = new Set(interlinkBundle.settings.dismissedSuggestionIds);
        const ma = interlinkBundle.mindsetAutofill;
        const existingAffTexts = new Set(
          mindset.affirmations.map((a) => a.text.trim().toLowerCase())
        );

        const mindsetItems: InterlinkStripItem[] = [];

        if (ma.milestoneFocus && !dismissed.has('mindset-milestone-focus')) {
          const isApplied =
            milestoneFocus.trim().toLowerCase() === ma.milestoneFocus.trim().toLowerCase();
          mindsetItems.push({
            id: 'mindset-milestone-focus',
            title: `Visualization Milestone: ${ma.milestoneFocus}`,
            detail:
              'Sets your visualization focus to your current career goal from Profile Studio so your generated audio script matches your active target.',
            meta: 'Updates milestone focus only — keeps your saved scripts intact',
            applied: isApplied,
            actionLabel: 'Use Milestone Focus',
            onApply: () => {
              setMilestoneFocus(ma.milestoneFocus);
              updateMindset((prev) => ({
                ...prev,
                visualizationMilestone: ma.milestoneFocus,
              }));
            },
          });
        }

        ma.affirmations.forEach((aff) => {
          if (dismissed.has(aff.id)) return;
          const alreadyAdded = existingAffTexts.has(aff.text.trim().toLowerCase());
          mindsetItems.push({
            id: aff.id,
            title: aff.category,
            detail: aff.text,
            meta: 'Grounded in your linked resume & target role',
            applied: alreadyAdded,
            actionLabel: 'Add Affirmation',
            onApply: () => {
              updateMindset((prev) => {
                if (
                  prev.affirmations.some(
                    (a) => a.text.trim().toLowerCase() === aff.text.trim().toLowerCase()
                  )
                ) {
                  return prev;
                }
                const nextAff: MindsetAffirmation = {
                  id: uid('aff'),
                  text: aff.text,
                  category: aff.category,
                  favorite: false,
                };
                return {
                  ...prev,
                  affirmations: [nextAff, ...prev.affirmations],
                };
              });
            },
          });
        });

        const applyAllMindset = () => {
          if (ma.milestoneFocus) {
            setMilestoneFocus(ma.milestoneFocus);
          }
          updateMindset((prev) => {
            const seen = new Set(prev.affirmations.map((a) => a.text.trim().toLowerCase()));
            const additions: MindsetAffirmation[] = [];
            for (const aff of ma.affirmations) {
              if (!dismissed.has(aff.id) && !seen.has(aff.text.trim().toLowerCase())) {
                additions.push({
                  id: uid('aff'),
                  text: aff.text,
                  category: aff.category,
                  favorite: false,
                });
                seen.add(aff.text.trim().toLowerCase());
              }
            }
            return {
              ...prev,
              visualizationMilestone: ma.milestoneFocus || prev.visualizationMilestone,
              affirmations: [...additions, ...prev.affirmations],
            };
          });
        };

        return (
          <ResumeInterlinkStrip
            profile={profile}
            bundle={interlinkBundle}
            onUpdateProfile={onUpdateProfile}
            featureLabel="Mindset"
            subtitle="Career-grounded visualization focus and affirmations synced from your resume — keep or edit freely"
            items={mindsetItems}
            onApplyAll={applyAllMindset}
            applyAllLabel="Add All to Mindset"
          />
        );
      })()}

      {/* ================= DUAL-LAYER AUDIO PLAYER & BREATHING SANCTUARY ================= */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Breathing Circle + Countdown + Transport */}
          <div className="lg:col-span-5 flex flex-col items-center text-center space-y-5 py-2">
            {/* Breathing-Pace Circle Animation */}
            <div className="relative w-44 h-44 flex items-center justify-center">
              {/* Outer soft aura ring */}
              <div
                className="absolute inset-3 rounded-full accent-soft-bg border accent-border transition-transform ease-in-out"
                style={{
                  transform: `scale(${breathPhase.scale})`,
                  transitionDuration: playState === 'playing' ? '3200ms' : '500ms',
                  opacity: playState === 'playing' ? 0.9 : 0.45,
                }}
              />
              {/* Inner core circle */}
              <div
                className="relative z-10 w-32 h-32 rounded-full bg-white dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center px-3 shadow-xs transition-transform ease-in-out"
                style={{
                  transform: `scale(${playState === 'playing' ? (breathPhase.scale + 1) / 2 : 1})`,
                  transitionDuration: playState === 'playing' ? '3200ms' : '500ms',
                }}
              >
                <span className="font-display text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                  {formatTimer(secondsLeft)}
                </span>
                <span className="text-[11px] font-medium accent-text mt-1 leading-tight">
                  {breathPhase.label}
                </span>
              </div>
            </div>

            {/* What to narrate */}
            <div className="inline-flex flex-wrap justify-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              {(
                [
                  { id: 'visualization', label: '2-Min Visualization' },
                  { id: 'affirmations', label: 'All Affirmations' },
                  { id: 'favorites', label: 'Favorites Only' },
                  { id: 'calm-reset', label: '60s Calm Reset' },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    setTrackSource(src.id);
                    if (src.id === 'calm-reset') {
                      updateMindset((prev) => ({ ...prev, sessionMinutes: 1 }));
                    }
                    if (playState !== 'idle') {
                      stopSession();
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    trackSource === src.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>

            {/* Play / Pause / Stop Controls */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleTogglePlayPause}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white accent-bg rounded-xl transition-colors whitespace-nowrap"
              >
                {playState === 'playing' ? (
                  <>
                    <Pause className="w-4 h-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    {playState === 'paused' ? 'Resume' : 'Begin Session'}
                  </>
                )}
              </button>
              {playState !== 'idle' && (
                <button
                  type="button"
                  onClick={stopSession}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop
                </button>
              )}
            </div>

            {activeChunkText && (
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md leading-relaxed italic">
                “{activeChunkText}”
              </p>
            )}
          </div>

          {/* Right: Dual-Layer Audio Mixer (Voice + Web Audio Soundscape + Timer) */}
          <div className="lg:col-span-7 space-y-5 lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-6">
            {/* Session Timer */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Clock className="w-4 h-4 accent-text" />
                Session Timer
              </div>
              <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                {TIMER_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      updateMindset((prev) => ({ ...prev, sessionMinutes: mins }));
                      setSecondsLeft(mins * 60);
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-medium font-mono-num transition-colors ${
                      mindset.sessionMinutes === mins
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            {/* Layer 1: Voice Narration Controls */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 accent-text" />
                  Layer 1: Voice Narration (Browser SpeechSynthesis)
                </span>
                {!speechSupported && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400">
                    Unavailable in this browser
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Narrator Voice
                  </label>
                  <select
                    value={selectedVoiceUri}
                    onChange={(e) => setSelectedVoiceUri(e.target.value)}
                    disabled={!speechSupported || voices.length === 0}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                  >
                    {voices.length === 0 ? (
                      <option value="">System Default Voice</option>
                    ) : (
                      voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <span>Calm Pace (0.85x–0.95x recommended)</span>
                    <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                      {mindset.speakingRate.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.1}
                    step={0.05}
                    value={mindset.speakingRate}
                    onChange={(e) =>
                      updateMindset((prev) => ({
                        ...prev,
                        speakingRate: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  <span>Voice Volume</span>
                  <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                    {Math.round(mindset.voiceVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mindset.voiceVolume}
                  onChange={(e) =>
                    updateMindset((prev) => ({
                      ...prev,
                      voiceVolume: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            {/* Layer 2: Built-in Web Audio Peaceful Soundscape */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 accent-text" />
                  Layer 2: Peaceful Background Soundscape (Web Audio API)
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Load Local Audio (.mp3)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLocalFilePick(f);
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {SOUNDSCAPE_PRESETS.map((p) => {
                  const active = mindset.preferredPreset === p.id;
                  const disabled = p.id === 'local-file' && !localFileUrl;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (p.id === 'local-file' && !localFileUrl) {
                          fileInputRef.current?.click();
                          return;
                        }
                        handlePresetChange(p.id);
                      }}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'accent-border accent-soft-bg'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {p.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {p.id === 'local-file' && localFileName
                          ? localFileName
                          : disabled
                            ? 'Click to pick local .mp3'
                            : p.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  <span>Background Ambience Volume</span>
                  <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                    {Math.round(mindset.ambienceVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mindset.ambienceVolume}
                  onChange={(e) =>
                    updateMindset((prev) => ({
                      ...prev,
                      ambienceVolume: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= AI GENERATOR BAR ================= */}
      <form
        onSubmit={handleGenerateMindset}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <div className="flex flex-col md:flex-row md:items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Personalize for Your Upcoming Milestone or Moment
            </label>
            <input
              type="text"
              value={milestoneFocus}
              onChange={(e) => setMilestoneFocus(e.target.value)}
              placeholder="e.g. Walking calmly into tomorrow's Hiring Manager interview and framing my career transition clearly"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white accent-bg rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating Scripts…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Regenerate with AI
              </>
            )}
          </button>
        </div>
        {genError && <p className="text-xs text-red-600 dark:text-red-400">{genError}</p>}
      </form>

      {/* ================= LOWER TWO-COLUMN: AFFIRMATIONS & 2-MIN VISUALIZATION ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Grounded Confidence Affirmations */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Grounded Confidence Affirmations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Edit any line, star your favorites, or add your own personal anchors.
              </p>
            </div>
            <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setFilterFavorites(false)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                  !filterFavorites
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                All ({mindset.affirmations.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterFavorites(true)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                  filterFavorites
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Favorites ({mindset.affirmations.filter((a) => a.favorite).length})
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {displayedAffirmations.map((aff, idx) => {
              const isEditing = editingAffId === aff.id;
              return (
                <div
                  key={aff.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                      0{idx + 1} · {aff.category}
                      {aff.custom ? ' · Custom' : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Read this affirmation aloud"
                        onClick={() => startPlayback(aff.text, 1)}
                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title={aff.favorite ? 'Remove from favorites' : 'Save as favorite'}
                        onClick={() =>
                          updateMindset((prev) => ({
                            ...prev,
                            affirmations: prev.affirmations.map((item) =>
                              item.id === aff.id ? { ...item, favorite: !item.favorite } : item
                            ),
                          }))
                        }
                        className={`p-1.5 rounded ${
                          aff.favorite
                            ? 'text-amber-500'
                            : 'text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${aff.favorite ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        title="Edit affirmation"
                        onClick={() => {
                          setEditingAffId(aff.id);
                          setEditingAffText(aff.text);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete affirmation"
                        onClick={() =>
                          updateMindset((prev) => ({
                            ...prev,
                            affirmations: prev.affirmations.filter((item) => item.id !== aff.id),
                          }))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-500 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={editingAffText}
                        onChange={(e) => setEditingAffText(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingAffId(null)}
                          className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingAffText.trim()) {
                              updateMindset((prev) => ({
                                ...prev,
                                affirmations: prev.affirmations.map((item) =>
                                  item.id === aff.id
                                    ? { ...item, text: editingAffText.trim() }
                                    : item
                                ),
                              }));
                            }
                            setEditingAffId(null);
                          }}
                          className="px-3 py-1 text-xs font-medium text-white accent-bg rounded-md"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {aff.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Custom Affirmation */}
          <form
            onSubmit={handleAddCustomAffirmation}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Write Your Own Custom Affirmation
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customAffCategory}
                onChange={(e) => setCustomAffCategory(e.target.value)}
                placeholder="Label (e.g. Pre-Call)"
                className="sm:w-36 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />
              <input
                type="text"
                value={customAffText}
                onChange={(e) => setCustomAffText(e.target.value)}
                placeholder="I bring calm focus and proven skill into every room I enter..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />
              <button
                type="submit"
                disabled={!customAffText.trim()}
                className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-medium text-white accent-bg rounded-lg disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>
        </div>

        {/* Right: Editable 2-Minute Guided Visualization Script + Saved Favorites */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                2-Minute Guided Visualization Script
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Edit any sentence directly — your changes auto-save locally and update narration immediately.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveVisualizationSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {savedNotice ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  {savedNotice}
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save Favorite
                </>
              )}
            </button>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <input
              type="text"
              value={mindset.visualizationTitle}
              onChange={(e) =>
                updateMindset((prev) => ({ ...prev, visualizationTitle: e.target.value }))
              }
              className="w-full font-display text-base font-semibold text-slate-900 dark:text-slate-100 bg-transparent border-b border-slate-200 dark:border-slate-800 pb-2 outline-none focus:border-slate-400"
            />
            <textarea
              rows={13}
              value={mindset.visualizationScript}
              onChange={(e) =>
                updateMindset((prev) => ({ ...prev, visualizationScript: e.target.value }))
              }
              className="w-full px-3.5 py-3 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 leading-relaxed resize-y accent-ring"
            />
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-num">
                {mindset.visualizationScript.trim().split(/\s+/).filter(Boolean).length} words (~2 min at 0.90x)
              </span>
              <button
                type="button"
                onClick={() => {
                  setTrackSource('visualization');
                  startPlayback(mindset.visualizationScript, mindset.sessionMinutes);
                }}
                className="inline-flex items-center gap-1.5 font-semibold accent-text hover:underline"
              >
                <Play className="w-3.5 h-3.5" />
                Play Visualization Now
              </button>
            </div>
          </div>

          {/* Saved Favorite Visualizations */}
          {mindset.savedVisualizations.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Saved Visualization Favorites ({mindset.savedVisualizations.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {mindset.savedVisualizations.map((sv) => (
                  <div key={sv.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sv.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {sv.milestoneFocus || new Date(sv.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateMindset((prev) => ({
                            ...prev,
                            visualizationTitle: sv.title,
                            visualizationMilestone: sv.milestoneFocus,
                            visualizationScript: sv.script,
                          }))
                        }
                        className="text-xs font-medium accent-text hover:underline"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateMindset((prev) => ({
                            ...prev,
                            savedVisualizations: prev.savedVisualizations.filter(
                              (item) => item.id !== sv.id
                            ),
                          }))
                        }
                        aria-label="Delete saved visualization"
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
