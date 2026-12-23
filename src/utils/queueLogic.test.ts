import test from 'node:test';
import assert from 'node:assert/strict';
import {
  padTokenNumber,
  formatTokenCode,
  buildTokenId,
  emailToAdminDocId,
  calculateEstimatedWaitMinutes,
  formatWaitEstimate,
  computeWaitingTimeMinutes,
  computePeopleAheadForToken,
  getNextTokenRolloverState,
  shouldTriggerNotification,
  computeAnalyticsSummary,
  isTokenStale,
  isTokenActiveToday,
  shouldMutateWaitingNumbersForToken,
  evaluateActiveLock,
  appendWaitingNumber,
  removeWaitingNumber,
  getTodayDateKey,
  getDateKeyDaysAgo,
  getIstHourOfDay,
  extractDateKeyFromTokenId,
  getEffectiveWaitingCount,
  getCounterServingCodeToday,
  isCounterServingStale,
  parseJoinServiceId,
  buildServiceJoinUrl,
  buildTokenAnnouncementText,
  computeServiceDurationMinutes,
  getSmartDurationToRecord,
  appendRecentServiceDuration,
  getEffectiveAvgServiceMinutes,
  createEmptyHourlyCounts,
  hourToKey,
  formatHourWindow,
  computeBestTimeToVisit,
  computeServiceQueueMetrics,
  sanitizeErrorMessage,
} from './queueLogic';
import type { TokenRecord } from '../types';

test('token formatting pads daily numbers cleanly', () => {
  assert.equal(padTokenNumber(7), '007');
  assert.equal(padTokenNumber(42), '042');
  assert.equal(padTokenNumber(123), '123');
  assert.equal(formatTokenCode('lib', 7), 'LIB-007');
  assert.equal(buildTokenId('library', '2026-12-22', 7), 'library_2026-12-22_007');
});

test('emailToAdminDocId produces safe Firestore IDs', () => {
  assert.equal(emailToAdminDocId('Admin.User+1@Campus.EDU'), 'admin_user_1_campus_edu');
});

test('estimated wait handles normal and zero open counters', () => {
  assert.equal(calculateEstimatedWaitMinutes(6, 5, 2), 15);
  assert.equal(calculateEstimatedWaitMinutes(5, 4, 3), 7);
  assert.equal(calculateEstimatedWaitMinutes(0, 6, 2), 0);
  assert.equal(calculateEstimatedWaitMinutes(4, 5, 0), null);
  assert.equal(formatWaitEstimate(null), 'No open counters');
  assert.equal(formatWaitEstimate(0), 'Next up');
  assert.equal(formatWaitEstimate(15), '~15 min');
  assert.equal(formatWaitEstimate(75), '~1h 15m');
});

test('waiting time equals calledAt minus createdAt in minutes', () => {
  const created = Date.UTC(2026, 11, 22, 9, 0, 0);
  const called = Date.UTC(2026, 11, 22, 9, 12, 30);
  assert.equal(computeWaitingTimeMinutes(created, called), 12.5);
  assert.equal(computeWaitingTimeMinutes(created, null), null);
});

test('peopleAhead counts strictly lower waiting token numbers for same day', () => {
  const stats = { lastIssuedDate: '2026-12-22', waitingNumbers: [4, 5, 8, 10] };
  assert.equal(
    computePeopleAheadForToken({ status: 'waiting', dateKey: '2026-12-22', number: 8 }, stats),
    2
  );
  assert.equal(
    computePeopleAheadForToken({ status: 'serving', dateKey: '2026-12-22', number: 8 }, stats),
    0
  );
  assert.equal(
    computePeopleAheadForToken({ status: 'waiting', dateKey: '2026-12-21', number: 8 }, stats),
    0
  );
});

