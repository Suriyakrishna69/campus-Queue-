import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import type { CounterRecord, QueueStatsRecord, ServiceRecord } from '../types';
import {
  type AnnouncementLanguage,
  buildTokenAnnouncementText,
  CAMPUS_TIMEZONE,
  computeServiceQueueMetrics,
  getCounterServingCodeToday,
  getTodayDateKey,
} from '../utils/queueLogic';
import { getServiceTheme } from '../utils/serviceTheme';
import {
  hasVoiceForLanguage,
  isSpeechSupported,
  speakAnnouncement,
  stopAnnouncements,
} from '../utils/voiceAnnouncer';

interface DisplayScreenProps {
  services: ServiceRecord[];
  counters: CounterRecord[];
  queueStats: Record<string, QueueStatsRecord>;
  loading: boolean;
  onExit: () => void;
}

function SplitFlapDigits({
  value,
  flipKey,
  size = 'large',
}: {
  value: string;
  flipKey: string;
  size?: 'large' | 'compact';
}) {
  const chars = value.split('');

  if (size === 'large') {
    const flapCount = Math.max(chars.length, 3);
    return (
      <span
        className="departure-flap-row-lg"
        style={{ '--flap-count': flapCount } as React.CSSProperties}
        aria-label={value}
      >
        {chars.map((char, idx) => (
          <span
            key={`${flipKey}-${idx}-${char}`}
            aria-hidden="true"
            className="departure-flap-tile departure-flap-tile-lg departure-flap-animate font-mono font-bold tabular-nums leading-none"
            style={{ animationDelay: `${idx * 55}ms` }}
          >
            <span className="departure-flap-char">{char === '-' ? '·' : char}</span>
          </span>
        ))}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 flex-nowrap whitespace-nowrap" aria-label={value}>
      {chars.map((char, idx) => (
        <span
          key={`${flipKey}-${idx}-${char}`}
          aria-hidden="true"
          className="departure-flap-tile departure-flap-animate font-mono font-bold tabular-nums leading-none w-8 h-11 text-2xl sm:w-9 sm:h-12 sm:text-3xl shrink-0"
          style={{ animationDelay: `${idx * 55}ms` }}
        >
          <span className="departure-flap-char">{char === '-' ? '·' : char}</span>
        </span>
      ))}
    </span>
  );
}

export function DisplayScreen({
  services,
  counters,
  queueStats,
  loading,
  onExit,
}: DisplayScreenProps) {
  const formatIstClock = () =>
    new Date().toLocaleTimeString([], {
      timeZone: CAMPUS_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const [clock, setClock] = useState(formatIstClock);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [lang, setLang] = useState<AnnouncementLanguage>(() => {
    try {
      const saved = localStorage.getItem('campusqueue_display_lang');
      return saved === 'ta' ? 'ta' : 'en';
    } catch {
      return 'en';
    }
  });
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [highlightedCounterIds, setHighlightedCounterIds] = useState<Set<string>>(() => new Set());
  const announcedMapRef = useRef<Map<string, string>>(new Map());
  const prevServingRef = useRef<Map<string, string> | null>(null);
  const highlightTimersRef = useRef<Map<string, number>>(new Map());
  const speechReady = isSpeechSupported();

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatIstClock());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFs);
    return () => document.removeEventListener('fullscreenchange', handleFs);
  }, []);

  useEffect(() => {
    const timers = highlightTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked in embedded frames
    }
  };

  const today = getTodayDateKey();
  const activeServices = services.filter((s) => s.isActive);
  const nowServingCounters = useMemo(
    () =>
      counters
        .filter((c) => c.isOpen && Boolean(getCounterServingCodeToday(c, queueStats[c.serviceId], today)))
        .sort((a, b) => a.serviceCode.localeCompare(b.serviceCode) || a.number - b.number),
    [counters, queueStats, today]
  );

  // Stop speech when leaving display screen
  useEffect(() => {
    return () => stopAnnouncements();
  }, []);

  // Briefly highlight any counter whose called token changes after initial load
  useEffect(() => {
    if (loading) return;
    const currentMap = new Map<string, string>();
    for (const c of nowServingCounters) {
      if (c.currentTokenId) currentMap.set(c.id, c.currentTokenId);
    }

    if (prevServingRef.current === null) {
      prevServingRef.current = currentMap;
      return;
    }

    const newlyCalled: string[] = [];
    for (const [counterId, tokenId] of currentMap.entries()) {
      if (prevServingRef.current.get(counterId) !== tokenId) {
        newlyCalled.push(counterId);
      }
    }

    prevServingRef.current = currentMap;

    if (newlyCalled.length > 0) {
      setHighlightedCounterIds((prev) => {
        const next = new Set(prev);
        newlyCalled.forEach((id) => next.add(id));
        return next;
      });
      newlyCalled.forEach((counterId) => {
        const existingTimer = highlightTimersRef.current.get(counterId);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }
        const timerId = window.setTimeout(() => {
          setHighlightedCounterIds((prev) => {
            if (!prev.has(counterId)) return prev;
            const next = new Set(prev);
            next.delete(counterId);
            return next;
          });
          highlightTimersRef.current.delete(counterId);
        }, 5000);
        highlightTimersRef.current.set(counterId, timerId);
      });
    }
  }, [loading, nowServingCounters]);

  // Announce newly called tokens when sound is enabled
  useEffect(() => {
    const currentMap = new Map<string, string>();
    for (const c of nowServingCounters) {
      if (c.currentTokenId) currentMap.set(c.id, c.currentTokenId);
    }

    if (!soundEnabled) {
      announcedMapRef.current = currentMap;
      return;
    }

    for (const counter of nowServingCounters) {
      const tokenId = counter.currentTokenId;
      const code = getCounterServingCodeToday(counter, queueStats[counter.serviceId], today);
      if (!tokenId || !code) continue;

      const prevTokenId = announcedMapRef.current.get(counter.id);
      if (prevTokenId === tokenId) continue;

      const message = buildTokenAnnouncementText(code, counter.name, lang);
      void speakAnnouncement(message, lang, { withChime: true });
    }

    announcedMapRef.current = currentMap;
  }, [nowServingCounters, queueStats, today, soundEnabled, lang]);

  const handleToggleSound = () => {
    if (!speechReady) {
      setVoiceNotice('Voice announcements are not supported in this browser.');
      return;
    }
    if (soundEnabled) {
      stopAnnouncements();
      setSoundEnabled(false);
      setVoiceNotice(null);
      return;
    }
    const baseline = new Map<string, string>();
    for (const c of nowServingCounters) {
      if (c.currentTokenId) baseline.set(c.id, c.currentTokenId);
    }
    announcedMapRef.current = baseline;
    setSoundEnabled(true);
    setVoiceNotice(
      lang === 'ta' && !hasVoiceForLanguage('ta')
        ? 'Tamil voice is not installed on this device; audio may use the default voice.'
        : null
    );
    const confirmation =
      lang === 'ta'
        ? 'குரல் அறிவிப்பு இயக்கப்பட்டது.'
        : 'Voice announcements enabled.';
    void speakAnnouncement(confirmation, lang, { withChime: true, interrupt: true });
  };

  const handleLanguageChange = (nextLang: AnnouncementLanguage) => {
    setLang(nextLang);
    try {
      localStorage.setItem('campusqueue_display_lang', nextLang);
    } catch {
      // Ignore storage errors
    }
    if (soundEnabled) {
      setVoiceNotice(
        nextLang === 'ta' && !hasVoiceForLanguage('ta')
          ? 'Tamil voice is not installed on this device; audio may use the default voice.'
          : null
      );
    } else {
      setVoiceNotice(null);
    }
  };

  return (
    <div className="display-surface min-h-screen bg-[#0D0D1E] text-[#FFF8EC] flex flex-col">
      <header className="bg-[#14142B] border-b border-[#2B2B52] px-4 sm:px-8 lg:px-12 h-16 sm:h-20 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit Now Serving display"
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-[#3B3B6B] text-[#FFF8EC] hover:bg-[#222245] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-2xl font-extrabold tracking-tight text-[#FBBF24] truncate">
              Now Serving
            </h1>
            <p className="text-[13px] text-[#C8C8E0] hidden sm:block">
              CampusQueue Departure Board
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div
            role="group"
            aria-label="Announcement language"
            className="hidden sm:flex items-center rounded-xl border border-[#3B3B6B] bg-[#0D0D1E] p-0.5"
          >
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              aria-pressed={lang === 'en'}
              className={`min-h-[36px] px-2.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-[#FBBF24] text-[#14142B]' : 'text-[#E0E0F0] hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('ta')}
              aria-pressed={lang === 'ta'}
              className={`min-h-[36px] px-2.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                lang === 'ta' ? 'bg-[#FBBF24] text-[#14142B]' : 'text-[#E0E0F0] hover:text-white'
              }`}
            >
              தமிழ்
            </button>
          </div>
          <button
            type="button"
            onClick={handleToggleSound}
            aria-pressed={soundEnabled}
            className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 sm:px-3.5 rounded-xl border text-[13px] sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'border-[#FBBF24] bg-[#FBBF24]/20 text-[#FDE68A] hover:bg-[#FBBF24]/30'
                : 'border-[#3B3B6B] text-[#FFF8EC] hover:bg-[#222245]'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="sm:hidden">{soundEnabled ? 'On' : 'Sound'}</span>
            <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Enable Sound'}</span>
          </button>
          <span className="font-mono text-base sm:text-2xl font-bold text-[#FBBF24] tabular-nums hidden md:inline">
            {clock}
          </span>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-[#3B3B6B] text-[#FFF8EC] hover:bg-[#222245] transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <div className="sm:hidden bg-[#14142B] border-b border-[#2B2B52] px-4 py-2 flex items-center justify-between gap-3">
        <span className="font-mono text-sm font-bold text-[#FBBF24] tabular-nums">{clock}</span>
        <div role="group" aria-label="Announcement language" className="flex items-center rounded-lg border border-[#3B3B6B] bg-[#0D0D1E] p-0.5">
          <button
            type="button"
            onClick={() => handleLanguageChange('en')}
            aria-pressed={lang === 'en'}
            className={`min-h-[36px] px-3 rounded-md text-[13px] font-semibold cursor-pointer ${
              lang === 'en' ? 'bg-[#FBBF24] text-[#14142B]' : 'text-[#E0E0F0]'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => handleLanguageChange('ta')}
            aria-pressed={lang === 'ta'}
            className={`min-h-[36px] px-3 rounded-md text-[13px] font-semibold cursor-pointer ${
              lang === 'ta' ? 'bg-[#FBBF24] text-[#14142B]' : 'text-[#E0E0F0]'
            }`}
          >
            தமிழ்
          </button>
        </div>
      </div>

      {voiceNotice && (
        <div role="status" className="px-4 sm:px-8 lg:px-12 pt-4 w-full">
          <p className="rounded-xl border border-[#B45309] bg-[#3B2305] px-4 py-2.5 text-[13px] text-[#FDE68A]">
            {voiceNotice}
          </p>
        </div>
      )}

      <main className="flex-1 w-full px-4 sm:px-8 lg:px-12 py-6 sm:py-8 lg:py-10 flex flex-col gap-8">
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 rounded-2xl bg-[#14142B] border border-[#2B2B52] animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <section
              aria-live="polite"
              className={nowServingCounters.length === 0 ? 'flex-1 flex items-center justify-center' : ''}
            >
              {nowServingCounters.length === 0 ? (
                <div className="w-full max-w-3xl rounded-2xl border border-[#2D2D54] bg-[#14142B] p-8 sm:p-16 text-center space-y-5">
                  <div className="departure-flap-container flex justify-center">
                    <SplitFlapDigits value="---" flipKey="empty" size="large" />
                  </div>
                  <p className="text-lg sm:text-xl font-semibold text-[#FFF8EC]">
                    No tokens are currently called to a counter.
                  </p>
                  <p className="text-sm sm:text-base text-[#C8C8E0]">
                    The board flips automatically as soon as staff call the next ticket.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-5 sm:gap-6">
                  {nowServingCounters.map((counter) => {
                    const isHighlighted = highlightedCounterIds.has(counter.id);
                    const svc = services.find((s) => s.id === counter.serviceId);
                    const theme = getServiceTheme(
                      svc ?? { id: counter.serviceId, code: counter.serviceCode, name: counter.serviceName }
                    );
                    const displayCode = counter.currentTokenCode || '---';

                    return (
                      <div
                        key={counter.id}
                        className={`rounded-2xl border-2 overflow-hidden flex flex-col justify-between transition-colors ${
                          isHighlighted
                            ? 'border-[#FBBF24] bg-[#191936] token-newly-called'
                            : 'border-[#2D2D54] bg-[#14142B]'
                        }`}
                      >
                        {/* Service strip */}
                        <div className="px-5 sm:px-7 py-3 flex items-center justify-between gap-2 border-b border-[#26264A]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: theme.headerBg }}
                              aria-hidden="true"
                            />
                            <span className="text-base sm:text-lg font-bold text-[#FFF8EC] truncate">
                              {counter.serviceName}
                            </span>
                          </div>
                          {isHighlighted && (
                            <span className="text-[13px] font-bold text-[#14142B] bg-[#FBBF24] px-2.5 py-0.5 rounded-md whitespace-nowrap">
                              Now calling
                            </span>
                          )}
                        </div>

                        {/* Split-flap amber digits */}
                        <div className="px-4 sm:px-7 py-7 sm:py-9">
                          <div className="departure-flap-container flex items-center justify-center sm:justify-start">
                            <SplitFlapDigits
                              value={displayCode}
                              flipKey={counter.currentTokenId || counter.id}
                              size="large"
                            />
                          </div>
                        </div>

                        {/* Counter footer */}
                        <div className="px-5 sm:px-7 py-4 border-t border-[#26264A] bg-[#101024] flex items-baseline justify-between gap-3">
                          <span className="text-sm sm:text-base font-medium text-[#C8C8E0]">
                            Proceed to
                          </span>
                          <span className="font-display text-2xl sm:text-4xl font-extrabold text-[#FBBF24] tabular-nums">
                            Counter {counter.number}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {activeServices.length > 0 && (
              <section className="mt-auto w-full">
                <h2 className="text-sm sm:text-base font-bold text-[#E8DCC4] mb-3">
                  Queue Overview
                </h2>
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-4 sm:gap-5">
                  {activeServices.map((service, idx) => {
                    const metrics = computeServiceQueueMetrics(
                      service,
                      counters,
                      queueStats[service.id],
                      today
                    );
                    const theme = getServiceTheme(service, idx);
                    return (
                      <div
                        key={service.id}
                        className="rounded-xl border border-[#2D2D54] bg-[#14142B] p-4 sm:p-5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: theme.headerBg }}
                              aria-hidden="true"
                            />
                            <p className="text-base sm:text-lg font-bold text-[#FFF8EC] truncate">
                              {service.name}
                            </p>
                          </div>
                          <p className="text-[13px] sm:text-sm text-[#C8C8E0] mt-1 tabular-nums">
                            {metrics.openCounterCount} open · {metrics.estimatedWaitLabel}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <SplitFlapDigits
                            value={String(metrics.waitingCount)}
                            flipKey={`${service.id}-w-${metrics.waitingCount}`}
                            size="compact"
                          />
                          <p className="text-[13px] text-[#C8C8E0] mt-1">waiting</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
