import type {
  AuthorRelationState,
  ClipProgressRecord,
  CloudStorageStatus,
  ErrorLogEntry,
  LeaderboardEntry,
  SpeechPhenomenon,
  TriageCause,
  UserProfileData,
} from './types';
import { getDayOffset } from './fsrs';

export const STORAGE_PREFIX = 'yuanlu_express:';
export const MAX_CLOUD_KEYS = 128;
export const MAX_KEY_BYTES = 128;
export const MAX_VALUE_BYTES = 1024;
export const UP_UID = '1439010402';

export interface PersistedAppState {
  profile: UserProfileData;
  progress: Record<number, ClipProgressRecord>;
  errors: ErrorLogEntry[];
}

export function createDefaultProfile(todayOffset: number = getDayOffset()): UserProfileData {
  return {
    level: 1,
    mileageKm: 42,
    streakDays: 1,
    lastActiveDayOffset: todayOffset,
    preferredPreset: 'lv2',
    theme: 'paper',
    radar: {
      linking: 58,
      weakForm: 52,
      elision: 48,
      speed: 60,
      shadowing: 55,
    },
    phenomenonFailStreaks: {
      linking: 0,
      weak_form: 0,
      elision: 0,
    },
    completedDailyDates: [],
    stamps: [],
  };
}

export function serializeStateToShards(state: PersistedAppState): Record<string, string> {
  const shards: Record<string, string> = {};

  const p = state.profile;
  const compactProfile = {
    lv: p.level,
    km: p.mileageKm,
    st: p.streakDays,
    la: p.lastActiveDayOffset,
    pr: p.preferredPreset,
    th: p.theme,
    rd: [p.radar.linking, p.radar.weakForm, p.radar.elision, p.radar.speed, p.radar.shadowing],
    fs: [
      p.phenomenonFailStreaks.linking,
      p.phenomenonFailStreaks.weak_form,
      p.phenomenonFailStreaks.elision,
    ],
    ec: p.earCheckupResult
      ? [
          p.earCheckupResult.date,
          p.earCheckupResult.recommendedLine,
          p.earCheckupResult.recommendedLevel,
          p.earCheckupResult.maxComfortableWpm,
          p.earCheckupResult.score,
        ]
      : null,
  };
  shards['p_profile'] = JSON.stringify(compactProfile);

  shards['p_daily_log'] = JSON.stringify({
    d: p.completedDailyDates.slice(-28),
    s: p.stamps.slice(-40),
  });

  const progBuckets: Record<number, number[][]> = {};
  for (const rec of Object.values(state.progress)) {
    const shardIdx = Math.floor(rec.clipIndex / 30);
    if (!progBuckets[shardIdx]) progBuckets[shardIdx] = [];
    progBuckets[shardIdx].push([
      rec.clipIndex,
      rec.bestScore,
      rec.stars,
      Math.round(rec.stability * 10),
      Math.round(rec.difficulty * 10),
      rec.nextDueDayOffset,
      rec.failFlagsBitmask,
      rec.lastPlayedDayOffset,
    ]);
  }
  for (const [shardIdx, rows] of Object.entries(progBuckets)) {
    shards[`p_prog_${shardIdx}`] = JSON.stringify(rows);
  }

  const causeToInt: Record<TriageCause, number> = { vocab: 0, connected_speech: 1, syntax: 2 };
  const phenToInt: Record<SpeechPhenomenon, number> = { linking: 0, weak_form: 1, elision: 2 };
  const cappedErrors = state.errors.slice(-300);
  for (let i = 0; i < cappedErrors.length; i += 30) {
    const shardIdx = Math.floor(i / 30);
    if (shardIdx > 9) break;
    const chunk = cappedErrors.slice(i, i + 30).map((e) => [
      e.clipIdx,
      e.wordIdx,
      causeToInt[e.causeType],
      phenToInt[e.phenomenon],
      e.dueDayOffset,
    ]);
    shards[`p_err_${shardIdx}`] = JSON.stringify(chunk);
  }

  return shards;
}

