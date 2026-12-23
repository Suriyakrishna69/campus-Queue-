import { ArrowRight, Clock, Monitor, ShieldCheck, Smartphone, Ticket } from 'lucide-react';
import type { CounterRecord, QueueStatsRecord, ServiceRecord } from '../types';
import {
  buildServiceJoinUrl,
  computeServiceQueueMetrics,
  getCounterServingCodeToday,
  getTodayDateKey,
} from '../utils/queueLogic';
import { getCrowdMeter, getServiceTheme } from '../utils/serviceTheme';
import { StudentTicket } from './StudentTicket';
import { ServiceIcon } from './ServiceIcon';

interface SignInScreenProps {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  onOpenDisplay: () => void;
  services: ServiceRecord[];
  queueStats: Record<string, QueueStatsRecord>;
  counters: CounterRecord[];
  loadingPublic: boolean;
  pendingJoinService?: ServiceRecord | null;
}

export function SignInScreen({
  onSignIn,
  signingIn,
  authError,
  onOpenDisplay,
  services,
  queueStats,
  counters,
  loadingPublic,
  pendingJoinService,
}: SignInScreenProps) {
  const today = getTodayDateKey();
  const activeServices = services.filter((s) => s.isActive);
  const totalWaiting = activeServices.reduce(
    (sum, s) => sum + computeServiceQueueMetrics(s, counters, queueStats[s.id], today).waitingCount,
    0
  );
  const totalOpenCounters = counters.filter((c) => c.isOpen).length;

  const sampleService = pendingJoinService ??
    activeServices.find((s) => s.code === 'LIB') ??
    activeServices[0] ?? {
      id: 'library',
      name: 'Library',
      code: 'LIB',
    };
  const sampleTheme = getServiceTheme(sampleService, 1);
  const sampleQrValue =
    typeof window !== 'undefined'
      ? buildServiceJoinUrl(window.location.origin, sampleService.id)
      : `https://campusqueue.app/?join=${sampleService.id}`;

  return (
    <div className="min-h-screen bg-[#FFF8EC] text-[#14142B] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#FFF8EC]/95 backdrop-blur-md border-b border-[#E0D2B8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#14142B] whitespace-nowrap shrink-0">
            CampusQueue
          </span>
          <button
            type="button"
            onClick={onOpenDisplay}
            className="inline-flex items-center gap-2 min-h-[44px] px-3 sm:px-4 py-2 rounded-xl border border-[#14142B] bg-[#14142B] text-[#FBBF24] text-[13px] sm:text-sm font-semibold hover:bg-[#232346] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Now Serving</span>
            <span className="hidden sm:inline">Now Serving Board</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 sm:py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-x-12 lg:gap-y-14 items-start">
          <div className="lg:col-span-6 order-1 self-center flex flex-col">
            <p className="text-sm font-bold text-[#0F766E] mb-3">
              Smart Campus Queue &amp; Token System
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#14142B] leading-[1.08] text-balance mb-4 sm:mb-5">
              Skip the physical line. Track your campus ticket live.
            </h1>
            <p className="text-base sm:text-lg text-[#353552] leading-relaxed max-w-xl mb-6 sm:mb-8">
              Generate a daily digital ticket for Admin Office, Library, Laboratory, or Cafeteria.
              Get alerted when you are three spots away and walk up right as the board flips your number.
            </p>

            {pendingJoinService && (
              <div className="mb-5 rounded-xl border border-[#99DFD7] bg-[#E7F6F4] px-4 py-3 text-sm text-[#115E59]">
                Ready to join <span className="font-bold">{pendingJoinService.name}</span>{' '}
                <span className="font-mono text-[13px] font-semibold">({pendingJoinService.code})</span>.
                Sign in with Google to go straight to your ticket screen.
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
              >
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="w-full sm:w-fit inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm sm:text-base font-semibold hover:bg-[#232346] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Tilted SAMPLE ticket (kept contained cleanly so zero overflow at 360px) */}
          <div className="lg:col-span-6 order-3 lg:order-2 self-center flex items-center justify-center px-2 sm:px-6">
            <div className="w-full max-w-md -rotate-1 sm:-rotate-3 transition-transform duration-300 hover:rotate-0">
              <StudentTicket
                tokenCode={`${sampleService.code}-007`}
                serviceName={sampleService.name}
                serviceCode={sampleService.code}
                theme={sampleTheme}
                qrValue={sampleQrValue}
                statusLabel="Waiting"
                isSample
                notchBg="#FFF8EC"
                aheadText="2"
                waitText="~8 min"
                counterText="Desk 1"
                issuedText="Issued today · Daily reset"
              />
            </div>
          </div>

          {/* Live Campus Queues: right below sign-in CTA on mobile, below hero on desktop */}
          <div className="lg:col-span-8 order-2 lg:order-3 bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-7">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E7DAC2]">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#14142B]">Live Campus Queues</h2>
                <p className="text-[13px] text-[#4A4A68] mt-0.5 tabular-nums">
                  {activeServices.length} services · {totalOpenCounters} open · {totalWaiting} waiting
                </p>
              </div>
              <span className="font-mono text-[13px] font-bold text-[#0F766E] whitespace-nowrap shrink-0 mt-0.5">
                Live
              </span>
            </div>

            {loadingPublic ? (
              <div className="py-6 space-y-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-[#F3E9D7] animate-pulse" />
                ))}
              </div>
            ) : activeServices.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Ticket className="w-8 h-8 text-[#6B6B84] mb-3" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#14142B]">No campus services configured yet</p>
                <p className="text-[13px] text-[#4A4A68] mt-1 max-w-xs">
                  Sign in with an administrator account to seed Admin Office, Library, Laboratory, and Cafeteria.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EDE2CD]">
                {activeServices.map((service, idx) => {
                  const stats = queueStats[service.id];
                  const openCounters = counters.filter(
                    (c) => c.serviceId === service.id && c.isOpen
                  );
                  const metrics = computeServiceQueueMetrics(service, counters, stats, today);
                  const theme = getServiceTheme(service, idx);
                  const crowd = getCrowdMeter(metrics.waitingCount, metrics.openCounterCount);
                  const servingNow = openCounters
                    .map((c) => getCounterServingCodeToday(c, stats, today))
                    .find(Boolean);

                  return (
                    <div key={service.id} className="py-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: theme.headerBg }}
                        >
                          <ServiceIcon iconName={theme.iconName} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-base font-bold text-[#14142B] truncate">
                              {service.name}
                            </span>
                            <span className="font-mono text-[13px] text-[#4A4A68]">
                              {service.code}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#4A4A68] mt-0.5 tabular-nums">
                            {metrics.openCounterCount} open · {metrics.waitingCount} waiting ·{' '}
                            {metrics.estimatedWaitLabel} ·{' '}
                            <span className="font-semibold" style={{ color: crowd.textColor }}>
                              {crowd.label}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[13px] text-[#4A4A68]">Now serving</p>
                        <p className="font-mono text-lg font-bold text-[#14142B] tabular-nums">
                          {servingNow || '—'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 order-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-5 pt-2 lg:pt-0">
            <div className="border-t border-[#E0D2B8] pt-4 lg:border-t-0 lg:pt-0">
              <Smartphone className="w-5 h-5 text-[#6D28D9] mb-2" aria-hidden="true" />
              <p className="text-sm font-bold text-[#14142B]">Real-ticket alerts</p>
              <p className="text-[13px] text-[#4A4A68] mt-1">
                Printed slide-out ticket, alerts at 3 ahead, and gentle pulse with phone vibration when called.
              </p>
            </div>
            <div className="border-t border-[#E0D2B8] pt-4">
              <Clock className="w-5 h-5 text-[#0F766E] mb-2" aria-hidden="true" />
              <p className="text-sm font-bold text-[#14142B]">Live crowd meter</p>
              <p className="text-[13px] text-[#4A4A68] mt-1">
                Clear low, medium, and busy indicators synced straight from open counters.
              </p>
            </div>
            <div className="border-t border-[#E0D2B8] pt-4">
              <ShieldCheck className="w-5 h-5 text-[#C2410C] mb-2" aria-hidden="true" />
              <p className="text-sm font-bold text-[#14142B]">Departure board privacy</p>
              <p className="text-[13px] text-[#4A4A68] mt-1">
                Public boards display token and counter numbers only, never personal data.
              </p>
            </div>
          </div>
      </main>
    </div>
  );
}
