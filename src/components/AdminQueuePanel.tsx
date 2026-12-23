import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, FastForward, Play, Users } from 'lucide-react';
import type { CounterRecord, QueueStatsRecord, ServiceRecord, TokenRecord } from '../types';
import {
  computeServiceQueueMetrics,
  formatShortTime,
  getCounterServingCodeToday,
  getTodayDateKey,
  isCounterServingStale,
  sanitizeErrorMessage,
  timestampToMillis,
} from '../utils/queueLogic';
import { getServiceTheme } from '../utils/serviceTheme';
import { StatusLabel } from './StatusLabel';

interface AdminQueuePanelProps {
  services: ServiceRecord[];
  counters: CounterRecord[];
  queueStats: Record<string, QueueStatsRecord>;
  allTokens: TokenRecord[];
  onCallNext: (counter: CounterRecord) => Promise<TokenRecord | null>;
  onFinishToken: (counter: CounterRecord, outcome: 'completed' | 'skipped' | 'cancelled') => Promise<void>;
  onUpdateWaitingToken: (token: TokenRecord, outcome: 'skipped' | 'cancelled') => Promise<void>;
  onToggleCounterOpen: (counter: CounterRecord) => Promise<void>;
}

export function AdminQueuePanel({
  services,
  counters,
  queueStats,
  allTokens,
  onCallNext,
  onFinishToken,
  onUpdateWaitingToken,
  onToggleCounterOpen,
}: AdminQueuePanelProps) {
  const [selectedServiceId, setSelectedServiceId] = useState<string>(services[0]?.id ?? '');
  const [busyCounterId, setBusyCounterId] = useState<string | null>(null);
  const [busyTokenId, setBusyTokenId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  const effectiveServiceId = services.some((s) => s.id === selectedServiceId)
    ? selectedServiceId
    : (services[0]?.id ?? '');

  const selectedServiceIndex = services.findIndex((s) => s.id === effectiveServiceId);
  const selectedService = selectedServiceIndex >= 0 ? services[selectedServiceIndex] : undefined;
  const selectedTheme = selectedService
    ? getServiceTheme(selectedService, selectedServiceIndex)
    : null;
  const serviceCounters = useMemo(
    () =>
      counters
        .filter((c) => c.serviceId === effectiveServiceId)
        .sort((a, b) => a.number - b.number),
    [counters, effectiveServiceId]
  );

  const today = getTodayDateKey();
  const stats = queueStats[effectiveServiceId];
  const selectedMetrics = selectedService
    ? computeServiceQueueMetrics(selectedService, counters, stats, today)
    : null;

  const waitingList = useMemo(() => {
    return allTokens
      .filter(
        (t) =>
          t.serviceId === effectiveServiceId &&
          t.status === 'waiting' &&
          t.dateKey === today &&
          (!stats?.lastIssuedDate || stats.lastIssuedDate === today)
      )
      .sort((a, b) => a.number - b.number);
  }, [allTokens, effectiveServiceId, stats?.lastIssuedDate, today]);

  const handleCounterAction = async (counterId: string, fn: () => Promise<void>) => {
    setBusyCounterId(counterId);
    setActionMessage(null);
    try {
      await fn();
    } catch (err) {
      setActionMessage({
        kind: 'error',
        text: sanitizeErrorMessage(err, 'Unable to update counter.'),
      });
    } finally {
      setBusyCounterId(null);
    }
  };

  const handleWaitingAction = async (tokenId: string, fn: () => Promise<void>) => {
    setBusyTokenId(tokenId);
    setActionMessage(null);
    try {
      await fn();
    } catch (err) {
      setActionMessage({
        kind: 'error',
        text: sanitizeErrorMessage(err, 'Unable to update token.'),
      });
    } finally {
      setBusyTokenId(null);
    }
  };

  if (services.length === 0) {
    return (
      <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-10 text-center">
        <Users className="w-10 h-10 text-[#6B6B84] mx-auto mb-3" aria-hidden="true" />
        <h2 className="text-lg font-bold text-[#14142B]">No queues configured</h2>
        <p className="text-sm text-[#4A4A68] mt-1">
          Open the Services &amp; Counters tab to seed default services or add your first service.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#EFE4CF] rounded-xl overflow-x-auto max-w-full">
          {services.map((svc, idx) => {
            const count = computeServiceQueueMetrics(svc, counters, queueStats[svc.id], today).waitingCount;
            const active = svc.id === effectiveServiceId;
            const theme = getServiceTheme(svc, idx);
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => {
                  setSelectedServiceId(svc.id);
                  setActionMessage(null);
                }}
                className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#14142B] text-[#FFF8EC]' : 'text-[#353552] hover:text-[#14142B]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: theme.headerBg }}
                  aria-hidden="true"
                />
                {svc.name}
                <span className={`font-mono text-xs tabular-nums ${active ? 'text-[#FDE68A]' : 'text-[#5A5A75]'}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {selectedMetrics && (
          <p className="text-[13px] font-medium text-[#4A4A68] tabular-nums">
            {selectedMetrics.openCounterCount} open · {selectedMetrics.waitingCount} waiting · {selectedMetrics.estimatedWaitLabel}
          </p>
        )}
      </div>

      {actionMessage && (
        <div
          role={actionMessage.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            actionMessage.kind === 'error'
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-[#86C996] bg-[#E6F4E9] text-[#14532D]'
          }`}
        >
          {actionMessage.text}
        </div>
      )}

      <section>
        <h2 className="text-base font-bold text-[#14142B] mb-3 flex items-center gap-2">
          {selectedTheme && (
            <span
              className="w-3 h-3 rounded-sm shrink-0"
              style={{ backgroundColor: selectedTheme.headerBg }}
              aria-hidden="true"
            />
          )}
          Counters — {selectedService?.name}
        </h2>

        {serviceCounters.length === 0 ? (
          <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-8 text-center text-sm text-[#4A4A68]">
            No counters added for {selectedService?.name} yet. Add one under Services &amp; Counters.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {serviceCounters.map((counter) => {
              const busy = busyCounterId === counter.id;
              const currentToken = counter.currentTokenId
                ? allTokens.find((t) => t.tokenId === counter.currentTokenId)
                : undefined;
              const hasCurrent = Boolean(counter.currentTokenId);
              const servingCodeToday = getCounterServingCodeToday(counter, stats, today);
              const hasStaleServing = isCounterServingStale(counter, stats, today);

              return (
                <div
                  key={counter.id}
                  className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 flex flex-col justify-between gap-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-[#14142B]">{counter.name}</h3>
                      <p className="text-[13px] text-[#4A4A68] mt-0.5 tabular-nums">
                        Counter {counter.number} · {counter.isOpen ? 'Open' : 'Closed'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCounterAction(counter.id, () => onToggleCounterOpen(counter))}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-[13px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        counter.isOpen
                          ? 'border-[#D4C4A5] bg-[#FFFCF5] text-[#14142B] hover:bg-[#F3E9D7]'
                          : 'border-[#86C996] bg-[#E6F4E9] text-[#14532D] hover:bg-[#D1EBDA]'
                      }`}
                    >
                      {counter.isOpen ? 'Close counter' : 'Open counter'}
                    </button>
                  </div>

                  <div className="py-4 px-4 rounded-xl bg-[#14142B] border border-[#2B2B52] flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[13px] text-[#C8C8E0]">Currently serving</p>
                      <p className="font-mono text-3xl sm:text-4xl font-bold text-[#FBBF24] tabular-nums mt-0.5">
                        {servingCodeToday || '---'}
                      </p>
                      {servingCodeToday && currentToken && (
                        <p className="text-[13px] text-[#E0E0F0] mt-1 truncate">
                          {currentToken.studentName}
                          {typeof currentToken.waitingMinutes === 'number'
                            ? ` · waited ${currentToken.waitingMinutes}m`
                            : ''}
                        </p>
                      )}
                      {hasStaleServing && (
                        <p className="text-[13px] text-[#FDE68A] mt-1">
                          Previous day token ({counter.currentTokenCode}) needs closing.
                        </p>
                      )}
                    </div>
                    {servingCodeToday && (
                      <span className="text-[13px] font-bold text-[#14142B] bg-[#FBBF24] px-2.5 py-1 rounded-md shrink-0">
                        Serving
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      disabled={busy || !counter.isOpen || hasCurrent}
                      onClick={() =>
                        handleCounterAction(counter.id, async () => {
                          const called = await onCallNext(counter);
                          if (!called) {
                            setActionMessage({
                              kind: 'info',
                              text: `No students are waiting for ${selectedService?.name ?? 'this service'} right now.`,
                            });
                          } else {
                            setActionMessage({
                              kind: 'info',
                              text: `Called ${called.code} to ${counter.name}.`,
                            });
                          }
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl bg-[#14142B] text-[#FFF8EC] text-[13px] font-semibold hover:bg-[#232346] disabled:bg-[#E7DAC2] disabled:text-[#5A5A75] disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Call Next
                    </button>
                    <button
                      type="button"
                      disabled={busy || !hasCurrent}
                      onClick={() =>
                        handleCounterAction(counter.id, async () => {
                          const code = servingCodeToday || counter.currentTokenCode || 'Token';
                          await onFinishToken(counter, 'completed');
                          setActionMessage({
                            kind: 'info',
                            text: `${code} completed at ${counter.name}.`,
                          });
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl bg-[#065F46] text-white text-[13px] font-semibold hover:bg-[#047857] disabled:bg-[#E7DAC2] disabled:text-[#5A5A75] disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Complete
                    </button>
                    <button
                      type="button"
                      disabled={busy || !hasCurrent}
                      onClick={() =>
                        handleCounterAction(counter.id, async () => {
                          const code = servingCodeToday || counter.currentTokenCode || 'Token';
                          await onFinishToken(counter, 'skipped');
                          setActionMessage({
                            kind: 'info',
                            text: `${code} skipped at ${counter.name}.`,
                          });
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl border border-[#E5B85B] bg-[#FEF3D6] text-[#78350F] text-[13px] font-semibold hover:bg-[#FDE68A] disabled:bg-[#F3E9D7] disabled:border-[#DFD2BA] disabled:text-[#6B6B84] disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FastForward className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Skip
                    </button>
                    <button
                      type="button"
                      disabled={busy || !hasCurrent}
                      onClick={() =>
                        handleCounterAction(counter.id, async () => {
                          const code = servingCodeToday || counter.currentTokenCode || 'Token';
                          await onFinishToken(counter, 'cancelled');
                          setActionMessage({
                            kind: 'info',
                            text: `${code} cancelled at ${counter.name}.`,
                          });
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-[13px] font-semibold hover:bg-rose-100 disabled:bg-[#F3E9D7] disabled:border-[#DFD2BA] disabled:text-[#6B6B84] disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h2 className="text-base font-bold text-[#14142B]">
            Waiting List ({waitingList.length})
          </h2>
          <p className="text-[13px] text-[#4A4A68]">Oldest tokens served first</p>
        </div>

        {waitingList.length === 0 ? (
          <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-8 sm:p-10 text-center text-sm text-[#4A4A68]">
            No students currently waiting for {selectedService?.name}.
          </div>
        ) : (
          <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl overflow-hidden divide-y divide-[#ECE1CB]">
            {waitingList.map((token, idx) => {
              const busy = busyTokenId === token.tokenId;
              const waitSoFar = timestampToMillis(token.createdAt)
                ? Math.max(0, Math.round((Date.now() - (timestampToMillis(token.createdAt) ?? Date.now())) / 60000))
                : 0;
              return (
                <div
                  key={token.tokenId}
                  className="px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <span className="font-mono text-[13px] text-[#4A4A68] w-6 tabular-nums shrink-0">
                      {idx + 1}.
                    </span>
                    <span className="font-mono text-lg font-bold text-[#14142B] tabular-nums shrink-0">
                      {token.code}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#14142B] truncate">
                        {token.studentName}
                      </p>
                      <p className="text-[13px] text-[#4A4A68] tabular-nums">
                        Joined {formatShortTime(token.createdAt)} · {waitSoFar}m waiting
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusLabel status={token.status} />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleWaitingAction(token.tokenId, async () => {
                          await onUpdateWaitingToken(token, 'skipped');
                          setActionMessage({
                            kind: 'info',
                            text: `${token.code} skipped from the waiting list.`,
                          });
                        })
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E5B85B] bg-[#FEF3D6] text-[#78350F] text-[13px] font-semibold hover:bg-[#FDE68A] disabled:opacity-50 cursor-pointer"
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleWaitingAction(token.tokenId, async () => {
                          await onUpdateWaitingToken(token, 'cancelled');
                          setActionMessage({
                            kind: 'info',
                            text: `${token.code} cancelled from the waiting list.`,
                          });
                        })
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-rose-300 text-rose-900 text-[13px] font-semibold hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