test('daily rollover resets numbering to 1 on a new day', () => {
  const sameDay = getNextTokenRolloverState(
    { lastIssuedDate: '2026-12-22', lastIssuedNumber: 6, lastCalledNumber: 4, waitingNumbers: [5, 6] },
    '2026-12-22'
  );
  assert.equal(sameDay.isRollover, false);
  assert.equal(sameDay.nextNumber, 7);
  assert.deepEqual(sameDay.nextWaitingNumbers, [5, 6, 7]);

  const nextDay = getNextTokenRolloverState(
    { lastIssuedDate: '2026-12-22', lastIssuedNumber: 14, lastCalledNumber: 14, waitingNumbers: [] },
    '2026-12-23'
  );
  assert.equal(nextDay.isRollover, true);
  assert.equal(nextDay.nextNumber, 1);
  assert.deepEqual(nextDay.nextWaitingNumbers, [1]);
  assert.equal(nextDay.nextLastCalledNumber, 0);
});

test('notification triggers once at <= 3 ahead and once when called', () => {
  const seen = new Set<string>();
  assert.equal(shouldTriggerNotification('waiting', 5, seen, 't1'), null);
  assert.equal(shouldTriggerNotification('waiting', 3, seen, 't1'), 'near');
  seen.add('t1:near');
  assert.equal(shouldTriggerNotification('waiting', 1, seen, 't1'), null);
  assert.equal(shouldTriggerNotification('serving', 0, seen, 't1'), 'called');
  seen.add('t1:called');
  assert.equal(shouldTriggerNotification('serving', 0, seen, 't1'), null);
});

test('analytics summary aggregates daily counts, average wait, service breakdown, and peak hours', () => {
  const sample: TokenRecord[] = [
    {
      tokenId: 'lib_2026-12-22_001',
      serviceId: 'library',
      serviceName: 'Library',
      serviceCode: 'LIB',
      dateKey: '2026-12-22',
      number: 1,
      code: 'LIB-001',
      studentUid: 'u1',
      studentName: 'A',
      status: 'completed',
      counterId: 'c1',
      counterName: 'Desk 1',
      counterNumber: 1,
      waitingMinutes: 4,
      hourOfDay: 10,
      createdAt: 1,
      calledAt: 2,
      completedAt: 3,
    },
    {
      tokenId: 'lib_2026-12-22_002',
      serviceId: 'library',
      serviceName: 'Library',
      serviceCode: 'LIB',
      dateKey: '2026-12-22',
      number: 2,
      code: 'LIB-002',
      studentUid: 'u2',
      studentName: 'B',
      status: 'cancelled',
      counterId: null,
      counterName: null,
      counterNumber: null,
      waitingMinutes: null,
      hourOfDay: 10,
      createdAt: 1,
      calledAt: null,
      completedAt: 2,
    },
    {
      tokenId: 'adm_2026-12-21_001',
      serviceId: 'admin_office',
      serviceName: 'Admin Office',
      serviceCode: 'ADM',
      dateKey: '2026-12-21',
      number: 1,
      code: 'ADM-001',
      studentUid: 'u3',
      studentName: 'C',
      status: 'completed',
      counterId: 'c2',
      counterName: 'Counter 1',
      counterNumber: 1,
      waitingMinutes: 10,
      hourOfDay: 14,
      createdAt: 1,
      calledAt: 2,
      completedAt: 3,
    },
  ];
  const summary = computeAnalyticsSummary(sample, '2026-12-22');
  assert.equal(summary.totalTokens, 3);
  assert.equal(summary.todayTokens, 2);
  assert.equal(summary.completedTokens, 2);
  assert.equal(summary.cancelledTokens, 1);
  assert.equal(summary.avgWaitMinutes, 7);
  assert.equal(summary.tokensPerService[0].serviceCode, 'LIB');
  assert.equal(summary.tokensPerService[0].count, 2);
  const hour10 = summary.peakHours.find((h) => h.hour === 10);
  assert.equal(hour10?.count, 2);
});

