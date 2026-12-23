import type {
  CounterRecord,
  HourlyStatsRecord,
  QueueStatsRecord,
  ServiceRecord,
  TokenRecord,
  TokenStatus,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'suriyakriz30janani@gmail.com';
export const CAMPUS_TIMEZONE = 'Asia/Kolkata';

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAMPUS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const IST_HOUR_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: CAMPUS_TIMEZONE,
  hour: '2-digit',
  hour12: false,
});

export function padTokenNumber(num: number): string {
  const safe = Math.max(0, Math.floor(num));
  if (safe < 10) return `00${safe}`;
  if (safe < 100) return `0${safe}`;
  return String(safe);
}

export function formatTokenCode(serviceCode: string, tokenNumber: number): string {
  return `${serviceCode.toUpperCase()}-${padTokenNumber(tokenNumber)}`;
}

export function buildTokenId(serviceId: string, dateKey: string, tokenNumber: number): string {
  return `${serviceId}_${dateKey}_${padTokenNumber(tokenNumber)}`;
}

export function getTodayDateKey(date: Date = new Date()): string {
  const parts = IST_DATE_FORMATTER.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getDateKeyDaysAgo(daysAgo: number, baseDate: Date = new Date()): string {
  const ms = baseDate.getTime() - Math.max(0, Math.floor(daysAgo)) * 86_400_000;
  return getTodayDateKey(new Date(ms));
}

export function getIstHourOfDay(date: Date = new Date()): number {
  const raw = IST_HOUR_FORMATTER.format(date);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 0;
  return parsed === 24 ? 0 : Math.max(0, Math.min(23, parsed));
}

export function extractDateKeyFromTokenId(tokenId: string | null | undefined): string | null {
  if (!tokenId) return null;
  const match = tokenId.match(/_(\d{4}-\d{2}-\d{2})_\d+$/);
  return match ? match[1] : null;
}

export function getEffectiveWaitingCount(
  stats: Pick<QueueStatsRecord, 'lastIssuedDate' | 'waitingCount'> | undefined,
  todayKey: string
): number {
  if (!stats || stats.lastIssuedDate !== todayKey) return 0;
  return Math.max(0, stats.waitingCount);
}

export function getCounterServingCodeToday(
  counter: Pick<CounterRecord, 'currentTokenId' | 'currentTokenCode'>,
  stats: Pick<QueueStatsRecord, 'lastIssuedDate'> | undefined,
  todayKey: string
): string | null {
  if (!counter.currentTokenCode || !counter.currentTokenId) return null;
  if (stats && stats.lastIssuedDate !== todayKey) return null;
  const tokenDateKey = extractDateKeyFromTokenId(counter.currentTokenId);
  if (tokenDateKey && tokenDateKey !== todayKey) return null;
  return counter.currentTokenCode;
}

export function isCounterServingStale(
  counter: Pick<CounterRecord, 'currentTokenId' | 'currentTokenCode'>,
  stats: Pick<QueueStatsRecord, 'lastIssuedDate'> | undefined,
  todayKey: string
): boolean {
  return Boolean(counter.currentTokenId) && getCounterServingCodeToday(counter, stats, todayKey) === null;
}

export function emailToAdminDocId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function slugifyId(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function parseJoinServiceId(search: string, hash = ''): string | null {
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const fromSearch = params.get('join')?.trim() ?? '';
    if (/^[a-zA-Z0-9_-]{1,64}$/.test(fromSearch)) {
      return fromSearch;
    }
    const cleanHash = hash.replace(/^#/, '');
    if (cleanHash.startsWith('join=')) {
      const fromHash = decodeURIComponent(cleanHash.slice(5)).trim();
      if (/^[a-zA-Z0-9_-]{1,64}$/.test(fromHash)) {
        return fromHash;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function buildServiceJoinUrl(origin: string, serviceId: string): string {
  const safeOrigin = origin.replace(/\/+$/, '');
  return `${safeOrigin}/?join=${encodeURIComponent(serviceId)}`;
}

export type AnnouncementLanguage = 'en' | 'ta';

export function buildTokenAnnouncementText(
  tokenCode: string,
  counterName: string,
  lang: AnnouncementLanguage
): string {
  const spokenCode = tokenCode.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  const safeCounter = counterName.trim() || 'the counter';
  if (lang === 'ta') {
    return `டோக்கன் ${spokenCode}, தயவுசெய்து ${safeCounter} க்கு செல்லவும்.`;
  }
  return `Token ${spokenCode}, please go to ${safeCounter}.`;
}

export function isValidServiceCode(code: string): boolean {
  return /^[A-Z]{2,5}$/.test(code.trim().toUpperCase());
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase());
}

export function isBootstrappedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
}

/**
 * Formula: people ahead × average service time ÷ open counters.
 * Returns null when openCounters <= 0 (service currently unavailable).
 */
export function calculateEstimatedWaitMinutes(
  peopleAhead: number,
  avgServiceMinutes: number,
  openCounters: number
): number | null {
  if (!Number.isFinite(openCounters) || openCounters <= 0) {
    return null;
  }
  const safeAhead = Math.max(0, peopleAhead);
  const safeAvg = Math.max(1, avgServiceMinutes);
  if (safeAhead === 0) return 0;
  return Math.ceil((safeAhead * safeAvg) / openCounters);
}

export function formatWaitEstimate(minutes: number | null): string {
  if (minutes === null) return 'No open counters';
  if (minutes === 0) return 'Next up';
  if (minutes < 60) return `~${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `~${hrs} hr` : `~${hrs}h ${rem}m`;
}

export interface ServiceQueueMetrics {
  waitingCount: number;
  openCounterCount: number;
  totalCounterCount: number;
  avgMinutes: number;
  isSmartAvg: boolean;
  sampleCount: number;
  estimatedWaitMinutes: number | null;
  estimatedWaitLabel: string;
}

/**
 * Single shared calculation for waiting count, effective average service time,
 * open counter count, and estimated wait across every CampusQueue screen.
 */
export function computeServiceQueueMetrics(
  service: Pick<ServiceRecord, 'id' | 'avgServiceMinutes'>,
  counters: Pick<CounterRecord, 'serviceId' | 'isOpen'>[],
  stats:
    | Pick<QueueStatsRecord, 'lastIssuedDate' | 'waitingCount' | 'recentServiceDurations'>
    | undefined,
  todayKey: string,
  waitCountOverride?: number
): ServiceQueueMetrics {
  const serviceCounters = counters.filter((c) => c.serviceId === service.id);
  const openCounterCount = serviceCounters.filter((c) => c.isOpen).length;
  const waitingCount = getEffectiveWaitingCount(stats, todayKey);
  const avgInfo = getEffectiveAvgServiceMinutes(
    service.avgServiceMinutes,
    stats?.recentServiceDurations
  );
  const effectiveWaitBasis =
    typeof waitCountOverride === 'number' ? Math.max(0, waitCountOverride) : waitingCount;
  const estimatedWaitMinutes = calculateEstimatedWaitMinutes(
    effectiveWaitBasis,
    avgInfo.avgMinutes,
    openCounterCount
  );

  return {
    waitingCount,
    openCounterCount,
    totalCounterCount: serviceCounters.length,
    avgMinutes: avgInfo.avgMinutes,
    isSmartAvg: avgInfo.isSmart,
    sampleCount: avgInfo.sampleCount,
    estimatedWaitMinutes,
    estimatedWaitLabel: formatWaitEstimate(estimatedWaitMinutes),
  };
}

export function sanitizeErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (!error) return fallback;
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  const inspectText = (text: string): string | null => {
    const lower = text.toLowerCase();
    if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
      return 'Daily database quota exceeded. It resets at midnight Pacific time.';
    }
    if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
      return 'You do not have permission to perform this action.';
    }
    if (lower.includes('auth/popup-closed-by-user')) {
      return 'Sign-in was cancelled before completing.';
    }
    if (lower.includes('auth/popup-blocked')) {
      return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
    }
    if (
      lower.includes('auth/network-request-failed') ||
      lower.includes('client is offline') ||
      lower.includes('network error') ||
      lower.includes('unavailable')
    ) {
      return 'Unable to reach the server. Please check your connection and try again.';
    }
    if (lower.includes('aborted') || lower.includes('failed-precondition')) {
      return 'The queue changed while updating. Please try again.';
    }
    return null;
  };

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown; message?: unknown };
      const nested =
        typeof parsed?.error === 'string'
          ? parsed.error
          : typeof parsed?.message === 'string'
            ? parsed.message
            : '';
      const mapped = nested ? inspectText(nested) : null;
      return mapped ?? fallback;
    } catch {
      return fallback;
    }
  }

  const mapped = inspectText(trimmed);
  if (mapped) return mapped;

  // Never surface raw JSON blobs, stack traces, internal paths, emails, or auth metadata.
  const looksSensitiveOrRaw =
    trimmed.length > 160 ||
    trimmed.includes('{') ||
    trimmed.includes('}') ||
    trimmed.includes('\n    at ') ||
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(trimmed) ||
    /(authInfo|providerInfo|userId|emailVerified|firebase\/|firestore\/|projects\/|users\/|tokens\/|admins\/|activeLocks\/)/i.test(
      trimmed
    );

  if (looksSensitiveOrRaw) return fallback;
  return trimmed;
}

export function computeWaitingTimeMinutes(createdAtMs: number | null, calledAtMs: number | null): number | null {
  if (createdAtMs === null || calledAtMs === null) return null;
  if (!Number.isFinite(createdAtMs) || !Number.isFinite(calledAtMs)) return null;
  const diffMin = Math.max(0, (calledAtMs - createdAtMs) / 60000);
  return Math.min(1440, Math.round(diffMin * 10) / 10);
}

export const SMART_AVG_MIN_SAMPLES = 5;
export const SMART_AVG_MAX_SAMPLES = 20;
export const SMART_AVG_MIN_DURATION_MINUTES = 1;

export function computeServiceDurationMinutes(
  calledAtMs: number | null,
  completedAtMs: number | null
): number | null {
  if (calledAtMs === null || completedAtMs === null) return null;
  if (!Number.isFinite(calledAtMs) || !Number.isFinite(completedAtMs)) return null;
  if (completedAtMs < calledAtMs) return null;
  const diffMin = (completedAtMs - calledAtMs) / 60000;
  if (diffMin < SMART_AVG_MIN_DURATION_MINUTES) return null;
  const rounded = Math.round(diffMin * 10) / 10;
  return Math.min(180, rounded);
}

export function getSmartDurationToRecord(
  token: Pick<TokenRecord, 'dateKey'>,
  calledAtMs: number | null,
  completedAtMs: number | null,
  todayKey: string
): number | null {
  if (token.dateKey !== todayKey) return null;
  return computeServiceDurationMinutes(calledAtMs, completedAtMs);
}

export function appendRecentServiceDuration(
  existing: number[] | undefined,
  nextDuration: number
): number[] {
  const base = Array.isArray(existing)
    ? existing.filter(
        (n) =>
          typeof n === 'number' &&
          Number.isFinite(n) &&
          n >= SMART_AVG_MIN_DURATION_MINUTES &&
          n <= 180
      )
    : [];
  if (!Number.isFinite(nextDuration) || nextDuration < SMART_AVG_MIN_DURATION_MINUTES) {
    return base.slice(-SMART_AVG_MAX_SAMPLES);
  }
  const safe = Math.min(180, Math.round(nextDuration * 10) / 10);
  return [...base, safe].slice(-SMART_AVG_MAX_SAMPLES);
}

export function getEffectiveAvgServiceMinutes(
  configuredAvg: number,
  recentDurations?: number[]
): { avgMinutes: number; isSmart: boolean; sampleCount: number } {
  const safeConfigured = Math.max(1, Math.min(180, Number.isFinite(configuredAvg) ? configuredAvg : 5));
  const valid = Array.isArray(recentDurations)
    ? recentDurations
        .filter(
          (n) =>
            typeof n === 'number' &&
            Number.isFinite(n) &&
            n >= SMART_AVG_MIN_DURATION_MINUTES &&
            n <= 180
        )
        .slice(-SMART_AVG_MAX_SAMPLES)
    : [];
  if (valid.length < SMART_AVG_MIN_SAMPLES) {
    return { avgMinutes: safeConfigured, isSmart: false, sampleCount: valid.length };
  }
  const sum = valid.reduce((acc, n) => acc + n, 0);
  const mean = Math.round((sum / valid.length) * 10) / 10;
  return {
    avgMinutes: Math.max(SMART_AVG_MIN_DURATION_MINUTES, Math.min(180, mean)),
    isSmart: true,
    sampleCount: valid.length,
  };
}

export const BEST_TIME_MIN_TOTAL_TOKENS = 10;

export function hourToKey(hour: number): string {
  const safe = Math.max(0, Math.min(23, Math.floor(hour)));
  return `h${safe < 10 ? `0${safe}` : String(safe)}`;
}

export function createEmptyHourlyCounts(): Record<string, number> {
  const map: Record<string, number> = {};
  for (let h = 0; h < 24; h += 1) {
    map[hourToKey(h)] = 0;
  }
  return map;
}

export function formatHourLabel12(hour: number): string {
  const safe = ((Math.floor(hour) % 24) + 24) % 24;
  if (safe === 0) return '12 AM';
  if (safe < 12) return `${safe} AM`;
  if (safe === 12) return '12 PM';
  return `${safe - 12} PM`;
}

export function formatHourWindow(hour: number): string {
  const start = ((Math.floor(hour) % 24) + 24) % 24;
  const end = (start + 1) % 24;
  return `${formatHourLabel12(start)}–${formatHourLabel12(end)}`;
}

export function computeBestTimeToVisit(
  hourly: Pick<HourlyStatsRecord, 'totalTokens' | 'counts'> | undefined
): {
  enoughData: boolean;
  totalTokens: number;
  bestHours: { hour: number; label: string; count: number }[];
} {
  const totalTokens = hourly?.totalTokens ?? 0;
  if (!hourly || totalTokens < BEST_TIME_MIN_TOTAL_TOKENS) {
    return { enoughData: false, totalTokens, bestHours: [] };
  }

  // Standard campus operating hours (8 AM – 6 PM IST), plus any off-hours with recorded tokens
  const candidateSet = new Set<number>();
  for (let h = 8; h <= 17; h += 1) {
    candidateSet.add(h);
  }
  for (let h = 0; h < 24; h += 1) {
    const val = hourly.counts[hourToKey(h)] ?? 0;
    if (val > 0) candidateSet.add(h);
  }

  const ranked = Array.from(candidateSet)
    .map((hour) => ({
      hour,
      count: Math.max(0, Number(hourly.counts[hourToKey(hour)] ?? 0)),
      label: formatHourWindow(hour),
    }))
    .sort((a, b) => a.count - b.count || a.hour - b.hour);

  return {
    enoughData: true,
    totalTokens,
    bestHours: ranked.slice(0, 2),
  };
}

export function computePeopleAheadForToken(
  token: Pick<TokenRecord, 'status' | 'dateKey' | 'number'>,
  stats: Pick<QueueStatsRecord, 'lastIssuedDate' | 'waitingNumbers'> | undefined
): number {
  if (token.status !== 'waiting' || !stats) return 0;
  if (token.dateKey !== stats.lastIssuedDate) return 0;
  return stats.waitingNumbers.filter((n) => n < token.number).length;
}

export function isTokenStale(token: Pick<TokenRecord, 'dateKey'>, todayKey: string): boolean {
  return token.dateKey !== todayKey;
}

export function isTokenActiveToday(
  token: Pick<TokenRecord, 'status' | 'dateKey'>,
  todayKey: string
): boolean {
  return (token.status === 'waiting' || token.status === 'serving') && !isTokenStale(token, todayKey);
}

export function shouldMutateWaitingNumbersForToken(
  token: Pick<TokenRecord, 'dateKey' | 'number'>,
  stats: Pick<QueueStatsRecord, 'lastIssuedDate' | 'waitingNumbers'>,
  todayKey: string
): boolean {
  if (token.dateKey !== todayKey) return false;
  if (stats.lastIssuedDate !== todayKey) return false;
  return stats.waitingNumbers.includes(token.number);
}

export function appendWaitingNumber(waitingNumbers: number[], nextNumber: number): number[] {
  return [...waitingNumbers, nextNumber];
}

export function removeWaitingNumber(waitingNumbers: number[], numberToRemove: number): number[] {
  return waitingNumbers.filter((n) => n !== numberToRemove);
}

export function evaluateActiveLock(
  lockExists: boolean,
  lockedToken: Pick<TokenRecord, 'status' | 'dateKey' | 'code'> | null,
  todayKey: string
): { action: 'none' | 'block' | 'replace_only' | 'cancel_and_replace'; existingCode?: string } {
  if (!lockExists) {
    return { action: 'none' };
  }
  if (!lockedToken) {
    return { action: 'replace_only' };
  }
  const isActiveStatus = lockedToken.status === 'waiting' || lockedToken.status === 'serving';
  if (!isActiveStatus) {
    return { action: 'replace_only' };
  }
  if (!isTokenStale(lockedToken, todayKey)) {
    return { action: 'block', existingCode: lockedToken.code };
  }
  return { action: 'cancel_and_replace', existingCode: lockedToken.code };
}

export function getNextTokenRolloverState(
  stats: Pick<QueueStatsRecord, 'lastIssuedDate' | 'lastIssuedNumber' | 'lastCalledNumber' | 'waitingNumbers'>,
  todayKey: string
): {
  isRollover: boolean;
  nextNumber: number;
  nextWaitingNumbers: number[];
  nextLastCalledNumber: number;
} {
  if (stats.lastIssuedDate !== todayKey) {
    return {
      isRollover: true,
      nextNumber: 1,
      nextWaitingNumbers: [1],
      nextLastCalledNumber: 0,
    };
  }
  const nextNumber = stats.lastIssuedNumber + 1;
  return {
    isRollover: false,
    nextNumber,
    nextWaitingNumbers: appendWaitingNumber(stats.waitingNumbers, nextNumber),
    nextLastCalledNumber: stats.lastCalledNumber,
  };
}

export function shouldTriggerNotification(
  status: TokenStatus,
  peopleAhead: number,
  alreadyNotifiedKeys: Set<string>,
  tokenId: string
): 'near' | 'called' | null {
  if (status === 'serving') {
    const key = `${tokenId}:called`;
    if (!alreadyNotifiedKeys.has(key)) {
      return 'called';
    }
    return null;
  }
  if (status === 'waiting' && peopleAhead <= 3) {
    const key = `${tokenId}:near`;
    if (!alreadyNotifiedKeys.has(key)) {
      return 'near';
    }
  }
  return null;
}

export function timestampToMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object' && value !== null) {
    if ('toMillis' in value && typeof (value as { toMillis: unknown }).toMillis === 'function') {
      return (value as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in value && typeof (value as { seconds: unknown }).seconds === 'number') {
      return (value as { seconds: number }).seconds * 1000;
    }
  }
  return null;
}

export function formatShortTime(value: unknown): string {
  const ms = timestampToMillis(value);
  if (ms === null) return '—';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTimeShort(value: unknown): string {
  const ms = timestampToMillis(value);
  if (ms === null) return '—';
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface AnalyticsSummary {
  totalTokens: number;
  todayTokens: number;
  completedTokens: number;
  cancelledTokens: number;
  skippedTokens: number;
  avgWaitMinutes: number;
  avgRating: number | null;
  ratedCount: number;
  tokensPerDay: { date: string; count: number; avgWait: number }[];
  tokensPerService: {
    serviceName: string;
    serviceCode: string;
    count: number;
    avgWait: number;
    avgRating: number | null;
    ratedCount: number;
  }[];
  peakHours: { hourLabel: string; hour: number; count: number }[];
}

export function computeAnalyticsSummary(tokens: TokenRecord[], todayKey: string): AnalyticsSummary {
  const dayMap = new Map<string, { count: number; waitSum: number; waitCount: number }>();
  const serviceMap = new Map<
    string,
    {
      name: string;
      code: string;
      count: number;
      waitSum: number;
      waitCount: number;
      ratingSum: number;
      ratingCount: number;
    }
  >();
  const hourCounts = new Array<number>(24).fill(0);

  let waitSumAll = 0;
  let waitCountAll = 0;
  let ratingSumAll = 0;
  let ratingCountAll = 0;
  let todayTokens = 0;
  let completedTokens = 0;
  let cancelledTokens = 0;
  let skippedTokens = 0;

  for (const token of tokens) {
    if (token.dateKey === todayKey) todayTokens += 1;
    if (token.status === 'completed') completedTokens += 1;
    if (token.status === 'cancelled') cancelledTokens += 1;
    if (token.status === 'skipped') skippedTokens += 1;

    const computedWait =
      typeof token.waitingMinutes === 'number'
        ? token.waitingMinutes
        : computeWaitingTimeMinutes(timestampToMillis(token.createdAt), timestampToMillis(token.calledAt));

    if (computedWait !== null) {
      waitSumAll += computedWait;
      waitCountAll += 1;
    }

    const dayEntry = dayMap.get(token.dateKey) ?? { count: 0, waitSum: 0, waitCount: 0 };
    dayEntry.count += 1;
    if (computedWait !== null) {
      dayEntry.waitSum += computedWait;
      dayEntry.waitCount += 1;
    }
    dayMap.set(token.dateKey, dayEntry);

    const svcEntry = serviceMap.get(token.serviceId) ?? {
      name: token.serviceName,
      code: token.serviceCode,
      count: 0,
      waitSum: 0,
      waitCount: 0,
      ratingSum: 0,
      ratingCount: 0,
    };
    svcEntry.count += 1;
    if (computedWait !== null) {
      svcEntry.waitSum += computedWait;
      svcEntry.waitCount += 1;
    }
    if (
      typeof token.rating === 'number' &&
      Number.isFinite(token.rating) &&
      token.rating >= 1 &&
      token.rating <= 5
    ) {
      ratingSumAll += token.rating;
      ratingCountAll += 1;
      svcEntry.ratingSum += token.rating;
      svcEntry.ratingCount += 1;
    }
    serviceMap.set(token.serviceId, svcEntry);

    const h = Math.max(0, Math.min(23, Math.floor(token.hourOfDay)));
    hourCounts[h] += 1;
  }

  const tokensPerDay = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, stats]) => ({
      date: date.slice(5),
      count: stats.count,
      avgWait: stats.waitCount > 0 ? Math.round((stats.waitSum / stats.waitCount) * 10) / 10 : 0,
    }));

  const tokensPerService = Array.from(serviceMap.values())
    .sort((a, b) => b.count - a.count)
    .map((s) => ({
      serviceName: s.name,
      serviceCode: s.code,
      count: s.count,
      avgWait: s.waitCount > 0 ? Math.round((s.waitSum / s.waitCount) * 10) / 10 : 0,
      avgRating: s.ratingCount > 0 ? Math.round((s.ratingSum / s.ratingCount) * 10) / 10 : null,
      ratedCount: s.ratingCount,
    }));

  const peakHours = hourCounts
    .map((count, hour) => ({
      hour,
      hourLabel: `${String(hour).padStart(2, '0')}:00`,
      count,
    }))
    .filter((item) => item.count > 0 || (item.hour >= 8 && item.hour <= 18));

  return {
    totalTokens: tokens.length,
    todayTokens,
    completedTokens,
    cancelledTokens,
    skippedTokens,
    avgWaitMinutes: waitCountAll > 0 ? Math.round((waitSumAll / waitCountAll) * 10) / 10 : 0,
    avgRating: ratingCountAll > 0 ? Math.round((ratingSumAll / ratingCountAll) * 10) / 10 : null,
    ratedCount: ratingCountAll,
    tokensPerDay,
    tokensPerService,
    peakHours,
  };
}

export const SEED_SERVICES: {
  id: string;
  name: string;
  code: string;
  description: string;
  avgServiceMinutes: number;
  sortOrder: number;
  counters: { id: string; name: string; number: number; isOpen: boolean }[];
}[] = [
  {
    id: 'admin_office',
    name: 'Admin Office',
    code: 'ADM',
    description: 'Transcripts, fee clearance, ID cards, and enrollment verification.',
    avgServiceMinutes: 6,
    sortOrder: 1,
    counters: [
      { id: 'admin_office_c1', name: 'Counter 1', number: 1, isOpen: true },
      { id: 'admin_office_c2', name: 'Counter 2', number: 2, isOpen: true },
    ],
  },
  {
    id: 'library',
    name: 'Library',
    code: 'LIB',
    description: 'Book checkout, returns, renewals, and reading room passes.',
    avgServiceMinutes: 4,
    sortOrder: 2,
    counters: [
      { id: 'library_c1', name: 'Desk 1', number: 1, isOpen: true },
      { id: 'library_c2', name: 'Desk 2', number: 2, isOpen: true },
    ],
  },
  {
    id: 'laboratory',
    name: 'Laboratory',
    code: 'LAB',
    description: 'Lab equipment issue, safety clearance, and instrument booking.',
    avgServiceMinutes: 8,
    sortOrder: 3,
    counters: [{ id: 'laboratory_c1', name: 'Window 1', number: 1, isOpen: true }],
  },
  {
    id: 'cafeteria',
    name: 'Cafeteria',
    code: 'CAF',
    description: 'Meal token pickup, prepaid card recharge, and catering orders.',
    avgServiceMinutes: 3,
    sortOrder: 4,
    counters: [
      { id: 'cafeteria_c1', name: 'Counter 1', number: 1, isOpen: true },
      { id: 'cafeteria_c2', name: 'Counter 2', number: 2, isOpen: false },
    ],
  },
];
