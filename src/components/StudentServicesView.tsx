import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  QrCode,
  Ticket,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import type {
  CounterRecord,
  HourlyStatsRecord,
  QueueStatsRecord,
  ServiceRecord,
  TokenRecord,
} from '../types';
import {
  computeBestTimeToVisit,
  computePeopleAheadForToken,
  computeServiceQueueMetrics,
  getCounterServingCodeToday,
  getTodayDateKey,
} from '../utils/queueLogic';
import { getCrowdMeter, getServiceTheme } from '../utils/serviceTheme';
import { StatusLabel } from './StatusLabel';
import { ServiceIcon } from './ServiceIcon';

interface StudentServicesViewProps {
  services: ServiceRecord[];
  counters: CounterRecord[];
  queueStats: Record<string, QueueStatsRecord>;
  hourlyStats?: Record<string, HourlyStatsRecord>;
  activeTokens: TokenRecord[];
  loading: boolean;
  error: string | null;
  issuingServiceId: string | null;
  focusedServiceId?: string | null;
  onClearFocusedService?: () => void;
  onGenerateToken: (serviceId: string) => void;
  onOpenLiveToken: (tokenId: string) => void;
}

export function StudentServicesView({
  services,
  counters,
  queueStats,
  hourlyStats,
  activeTokens,
  loading,
  error,
  issuingServiceId,
  focusedServiceId,
  onClearFocusedService,
  onGenerateToken,
  onOpenLiveToken,
}: StudentServicesViewProps) {
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const today = getTodayDateKey();
  const activeServices = services.filter((s) => s.isActive);
  const focusedService = focusedServiceId
    ? activeServices.find((s) => s.id === focusedServiceId) ?? null
    : null;

  const toggleDetails = (serviceId: string) => {
    setExpandedDetails((prev) => ({ ...prev, [serviceId]: !prev[serviceId] }));
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-48 bg-[#EAE0CC] rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-60 rounded-2xl bg-[#FFFCF5] border border-[#E0D2B8] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14142B]">
            Campus Services
          </h1>
          <p className="text-sm text-[#4A4A68] mt-1">
            Select a service to print your daily digital ticket. One active token per service.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          {error}
        </div>
      )}

      {focusedService && (() => {
        const stats = queueStats[focusedService.id];
        const focusedTheme = getServiceTheme(focusedService);
        const metrics = computeServiceQueueMetrics(focusedService, counters, stats, today);
        const crowd = getCrowdMeter(metrics.waitingCount, metrics.openCounterCount);
        const existingActive = activeTokens.find((t) => t.serviceId === focusedService.id);
        const isIssuing = issuingServiceId === focusedService.id;

        return (
          <section
            aria-label={`Join ${focusedService.name}`}
            className="rounded-2xl border overflow-hidden ticket-card-surface"
            style={{ borderColor: focusedTheme.borderColor }}
          >
            <div
              className="px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-white"
              style={{ backgroundColor: focusedTheme.headerBg }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <QrCode className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[13px] font-bold truncate">Scanned queue</span>
              </div>
              {onClearFocusedService && (
                <button
                  type="button"
                  onClick={onClearFocusedService}
                  aria-label="Dismiss scanned queue card"
                  className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg text-white/90 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#14142B] break-words">
                  {focusedService.name}{' '}
                  <span className="font-mono text-sm font-semibold text-[#4A4A68]">
                    ({focusedService.code})
                  </span>
                </h2>
                <p className="text-[13px] text-[#4A4A68] mt-1 tabular-nums">
                  {metrics.openCounterCount} open · {metrics.waitingCount} waiting ·{' '}
                  {metrics.estimatedWaitLabel} ·{' '}
                  <span className="font-semibold" style={{ color: crowd.textColor }}>
                    {crowd.label}
                  </span>
                </p>
              </div>

              {existingActive ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[#14142B]">
                    You already hold <span className="font-mono font-bold">{existingActive.code}</span> for this queue.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClearFocusedService?.();
                      onOpenLiveToken(existingActive.tokenId);
                    }}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] cursor-pointer"
                  >
                    Open live ticket
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={metrics.openCounterCount === 0 || isIssuing}
                  onClick={() => onGenerateToken(focusedService.id)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl text-white text-sm font-semibold disabled:bg-[#DDD3BF] disabled:text-[#4A4A68] disabled:cursor-not-allowed transition-opacity hover:opacity-95 cursor-pointer"
                  style={
                    metrics.openCounterCount > 0 && !isIssuing
                      ? { backgroundColor: focusedTheme.buttonBg }
                      : undefined
                  }
                >
                  <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {isIssuing
                    ? 'Printing ticket...'
                    : metrics.openCounterCount === 0
                      ? 'No open counters'
                      : `Join ${focusedService.name} (${focusedService.code})`}
                </button>
              )}
            </div>
          </section>
        );
      })()}

      {activeTokens.length > 0 && (
        <div className="bg-[#14142B] text-[#FFF8EC] rounded-2xl p-4 sm:p-6">
          <p className="text-[13px] font-semibold text-[#E8DCC4] mb-3">
            Your active tickets ({activeTokens.length})
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeTokens.map((token) => {
              const stats = queueStats[token.serviceId];
              const ahead = computePeopleAheadForToken(token, stats);
              const svc = services.find((s) => s.id === token.serviceId);
              const theme = getServiceTheme(
                svc ?? { id: token.serviceId, code: token.serviceCode, name: token.serviceName }
              );
              const isCalled = token.status === 'serving';
              return (
                <div
                  key={token.tokenId}
                  className={`rounded-xl overflow-hidden bg-[#FFFCF5] text-[#14142B] border flex items-stretch justify-between ${
                    isCalled ? 'border-[#10B981] ticket-called-pulse' : 'border-[#D4C4A5]'
                  }`}
                >
                  <div
                    className="w-2.5 shrink-0"
                    style={{ backgroundColor: isCalled ? '#059669' : theme.headerBg }}
                    aria-hidden="true"
                  />
                  <div className="flex-1 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[#14142B]">
                        {token.code}
                      </span>
                      <p className="text-[13px] font-semibold text-[#4A4A68] truncate">
                        {token.serviceName} ·{' '}
                        {isCalled
                          ? `Called to ${token.counterName || 'counter'}`
                          : `${ahead} ahead`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenLiveToken(token.tokenId)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg text-white text-[13px] font-semibold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: isCalled ? '#065F46' : '#14142B' }}
                    >
                      Track live
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeServices.length === 0 ? (
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-10 sm:p-12 text-center">
          <Ticket className="w-10 h-10 text-[#6B6B84] mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#14142B]">No services available</h2>
          <p className="text-sm text-[#4A4A68] mt-1 max-w-sm mx-auto">
            An administrator has not opened any campus queues yet. Please check back soon.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {activeServices.map((service, idx) => {
            const stats = queueStats[service.id];
            const serviceCounters = counters
              .filter((c) => c.serviceId === service.id)
              .sort((a, b) => a.number - b.number);
            const openCounters = serviceCounters.filter((c) => c.isOpen);
            const metrics = computeServiceQueueMetrics(service, counters, stats, today);
            const theme = getServiceTheme(service, idx);
            const crowd = getCrowdMeter(metrics.waitingCount, metrics.openCounterCount);
            const activeForService = activeTokens.find((t) => t.serviceId === service.id);
            const servingTodayPairs = openCounters
              .map((c) => ({ counter: c, code: getCounterServingCodeToday(c, stats, today) }))
              .filter((item): item is { counter: CounterRecord; code: string } => Boolean(item.code));
            const currentlyServing = servingTodayPairs.map(
              (item) => `${item.code} (${item.counter.name})`
            );
            const firstServingCode = servingTodayPairs[0]?.code ?? null;
            const isIssuing = issuingServiceId === service.id;
            const disabled = metrics.openCounterCount === 0 || isIssuing;
            const isExpanded = Boolean(expandedDetails[service.id]);
            const detailsId = `service-details-${service.id}`;
            const best = computeBestTimeToVisit(hourlyStats?.[service.id]);

            return (
              <article
                key={service.id}
                className="ticket-card-surface rounded-2xl border border-[#DFD2BA] flex flex-col justify-between overflow-visible"
              >
                <div>
                  {/* Coloured service header band with large icon */}
                  <div
                    className="rounded-t-[15px] px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-white"
                    style={{ backgroundColor: theme.headerBg }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-white/18 flex items-center justify-center shrink-0">
                        <ServiceIcon iconName={theme.iconName} className="w-7 h-7 text-white" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-xl font-extrabold leading-tight break-words">
                          {service.name}
                        </h2>
                        <p className="font-mono text-[13px] text-white/90 mt-0.5 tabular-nums">
                          {service.code} · {metrics.openCounterCount}/{metrics.totalCounterCount} open
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Card body: big waiting number, Est. wait, and crowd meter */}
                  <div className="px-5 sm:px-6 pt-5 pb-4 space-y-4">
                    <div className="grid grid-cols-2 gap-4 items-end">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#4A4A68] flex items-center gap-1.5">
                          <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Waiting
                        </p>
                        <p className="font-mono text-5xl sm:text-6xl font-bold text-[#14142B] tabular-nums leading-none mt-1.5">
                          {metrics.waitingCount}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#4A4A68] flex items-center gap-1.5">
                          <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Est. wait
                        </p>
                        <p
                          className="text-2xl sm:text-3xl font-extrabold tabular-nums leading-tight mt-1.5 break-words"
                          style={{
                            color: metrics.estimatedWaitMinutes === null ? '#991B1B' : theme.inkText,
                          }}
                        >
                          {metrics.estimatedWaitLabel}
                        </p>
                      </div>
                    </div>

                    {/* Crowd meter (green: low, amber: medium, red: busy) with text label */}
                    <div
                      className="rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                      style={{ backgroundColor: crowd.trackBg }}
                    >
                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        {[1, 2, 3].map((segment) => (
                          <span
                            key={segment}
                            className="h-2.5 w-7 sm:w-8 rounded-full transition-colors"
                            style={{
                              backgroundColor:
                                segment <= crowd.bars ? crowd.color : 'rgba(20, 20, 43, 0.14)',
                            }}
                          />
                        ))}
                      </div>
                      <span
                        className="text-[13px] font-bold whitespace-nowrap"
                        style={{ color: crowd.textColor }}
                      >
                        {crowd.label}
                      </span>
                    </div>

                    {/* Secondary inline metadata (minimum 13px) */}
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-[#4A4A68] tabular-nums">
                      <span>
                        Now serving:{' '}
                        <span className="font-mono font-bold text-[#065F46]">
                          {firstServingCode || '—'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <TrendingDown className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                        Best:{' '}
                        {best.enoughData ? (
                          <span className="font-semibold text-[#14142B]">
                            {best.bestHours.map((h) => h.label).join(', ')}
                          </span>
                        ) : (
                          <span>not enough data</span>
                        )}
                      </span>
                    </div>

                    {/* Details toggle */}
                    <div className="pt-1 border-t border-[#ECE1CB]">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        onClick={() => toggleDetails(service.id)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] py-1 text-[13px] font-semibold text-[#353552] hover:text-[#14142B] transition-colors cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        {isExpanded ? 'Hide details' : 'Details'}
                      </button>

                      {isExpanded && (
                        <div
                          id={detailsId}
                          className="mt-1.5 pt-2.5 border-t border-[#ECE1CB] space-y-2 text-[13px] text-[#353552] leading-relaxed"
                        >
                          {service.description && <p>{service.description}</p>}
                          <p className="tabular-nums">
                            <span className="font-semibold text-[#14142B]">Average time:</span>{' '}
                            ~{metrics.avgMinutes} min per person
                            {metrics.isSmartAvg ? ' (live avg)' : ''}
                          </p>
                          <p className="tabular-nums">
                            <span className="font-semibold text-[#14142B]">Active counters:</span>{' '}
                            {currentlyServing.length > 0
                              ? currentlyServing.join(' · ')
                              : 'None currently serving'}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Perforated action footer */}
                <div
                  className="ticket-perforation-sm"
                  style={
                    {
                      '--ticket-perf-color': '#DFD2BA',
                      '--ticket-notch-bg': '#FFF8EC',
                      '--ticket-notch-border': '#DFD2BA',
                    } as React.CSSProperties
                  }
                />
                <div className="px-5 sm:px-6 py-4 bg-[#FBF4E4] rounded-b-[15px]">
                  {activeForService ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <StatusLabel status={activeForService.status} />
                        <p className="font-mono text-base font-bold text-[#14142B] tabular-nums">
                          {activeForService.code}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenLiveToken(activeForService.tokenId)}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Open live ticket
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onGenerateToken(service.id)}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl text-white text-sm font-semibold disabled:bg-[#DDD3BF] disabled:text-[#4A4A68] disabled:cursor-not-allowed transition-opacity hover:opacity-95 cursor-pointer"
                      style={!disabled ? { backgroundColor: theme.buttonBg } : undefined}
                    >
                      <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {isIssuing
                        ? 'Printing ticket...'
                        : metrics.openCounterCount === 0
                          ? 'No open counters'
                          : `Get ${service.code} Ticket`}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
