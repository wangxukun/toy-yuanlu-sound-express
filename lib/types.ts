export type CefrLevel = 'A2' | 'B1' | 'B2' | 'C1';

export type RailwayLineId = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'S1';

export type AccentLabel = '英音' | '美音' | '澳音' | '多国口音';

export type SpeechPhenomenon = 'linking' | 'weak_form' | 'elision';

export type TriageCause = 'vocab' | 'connected_speech' | 'syntax';

export type AssemblyMode = 'tiles' | 'cloze' | 'initial';

export type AmbientFilterMode = 'quiet' | 'rain_cafe' | 'station_radio';

export type TrainTheme = 'paper' | 'sleeper' | 'sakura';

export type NavTab = 'departures' | 'lines' | 'waystation' | 'passport';

export interface WordToken {
  idx: number;
  text: string;
  start: number;
  end: number;
  ipa?: string;
  weakForm?: string;
  elisionChar?: string;
  linkToNext?: boolean;
  phenomenonNote?: string;
  isClozeTarget?: boolean;
  clozeOptions?: string[];
}

export interface GistQuestion {
  prompt: string;
  options: [string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface PhraseNote {
  phrase: string;
  ipa: string;
  meaning: string;
  tip: string;
}

export interface PodcastClip {
  id: string;
  clipIndex: number;
  stationCode: string;
  stationName: string;
  lineId: RailwayLineId;
  lineName: string;
  channel: string;
  program: string;
  episodeTitle: string;
  timestampRange: string;
  licenseTier: 'public_open' | 'teaching_excerpt';
  cefr: CefrLevel;
  accent: AccentLabel;
  speechLang: string;
  wpm: number;
  durationSec: number;
  isNew?: boolean;
  isBonus?: boolean;
  topicTag: string;
  primaryPhenomena: SpeechPhenomenon[];
  fullText: string;
  translationZh: string;
  words: WordToken[];
  focusSegment: {
    startWordIdx: number;
    endWordIdx: number;
    distractors: string[];
  };
  shadowSegment: {
    startWordIdx: number;
    endWordIdx: number;
    text: string;
    durationSec: number;
  };
  gist: GistQuestion;
  phraseNotes: PhraseNote[];
  waveform: number[];
  referencePitch: number[];
}

export interface RailwayLineInfo {
  id: RailwayLineId;
  code: string;
  name: string;
  subtitle: string;
  channels: string;
  accentSummary: string;
  cefrRange: string;
  accentHex: string;
  isBonus?: boolean;
}

export interface DifficultyPreset {
  id: 'lv1' | 'lv2' | 'lv3' | 'lv4';
  name: string;
  cefr: CefrLevel;
  speed: number;
  maskPercent: number;
  defaultAssemblyMode: AssemblyMode;
  replayLimit: number | null;
  defaultAmbient: AmbientFilterMode;
  description: string;
}

export interface ClipProgressRecord {
  clipIndex: number;
  bestScore: number;
  stars: number;
  stability: number;
  difficulty: number;
  nextDueDayOffset: number;
  failFlagsBitmask: number;
  lastPlayedDayOffset: number;
}

export interface ErrorLogEntry {
  clipIdx: number;
  wordIdx: number;
  causeType: TriageCause;
  phenomenon: SpeechPhenomenon;
  dueDayOffset: number;
  wordText: string;
  stationName: string;
}

export interface UserProfileData {
  level: number;
  mileageKm: number;
  streakDays: number;
  lastActiveDayOffset: number;
  preferredPreset: DifficultyPreset['id'];
  theme: TrainTheme;
  radar: {
    linking: number;
    weakForm: number;
    elision: number;
    speed: number;
    shadowing: number;
  };
  phenomenonFailStreaks: {
    linking: number;
    weak_form: number;
    elision: number;
  };
  completedDailyDates: string[];
  stamps: string[];
  earCheckupResult?: EarCheckupResult;
}

export interface EarCheckupResult {
  date: string;
  recommendedLine: RailwayLineId;
  recommendedLevel: CefrLevel;
  maxComfortableWpm: number;
  personaTitle: string;
  diagnosisSummary: string;
  score: number;
}

export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  score: number;
  badge: string;
  isSelf?: boolean;
}

export interface AuthorRelationState {
  isFollowing: boolean;
  hasTripleAction: boolean;
  fansMedalLevel: number;
  isMockMode: boolean;
}

export interface CloudStorageStatus {
  usedKeys: number;
  maxKeys: number;
  dirtyKeysCount: number;
  lastSyncAt: string | null;
  backoffActive: boolean;
  lastErrorCode: number | null;
}