test('isTokenStale and isTokenActiveToday ignore tokens from previous days', () => {
  assert.equal(isTokenStale({ dateKey: '2026-12-21' }, '2026-12-22'), true);
  assert.equal(isTokenStale({ dateKey: '2026-12-22' }, '2026-12-22'), false);
  assert.equal(isTokenActiveToday({ status: 'waiting', dateKey: '2026-12-21' }, '2026-12-22'), false);
  assert.equal(isTokenActiveToday({ status: 'serving', dateKey: '2026-12-21' }, '2026-12-22'), false);
  assert.equal(isTokenActiveToday({ status: 'waiting', dateKey: '2026-12-22' }, '2026-12-22'), true);
  assert.equal(isTokenActiveToday({ status: 'serving', dateKey: '2026-12-22' }, '2026-12-22'), true);
  assert.equal(isTokenActiveToday({ status: 'cancelled', dateKey: '2026-12-22' }, '2026-12-22'), false);
});

test('evaluateActiveLock blocks only same-day active tokens and releases stale or terminal locks', () => {
  assert.deepEqual(evaluateActiveLock(false, null, '2026-12-22'), { action: 'none' });
  assert.deepEqual(evaluateActiveLock(true, null, '2026-12-22'), { action: 'replace_only' });
  assert.deepEqual(
    evaluateActiveLock(true, { status: 'completed', dateKey: '2026-12-22', code: 'LIB-001' }, '2026-12-22'),
    { action: 'replace_only' }
  );
  assert.deepEqual(
    evaluateActiveLock(true, { status: 'waiting', dateKey: '2026-12-22', code: 'LIB-002' }, '2026-12-22'),
    { action: 'block', existingCode: 'LIB-002' }
  );
  assert.deepEqual(
    evaluateActiveLock(true, { status: 'serving', dateKey: '2026-12-22', code: 'LIB-003' }, '2026-12-22'),
    { action: 'block', existingCode: 'LIB-003' }
  );
  assert.deepEqual(
    evaluateActiveLock(true, { status: 'waiting', dateKey: '2026-12-21', code: 'LIB-009' }, '2026-12-22'),
    { action: 'cancel_and_replace', existingCode: 'LIB-009' }
  );
  assert.deepEqual(
    evaluateActiveLock(true, { status: 'serving', dateKey: '2026-12-21', code: 'LIB-010' }, '2026-12-22'),
    { action: 'cancel_and_replace', existingCode: 'LIB-010' }
  );
});

test('shouldMutateWaitingNumbersForToken never allows old-date tokens to touch today waitingNumbers', () => {
  const todayStats = { lastIssuedDate: '2026-12-22', waitingNumbers: [1, 2, 3] };
  assert.equal(
    shouldMutateWaitingNumbersForToken({ dateKey: '2026-12-21', number: 2 }, todayStats, '2026-12-22'),
    false
  );
  assert.equal(
    shouldMutateWaitingNumbersForToken({ dateKey: '2026-12-22', number: 4 }, todayStats, '2026-12-22'),
    false
  );
  assert.equal(
    shouldMutateWaitingNumbersForToken(
      { dateKey: '2026-12-21', number: 2 },
      { lastIssuedDate: '2026-12-21', waitingNumbers: [1, 2, 3] },
      '2026-12-22'
    ),
    false
  );
  assert.equal(
    shouldMutateWaitingNumbersForToken({ dateKey: '2026-12-22', number: 2 }, todayStats, '2026-12-22'),
    true
  );
});

test('appendWaitingNumber and removeWaitingNumber preserve all other waiting numbers intact', () => {
  assert.deepEqual(appendWaitingNumber([2, 4, 5], 6), [2, 4, 5, 6]);
  assert.deepEqual(removeWaitingNumber([2, 4, 5], 4), [2, 5]);
  assert.deepEqual(removeWaitingNumber([2, 4, 5], 99), [2, 4, 5]);
});

