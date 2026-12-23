import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type { TokenRecord } from '../types';
import { computeAnalyticsSummary, getTodayDateKey } from '../utils/queueLogic';

interface AdminAnalyticsPanelProps {
  tokens: TokenRecord[];
}

export function AdminAnalyticsPanel({ tokens }: AdminAnalyticsPanelProps) {
  const summary = useMemo(
    () => computeAnalyticsSummary(tokens, getTodayDateKey()),
    [tokens]
  );

  if (tokens.length === 0) {
    return (
      <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-12 text-center">
        <BarChart3 className="w-10 h-10 text-[#6B6B84] mx-auto mb-3" aria-hidden="true" />
        <h2 className="text-lg font-bold text-[#14142B]">No analytics data yet</h2>
        <p className="text-sm text-[#4A4A68] mt-1 max-w-sm mx-auto">
          Once students generate tokens and counters call them, daily volume, wait times, service breakdown, and peak hours appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-4 sm:p-5">
          <p className="text-[13px] font-medium text-[#4A4A68]">Total tokens</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#14142B] tabular-nums mt-1">
            {summary.totalTokens}
          </p>
        </div>
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-4 sm:p-5">
          <p className="text-[13px] font-medium text-[#4A4A68]">Issued today</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#6D28D9] tabular-nums mt-1">
            {summary.todayTokens}
          </p>
        </div>
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-4 sm:p-5">
          <p className="text-[13px] font-medium text-[#4A4A68]">Avg. wait time</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#14142B] tabular-nums mt-1">
            {summary.avgWaitMinutes}m
          </p>
        </div>
        <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-4 sm:p-5">
          <p className="text-[13px] font-medium text-[#4A4A68]">Completed</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#065F46] tabular-nums mt-1">
            {summary.completedTokens}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-4 sm:p-5">
          <p className="text-[13px] font-medium text-[#4A4A68]">Avg. rating</p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#B45309] tabular-nums mt-1">
            {summary.avgRating !== null ? `${summary.avgRating}/5` : '—'}
          </p>
          <p className="text-[13px] text-[#4A4A68] mt-0.5 tabular-nums">
            {summary.ratedCount} {summary.ratedCount === 1 ? 'rating' : 'ratings'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#14142B] mb-1">Tokens per Day</h3>
          <p className="text-[13px] text-[#4A4A68] mb-4">Daily token volume (recent 14 days)</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.tokensPerDay} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7DAC2" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#4A4A68' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4A4A68' }} />
                <Tooltip />
                <Bar dataKey="count" name="Tokens" fill="#14142B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#14142B] mb-1">Average Waiting Time</h3>
          <p className="text-[13px] text-[#4A4A68] mb-4">Minutes between token issued and called</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={summary.tokensPerDay} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7DAC2" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#4A4A68' }} />
                <YAxis tick={{ fontSize: 12, fill: '#4A4A68' }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="avgWait"
                  name="Avg wait (min)"
                  stroke="#0F766E"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#0F766E' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#14142B] mb-1">Tokens per Service</h3>
          <p className="text-[13px] text-[#4A4A68] mb-4">Volume distribution across campus departments</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.tokensPerService} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7DAC2" />
                <XAxis dataKey="serviceCode" tick={{ fontSize: 12, fill: '#4A4A68' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4A4A68' }} />
                <Tooltip />
                <Bar dataKey="count" name="Tokens" fill="#6D28D9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#14142B] mb-1">Peak Hours</h3>
          <p className="text-[13px] text-[#4A4A68] mb-4">Token arrivals by hour of day</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.peakHours} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7DAC2" />
                <XAxis dataKey="hourLabel" tick={{ fontSize: 11, fill: '#4A4A68' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4A4A68' }} />
                <Tooltip />
                <Bar dataKey="count" name="Tokens" fill="#C2410C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-2 bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6">
          <h3 className="text-base font-bold text-[#14142B] mb-1">Average Rating by Service</h3>
          <p className="text-[13px] text-[#4A4A68] mb-4">Student ratings (1 to 5 stars) submitted after completion</p>
          {summary.ratedCount === 0 ? (
            <div className="h-44 flex items-center justify-center rounded-xl border border-dashed border-[#D4C4A5] text-sm text-[#4A4A68]">
              No student ratings submitted yet.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.tokensPerService.filter((s) => s.ratedCount > 0)}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7DAC2" />
                  <XAxis dataKey="serviceCode" tick={{ fontSize: 12, fill: '#4A4A68' }} />
                  <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 12, fill: '#4A4A68' }} />
                  <Tooltip />
                  <Bar dataKey="avgRating" name="Avg rating (out of 5)" fill="#D97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
