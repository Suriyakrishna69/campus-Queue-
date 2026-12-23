import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Ban, Check, Ticket, Volume2 } from 'lucide-react';
import type { CounterRecord, QueueStatsRecord, ServiceRecord, TokenRecord } from '../types';
import {
  buildServiceJoinUrl,
  computePeopleAheadForToken,
  computeServiceQueueMetrics,
  formatShortTime,
  getCounterServingCodeToday,
  getTodayDateKey,
  sanitizeErrorMessage,
} from '../utils/queueLogic';
import { getServiceTheme } from '../utils/serviceTheme';
import { prefersReducedMotion } from '../utils/motion';
import { StarRatingInput } from './StarRatingInput';
import { StudentTicket } from './StudentTicket';
import { QueueLineVisual } from './QueueLineVisual';

interface LiveTokenViewProps {
  activeTokens: TokenRecord[];
  myTokens?: TokenRecord[];
  selectedTokenId: string | null;
  onSelectToken: (tokenId: string) => void;
  services: ServiceRecord[];
  counters: CounterRecord[];
  queueStats: Record<string, QueueStatsRecord>;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => void;
  onCancelToken: (token: TokenRecord) => Promise<void>;
  onGoToServices: () => void;
  recentUnratedToken?: TokenRecord | null;
  onRateToken?: (token: TokenRecord, rating: number) => Promise<void>;
  justCreatedTokenId?: string | null;
  calledAnimTokenIds?: Set<string>;
  nearAnimTokenIds?: Set<string>;
  onConsumePrintAnim?: (tokenId: string) => void;
  onConsumeCalledAnim?: (tokenId: string) => void;
  onConsumeNearAnim?: (tokenId: string) => void;
}

interface ExitingTicketState {
  token: TokenRecord;
  outcome: 'completed' | 'cancelled';
  wasCalled: boolean;
  peopleAhead: number;
}

const PROGRESS_STEPS = [
  'Joined',
  'Almost your turn',
  'Called',
  'Completed',
] as const;

