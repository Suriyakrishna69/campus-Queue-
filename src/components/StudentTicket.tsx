import { useEffect, useRef } from 'react';
import { BellRing } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { ServiceAccentTheme } from '../utils/serviceTheme';
import { prefersReducedMotion } from '../utils/motion';
import { ServiceIcon } from './ServiceIcon';

interface StudentTicketProps {
  tokenCode: string;
  serviceName: string;
  serviceCode: string;
  theme: ServiceAccentTheme;
  /** Value encoded in the QR stub (service join URL, zero personal data) */
  qrValue: string;
  statusLabel: string;
  isCalled?: boolean;
  /** Enables 6s header light sweep while waiting */
  isWaiting?: boolean;
  /** Highlight border amber when <= 3 ahead */
  isNear?: boolean;
  /** Plays printed 3-step slide-out + digit roll animation */
  animatePrint?: boolean;
  /** Increment to play one-time near-turn amber glow + bell shake */
  nearAnimTrigger?: number;
  /** Plays 3D flip over to green Go-to-Counter face + one pulse */
  animateCalled?: boolean;
  /** Increment when peopleAhead drops to flip the Ahead counter */
  aheadMoveTrigger?: number;
  /** Exit animation played before unmounting completed/cancelled ticket */
  exitAnimation?: 'completed' | 'cancelled' | null;
  /** Shows diagonal SAMPLE stamp for sign-in preview */
  isSample?: boolean;
  /** Override notch cutout background to match parent surface */
  notchBg?: string;
  issuedText?: string;
  counterText?: string;
  waitText?: string;
  aheadText?: string;
  className?: string;
}

