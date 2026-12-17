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
  Globe,
  Languages,
  AlertCircle,
} from 'lucide-react';
import {
  MindsetAffirmation,
  MindsetStudioState,
  MindsetVoiceName,
  SoundscapePreset,
  WorkspaceProfile,
} from '../types';
import {
  generateMindsetSessionWithAI,
  synthesizeMindsetSpeechWithAI,
  translateMindsetSessionWithAI,
} from '../services/aiClient';
import { MindsetAmbienceEngine, splitScriptForSpeech } from '../utils/mindsetAudioEngine';
import { uid } from '../utils/workspaceHelpers';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { InterlinkStripItem, ResumeInterlinkStrip } from './ResumeInterlinkStrip';

interface MindsetStudioViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
}

type AudioTrackSource = 'affirmations' | 'favorites' | 'visualization' | 'calm-reset';

interface LanguageOption {
  code: string;
  label: string;
  nativeName: string;
}

const MINDSET_LANGUAGES: LanguageOption[] = [
  { code: 'en-US', label: 'English (US)', nativeName: 'English' },
  { code: 'en-GB', label: 'English (UK)', nativeName: 'English (UK)' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)', nativeName: 'हिन्दी' },
  { code: 'te-IN', label: 'Telugu (తెలుగు)', nativeName: 'తెలుగు' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்)', nativeName: 'தமிழ்' },
  { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml-IN', label: 'Malayalam (മലയാളം)', nativeName: 'മലയാളം' },
  { code: 'mr-IN', label: 'Marathi (मराठी)', nativeName: 'मराठी' },
  { code: 'bn-IN', label: 'Bengali (বাংলা)', nativeName: 'বাংলা' },
  { code: 'gu-IN', label: 'Gujarati (ગુજરાતી)', nativeName: 'ગુજરાતી' },
  { code: 'pa-IN', label: 'Punjabi (ਪੰਜਾਬੀ)', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'es-ES', label: 'Spanish (Español)', nativeName: 'Español' },
  { code: 'fr-FR', label: 'French (Français)', nativeName: 'Français' },
  { code: 'de-DE', label: 'German (Deutsch)', nativeName: 'Deutsch' },
  { code: 'pt-BR', label: 'Portuguese (Português)', nativeName: 'Português' },
  { code: 'it-IT', label: 'Italian (Italiano)', nativeName: 'Italiano' },
  { code: 'ja-JP', label: 'Japanese (日本語)', nativeName: '日本語' },
  { code: 'ko-KR', label: 'Korean (한국어)', nativeName: '한국어' },
  { code: 'zh-CN', label: 'Chinese Mandarin (中文)', nativeName: '中文' },
  { code: 'ar-SA', label: 'Arabic (العربية)', nativeName: 'العربية' },
  { code: 'nl-NL', label: 'Dutch (Nederlands)', nativeName: 'Nederlands' },
  { code: 'ru-RU', label: 'Russian (Русский)', nativeName: 'Русский' },
  { code: 'tr-TR', label: 'Turkish (Türkçe)', nativeName: 'Türkçe' },
  { code: 'vi-VN', label: 'Vietnamese (Tiếng Việt)', nativeName: 'Tiếng Việt' },
  { code: 'id-ID', label: 'Indonesian (Bahasa Indonesia)', nativeName: 'Bahasa Indonesia' },
  { code: 'pl-PL', label: 'Polish (Polski)', nativeName: 'Polski' },
  { code: 'sv-SE', label: 'Swedish (Svenska)', nativeName: 'Svenska' },
];

const VOICE_PERSONAS: { id: MindsetVoiceName; label: string; desc: string }[] = [
  { id: 'Kore', label: 'Kore — Calm & Warm', desc: 'Soothing, balanced mindfulness voice' },
  { id: 'Zephyr', label: 'Zephyr — Soft & Serene', desc: 'Gentle, airy relaxation tone' },
  { id: 'Puck', label: 'Puck — Clear & Gentle', desc: 'Bright, reassuring clarity' },
  { id: 'Charon', label: 'Charon — Deep & Grounding', desc: 'Steady, low-register calm voice' },
  { id: 'Fenrir', label: 'Fenrir — Steady & Resonant', desc: 'Confident, grounded narrator' },
];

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

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function getLanguageOption(code?: string): LanguageOption {
  return (
    MINDSET_LANGUAGES.find((l) => l.code === code) ||
    MINDSET_LANGUAGES[0]
  );
}

function getDefaultMindset(profile: WorkspaceProfile): MindsetStudioState {
  const m = profile.mindset;
  return {
    affirmations: m?.affirmations ?? [],
    visualizationTitle: m?.visualizationTitle ?? '',
    visualizationMilestone: m?.visualizationMilestone ?? '',
    visualizationScript: m?.visualizationScript ?? '',
    visualizationFavorite: m?.visualizationFavorite ?? false,
    savedVisualizations: m?.savedVisualizations ?? [],
    calmResetScript: m?.calmResetScript ?? '',
    preferredPreset: m?.preferredPreset ?? 'ambient-pad',
    preferredLanguage: m?.preferredLanguage ?? 'en-US',
    scriptLanguage: m?.scriptLanguage ?? 'en-US',
    preferredVoice: m?.preferredVoice ?? 'Kore',
    speakingRate: m?.speakingRate ?? 0.9,
    voiceVolume: m?.voiceVolume ?? 0.9,
    ambienceVolume: m?.ambienceVolume ?? 0.35,
    sessionMinutes: m?.sessionMinutes ?? 3,
  };
}

export function MindsetStudioView({ profile, onUpdateProfile }: MindsetStudioViewProps) {
  const mindset = getDefaultMindset(profile);
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);
  const selectedLanguage = useMemo(
    () => getLanguageOption(mindset.preferredLanguage),
    [mindset.preferredLanguage]
  );
  const selectedVoice: MindsetVoiceName = mindset.preferredVoice || 'Kore';

  // Generator & translation state
  const [milestoneFocus, setMilestoneFocus] = useState(mindset.visualizationMilestone || '');
  const [generating, setGenerating] = useState(false);
  const [translatingScripts, setTranslatingScripts] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [languageNotice, setLanguageNotice] = useState<string | null>(null);

  // Affirmations editing & custom add
  const [filterFavorites, setFilterFavorites] = useState(false);
  const [customAffText, setCustomAffText] = useState('');
  const [customAffCategory, setCustomAffCategory] = useState('Personal Anchor');
  const [editingAffId, setEditingAffId] = useState<string | null>(null);
  const [editingAffText, setEditingAffText] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Audio player state
  const [trackSource, setTrackSource] = useState<AudioTrackSource>('visualization');
  const [playState, setPlayState] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [localFileUrl, setLocalFileUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(mindset.sessionMinutes * 60);
  const [breathTick, setBreathTick] = useState<number>(0); // 0..11s cycle: 0-3 Inhale, 4-5 Hold, 6-11 Exhale
  const [activeChunkText, setActiveChunkText] = useState<string>('');
  const [usingBrowserFallback, setUsingBrowserFallback] = useState<boolean>(false);

  const ambienceRef = useRef<MindsetAmbienceEngine | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, { url: string; spokenText: string }>>(new Map());
  const speechQueueRef = useRef<string[]>([]);
  const playbackSessionIdRef = useRef<number>(0);
  const translationReqIdRef = useRef<number>(0);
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

  // Initialize Web Audio ambience engine & dispose all audio resources on unmount
  useEffect(() => {
    const engine = new MindsetAmbienceEngine();
    ambienceRef.current = engine;
    const cache = ttsCacheRef.current;
    return () => {
      playbackSessionIdRef.current += 1;
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current.src = '';
        voiceAudioRef.current = null;
      }
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
      engine.dispose();
      cache.forEach((entry) => URL.revokeObjectURL(entry.url));
      cache.clear();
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

  // Live background ambience volume adjustment
  useEffect(() => {
    ambienceRef.current?.setVolume(mindset.ambienceVolume);
  }, [mindset.ambienceVolume]);

  // Live voice audio volume & calm speaking rate adjustment on active Gemini TTS playback
  useEffect(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.volume = Math.max(0, Math.min(1, mindset.voiceVolume));
    }
  }, [mindset.voiceVolume]);

  useEffect(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.playbackRate = Math.max(0.75, Math.min(1.25, mindset.speakingRate));
    }
  }, [mindset.speakingRate]);

  const stopSession = useCallback(() => {
    playbackSessionIdRef.current += 1;
    if (voiceAudioRef.current) {
      voiceAudioRef.current.onended = null;
      voiceAudioRef.current.onerror = null;
      voiceAudioRef.current.pause();
      voiceAudioRef.current.currentTime = 0;
      voiceAudioRef.current = null;
    }
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    ambienceRef.current?.stop();
    setPlayState('idle');
    setUsingBrowserFallback(false);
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

  /**
   * Strict local fallback: ONLY speaks if the browser has an EXACT voice matching the
   * user's chosen language AND the text is already verified in that language.
   * Never silently falls back to an English voice when another language is selected.
   */
  const tryStrictLocalLanguageSpeech = useCallback(
    (text: string, langCode: string, sessionId: number): boolean => {
      if (!speechSupported) return false;
      const allVoices = window.speechSynthesis.getVoices();
      const baseLang = langCode.toLowerCase().split('-')[0];
      const exactVoice =
        allVoices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase()) ||
        allVoices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`)) ||
        allVoices.find((v) => v.lang.toLowerCase() === baseLang);

      if (!exactVoice) {
        return false;
      }

      const chunks = splitScriptForSpeech(text);
      if (chunks.length === 0) return false;
      speechQueueRef.current = chunks;
      setUsingBrowserFallback(true);

      const speakAt = (idx: number) => {
        if (playbackSessionIdRef.current !== sessionId) return;
        if (idx >= speechQueueRef.current.length) {
          setActiveChunkText(
            'Narration complete — resting with background soundscape until timer ends.'
          );
          return;
        }
        const chunk = speechQueueRef.current[idx];
        setActiveChunkText(chunk);
        const utter = new SpeechSynthesisUtterance(chunk);
        utter.voice = exactVoice;
        utter.lang = exactVoice.lang || langCode;
        utter.rate = mindset.speakingRate;
        utter.volume = mindset.voiceVolume;
        utter.pitch = 0.98;
        utter.onend = () => {
          if (playbackSessionIdRef.current !== sessionId) return;
          window.setTimeout(() => {
            if (playbackSessionIdRef.current === sessionId) {
              speakAt(idx + 1);
            }
          }, 500);
        };
        window.speechSynthesis.speak(utter);
      };

      setPlayState('playing');
      speakAt(0);
      return true;
    },
    [mindset.speakingRate, mindset.voiceVolume, speechSupported]
  );

  const startPlayback = useCallback(
    async (
      overrideText?: string,
      overrideMinutes?: 1 | 3 | 5,
      overrideLanguageCode?: string
    ) => {
      const sessionId = playbackSessionIdRef.current + 1;
      playbackSessionIdRef.current = sessionId;
      setVoiceError(null);
      setUsingBrowserFallback(false);

      if (voiceAudioRef.current) {
        voiceAudioRef.current.onended = null;
        voiceAudioRef.current.onerror = null;
        voiceAudioRef.current.pause();
        voiceAudioRef.current = null;
      }
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }

      const langOpt = getLanguageOption(overrideLanguageCode || selectedLanguage.code);
      const fullText = (overrideText ?? buildNarrationText(trackSource)).trim();

      if (!fullText) {
        setVoiceError(
          `No script found for this track yet. Click "Generate Scripts in ${langOpt.label}" below to create your session.`
        );
        setPlayState('idle');
        return;
      }

      const minutes = overrideMinutes ?? mindset.sessionMinutes;
      setSecondsLeft(minutes * 60);
      setBreathTick(0);

      // Start Web Audio background soundscape immediately so calm ambience begins right away
      ambienceRef.current?.start(
        mindset.preferredPreset,
        mindset.ambienceVolume,
        localFileUrl
      );

      // If voice volume is muted, just run soundscape + display script
      if (mindset.voiceVolume <= 0) {
        setActiveChunkText(fullText.slice(0, 220) + (fullText.length > 220 ? '…' : ''));
        setPlayState('playing');
        return;
      }

      const cacheKey = `${langOpt.code}|${selectedVoice}|${fullText}`;
      const cached = ttsCacheRef.current.get(cacheKey);

      const playWavUrl = (url: string, spokenText: string) => {
        if (playbackSessionIdRef.current !== sessionId) return;
        const audio = new Audio(url);
        audio.volume = Math.max(0, Math.min(1, mindset.voiceVolume));
        audio.playbackRate = Math.max(0.75, Math.min(1.25, mindset.speakingRate));
        audio.onended = () => {
          if (playbackSessionIdRef.current !== sessionId) return;
          setActiveChunkText(
            `Narration complete (${langOpt.nativeName}) — resting with background soundscape until timer ends.`
          );
        };
        audio.onerror = () => {
          if (playbackSessionIdRef.current !== sessionId) return;
          setVoiceError(`Audio playback failed for ${langOpt.label}. Please try playing again.`);
        };
        voiceAudioRef.current = audio;
        setActiveChunkText(
          spokenText.length > 260 ? `${spokenText.slice(0, 260)}…` : spokenText
        );
        setPlayState('playing');
        void audio.play().catch(() => {
          if (playbackSessionIdRef.current !== sessionId) return;
          setVoiceError(
            `Browser blocked autoplay for ${langOpt.label}. Click Begin Session again to start audio.`
          );
          setPlayState('paused');
        });
      };

      if (cached) {
        playWavUrl(cached.url, cached.spokenText);
        return;
      }

      // Synthesize native-language audio via Gemini 3.8 TTS (strictly enforcing chosen language)
      setPlayState('loading');
      setActiveChunkText(`Preparing native ${langOpt.label} narration…`);

      try {
        // Always verify/ensure target language whenever language isn't English,
        // or scripts haven't been synced to this language yet, or an override snippet is played
        const mustVerifyLanguage =
          langOpt.code !== 'en-US' ||
          mindset.scriptLanguage !== langOpt.code ||
          Boolean(overrideText);

        const ttsRes = await synthesizeMindsetSpeechWithAI({
          text: fullText,
          languageCode: langOpt.code,
          languageLabel: langOpt.label,
          voice: selectedVoice,
          ensureLanguage: mustVerifyLanguage,
        });

        if (playbackSessionIdRef.current !== sessionId) return;

        const wavUrl = base64ToBlobUrl(ttsRes.audioBase64, ttsRes.mimeType || 'audio/wav');
        ttsCacheRef.current.set(cacheKey, { url: wavUrl, spokenText: ttsRes.spokenText });
        playWavUrl(wavUrl, ttsRes.spokenText);
      } catch (err) {
        if (playbackSessionIdRef.current !== sessionId) return;
        const errMsg =
          err instanceof Error ? err.message : `Failed to generate ${langOpt.label} audio.`;

        // Only fall back to browser voice if the script is ALREADY in the selected language
        // AND the browser has a strict matching voice for that exact language (NEVER English!)
        const scriptAlreadyInTargetLang =
          mindset.scriptLanguage === langOpt.code && !overrideText;
        if (
          scriptAlreadyInTargetLang &&
          tryStrictLocalLanguageSpeech(fullText, langOpt.code, sessionId)
        ) {
          return;
        }

        ambienceRef.current?.stop();
        setPlayState('idle');
        setActiveChunkText('');
        setVoiceError(
          `Could not play audio in ${langOpt.label}: ${errMsg} (English fallback is disabled so your chosen language is always respected.)`
        );
      }
    },
    [
      buildNarrationText,
      localFileUrl,
      mindset.ambienceVolume,
      mindset.preferredPreset,
      mindset.scriptLanguage,
      mindset.sessionMinutes,
      mindset.speakingRate,
      mindset.voiceVolume,
      selectedLanguage.code,
      selectedVoice,
      speechSupported,
      trackSource,
      tryStrictLocalLanguageSpeech,
    ]
  );

  const handleTogglePlayPause = () => {
    if (playState === 'idle') {
      void startPlayback();
      return;
    }
    if (playState === 'loading') {
      stopSession();
      return;
    }
    if (playState === 'playing') {
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
      } else if (usingBrowserFallback && speechSupported) {
        window.speechSynthesis.pause();
      }
      ambienceRef.current?.pause();
      setPlayState('paused');
    } else {
      if (voiceAudioRef.current) {
        void voiceAudioRef.current.play().catch(() => {});
      } else if (usingBrowserFallback && speechSupported) {
        window.speechSynthesis.resume();
      }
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

  /**
   * Translates all existing mindset scripts & affirmations into the chosen language
   * so both the readable text AND audio strictly match the selected language.
   */
  const translateAllScriptsToLanguage = useCallback(
    async (langOpt: LanguageOption) => {
      const hasAnyScript =
        mindset.affirmations.length > 0 ||
        Boolean(mindset.visualizationScript.trim()) ||
        Boolean(mindset.calmResetScript.trim());

      if (!hasAnyScript) {
        updateMindset((prev) => ({
          ...prev,
          preferredLanguage: langOpt.code,
          scriptLanguage: langOpt.code,
        }));
        return;
      }

      const reqId = translationReqIdRef.current + 1;
      translationReqIdRef.current = reqId;
      setTranslatingScripts(true);
      setGenError(null);
      setLanguageNotice(`Translating all scripts into ${langOpt.label}…`);

      try {
        const translated = await translateMindsetSessionWithAI({
          targetLanguageCode: langOpt.code,
          targetLanguageLabel: langOpt.label,
          affirmations: mindset.affirmations.map((a) => ({
            id: a.id,
            text: a.text,
            category: a.category,
          })),
          visualizationTitle: mindset.visualizationTitle,
          visualizationScript: mindset.visualizationScript,
          calmResetScript: mindset.calmResetScript,
        });

        if (translationReqIdRef.current !== reqId) return;

        const translatedMap = new Map(
          (translated.affirmations || []).map((a) => [a.id, a])
        );

        updateMindset((prev) => ({
          ...prev,
          preferredLanguage: langOpt.code,
          scriptLanguage: langOpt.code,
          affirmations: prev.affirmations.map((orig) => {
            const match = translatedMap.get(orig.id);
            return match
              ? {
                  ...orig,
                  text: match.text || orig.text,
                  category: match.category || orig.category,
                }
              : orig;
          }),
          visualizationTitle: translated.visualizationTitle || prev.visualizationTitle,
          visualizationScript: translated.visualizationScript || prev.visualizationScript,
          calmResetScript: translated.calmResetScript || prev.calmResetScript,
        }));

        setLanguageNotice(`All scripts & audio switched to ${langOpt.label}`);
        window.setTimeout(() => {
          setLanguageNotice((curr) =>
            curr === `All scripts & audio switched to ${langOpt.label}` ? null : curr
          );
        }, 3500);
      } catch (err) {
        if (translationReqIdRef.current !== reqId) return;
        setLanguageNotice(null);
        setGenError(
          err instanceof Error
            ? `Language set to ${langOpt.label} (audio will still speak in ${langOpt.label}), but script translation failed: ${err.message}`
            : `Could not translate existing scripts into ${langOpt.label}.`
        );
      } finally {
        if (translationReqIdRef.current === reqId) {
          setTranslatingScripts(false);
        }
      }
    },
    [
      mindset.affirmations,
      mindset.calmResetScript,
      mindset.visualizationScript,
      mindset.visualizationTitle,
      updateMindset,
    ]
  );

  const handleLanguageChange = (nextLangCode: string) => {
    const langOpt = getLanguageOption(nextLangCode);
    // Stop any playback from the previous language immediately
    if (playState !== 'idle') {
      stopSession();
    }
    setVoiceError(null);
    updateMindset((prev) => ({
      ...prev,
      preferredLanguage: langOpt.code,
    }));
    void translateAllScriptsToLanguage(langOpt);
  };

  const handleVoiceChange = (nextVoice: MindsetVoiceName) => {
    if (playState !== 'idle') {
      stopSession();
    }
    setVoiceError(null);
    updateMindset((prev) => ({
      ...prev,
      preferredVoice: nextVoice,
    }));
  };

  const handleGenerateMindset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (playState !== 'idle') {
      stopSession();
    }
    setGenerating(true);
    setGenError(null);
    setVoiceError(null);
    try {
      const res = await generateMindsetSessionWithAI({
        milestoneFocus: milestoneFocus.trim(),
        profile,
        languageCode: selectedLanguage.code,
        languageLabel: selectedLanguage.label,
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
          preferredLanguage: selectedLanguage.code,
          scriptLanguage: selectedLanguage.code,
        };
      });
      setLanguageNotice(`Generated fresh scripts in ${selectedLanguage.label}`);
      window.setTimeout(() => setLanguageNotice(null), 3500);
    } catch (err) {
      setGenError(
        err instanceof Error ? err.message : 'Failed to generate personalized mindset session.'
      );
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
    if (playState === 'loading') {
      return { label: `Loading ${selectedLanguage.nativeName}…`, scale: 1.06 };
    }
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
  }, [playState, breathTick, selectedLanguage.nativeName]);

  const displayedAffirmations = filterFavorites
    ? mindset.affirmations.filter((a) => a.favorite)
    : mindset.affirmations;

  const scriptsNeedTranslation =
    mindset.scriptLanguage !== selectedLanguage.code &&
    (mindset.affirmations.length > 0 ||
      Boolean(mindset.visualizationScript.trim()) ||
      Boolean(mindset.calmResetScript.trim()));

  return (
    <div className="space-y-6 cq-panel">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
            Mindset, Affirmations & Visualization Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Grounded confidence scripts with strict native-language voice narration and synthesized peaceful soundscapes.
          </p>
        </div>

        {/* Quick 60-Second Calm Reset Button */}
        <button
          type="button"
          disabled={translatingScripts}
          onClick={() => {
            setTrackSource('calm-reset');
            updateMindset((prev) => ({ ...prev, sessionMinutes: 1 }));
            void startPlayback(mindset.calmResetScript, 1);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-xl transition-colors whitespace-nowrap self-start lg:self-auto disabled:opacity-50"
        >
          <Headphones className="w-4 h-4" />
          Start 60-Second Calm Reset ({selectedLanguage.nativeName})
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
                  // Mark scriptLanguage as needing sync if user is in a non-English language
                  scriptLanguage:
                    selectedLanguage.code === 'en-US' ? prev.scriptLanguage : 'mixed',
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
              scriptLanguage:
                selectedLanguage.code === 'en-US' ? prev.scriptLanguage : 'mixed',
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
            {/* Concentric Rotary Dial / Breathing-Pace Sanctuary */}
            <div className="neo-dial-bezel relative w-48 h-48 rounded-full flex items-center justify-center p-4">
              {/* 4 Cardinal Dial Indicator Ticks */}
              <span className="absolute top-2.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full accent-bg opacity-85" />
              <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full accent-bg opacity-65" />
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full accent-bg opacity-65" />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full accent-bg opacity-65" />

              {/* Recessed Well + Animated Breathing Aura */}
              <div className="neo-dial-well relative w-full h-full rounded-full flex items-center justify-center">
                <div
                  className="absolute inset-2 rounded-full accent-soft-bg border accent-border transition-transform ease-in-out"
                  style={{
                    transform: `scale(${breathPhase.scale})`,
                    transitionDuration: playState === 'playing' ? '3200ms' : '500ms',
                    opacity: playState === 'playing' ? 0.92 : 0.45,
                  }}
                />
                {/* Elevated Inner Dial Core */}
                <div
                  className="neo-dial-core relative z-10 w-32 h-32 rounded-full bg-white dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center px-3 shadow-xs transition-transform ease-in-out"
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
            </div>

            {/* Active Language Lock Indicator */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
              <Globe className="w-3.5 h-3.5 accent-text" />
              <span>
                Audio Language: <strong className="text-slate-900 dark:text-slate-100">{selectedLanguage.label}</strong>
              </span>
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
                disabled={translatingScripts}
                onClick={handleTogglePlayPause}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white accent-bg rounded-xl transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {playState === 'loading' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Preparing {selectedLanguage.nativeName}…
                  </>
                ) : playState === 'playing' ? (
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
                  className="neo-circle-btn inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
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

            {voiceError && (
              <div className="w-full max-w-md flex items-start gap-2 text-left p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{voiceError}</span>
              </div>
            )}
          </div>

          {/* Right: Dual-Layer Audio Mixer (Language + Native Voice + Web Audio Soundscape + Timer) */}
          <div className="lg:col-span-7 min-w-0 space-y-5 lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-6">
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

            {/* Layer 1: Native Multilingual Voice Narration Controls */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 accent-text" />
                  Layer 1: Voice Narration (Native Multilingual Audio)
                </span>
                {translatingScripts ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium accent-text">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Translating scripts…
                  </span>
                ) : scriptsNeedTranslation ? (
                  <button
                    type="button"
                    onClick={() => void translateAllScriptsToLanguage(selectedLanguage)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text hover:underline"
                  >
                    <Languages className="w-3.5 h-3.5" />
                    Sync Scripts to {selectedLanguage.nativeName}
                  </button>
                ) : null}
              </div>

              <div className="auto-grid-sm">
                {/* Strict Spoken Language Selector */}
                <div>
                  <label
                    htmlFor="mindset-language-select"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Spoken &amp; Script Language (Strict)
                  </label>
                  <select
                    id="mindset-language-select"
                    value={selectedLanguage.code}
                    disabled={translatingScripts}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring disabled:opacity-60"
                  >
                    {MINDSET_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Native Voice Persona Selector */}
                <div>
                  <label
                    htmlFor="mindset-voice-select"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Narrator Voice Tone
                  </label>
                  <select
                    id="mindset-voice-select"
                    value={selectedVoice}
                    onChange={(e) => handleVoiceChange(e.target.value as MindsetVoiceName)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                  >
                    {VOICE_PERSONAS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {languageNotice && (
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{languageNotice}</span>
                </div>
              )}

              <div className="auto-grid-sm pt-1">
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
                    max={1.15}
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

              <div className="auto-grid-sm">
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
              Personalize for Your Upcoming Milestone or Moment — Generated in{' '}
              <span className="font-semibold accent-text">{selectedLanguage.label}</span>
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
            disabled={generating || translatingScripts}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white accent-bg rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating in {selectedLanguage.nativeName}…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Scripts in {selectedLanguage.nativeName}
              </>
            )}
          </button>
        </div>
        {genError && <p className="text-xs text-red-600 dark:text-red-400">{genError}</p>}
      </form>

      {/* ================= LOWER TWO-COLUMN: AFFIRMATIONS & 2-MIN VISUALIZATION ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Grounded Confidence Affirmations */}
        <div className="lg:col-span-6 min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display fluid-h2 font-bold text-slate-900 dark:text-slate-100">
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
                        title={`Read this affirmation aloud in ${selectedLanguage.label}`}
                        onClick={() => void startPlayback(aff.text, 1)}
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
                placeholder={`Write in ${selectedLanguage.nativeName} or any language (audio plays in ${selectedLanguage.nativeName})...`}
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
        <div className="lg:col-span-6 min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display fluid-h2 font-bold text-slate-900 dark:text-slate-100">
                2-Minute Guided Visualization Script
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Edit any sentence directly — changes auto-save and play in {selectedLanguage.label}.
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
              placeholder={`Visualization title (${selectedLanguage.nativeName})`}
              className="w-full font-display text-base font-semibold text-slate-900 dark:text-slate-100 bg-transparent border-b border-slate-200 dark:border-slate-800 pb-2 outline-none focus:border-slate-400"
            />
            <textarea
              rows={13}
              value={mindset.visualizationScript}
              onChange={(e) =>
                updateMindset((prev) => ({ ...prev, visualizationScript: e.target.value }))
              }
              placeholder={`Your guided visualization script in ${selectedLanguage.label} will appear here...`}
              className="w-full px-3.5 py-3 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 leading-relaxed resize-y accent-ring"
            />
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-num">
                {mindset.visualizationScript.trim().split(/\s+/).filter(Boolean).length} words (~2 min at 0.90x)
              </span>
              <button
                type="button"
                disabled={translatingScripts}
                onClick={() => {
                  setTrackSource('visualization');
                  void startPlayback(mindset.visualizationScript, mindset.sessionMinutes);
                }}
                className="inline-flex items-center gap-1.5 font-semibold accent-text hover:underline disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                Play Visualization in {selectedLanguage.nativeName}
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
                  <div
                    key={sv.id}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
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