test('IST (Asia/Kolkata) date keys and hour roll over at 18:30 UTC', () => {
  const beforeIstMidnight = new Date('2026-12-22T18:29:59Z');
  const atIstMidnight = new Date('2026-12-22T18:30:00Z');
  assert.equal(getTodayDateKey(beforeIstMidnight), '2026-12-22');
  assert.equal(getIstHourOfDay(beforeIstMidnight), 23);
  assert.equal(getTodayDateKey(atIstMidnight), '2026-12-23');
  assert.equal(getIstHourOfDay(atIstMidnight), 0);
  assert.equal(getDateKeyDaysAgo(13, atIstMidnight), '2026-12-10');
});

test('extractDateKeyFromTokenId extracts YYYY-MM-DD from deterministic token IDs', () => {
  assert.equal(extractDateKeyFromTokenId('library_2026-12-22_007'), '2026-12-22');
  assert.equal(extractDateKeyFromTokenId('admin_office_2026-12-01_105'), '2026-12-01');
  assert.equal(extractDateKeyFromTokenId('invalid-id'), null);
  assert.equal(extractDateKeyFromTokenId(null), null);
});

test('getEffectiveWaitingCount returns 0 when queueStats is from a previous day', () => {
  assert.equal(
    getEffectiveWaitingCount({ lastIssuedDate: '2026-12-21', waitingCount: 7 }, '2026-12-22'),
    0
  );
  assert.equal(
    getEffectiveWaitingCount({ lastIssuedDate: '2026-12-22', waitingCount: 4 }, '2026-12-22'),
    4
  );
  assert.equal(getEffectiveWaitingCount(undefined, '2026-12-22'), 0);
});

test('getCounterServingCodeToday and isCounterServingStale hide yesterday tokens', () => {
  const todayStats = { lastIssuedDate: '2026-12-22' };
  const yesterdayStats = { lastIssuedDate: '2026-12-21' };
  const yesterdayCounter = { currentTokenId: 'library_2026-12-21_005', currentTokenCode: 'LIB-005' };
  const todayCounter = { currentTokenId: 'library_2026-12-22_003', currentTokenCode: 'LIB-003' };

  assert.equal(getCounterServingCodeToday(yesterdayCounter, todayStats, '2026-12-22'), null);
  assert.equal(isCounterServingStale(yesterdayCounter, todayStats, '2026-12-22'), true);

  assert.equal(getCounterServingCodeToday(todayCounter, yesterdayStats, '2026-12-22'), null);
  assert.equal(isCounterServingStale(todayCounter, yesterdayStats, '2026-12-22'), true);

  assert.equal(getCounterServingCodeToday(todayCounter, todayStats, '2026-12-22'), 'LIB-003');
  assert.equal(isCounterServingStale(todayCounter, todayStats, '2026-12-22'), false);
});

test('parseJoinServiceId and buildServiceJoinUrl validate and preserve service join links', () => {
  assert.equal(buildServiceJoinUrl('https://campus.example/', 'library'), 'https://campus.example/?join=library');
  assert.equal(parseJoinServiceId('?join=library'), 'library');
  assert.equal(parseJoinServiceId('join=admin_office'), 'admin_office');
  assert.equal(parseJoinServiceId('', '#join=cafeteria'), 'cafeteria');
  assert.equal(parseJoinServiceId('?join=bad/path!'), null);
  assert.equal(parseJoinServiceId(''), null);
});

test('buildTokenAnnouncementText formats English and Tamil voice announcements cleanly', () => {
  assert.equal(
    buildTokenAnnouncementText('LIB-007', 'Desk 1', 'en'),
    'Token LIB 007, please go to Desk 1.'
  );
  assert.equal(
    buildTokenAnnouncementText('LIB-007', 'Desk 1', 'ta'),
    'டோக்கன் LIB 007, தயவுசெய்து Desk 1 க்கு செல்லவும்.'
  );
});

