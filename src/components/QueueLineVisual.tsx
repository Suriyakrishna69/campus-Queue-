import { useEffect, useRef } from 'react';
import { Monitor, User } from 'lucide-react';
import type { ServiceAccentTheme } from '../utils/serviceTheme';
import { prefersReducedMotion } from '../utils/motion';

interface QueueLineVisualProps {
  peopleAhead: number;
  isCalled: boolean;
  theme: ServiceAccentTheme;
  counterLabel?: string | null;
  moveTrigger?: number;
}

const MAX_VISIBLE_ICONS = 8;

export function QueueLineVisual({
  peopleAhead,
  isCalled,
  theme,
  counterLabel,
  moveTrigger = 0,
}: QueueLineVisualProps) {
  const safeAhead = isCalled ? 0 : Math.max(0, peopleAhead);
  const overflowCount = Math.max(0, safeAhead - MAX_VISIBLE_ICONS);
  const visibleAhead = Math.min(safeAhead, MAX_VISIBLE_ICONS);

  const countLabelRef = useRef<HTMLSpanElement>(null);
  const youBadgeRef = useRef<HTMLDivElement>(null);
  const personSlotRefs = useRef<(HTMLDivElement | null)[]>([]);

  const slots = Array.from({ length: visibleAhead }, (_, i) => i);

  // Moving up: flip the ahead counter and slide person icons + You forward via Web Animations API
  useEffect(() => {
    if (!moveTrigger || prefersReducedMotion()) return;
    const anims: Animation[] = [];

    if (countLabelRef.current && typeof countLabelRef.current.animate === 'function') {
      anims.push(
        countLabelRef.current.animate(
          [
            { transform: 'perspective(240px) rotateX(0deg)', opacity: 1 },
            { transform: 'perspective(240px) rotateX(-80deg)', opacity: 0.2, offset: 0.45 },
            { transform: 'perspective(240px) rotateX(12deg)', opacity: 1, offset: 0.8 },
            { transform: 'perspective(240px) rotateX(0deg)', opacity: 1 },
          ],
          { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        )
      );
    }

    personSlotRefs.current.forEach((slotEl, idx) => {
      if (!slotEl || typeof slotEl.animate !== 'function') return;
      anims.push(
        slotEl.animate(
          [
            { transform: 'translate3d(24px, 0, 0)', opacity: 0.72 },
            { transform: 'translate3d(-2px, 0, 0)', opacity: 1, offset: 0.76 },
            { transform: 'translate3d(0, 0, 0)', opacity: 1 },
          ],
          {
            delay: idx * 24,
            duration: 440,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          }
        )
      );
    });

    if (youBadgeRef.current && typeof youBadgeRef.current.animate === 'function') {
      anims.push(
        youBadgeRef.current.animate(
          [
            { transform: 'translate3d(24px, 0, 0) scale(1)', opacity: 0.85 },
            { transform: 'translate3d(-3px, 0, 0) scale(1.05)', opacity: 1, offset: 0.75 },
            { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
          ],
          {
            delay: Math.min(visibleAhead, MAX_VISIBLE_ICONS) * 24,
            duration: 460,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          }
        )
      );
    }

    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, [moveTrigger, visibleAhead]);

  return (
    <div
      aria-label={
        isCalled
          ? `Your turn at ${counterLabel || 'the counter'}`
          : `${safeAhead} ${safeAhead === 1 ? 'person' : 'people'} ahead of you in line`
      }
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold">
        <span className="text-[#14142B]">Queue line</span>
        <span
          ref={countLabelRef}
          className="font-mono text-[#4A4A68] tabular-nums inline-block origin-center"
        >
          {isCalled
            ? 'At counter now'
            : safeAhead === 0
              ? 'You are next'
              : `${safeAhead} ahead of you`}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1">
        {/* Counter anchor on the left */}
        <div
          className="flex flex-col items-center justify-center shrink-0 min-w-[44px] px-1.5 py-2 rounded-xl border text-[#FFF8EC]"
          style={{
            backgroundColor: isCalled ? '#065F46' : '#14142B',
            borderColor: isCalled ? '#065F46' : '#14142B',
          }}
        >
          <Monitor className="w-4 h-4" aria-hidden="true" />
          <span className="text-[11px] font-bold leading-none mt-1 whitespace-nowrap">
            {isCalled ? 'Now' : 'Desk'}
          </span>
        </div>

        {/* Overflow indicator when > MAX_VISIBLE_ICONS people ahead */}
        {overflowCount > 0 && (
          <span className="font-mono text-[13px] font-bold text-[#4A4A68] px-1 shrink-0 tabular-nums">
            +{overflowCount}
          </span>
        )}

        {/* People ahead icons */}
        {slots.map((idx) => (
          <div
            key={`ahead-${idx}`}
            ref={(el) => {
              personSlotRefs.current[idx] = el;
            }}
            className="flex flex-col items-center justify-center shrink-0 w-8 sm:w-9 py-2 rounded-xl border border-[#DFD2BA] bg-[#F5ECDA] text-[#4A4A68]"
            title="Person waiting ahead"
          >
            <User className="w-4 h-4" aria-hidden="true" />
            <span className="font-mono text-[11px] leading-none mt-1 tabular-nums">
              {overflowCount + idx + 1}
            </span>
          </div>
        ))}

        {/* Highlighted "You" slot */}
        <div
          ref={youBadgeRef}
          className="flex flex-col items-center justify-center shrink-0 min-w-[46px] px-2 py-2 rounded-xl border-2 text-white"
          style={{
            backgroundColor: isCalled ? '#065F46' : theme.headerBg,
            borderColor: '#14142B',
          }}
        >
          <User className="w-4 h-4" aria-hidden="true" />
          <span className="text-[11px] font-extrabold leading-none mt-1 whitespace-nowrap">
            You
          </span>
        </div>
      </div>
    </div>
  );
}