export function validateShardsLimits(shards: Record<string, string>): {
  valid: boolean;
  keyCount: number;
  violations: string[];
} {
  const entries = Object.entries(shards);
  const violations: string[] = [];

  if (entries.length > MAX_CLOUD_KEYS) {
    violations.push(`Key count ${entries.length} exceeds ${MAX_CLOUD_KEYS}`);
  }
  for (const [key, val] of entries) {
    const keyBytes = byteLength(key);
    const valBytes = byteLength(val);
    if (key.startsWith('__')) {
      violations.push(`Key "${key}" starts with reserved "__"`);
    }
    if (keyBytes > MAX_KEY_BYTES) {
      violations.push(`Key "${key}" (${keyBytes}B) exceeds ${MAX_KEY_BYTES}B`);
    }
    if (valBytes > MAX_VALUE_BYTES) {
      violations.push(`Value for "${key}" (${valBytes}B) exceeds ${MAX_VALUE_BYTES}B`);
    }
  }
  return { valid: violations.length === 0, keyCount: entries.length, violations };
}

export function deserializeShardsToState(
  shards: Record<string, string>,
  clipLookup?: (clipIdx: number, wordIdx: number) => { wordText: string; stationName: string },
  fallbackDayOffset?: number
): PersistedAppState {
  const defaultProfile = createDefaultProfile(fallbackDayOffset ?? getDayOffset());
  const profile: UserProfileData = { ...defaultProfile };

  if (shards['p_profile']) {
    try {
      const parsed = JSON.parse(shards['p_profile']);
      profile.level = Number(parsed.lv ?? 1);
      profile.mileageKm = Number(parsed.km ?? 42);
      profile.streakDays = Number(parsed.st ?? 1);
      profile.lastActiveDayOffset = Number(parsed.la ?? defaultProfile.lastActiveDayOffset);
      profile.preferredPreset = parsed.pr ?? 'lv2';
      profile.theme = parsed.th ?? 'paper';
      if (Array.isArray(parsed.rd) && parsed.rd.length === 5) {
        profile.radar = {
          linking: parsed.rd[0],
          weakForm: parsed.rd[1],
          elision: parsed.rd[2],
          speed: parsed.rd[3],
          shadowing: parsed.rd[4],
        };
      }
      if (Array.isArray(parsed.fs) && parsed.fs.length === 3) {
        profile.phenomenonFailStreaks = {
          linking: parsed.fs[0],
          weak_form: parsed.fs[1],
          elision: parsed.fs[2],
        };
      }
      if (Array.isArray(parsed.ec) && parsed.ec.length === 5) {
        profile.earCheckupResult = {
          date: parsed.ec[0],
          recommendedLine: parsed.ec[1],
          recommendedLevel: parsed.ec[2],
          maxComfortableWpm: parsed.ec[3],
          score: parsed.ec[4],
          personaTitle:
            parsed.ec[2] === 'C1'
              ? '疾风特快 · 跨洲车长'
              : parsed.ec[2] === 'B2'
                ? '北美跨洲 · 语流捕手'
                : parsed.ec[2] === 'B1'
                  ? '伦敦通勤 · 进阶常客'
                  : '经典慢车 · 启程旅人',
          diagnosisSummary: '已从云存档恢复上次 3 分钟耳朵耐力体检结果。',
        };
      }
    } catch {
      // keep default
    }
  }

  if (shards['p_daily_log']) {
    try {
      const parsed = JSON.parse(shards['p_daily_log']);
      if (Array.isArray(parsed.d)) profile.completedDailyDates = parsed.d;
      if (Array.isArray(parsed.s)) profile.stamps = parsed.s;
    } catch {
      // ignore
    }
  }

  const progress: Record<number, ClipProgressRecord> = {};
  for (const [key, val] of Object.entries(shards)) {
    if (!key.startsWith('p_prog_')) continue;
    try {
      const rows = JSON.parse(val);
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        if (!Array.isArray(r) || r.length < 7) continue;
        const clipIndex = Number(r[0]);
        progress[clipIndex] = {
          clipIndex,
          bestScore: Number(r[1]),
          stars: Number(r[2]),
          stability: Number(r[3]) / 10,
          difficulty: Number(r[4]) / 10,
          nextDueDayOffset: Number(r[5]),
          failFlagsBitmask: Number(r[6]),
          lastPlayedDayOffset: Number(r[7] ?? defaultProfile.lastActiveDayOffset),
        };
      }
    } catch {
      // ignore
    }
  }

  const intToCause: TriageCause[] = ['vocab', 'connected_speech', 'syntax'];
  const intToPhen: SpeechPhenomenon[] = ['linking', 'weak_form', 'elision'];
  const errors: ErrorLogEntry[] = [];
  for (let i = 0; i <= 9; i++) {
    const raw = shards[`p_err_${i}`];
    if (!raw) continue;
    try {
      const rows = JSON.parse(raw);
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        if (!Array.isArray(r) || r.length < 5) continue;
        const clipIdx = Number(r[0]);
        const wordIdx = Number(r[1]);
        const looked = clipLookup?.(clipIdx, wordIdx);
        errors.push({
          clipIdx,
          wordIdx,
          causeType: intToCause[Number(r[2])] ?? 'connected_speech',
          phenomenon: intToPhen[Number(r[3])] ?? 'linking',
          dueDayOffset: Number(r[4]),
          wordText: looked?.wordText ?? `Word #${wordIdx + 1}`,
          stationName: looked?.stationName ?? `站点 #${clipIdx + 1}`,
        });
      }
    } catch {
      // ignore
    }
  }

  return { profile, progress, errors };
}

function byteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return Buffer.byteLength(str, 'utf8');
}

interface WindowToySDK {
  isSupport?: (ability: string) => Promise<boolean>;
  getCloudStorage?: (keys?: string[]) => Promise<Record<string, string>>;
  setCloudStorage?: (kv: Record<string, string>) => Promise<void>;
  getContainerState?: () => Promise<{ safeArea?: { top: number; bottom: number } }>;
  onContainerChange?: (cb: (state: { safeArea?: { top: number; bottom: number } }) => void) => void;
  getAuthorRelation?: () => Promise<{ isFollowing?: boolean; fansMedalLevel?: number }>;
  getVideoUserActions?: () => Promise<{ isLiked?: boolean; isCoined?: boolean; isFavored?: boolean }>;
  navigate?: (target: { type: 'space' | 'video' | 'search'; id: string }) => Promise<void>;
  saveImageToAlbum?: (dataUrl: string) => Promise<void>;
  share?: (opts: { title: string; desc: string; path: string }) => Promise<void>;
  getQrCode?: (opts: { path: string }) => Promise<string>;
  submitRankScore?: (boardId: 1 | 2 | 3, score: number) => Promise<void>;
}

declare global {
  interface Window {
    toy?: WindowToySDK;
  }
}

class ToyBridgeManager {
  private lastSyncedShards: Record<string, string> = {};
  private pendingDirtyShards: Record<string, string> = {};
  private backoffMs = 0;
  private lastErrorCode: number | null = null;
  private lastSyncAt: string | null = null;

  private get liveToy(): WindowToySDK | null {
    if (typeof window === 'undefined') return null;
    if (window.toy && typeof window.toy.isSupport === 'function') {
      return window.toy;
    }
    return null;
  }

  public isLiveBilibiliEnv(): boolean {
    return this.liveToy !== null;
  }

  public async isSupport(ability: string): Promise<boolean> {
    if (!this.liveToy?.isSupport) return false;
    try {
      return await this.liveToy.isSupport(ability);
    } catch {
      return false;
    }
  }