export function StudentTicket({
  tokenCode,
  serviceName,
  serviceCode,
  theme,
  qrValue,
  statusLabel,
  isCalled = false,
  isWaiting = false,
  isNear = false,
  animatePrint = false,
  nearAnimTrigger = 0,
  animateCalled = false,
  aheadMoveTrigger = 0,
  exitAnimation = null,
  isSample = false,
  notchBg = '#FFF8EC',
  issuedText,
  counterText,
  waitText,
  aheadText,
  className = '',
}: StudentTicketProps) {
  const aheadValueRef = useRef<HTMLParagraphElement>(null);
  const frontTopRef = useRef<HTMLDivElement>(null);
  const frontBottomRef = useRef<HTMLDivElement>(null);
  const frontStampRef = useRef<HTMLDivElement>(null);
  const backTopRef = useRef<HTMLDivElement>(null);
  const backBottomRef = useRef<HTMLDivElement>(null);
  const backStampRef = useRef<HTMLDivElement>(null);

  // Moving up: flip the "Ahead" number with Web Animations API
  useEffect(() => {
    if (!aheadMoveTrigger || prefersReducedMotion()) return;
    const el = aheadValueRef.current;
    if (!el || typeof el.animate !== 'function') return;
    el.animate(
      [
        { transform: 'perspective(260px) rotateX(0deg) scale(1)', opacity: 1 },
        { transform: 'perspective(260px) rotateX(-85deg) scale(0.95)', opacity: 0.25, offset: 0.42 },
        { transform: 'perspective(260px) rotateX(14deg) scale(1.08)', opacity: 1, offset: 0.78 },
        { transform: 'perspective(260px) rotateX(0deg) scale(1)', opacity: 1 },
      ],
      { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }, [aheadMoveTrigger]);

  // Completed / Cancelled exit choreography using Web Animations API (transform & opacity only)
  useEffect(() => {
    if (!exitAnimation || prefersReducedMotion()) return;

    const topEl = isCalled ? backTopRef.current : frontTopRef.current;
    const bottomEl = isCalled ? backBottomRef.current : frontBottomRef.current;
    const stampEl = isCalled ? backStampRef.current : frontStampRef.current;
    const animations: Animation[] = [];

    if (exitAnimation === 'completed') {
      if (stampEl && typeof stampEl.animate === 'function') {
        animations.push(
          stampEl.animate(
            [
              { opacity: 0, transform: 'scale(2.1) rotate(-18deg)' },
              { opacity: 1, transform: 'scale(0.94) rotate(-10deg)', offset: 0.68 },
              { opacity: 1, transform: 'scale(1) rotate(-10deg)' },
            ],
            { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
          )
        );
      }

      if (topEl && typeof topEl.animate === 'function') {
        animations.push(
          topEl.animate(
            [
              { transform: 'translate3d(0, 0, 0) rotate(0deg)', opacity: 1 },
              { transform: 'translate3d(-4px, -6px, 0) rotate(-1.2deg)', opacity: 0.94, offset: 0.28 },
              { transform: 'translate3d(-16px, -24px, 0) rotate(-3.5deg)', opacity: 0 },
            ],
            { delay: 520, duration: 880, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }
          )
        );
      }

      if (bottomEl && typeof bottomEl.animate === 'function') {
        animations.push(
          bottomEl.animate(
            [
              { transform: 'translate3d(0, 0, 0) rotate(0deg)', opacity: 1 },
              { transform: 'translate3d(4px, 14px, 0) rotate(2.5deg)', opacity: 0.92, offset: 0.28 },
              { transform: 'translate3d(18px, 46px, 0) rotate(7deg)', opacity: 0 },
            ],
            { delay: 520, duration: 880, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }
          )
        );
      }
    } else if (exitAnimation === 'cancelled') {
      if (topEl && typeof topEl.animate === 'function') {
        animations.push(
          topEl.animate(
            [
              { transform: 'translate3d(0, 0, 0) rotate(0deg)', opacity: 1 },
              { transform: 'translate3d(-6px, 4px, 0) rotate(-2.5deg)', opacity: 0.95, offset: 0.26 },
              { transform: 'translate3d(-22px, 64px, 0) rotate(-10deg)', opacity: 0 },
            ],
            { duration: 960, easing: 'cubic-bezier(0.32, 0, 0.67, 0)', fill: 'forwards' }
          )
        );
      }

      if (bottomEl && typeof bottomEl.animate === 'function') {
        animations.push(
          bottomEl.animate(
            [
              { transform: 'translate3d(0, 0, 0) rotate(0deg)', opacity: 1 },
              { transform: 'translate3d(8px, 18px, 0) rotate(4deg)', opacity: 0.92, offset: 0.26 },
              { transform: 'translate3d(26px, 98px, 0) rotate(12deg)', opacity: 0 },
            ],
            { duration: 960, easing: 'cubic-bezier(0.32, 0, 0.67, 0)', fill: 'forwards' }
          )
        );
      }
    }

    return () => {
      animations.forEach((anim) => anim.cancel());
    };
  }, [exitAnimation, isCalled]);

  const frontBorderColor = isNear ? '#D97706' : '#D4C4A5';
  const calledBorderColor = '#059669';
  const showSheen = isWaiting && !isSample && !isCalled && !exitAnimation;
  const digitChars = tokenCode.split('');

  const frontFace = (
    <div
      aria-hidden={isCalled && !isSample ? true : undefined}
      className={`ticket-flip-face ticket-flip-front relative overflow-visible ${className}`}
    >
      {/* One-time amber glow ring overlay when Almost Your Turn (opacity/transform only) */}
      {isNear && !isCalled && nearAnimTrigger > 0 && (
        <div
          key={`near-glow-${nearAnimTrigger}`}
          aria-hidden="true"
          className="ticket-near-glow-once pointer-events-none absolute -inset-[2px] rounded-2xl border-2 border-[#F59E0B] ring-4 ring-[#FBBF24]/40 z-10"
        />
      )}

      {/* Top half: Header + Main ticket face */}
      <div
        ref={frontTopRef}
        className="ticket-paper-surface relative rounded-t-2xl border border-b-0 overflow-visible"
        style={{
          backgroundColor: '#FFFCF5',
          borderColor: frontBorderColor,
        }}
      >
        <div
          className="relative overflow-hidden rounded-t-[15px] px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 text-white"
          style={{ backgroundColor: theme.headerBg }}
        >
          {showSheen && (
            <span
              aria-hidden="true"
              className="ticket-waiting-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent"
            />
          )}

          <div className="relative z-10 flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ServiceIcon iconName={theme.iconName} className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base sm:text-lg font-extrabold leading-tight truncate">
                {serviceName}
              </p>
              <p className="font-mono text-[13px] text-white/90 tracking-wide">
                {serviceCode} Ticket
              </p>
            </div>
          </div>

          <span className="relative z-10 inline-flex items-center gap-1.5 text-[13px] font-bold text-white whitespace-nowrap shrink-0">
            {isNear && !isCalled && (
              <BellRing
                key={nearAnimTrigger > 0 ? `bell-${nearAnimTrigger}` : 'bell-static'}
                className={`w-4 h-4 text-[#FDE68A] shrink-0 ${nearAnimTrigger > 0 ? 'bell-shake-once' : ''}`}
                aria-hidden="true"
              />
            )}
            {statusLabel}
          </span>
        </div>

        <div className="relative px-5 sm:px-7 pt-6 sm:pt-7 pb-6">
          {isSample && (
            <div
              aria-label="Sample ticket preview"
              className="sample-stamp pointer-events-none select-none absolute top-4 right-4 sm:top-5 sm:right-6 rotate-[-10deg] px-2.5 py-1 rounded-md font-mono text-xs sm:text-sm font-extrabold"
            >
              SAMPLE
            </div>
          )}

          {!isSample && (
            <div
              ref={frontStampRef}
              aria-hidden="true"
              style={{ opacity: 0 }}
              className="served-stamp pointer-events-none select-none absolute top-5 right-5 sm:right-7 px-3.5 py-1.5 rounded-lg font-mono text-lg sm:text-2xl font-extrabold z-20"
            >
              SERVED
            </div>
          )}

          <p className="text-[13px] font-semibold text-[#4A4A68]">Your token number</p>
          <p
            aria-label={tokenCode}
            className="font-mono text-5xl sm:text-6xl xl:text-[4.5rem] font-bold tracking-tight tabular-nums leading-none mt-2 break-words text-[#14142B]"
          >
            {animatePrint ? (
              <span className="inline-flex overflow-hidden leading-none" aria-hidden="true">
                {digitChars.map((ch, idx) => (
                  <span
                    key={`${tokenCode}-${idx}`}
                    className="ticket-digit-roll"
                    style={{ animationDelay: `${1180 + idx * 75}ms` }}
                  >
                    {ch}
                  </span>
                ))}
              </span>
            ) : (
              tokenCode
            )}
          </p>

          {issuedText && (
            <p className="text-[13px] text-[#4A4A68] mt-3 tabular-nums">{issuedText}</p>
          )}

          {(aheadText !== undefined || waitText !== undefined || counterText !== undefined) && (
            <div
              className="mt-5 pt-4 border-t grid grid-cols-3 gap-3 items-end"
              style={{ borderColor: '#E7DAC2' }}
            >
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#4A4A68]">Ahead</p>
                <p
                  ref={aheadValueRef}
                  className="font-mono text-2xl sm:text-3xl font-bold text-[#14142B] tabular-nums leading-tight mt-0.5 inline-block origin-center"
                >
                  {aheadText ?? '—'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#4A4A68]">Est. wait</p>
                <p className="text-base sm:text-lg font-extrabold text-[#14142B] tabular-nums leading-tight mt-1 truncate">
                  {waitText ?? '—'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#4A4A68]">Counter</p>
                <p className="text-base sm:text-lg font-extrabold text-[#14142B] leading-tight mt-1 truncate">
                  {counterText ?? 'Pending'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom half: Perforated divider + QR stub */}
      <div
        ref={frontBottomRef}
        className="ticket-paper-surface relative rounded-b-2xl border border-t-0 overflow-visible"
        style={{
          backgroundColor: '#FBF4E4',
          borderColor: frontBorderColor,
        }}
      >
        <div
          className="ticket-perforation mx-0"
          style={
            {
              '--ticket-perf-color': frontBorderColor,
              '--ticket-notch-bg': notchBg,
              '--ticket-notch-border': frontBorderColor,
            } as React.CSSProperties
          }
        />
        <div className="px-5 sm:px-7 py-4 sm:py-5 flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-[13px] font-bold text-[#14142B]">
              {isSample ? 'CampusQueue Pass' : 'Digital Queue Stub'}
            </p>
            <p className="text-[13px] text-[#4A4A68] leading-snug">
              {isSample
                ? 'One daily token per service with live alerts.'
                : 'Keep this screen open for instant call alerts.'}
            </p>
            <p
              className="font-mono text-[13px] font-semibold tabular-nums pt-0.5"
              style={{ color: theme.inkText }}
            >
              {serviceCode} · {tokenCode}
            </p>
          </div>
          <div
            className="bg-white p-2 rounded-xl border shrink-0"
            style={{ borderColor: '#D4C4A5' }}
          >
            <QRCodeSVG
              value={qrValue}
              size={68}
              level="M"
              fgColor="#14142B"
              bgColor="#FFFFFF"
              title={`Queue link QR for ${serviceName}`}
            />
          </div>
        </div>
      </div>
    </div>
  );

  const backFace = !isSample && (
    <div
      aria-hidden={!isCalled ? true : undefined}
      className={`ticket-flip-face ticket-flip-back relative overflow-visible ${className}`}
    >
      {/* Top half: Green Called header + Go to Counter X body */}
      <div
        ref={backTopRef}
        className="ticket-paper-surface relative rounded-t-2xl border border-b-0 overflow-visible"
        style={{
          backgroundColor: '#ECFDF5',
          borderColor: calledBorderColor,
        }}
      >
        <div
          className="rounded-t-[15px] px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 text-white"
          style={{ backgroundColor: '#065F46' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ServiceIcon iconName={theme.iconName} className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base sm:text-lg font-extrabold leading-tight truncate">
                {serviceName}
              </p>
              <p className="font-mono text-[13px] text-emerald-100 tracking-wide">
                {serviceCode} Ticket
              </p>
            </div>
          </div>
          <span className="text-[13px] font-bold text-[#064E3B] bg-[#A7F3D0] px-2.5 py-1 rounded-md whitespace-nowrap shrink-0">
            Called now
          </span>
        </div>

        <div className="relative px-5 sm:px-7 pt-6 sm:pt-7 pb-6">
          <div
            ref={backStampRef}
            aria-hidden="true"
            style={{ opacity: 0 }}
            className="served-stamp pointer-events-none select-none absolute top-5 right-5 sm:right-7 px-3.5 py-1.5 rounded-lg font-mono text-lg sm:text-2xl font-extrabold z-20"
          >
            SERVED
          </div>

          <p className="text-[13px] font-bold text-[#065F46]">Your turn now</p>
          <p className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#064E3B] leading-tight mt-1">
            Go to {counterText && counterText !== 'Pending' ? counterText : 'your counter'}
          </p>

          <div className="mt-4 pt-4 border-t border-[#A7F3D0] flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <div>
              <p className="text-[13px] font-medium text-[#065F46]">Token number</p>
              <p className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-[#064E3B] tabular-nums leading-none mt-1">
                {tokenCode}
              </p>
            </div>
            {issuedText && (
              <p className="text-[13px] text-[#065F46] tabular-nums">{issuedText}</p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom half: Green perforated divider + QR stub */}
      <div
        ref={backBottomRef}
        className="ticket-paper-surface relative rounded-b-2xl border border-t-0 overflow-visible"
        style={{
          backgroundColor: '#E1F9EE',
          borderColor: calledBorderColor,
        }}
      >
        <div
          className="ticket-perforation mx-0"
          style={
            {
              '--ticket-perf-color': '#6EE7B7',
              '--ticket-notch-bg': notchBg,
              '--ticket-notch-border': calledBorderColor,
            } as React.CSSProperties
          }
        />
        <div className="px-5 sm:px-7 py-4 sm:py-5 flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-[13px] font-bold text-[#064E3B]">Ready at counter</p>
            <p className="text-[13px] text-[#065F46] leading-snug">
              Show <span className="font-mono font-bold">{tokenCode}</span> at{' '}
              {counterText && counterText !== 'Pending' ? counterText : 'your counter'}.
            </p>
            <p className="font-mono text-[13px] font-semibold tabular-nums pt-0.5 text-[#065F46]">
              {serviceCode} · {tokenCode}
            </p>
          </div>
          <div className="bg-white p-2 rounded-xl border border-[#6EE7B7] shrink-0">
            <QRCodeSVG
              value={qrValue}
              size={68}
              level="M"
              fgColor="#064E3B"
              bgColor="#FFFFFF"
              title={`Queue link QR for ${serviceName}`}
            />
          </div>
        </div>
      </div>
    </div>
  );

  const ticketScene = isSample ? (
    frontFace
  ) : (
    <div className={`ticket-flip-scene relative ${animateCalled ? 'ticket-called-one-pulse' : ''}`}>
      {animateCalled && (
        <div
          aria-hidden="true"
          className="ticket-called-halo-once pointer-events-none absolute -inset-1.5 rounded-2xl border-2 border-[#10B981] ring-4 ring-[#34D399]/40 z-20"
        />
      )}
      <div
        className={`ticket-flipper ${animateCalled ? 'ticket-flip-animate' : ''}`}
        style={isCalled && !animateCalled ? { transform: 'rotateY(180deg)' } : undefined}
      >
        {frontFace}
        {backFace}
      </div>
    </div>
  );

  if (animatePrint) {
    return (
      <div className="relative pt-2 overflow-hidden">
        <div className="ticket-printer-slot mx-2 mb-[-4px] relative z-20" aria-hidden="true" />
        <div className="px-4 pt-1 pb-4">
          <div className="ticket-print-in">{ticketScene}</div>
        </div>
      </div>
    );
  }

  return ticketScene;
}
