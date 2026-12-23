import { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import type { TokenRecord, TokenStatus } from '../types';
import { computeWaitingTimeMinutes, formatDateTimeShort, timestampToMillis } from '../utils/queueLogic';
import { getServiceTheme } from '../utils/serviceTheme';
import { StatusLabel } from './StatusLabel';
import { StarRatingInput } from './StarRatingInput';

interface TokenHistoryViewProps {
  tokens: TokenRecord[];
  loading: boolean;
  error: string | null;
  onRateToken: (token: TokenRecord, rating: number) => Promise<void>;
}

const FILTER_OPTIONS: { value: 'all' | TokenStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'serving', label: 'Serving' },
  { value: 'completed', label: 'Completed' },
  { value: 'skipped', label: 'Skipped' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function TokenHistoryView({ tokens, loading, error, onRateToken }: TokenHistoryViewProps) {
  const [filter, setFilter] = useState<'all' | TokenStatus>('all');

  const filtered = useMemo(() => {
    const sorted = [...tokens].sort((a, b) => {
      const am = timestampToMillis(a.createdAt) ?? 0;
      const bm = timestampToMillis(b.createdAt) ?? 0;
      return bm - am;
    });
    if (filter === 'all') return sorted;
    return sorted.filter((t) => t.status === filter);
  }, [tokens, filter]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-40 bg-[#EFE4CF] rounded animate-pulse" />
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-4 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-[#F3E9D7] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14142B]">
          Token History
        </h1>
        <p className="text-sm text-[#4A4A68] mt-1">
          Your past and current tickets with timestamps and actual waiting times.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {error}
        </div>
      )}

      <div className="flex items-center gap-1 p-1 bg-[#EFE4CF] rounded-xl overflow-x-auto w-fit max-w-full">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setFilter(opt.value)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === opt.value
                ? 'bg-[#14142B] text-[#FFF8EC]'
                : 'text-[#353552] hover:text-[#14142B]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-12 text-center">
          <History className="w-10 h-10 text-[#6B6B84] mx-auto mb-3" aria-hidden="true" />
          <p className="text-base font-bold text-[#14142B]">No tokens found</p>
          <p className="text-sm text-[#4A4A68] mt-1">
            {filter === 'all'
              ? 'Tokens you generate will appear here automatically.'
              : `You have no ${filter} tokens yet.`}
          </p>
        </div>
      ) : (
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl overflow-hidden">
          <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-3 bg-[#FBF4E4] border-b border-[#DFD2BA] text-[13px] font-semibold text-[#353552]">
            <span className="col-span-2">Token</span>
            <span className="col-span-2">Service</span>
            <span className="col-span-2">Status</span>
            <span className="col-span-2">Issued</span>
            <span className="col-span-1 text-right">Wait</span>
            <span className="col-span-3 text-right">Rating</span>
          </div>
          <div className="divide-y divide-[#ECE1CB]">
            {filtered.map((token) => {
              const theme = getServiceTheme({
                id: token.serviceId,
                code: token.serviceCode,
                name: token.serviceName,
              });
              const waitMins =
                typeof token.waitingMinutes === 'number'
                  ? token.waitingMinutes
                  : computeWaitingTimeMinutes(
                      timestampToMillis(token.createdAt),
                      timestampToMillis(token.calledAt)
                    );
              return (
                <div
                  key={token.tokenId}
                  className="px-4 sm:px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center"
                >
                  <div className="flex items-center justify-between md:block md:col-span-2">
                    <span className="inline-flex items-center gap-2 font-mono text-lg font-bold text-[#14142B] tabular-nums">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: theme.headerBg }}
                        aria-hidden="true"
                      />
                      {token.code}
                    </span>
                    <div className="md:hidden">
                      <StatusLabel status={token.status} />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <p className="text-sm font-semibold text-[#14142B]">{token.serviceName}</p>
                    <p className="text-[13px] text-[#4A4A68] md:hidden tabular-nums">
                      {formatDateTimeShort(token.createdAt)}
                      {token.counterName ? ` · ${token.counterName}` : ''}
                      {waitMins !== null ? ` · Waited ${waitMins}m` : ''}
                    </p>
                  </div>
                  <div className="hidden md:block md:col-span-2">
                    <StatusLabel status={token.status} />
                  </div>
                  <div className="hidden md:block md:col-span-2 text-[13px] text-[#4A4A68] tabular-nums">
                    {formatDateTimeShort(token.createdAt)}
                  </div>
                  <div className="hidden md:block md:col-span-1 text-right font-mono text-sm font-semibold text-[#14142B] tabular-nums">
                    {waitMins !== null ? `${waitMins}m` : '—'}
                  </div>
                  <div className="md:col-span-3 md:flex md:justify-end">
                    {token.status === 'completed' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {typeof token.rating !== 'number' && (
                          <span className="text-[13px] text-[#4A4A68] md:hidden">Rate visit:</span>
                        )}
                        <StarRatingInput
                          tokenCode={token.code}
                          rating={token.rating}
                          onSubmit={(stars) => onRateToken(token, stars)}
                        />
                      </div>
                    ) : (
                      <span className="hidden md:inline text-[13px] text-[#6B6B84]">—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