test('smart wait estimate uses configured avg below 5 samples and rolling last 20 mean at >= 5', () => {
  const called = Date.UTC(2026, 11, 22, 10, 0, 0);
  const completed = Date.UTC(2026, 11, 22, 10, 6, 30);
  assert.equal(computeServiceDurationMinutes(called, completed), 6.5);
  assert.equal(computeServiceDurationMinutes(completed, called), null);

  assert.deepEqual(getEffectiveAvgServiceMinutes(5, [2, 3, 4, 5]), {
    avgMinutes: 5,
    isSmart: false,
    sampleCount: 4,
  });
  assert.deepEqual(getEffectiveAvgServiceMinutes(5, [2, 4, 6, 8, 10]), {
    avgMinutes: 6,
    isSmart: true,
    sampleCount: 5,
  });

  // Cap at last 20 durations
  const twentyOnes = new Array(20).fill(1);
  const updated = appendRecentServiceDuration(twentyOnes, 21);
  assert.equal(updated.length, 20);
  assert.equal(updated[19], 21);
  assert.equal(updated[0], 1);
  assert.equal(getEffectiveAvgServiceMinutes(5, updated).avgMinutes, 2);
});

test('smart wait ignores tokens not from today (IST) and durations under 1 minute', () => {
  const called = Date.UTC(2026, 11, 22, 10, 0, 0);
  const after59Sec = called + 59_000;
  const after60Sec = called + 60_000;
  const after90Sec = called + 90_000;

  assert.equal(computeServiceDurationMinutes(called, after59Sec), null);
  assert.equal(computeServiceDurationMinutes(called, after60Sec), 1);
  assert.equal(computeServiceDurationMinutes(called, after90Sec), 1.5);

  // Previous day token must be ignored even with a valid duration
  assert.equal(getSmartDurationToRecord({ dateKey: '2026-12-21' }, called, after90Sec, '2026-12-22'), null);
  // Today token under 1 minute must be ignored
  assert.equal(getSmartDurationToRecord({ dateKey: '2026-12-22' }, called, after59Sec, '2026-12-22'), null);
  // Today token at or above 1 minute is recorded
  assert.equal(getSmartDurationToRecord({ dateKey: '2026-12-22' }, called, after60Sec, '2026-12-22'), 1);
  assert.equal(getSmartDurationToRecord({ dateKey: '2026-12-22' }, called, after90Sec, '2026-12-22'), 1.5);

  // appendRecentServiceDuration ignores values under 1 minute without mutating existing samples
  assert.deepEqual(appendRecentServiceDuration([3, 4, 5], 0.9), [3, 4, 5]);
  assert.deepEqual(appendRecentServiceDuration([3, 4, 5], 0.5), [3, 4, 5]);
  assert.deepEqual(appendRecentServiceDuration([3, 4, 5], 1), [3, 4, 5, 1]);
});

test('computeBestTimeToVisit returns least busy hours and handles low data', () => {
  assert.equal(computeBestTimeToVisit(undefined).enoughData, false);
  const low = createEmptyHourlyCounts();
  low[hourToKey(10)] = 4;
  assert.equal(computeBestTimeToVisit({ totalTokens: 4, counts: low }).enoughData, false);

  const populated = createEmptyHourlyCounts();
  for (let h = 8; h <= 17; h += 1) populated[hourToKey(h)] = 6;
  populated[hourToKey(9)] = 1;
  populated[hourToKey(14)] = 2;
  const result = computeBestTimeToVisit({ totalTokens: 51, counts: populated });
  assert.equal(result.enoughData, true);
  assert.equal(result.bestHours.length, 2);
  assert.equal(result.bestHours[0].hour, 9);
  assert.equal(result.bestHours[0].label, formatHourWindow(9));
  assert.equal(result.bestHours[1].hour, 14);
});