function TokenProgressTracker({ currentStep }: { currentStep: 0 | 1 | 2 | 3 }) {
  return (
    <ol
      aria-label="Token progress"
      className="flex flex-col sm:grid sm:grid-cols-4 gap-3 sm:gap-2"
    >
      {PROGRESS_STEPS.map((label, idx) => {
        const isCompleted = idx < currentStep || (idx === 3 && currentStep === 3);
        const isCurrent = idx === currentStep && currentStep < 3;
        return (
          <li
            key={label}
            aria-current={isCurrent ? 'step' : undefined}
            className="relative flex sm:flex-col items-center sm:items-center gap-3 sm:gap-2 sm:text-center"
          >
            {idx < PROGRESS_STEPS.length - 1 && (
              <>
                <span
                  aria-hidden="true"
                  className={`hidden sm:block absolute top-4 left-[calc(50%+1.25rem)] right-[calc(-50%+1.25rem)] h-0.5 ${
                    idx < currentStep ? 'bg-[#065F46]' : 'bg-[#DFD2BA]'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`sm:hidden absolute left-4 top-8 -bottom-3 w-0.5 -translate-x-1/2 ${
                    idx < currentStep ? 'bg-[#065F46]' : 'bg-[#DFD2BA]'
                  }`}
                />
              </>
            )}

            <span
              className={`relative z-10 inline-flex items-center justify-center w-8 h-8 rounded-full border-2 font-mono text-[13px] font-bold shrink-0 ${
                isCompleted
                  ? 'bg-[#065F46] border-[#065F46] text-white'
                  : isCurrent
                    ? 'bg-[#14142B] border-[#14142B] text-[#FBBF24]'
                    : 'bg-[#FFFCF5] border-[#D4C4A5] text-[#4A4A68]'
              }`}
            >
              {isCompleted ? <Check className="w-4 h-4" aria-hidden="true" /> : idx + 1}
            </span>

            <span
              className={`text-[13px] leading-tight ${
                isCurrent
                  ? 'font-bold text-[#14142B]'
                  : isCompleted
                    ? 'font-semibold text-[#065F46]'
                    : 'font-medium text-[#4A4A68]'
              }`}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function LiveTokenView({
  activeTokens,
  myTokens = [],
  selectedTokenId,
  onSelectToken,
  services,
  counters,
  queueStats,
  notificationPermission,
  onRequestNotificationPermission,
  onCancelToken,
  onGoToServices,
  recentUnratedToken,
  onRateToken,
  justCreatedTokenId,
  calledAnimTokenIds,
  nearAnimTokenIds,
  onConsumePrintAnim,
  onConsumeCalledAnim,
  onConsumeNearAnim,
}: LiveTokenViewProps) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [exitingState, setExitingState] = useState<ExitingTicketState | null>(null);
  const [aheadMoveSeq, setAheadMoveSeq] = useState(0);
  const [nearTriggerSeq, setNearTriggerSeq] = useState(0);

  const prevDisplayedRef = useRef<{ token: TokenRecord; peopleAhead: number } | null>(null);
  const consumedExitIdsRef = useRef<Set<string>>(new Set());
  const exitTimerRef = useRef<number | null>(null);
  const aheadTrackerRef = useRef<{ tokenId: string; ahead: number } | null>(null);
  const activePrintIdRef = useRef<string | null>(null);
  const activeCalledIdRef = useRef<string | null>(null);
  const activeNearIdRef = useRef<string | null>(null);

  const currentActiveToken =
    activeTokens.find((t) => t.tokenId === selectedTokenId) ?? activeTokens[0] ?? null;

  // Keep a completed/cancelled ticket on screen until its tear/fade animation finishes
  useEffect(() => {
    if (exitingState) return;
    const prev = prevDisplayedRef.current;

    if (prev) {
      const stillActive = activeTokens.some((t) => t.tokenId === prev.token.tokenId);
      if (!stillActive && !consumedExitIdsRef.current.has(prev.token.tokenId)) {
        const latest = myTokens.find((t) => t.tokenId === prev.token.tokenId);
        if (latest && (latest.status === 'completed' || latest.status === 'cancelled')) {
          consumedExitIdsRef.current.add(prev.token.tokenId);
          if (!prefersReducedMotion()) {
            const outcome = latest.status;
            const durationMs = outcome === 'completed' ? 1480 : 1020;
            setConfirmCancel(false);
            setExitingState({
              token: latest,
              outcome,
              wasCalled: prev.token.status === 'serving',
              peopleAhead: prev.peopleAhead,
            });
            exitTimerRef.current = window.setTimeout(() => {
              setExitingState(null);
              exitTimerRef.current = null;
            }, durationMs);
            prevDisplayedRef.current = null;
            return;
          }
        }
      }
    }

    if (currentActiveToken) {
      const stats = queueStats[currentActiveToken.serviceId];
      prevDisplayedRef.current = {
        token: currentActiveToken,
        peopleAhead: computePeopleAheadForToken(currentActiveToken, stats),
      };
    } else {
      prevDisplayedRef.current = null;
    }
  }, [activeTokens, myTokens, currentActiveToken, queueStats, exitingState]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const token = exitingState ? exitingState.token : currentActiveToken;

  // Detect live drop in peopleAhead for the currently viewed waiting token
  const livePeopleAhead = token
    ? exitingState
      ? exitingState.peopleAhead
      : computePeopleAheadForToken(token, queueStats[token.serviceId])
    : 0;

  useEffect(() => {
    if (!token || exitingState || token.status !== 'waiting') {
      aheadTrackerRef.current = token
        ? { tokenId: token.tokenId, ahead: livePeopleAhead }
        : null;
      return;
    }

    const prev = aheadTrackerRef.current;
    if (prev && prev.tokenId === token.tokenId && livePeopleAhead < prev.ahead) {
      setAheadMoveSeq((s) => s + 1);
    }
    aheadTrackerRef.current = { tokenId: token.tokenId, ahead: livePeopleAhead };
  }, [token, exitingState, livePeopleAhead]);

  // Consume one-shot print animation when navigating away from LiveTokenView
  useEffect(() => {
    if (token && justCreatedTokenId === token.tokenId) {
      activePrintIdRef.current = token.tokenId;
    }
  }, [token, justCreatedTokenId]);

  useEffect(() => {
    return () => {
      if (activePrintIdRef.current && onConsumePrintAnim) {
        onConsumePrintAnim(activePrintIdRef.current);
      }
    };
  }, [onConsumePrintAnim]);

  // Consume one-shot called flip animation after 0.68s flip + 0.72s pulse
  const isCalledPending = Boolean(token && !exitingState && calledAnimTokenIds?.has(token.tokenId));
  useEffect(() => {
    if (!token || !isCalledPending || !onConsumeCalledAnim) return;
    activeCalledIdRef.current = token.tokenId;
    const timer = window.setTimeout(() => {
      activeCalledIdRef.current = null;
      onConsumeCalledAnim(token.tokenId);
    }, 1500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [token, isCalledPending, onConsumeCalledAnim]);

  useEffect(() => {
    return () => {
      if (activeCalledIdRef.current && onConsumeCalledAnim) {
        onConsumeCalledAnim(activeCalledIdRef.current);
      }
    };
  }, [onConsumeCalledAnim]);

  // Trigger and consume one-shot Almost Your Turn glow + bell shake
  const isNearPending = Boolean(token && !exitingState && nearAnimTokenIds?.has(token.tokenId));
  useEffect(() => {
    if (!token || !isNearPending) return;
    activeNearIdRef.current = token.tokenId;
    setNearTriggerSeq((s) => s + 1);
    const timer = window.setTimeout(() => {
      activeNearIdRef.current = null;
      onConsumeNearAnim?.(token.tokenId);
    }, 1400);
    return () => {
      window.clearTimeout(timer);
    };
  }, [token, isNearPending, onConsumeNearAnim]);

  useEffect(() => {
    return () => {
      if (activeNearIdRef.current && onConsumeNearAnim) {
        onConsumeNearAnim(activeNearIdRef.current);
      }
    };
  }, [onConsumeNearAnim]);

  if (!token) {
    return (
      <div className="space-y-5 max-w-2xl mx-auto">
        {recentUnratedToken && onRateToken && (
          <section className="bg-[#FEF3D6] border border-[#E5B85B] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="text-center space-y-2">
              <p className="text-[13px] font-semibold text-[#78350F]">
                Ticket completed · <span className="font-mono">{recentUnratedToken.code}</span>
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-[#14142B]">
                How was your visit to {recentUnratedToken.serviceName}?
              </h2>
            </div>

            <div className="bg-[#FFFCF5] rounded-xl border border-[#E5C989] p-4">
              <TokenProgressTracker currentStep={3} />
            </div>

            <div className="flex justify-center">
              <StarRatingInput
                tokenCode={recentUnratedToken.code}
                rating={recentUnratedToken.rating}
                onSubmit={(stars) => onRateToken(recentUnratedToken, stars)}
              />
            </div>
          </section>
        )}

        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-8 sm:p-14 text-center">
          <Ticket className="w-12 h-12 text-[#6B6B84] mx-auto mb-4" aria-hidden="true" />
          <h1 className="text-xl sm:text-2xl font-bold text-[#14142B]">No active ticket right now</h1>
          <p className="text-sm text-[#4A4A68] mt-2 mb-6 leading-relaxed">
            Choose a campus service to print a live queue ticket and track your spot in real time.
          </p>
          <button
            type="button"
            onClick={onGoToServices}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] transition-colors cursor-pointer"
          >
            Browse services
          </button>
        </div>
      </div>
    );
  }

  const service = services.find((s) => s.id === token.serviceId);
  const serviceTheme = getServiceTheme(
    service ?? { id: token.serviceId, code: token.serviceCode, name: token.serviceName }
  );
  const stats = queueStats[token.serviceId];
  const serviceCounters = counters
    .filter((c) => c.serviceId === token.serviceId && c.isOpen)
    .sort((a, b) => a.number - b.number);
  const today = getTodayDateKey();
  const servingCounters = serviceCounters.filter((c) =>
    Boolean(getCounterServingCodeToday(c, stats, today))
  );
  const peopleAhead = livePeopleAhead;
  const metrics = computeServiceQueueMetrics(
    {
      id: token.serviceId,
      avgServiceMinutes: service?.avgServiceMinutes ?? stats?.avgServiceMinutes ?? 5,
    },
    counters,
    stats,
    today,
    peopleAhead
  );
  const isCalled = exitingState ? exitingState.wasCalled : token.status === 'serving';
  const isWaiting = !exitingState && token.status === 'waiting';
  const isNear = !exitingState && token.status === 'waiting' && peopleAhead <= 3;
  const progressStep: 0 | 1 | 2 | 3 =
    token.status === 'completed'
      ? 3
      : isCalled
        ? 2
        : isNear
          ? 1
          : 0;
  const qrValue =
    typeof window !== 'undefined'
      ? buildServiceJoinUrl(window.location.origin, token.serviceId)
      : `https://campusqueue.app/?join=${token.serviceId}`;
  const isFreshlyPrinted = !exitingState && justCreatedTokenId === token.tokenId;

  const handleConfirmCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    try {
      await onCancelToken(token);
      setConfirmCancel(false);
    } catch (error) {
      setCancelError(sanitizeErrorMessage(error, 'Unable to cancel token.'));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14142B]">
            Live Ticket
          </h1>
          <p className="text-sm text-[#4A4A68] mt-0.5">
            Updates automatically as counters flip to the next number.
          </p>
        </div>

        {notificationPermission !== 'unsupported' && (
          <button
            type="button"
            onClick={onRequestNotificationPermission}
            disabled={notificationPermission === 'granted'}
            className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              notificationPermission === 'granted'
                ? 'bg-[#E6F4E9] border-[#86C996] text-[#14532D] cursor-default'
                : 'bg-[#FFFCF5] border-[#D4C4A5] text-[#14142B] hover:bg-[#F3E9D7]'
            }`}
          >
            {notificationPermission === 'granted' ? (
              <>
                <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                Browser alerts on
              </>
            ) : (
              <>
                <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                Enable browser alerts
              </>
            )}
          </button>
        )}
      </div>

      {!exitingState && activeTokens.length > 1 && (
        <div className="flex items-center gap-1.5 p-1 bg-[#EFE4CF] rounded-xl overflow-x-auto">
          {activeTokens.map((item) => {
            const active = item.tokenId === token.tokenId;
            return (
              <button
                key={item.tokenId}
                type="button"
                onClick={() => {
                  onSelectToken(item.tokenId);
                  setConfirmCancel(false);
                  setCancelError(null);
                }}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#14142B] text-[#FFF8EC]' : 'text-[#353552] hover:text-[#14142B]'
                }`}
              >
                <span className="font-mono mr-1.5">{item.code}</span>
                {item.serviceName}
              </button>
            );
          })}
        </div>
      )}

      {isCalled && !exitingState && (
        <div
          role="alert"
          className="rounded-2xl bg-[#065F46] text-white p-5 flex items-center gap-4 border border-[#047857]"
        >
          <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Volume2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-bold">Your ticket has been called!</p>
            <p className="text-sm text-emerald-50 mt-0.5">
              Please proceed to{' '}
              <span className="font-semibold text-white">
                {token.counterName || 'your assigned counter'}
              </span>{' '}
              now.
            </p>
          </div>
        </div>
      )}

      {isNear && (
        <div
          role="status"
          className="rounded-2xl bg-[#FEF3D6] border border-[#E5B85B] text-[#78350F] p-4 flex items-center gap-3"
        >
          <BellRing
            key={nearTriggerSeq > 0 ? `banner-bell-${nearTriggerSeq}` : 'banner-bell'}
            className={`w-5 h-5 shrink-0 ${nearTriggerSeq > 0 ? 'bell-shake-once' : ''}`}
            aria-hidden="true"
          />
          <p className="text-sm font-semibold">
            {peopleAhead === 0
              ? 'You are next in line. Please stay near the counter.'
              : `Almost your turn — only ${peopleAhead} ${peopleAhead === 1 ? 'person' : 'people'} ahead.`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5 sm:space-y-6">
          <StudentTicket
            key={token.tokenId}
            tokenCode={token.code}
            serviceName={token.serviceName}
            serviceCode={token.serviceCode}
            theme={serviceTheme}
            qrValue={qrValue}
            statusLabel={
              exitingState?.outcome === 'completed'
                ? 'Served'
                : exitingState?.outcome === 'cancelled'
                  ? 'Cancelled'
                  : isCalled
                    ? 'Called now'
                    : 'Waiting'
            }
            isCalled={isCalled}
            isWaiting={isWaiting}
            isNear={isNear}
            animatePrint={isFreshlyPrinted}
            nearAnimTrigger={nearTriggerSeq}
            animateCalled={isCalledPending}
            aheadMoveTrigger={aheadMoveSeq}
            exitAnimation={exitingState?.outcome ?? null}
            notchBg="#FFF8EC"
            aheadText={isCalled ? '0' : String(peopleAhead)}
            waitText={isCalled ? 'Now' : metrics.estimatedWaitLabel}
            counterText={token.counterName || 'Pending'}
            issuedText={`Issued at ${formatShortTime(token.createdAt)}${
              token.calledAt ? ` · Called at ${formatShortTime(token.calledAt)}` : ''
            }`}
          />

          <section
            aria-label="Queue progress"
            className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <TokenProgressTracker currentStep={progressStep} />
            <div className="pt-4 border-t border-[#ECE1CB]">
              <QueueLineVisual
                peopleAhead={peopleAhead}
                isCalled={isCalled}
                theme={serviceTheme}
                counterLabel={token.counterName}
                moveTrigger={aheadMoveSeq}
              />
            </div>
          </section>
        </div>

        <section className="lg:col-span-5 bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-bold text-[#14142B] pb-3 border-b border-[#ECE1CB]">
              Currently Serving
            </h2>

            {servingCounters.length === 0 ? (
              <p className="text-sm text-[#4A4A68] py-6">
                No token is currently being served at {token.serviceName}.
              </p>
            ) : (
              <div className="divide-y divide-[#ECE1CB] mt-1">
                {servingCounters.map((counter) => (
                  <div key={counter.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#14142B] truncate">{counter.name}</p>
                      <p className="text-[13px] text-[#4A4A68]">Counter {counter.number}</p>
                    </div>
                    <span
                      className={`font-mono text-2xl font-bold tabular-nums shrink-0 ${
                        counter.currentTokenId === token.tokenId
                          ? 'text-[#065F46]'
                          : 'text-[#14142B]'
                      }`}
                    >
                      {counter.currentTokenCode}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-[#ECE1CB] flex items-center justify-between text-[13px] text-[#4A4A68] tabular-nums">
              <span>Open counters</span>
              <span className="font-semibold text-[#14142B]">{metrics.openCounterCount}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[13px] text-[#4A4A68] tabular-nums">
              <span>Avg. service time</span>
              <span className="font-semibold text-[#14142B]">
                {metrics.avgMinutes} min{metrics.isSmartAvg ? ' (live)' : ''}
              </span>
            </div>
          </div>

          {!exitingState && token.status === 'waiting' && (
            <div className="pt-4 border-t border-[#ECE1CB]">
              {cancelError && (
                <p role="alert" className="text-[13px] font-medium text-rose-800 mb-3">
                  {cancelError}
                </p>
              )}

              {!confirmCancel ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-sm font-semibold hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Cancel ticket
                </button>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[13px] font-medium text-[#353552]">
                    Cancel <span className="font-mono font-bold text-[#14142B]">{token.code}</span>? You will lose your spot in line.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      disabled={cancelling}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D4C4A5] bg-[#FFFCF5] text-[#14142B] text-sm font-semibold hover:bg-[#F3E9D7] transition-colors cursor-pointer"
                    >
                      Keep spot
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCancel}
                      disabled={cancelling}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {cancelling ? 'Cancelling...' : 'Yes, cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