  public readLocalCache(): Record<string, string> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(`${STORAGE_PREFIX}cloud_shards`);
      const parsed = raw ? JSON.parse(raw) : {};
      this.lastSyncedShards = { ...parsed };
      return parsed;
    } catch {
      return {};
    }
  }

  private writeLocalCache(shards: Record<string, string>): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}cloud_shards`, JSON.stringify(shards));
    } catch {
      // ignore
    }
  }

  public async loadAllShards(): Promise<Record<string, string>> {
    const localShards = this.readLocalCache();
    if (this.liveToy?.getCloudStorage) {
      try {
        const remote = await this.liveToy.getCloudStorage();
        const merged = { ...localShards, ...remote };
        this.lastSyncedShards = { ...merged };
        this.writeLocalCache(merged);
        this.lastSyncAt = new Date().toLocaleTimeString('zh-CN', { hour12: false });
        return merged;
      } catch {
        // fallback to local cache
      }
    }
    this.lastSyncedShards = { ...localShards };
    return localShards;
  }

  public async flushDirtyShards(
    state: PersistedAppState,
    simulateRateLimit = false
  ): Promise<{ syncedKeys: string[]; status: CloudStorageStatus }> {
    const nextShards = serializeStateToShards(state);
    this.writeLocalCache(nextShards);

    const dirty: Record<string, string> = { ...this.pendingDirtyShards };
    for (const [k, v] of Object.entries(nextShards)) {
      if (this.lastSyncedShards[k] !== v) {
        dirty[k] = v;
      }
    }

    const dirtyKeys = Object.keys(dirty);
    if (dirtyKeys.length === 0) {
      return { syncedKeys: [], status: this.getCloudStatus(Object.keys(nextShards).length) };
    }

    try {
      if (simulateRateLimit) {
        const err = { type: 'http_error', code: 307044 };
        throw err;
      }
      if (this.liveToy?.setCloudStorage) {
        await this.liveToy.setCloudStorage(dirty);
      }
      this.lastSyncedShards = { ...this.lastSyncedShards, ...dirty };
      this.pendingDirtyShards = {};
      this.backoffMs = 0;
      this.lastErrorCode = null;
      this.lastSyncAt = new Date().toLocaleTimeString('zh-CN', { hour12: false });
      return { syncedKeys: dirtyKeys, status: this.getCloudStatus(Object.keys(nextShards).length) };
    } catch (e: unknown) {
      const errObj = e as { type?: string; code?: number };
      if (errObj?.code === 307044) {
        this.pendingDirtyShards = dirty;
        this.lastErrorCode = 307044;
        this.backoffMs = this.backoffMs === 0 ? 2000 : Math.min(32000, this.backoffMs * 2);
      }
      return { syncedKeys: [], status: this.getCloudStatus(Object.keys(nextShards).length) };
    }
  }

  public getCloudStatus(usedKeysCount?: number): CloudStorageStatus {
    const cachedCount = usedKeysCount ?? Object.keys(this.readLocalCache()).length;
    return {
      usedKeys: Math.max(2, cachedCount),
      maxKeys: MAX_CLOUD_KEYS,
      dirtyKeysCount: Object.keys(this.pendingDirtyShards).length,
      lastSyncAt: this.lastSyncAt,
      backoffActive: this.backoffMs > 0,
      lastErrorCode: this.lastErrorCode,
    };
  }

  public async getAuthorRelation(): Promise<AuthorRelationState> {
    if (this.liveToy?.getAuthorRelation) {
      try {
        const rel = await this.liveToy.getAuthorRelation();
        const vid = this.liveToy.getVideoUserActions
          ? await this.liveToy.getVideoUserActions()
          : {};
        return {
          isFollowing: Boolean(rel.isFollowing),
          hasTripleAction: Boolean(vid.isLiked && vid.isCoined && vid.isFavored),
          fansMedalLevel: Number(rel.fansMedalLevel ?? 0),
          isMockMode: false,
        };
      } catch {
        // fallback
      }
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(`${STORAGE_PREFIX}mock_author_rel`);
        if (saved) {
          return { ...JSON.parse(saved), isMockMode: true };
        }
      } catch {
        // ignore
      }
    }
    return {
      isFollowing: false,
      hasTripleAction: false,
      fansMedalLevel: 0,
      isMockMode: true,
    };
  }

  public saveMockAuthorRelation(rel: Omit<AuthorRelationState, 'isMockMode'>): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}mock_author_rel`, JSON.stringify(rel));
    } catch {
      // ignore
    }
  }

  public async navigateToAuthorSpace(): Promise<{ method: 'sdk' | 'web_hint'; message: string }> {
    if (this.liveToy?.navigate && (await this.isSupport('navigate'))) {
      try {
        await this.liveToy.navigate({ type: 'space', id: UP_UID });
        return { method: 'sdk', message: '正在跳转至 B站 UP 主「远路漫漫」主页…' };
      } catch {
        // fallback
      }
    }
    return {
      method: 'web_hint',
      message: `请在 B站搜索 UP主「远路漫漫」(UID: ${UP_UID}) 或搜索「远路播客」解锁完整原声库与双语精读。`,
    };
  }

  public async savePosterImage(dataUrl: string, filename: string): Promise<string> {
    if (this.liveToy?.saveImageToAlbum && (await this.isSupport('saveImageToAlbum'))) {
      try {
        await this.liveToy.saveImageToAlbum(dataUrl);
        return '已保存《远路·声途漫游战绩卡》至手机相册！';
      } catch {
        // fallback
      }
    }
    if (typeof document !== 'undefined') {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    return '已下载 PNG 战绩卡，可分享至 B站动态或评论区晒出你的听力登机牌！';
  }

  public getLeaderboards(profile: UserProfileData): Record<1 | 2 | 3, LeaderboardEntry[]> {
    const selfMileage = profile.mileageKm;
    const selfDaily = profile.completedDailyDates.length > 0 ? 96 : 0;
    const selfC1 = Math.min(99, Math.round((profile.radar.speed + profile.radar.elision) / 2));

    const sortBoard = (entries: Omit<LeaderboardEntry, 'rank'>[]): LeaderboardEntry[] =>
      entries
        .sort((a, b) => b.score - a.score)
        .map((item, idx) => ({ ...item, rank: idx + 1 }));

    return {
      1: sortBoard([
        { nickname: '泰晤士雾凇', score: 99, badge: '今日特快 01:18' },
        { nickname: '早八磨耳朵专员', score: 97, badge: '今日特快 01:26' },
        { nickname: '伦敦桥检票员', score: 95, badge: '今日特快 01:34' },
        { nickname: '你（当前乘车人）', score: selfDaily || 88, badge: selfDaily ? '今日已完赛' : '待发车', isSelf: true },
        { nickname: '音标捕手阿远', score: 92, badge: '今日特快 01:49' },
      ]),
      2: sortBoard([
        { nickname: '环球声音收藏家', score: 1480, badge: 'Lv.12 列车长' },
        { nickname: '清晨六分钟听众', score: 1120, badge: 'Lv.10 资深旅人' },
        { nickname: '连读解码器', score: 860, badge: 'Lv.8 跨洲常客' },
        { nickname: '曼彻斯特慢车', score: 540, badge: 'Lv.5 见习检票' },
        { nickname: '你（当前乘车人）', score: selfMileage, badge: `Lv.${profile.level} 旅人`, isSelf: true },
      ]),
      3: sortBoard([
        { nickname: 'CNN 1.25x 狂魔', score: 98, badge: 'C1 疾风三星' },
        { nickname: '短波物理听译', score: 94, badge: 'C1 广播滤波' },
        { nickname: '大西洋时事速记', score: 91, badge: 'C1 全盲通关' },
        { nickname: '你（当前乘车人）', score: selfC1, badge: 'C1 语速耐力', isSelf: true },
        { nickname: '牛津连读观察员', score: 86, badge: 'C1 稳定跟读' },
      ]),
    };
  }
}

export const toyBridge = new ToyBridgeManager();