test('computeAnalyticsSummary calculates average ratings overall and per service', () => {
  const sample: TokenRecord[] = [
    {
      tokenId: 'lib_2026-12-22_001',
      serviceId: 'library',
      serviceName: 'Library',
      serviceCode: 'LIB',
      dateKey: '2026-12-22',
      number: 1,
      code: 'LIB-001',
      studentUid: 'u1',
      studentName: 'A',
      status: 'completed',
      counterId: 'c1',
      counterName: 'Desk 1',
      counterNumber: 1,
      waitingMinutes: 4,
      hourOfDay: 10,
      createdAt: 1,
      calledAt: 2,
      completedAt: 3,
      rating: 5,
    },
    {
      tokenId: 'lib_2026-12-22_002',
      serviceId: 'library',
      serviceName: 'Library',
      serviceCode: 'LIB',
      dateKey: '2026-12-22',
      number: 2,
      code: 'LIB-002',
      studentUid: 'u2',
      studentName: 'B',
      status: 'completed',
      counterId: 'c1',
      counterName: 'Desk 1',
      counterNumber: 1,
      waitingMinutes: 6,
      hourOfDay: 11,
      createdAt: 1,
      calledAt: 2,
      completedAt: 3,
      rating: 4,
    },
    {
      tokenId: 'caf_2026-12-22_001',
      serviceId: 'cafeteria',
      serviceName: 'Cafeteria',
      serviceCode: 'CAF',
      dateKey: '2026-12-22',
      number: 1,
      code: 'CAF-001',
      studentUid: 'u3',
      studentName: 'C',
      status: 'completed',
      counterId: 'c2',
      counterName: 'Counter 1',
      counterNumber: 1,
      waitingMinutes: 2,
      hourOfDay: 12,
      createdAt: 1,
      calledAt: 2,
      completedAt: 3,
    },
  ];
  const summary = computeAnalyticsSummary(sample, '2026-12-22');
  assert.equal(summary.ratedCount, 2);
  assert.equal(summary.avgRating, 4.5);
  const lib = summary.tokensPerService.find((s) => s.serviceCode === 'LIB');
  const caf = summary.tokensPerService.find((s) => s.serviceCode === 'CAF');
  assert.equal(lib?.avgRating, 4.5);
  assert.equal(lib?.ratedCount, 2);
  assert.equal(caf?.avgRating, null);
  assert.equal(caf?.ratedCount, 0);
});

test('computeServiceQueueMetrics returns consistent waiting, counters, avg, and wait estimate', () => {
  const service = { id: 'library', avgServiceMinutes: 4 };
  const counters = [
    { serviceId: 'library', isOpen: true },
    { serviceId: 'library', isOpen: true },
    { serviceId: 'library', isOpen: false },
    { serviceId: 'cafeteria', isOpen: true },
  ];

  // Same-day stats with fewer than 5 smart samples uses configured avg (4 min)
  const sameDay = computeServiceQueueMetrics(
    service,
    counters,
    {
      lastIssuedDate: '2026-12-22',
      waitingCount: 5,
      recentServiceDurations: [2, 3],
    },
    '2026-12-22'
  );
  assert.equal(sameDay.waitingCount, 5);
  assert.equal(sameDay.openCounterCount, 2);
  assert.equal(sameDay.totalCounterCount, 3);
  assert.equal(sameDay.avgMinutes, 4);
  assert.equal(sameDay.isSmartAvg, false);
  assert.equal(sameDay.estimatedWaitMinutes, 10);
  assert.equal(sameDay.estimatedWaitLabel, '~10 min');

  // Same-day stats with >= 5 smart samples uses rolling smart avg
  const smart = computeServiceQueueMetrics(
    service,
    counters,
    {
      lastIssuedDate: '2026-12-22',
      waitingCount: 4,
      recentServiceDurations: [6, 6, 6, 6, 6],
    },
    '2026-12-22'
  );
  assert.equal(smart.avgMinutes, 6);
  assert.equal(smart.isSmartAvg, true);
  assert.equal(smart.sampleCount, 5);
  assert.equal(smart.estimatedWaitMinutes, 12);
  assert.equal(smart.estimatedWaitLabel, '~12 min');

  // Stale previous-day stats show 0 waiting and Next up
  const stale = computeServiceQueueMetrics(
    service,
    counters,
    {
      lastIssuedDate: '2026-12-21',
      waitingCount: 9,
    },
    '2026-12-22'
  );
  assert.equal(stale.waitingCount, 0);
  assert.equal(stale.estimatedWaitMinutes, 0);
  assert.equal(stale.estimatedWaitLabel, 'Next up');

  // Zero open counters returns null estimate and friendly label
  const closed = computeServiceQueueMetrics(
    service,
    [{ serviceId: 'library', isOpen: false }],
    { lastIssuedDate: '2026-12-22', waitingCount: 3 },
    '2026-12-22'
  );
  assert.equal(closed.openCounterCount, 0);
  assert.equal(closed.estimatedWaitMinutes, null);
  assert.equal(closed.estimatedWaitLabel, 'No open counters');

  // Optional waitCountOverride (used on Live Token view) computes wait from people ahead
  const overrideWait = computeServiceQueueMetrics(
    service,
    counters,
    { lastIssuedDate: '2026-12-22', waitingCount: 8 },
    '2026-12-22',
    2
  );
  assert.equal(overrideWait.waitingCount, 8);
  assert.equal(overrideWait.estimatedWaitMinutes, 4);
  assert.equal(overrideWait.estimatedWaitLabel, '~4 min');
});

test('smart average excludes legacy sub-1-minute samples and rejects yesterday IST tokens', () => {
  // Existing sub-1-minute entries do not count toward the 5-sample threshold or mean
  assert.deepEqual(getEffectiveAvgServiceMinutes(5, [0.2, 0.5, 4, 4, 4, 4]), {
    avgMinutes: 5,
    isSmart: false,
    sampleCount: 4,
  });
  assert.deepEqual(appendRecentServiceDuration([0.3, 2, 4], 3), [2, 4, 3]);

  // Across IST midnight (18:30 UTC), a token from 2026-12-22 is stale on 2026-12-23
  const calledMs = Date.parse('2026-12-22T18:28:00Z');
  const completedAfterIstMidnightMs = Date.parse('2026-12-22T18:32:00Z');
  const todayAtCompletion = getTodayDateKey(new Date(completedAfterIstMidnightMs));
  assert.equal(todayAtCompletion, '2026-12-23');
  assert.equal(
    getSmartDurationToRecord({ dateKey: '2026-12-22' }, calledMs, completedAfterIstMidnightMs, todayAtCompletion),
    null
  );
  assert.equal(
    getSmartDurationToRecord(
      { dateKey: '2026-12-23' },
      calledMs,
      calledMs + 59_999,
      '2026-12-23'
    ),
    null
  );
  assert.equal(
    getSmartDurationToRecord(
      { dateKey: '2026-12-23' },
      calledMs,
      calledMs + 60_000,
      '2026-12-23'
    ),
    1
  );
});

test('sanitizeErrorMessage never exposes raw JSON, stack traces, paths, or user details', () => {
  const rawJsonWithPii = JSON.stringify({
    error: 'Internal failure',
    authInfo: { userId: 'uid_secret_123', email: 'student@campus.edu' },
    path: 'users/uid_secret_123',
  });
  assert.equal(sanitizeErrorMessage(new Error(rawJsonWithPii)), 'Something went wrong. Please try again.');

  const rawJsonPermission = JSON.stringify({
    error: 'Missing or insufficient permissions.',
    authInfo: { email: 'student@campus.edu' },
  });
  assert.equal(
    sanitizeErrorMessage(new Error(rawJsonPermission)),
    'You do not have permission to perform this action.'
  );

  assert.equal(
    sanitizeErrorMessage(new Error('auth/popup-closed-by-user')),
    'Sign-in was cancelled before completing.'
  );
  assert.equal(
    sanitizeErrorMessage(new Error('Failed for student@campus.edu at tokens/abc')),
    'Something went wrong. Please try again.'
  );
  assert.equal(
    sanitizeErrorMessage(new Error('You already have an active token (LIB-004) for Library.')),
    'You already have an active token (LIB-004) for Library.'
  );
});







