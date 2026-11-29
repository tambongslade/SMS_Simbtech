'use client';

// Fee Defaulters > Statistics (Super Manager): how the number of defaulters and the share of
// fees collected moved, day by day. Rebuilt on the server from the payment dates
// (GET /super-manager/overview/fee-defaulters-stats). Charts are plain SVG.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import apiService from '@/lib/apiService';

interface Day {
  date: string;
  enrolled: number;
  notFullyPaid: number;
  behind: number;
  collected: number;
  expected: number;
  due: number;
  collectedThatDay: number;
  paymentsThatDay: number;
  pctCollected: number | null;
  pctOfDue: number | null;
}

interface ClassRow {
  className: string;
  students: number;
  notFullyPaid: number;
  behind: number;
  expected: number;
  collected: number;
  outstanding: number;
  pctCollected: number | null;
}

interface Stats {
  academicYearName: string;
  from: string;
  to: string;
  installmentDueDates: { number: number; termName: string; date: string; inRange: boolean }[];
  days: Day[];
  byClass: ClassRow[];
}

type RangeKey = 'year' | '90' | '30' | 'custom';

const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const isoMinus = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
const schoolToday = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);

// ---------------------------------------------------------------- charts

interface Series {
  label: string;
  color: string;
  values: (number | null)[];
  format: (v: number) => string;
}

const W = 760;
const H = 260;
const PAD = { left: 52, right: 16, top: 16, bottom: 34 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/** Days on the x axis, one or more lines (or bars), a hover read-out, due dates marked. */
function DayChart({
  dates,
  series,
  yMax,
  yFormat,
  bars = false,
  marks = [],
}: {
  dates: string[];
  series: Series[];
  yMax?: number;
  yFormat: (v: number) => string;
  bars?: boolean;
  marks?: { date: string; label: string }[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const n = dates.length;
  const top = yMax ?? niceMax(Math.max(1, ...series.flatMap(s => s.values.filter((v): v is number => v != null))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * top);
  const labelEvery = Math.max(1, Math.ceil(n / 8));

  const onMove = (e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || n === 0) return;
    const rect = svg.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0]?.clientX : (e as React.MouseEvent).clientX;
    if (clientX == null) return;
    const px = ((clientX - rect.left) / rect.width) * W;
    const i = n <= 1 ? 0 : Math.round(((px - PAD.left) / plotW) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  const path = (values: (number | null)[]) => {
    let d = '';
    values.forEach((v, i) => {
      if (v == null) return;
      d += `${d === '' || values[i - 1] == null ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    });
    return d;
  };
  const barW = Math.max(1, Math.min(14, (plotW / Math.max(n, 1)) * 0.7));

  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mb-1 text-xs text-gray-600">
        {series.map(s => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto select-none touch-pan-y"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          onTouchStart={onMove}
          onTouchMove={onMove}
          role="img"
        >
          {ticks.map(t => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#e5e7eb" />
              <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{yFormat(t)}</text>
            </g>
          ))}
          {dates.map((d, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              <text key={d} x={x(i)} y={H - 10} textAnchor="middle" fontSize="11" fill="#6b7280">{shortDate(d)}</text>
            ) : null
          )}
          {marks.map(m => {
            const i = dates.indexOf(m.date);
            if (i < 0) return null;
            return (
              <g key={m.date}>
                <line x1={x(i)} x2={x(i)} y1={PAD.top} y2={PAD.top + plotH} stroke="#f59e0b" strokeDasharray="4 3" />
                <text x={x(i) + 3} y={PAD.top + 10} fontSize="10" fill="#b45309">{m.label}</text>
              </g>
            );
          })}
          {bars
            ? series.map(s =>
                s.values.map((v, i) =>
                  v ? <rect key={`${s.label}-${i}`} x={x(i) - barW / 2} y={y(v)} width={barW} height={PAD.top + plotH - y(v)} fill={s.color} opacity={hover === i ? 1 : 0.8} /> : null
                )
              )
            : series.map(s => <path key={s.label} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" />)}
          {hover != null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="#9ca3af" />
              {!bars && series.map(s => (s.values[hover] != null ? <circle key={s.label} cx={x(hover)} cy={y(s.values[hover] as number)} r={3.5} fill={s.color} /> : null))}
            </g>
          )}
        </svg>
        {hover != null && (
          <div
            className="pointer-events-none absolute top-1 rounded-md border border-gray-200 bg-white/95 px-2.5 py-1.5 text-xs shadow"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: x(hover) > W / 2 ? 'translateX(calc(-100% - 8px))' : 'translateX(8px)' }}
          >
            <div className="font-medium text-gray-900">{longDate(dates[hover])}</div>
            {series.map(s => (
              <div key={s.label} className="flex items-center gap-1.5 text-gray-700">
                <span className="inline-block h-2 w-2 rounded-sm" style={{ background: s.color }} />
                {s.label}: <strong>{s.values[hover] == null ? '—' : s.format(s.values[hover] as number)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page

export default function FeeDefaulterStats() {
  const today = schoolToday();
  const [range, setRange] = useState<RangeKey>('year');
  const [customFrom, setCustomFrom] = useState(isoMinus(today, 30));
  const [customTo, setCustomTo] = useState(today);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const query = useMemo(() => {
    if (range === '30') return `from=${isoMinus(today, 29)}&to=${today}`;
    if (range === '90') return `from=${isoMinus(today, 89)}&to=${today}`;
    if (range === 'custom' && customFrom && customTo) return `from=${customFrom}&to=${customTo}`;
    return '';
  }, [range, customFrom, customTo, today]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiService
      .get<{ data: Stats }>(`/super-manager/overview/fee-defaulters-stats${query ? `?${query}` : ''}`)
      .then(res => { if (!cancelled) { setStats(res.data); setError(null); } })
      .catch(e => { if (!cancelled) setError(e?.message || 'Could not load the statistics.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [query]);

  const days = stats?.days ?? [];
  const first = days[0];
  const last = days[days.length - 1];
  const dates = days.map(d => d.date);
  const marks = (stats?.installmentDueDates ?? []).filter(d => d.inRange).map(d => ({ date: d.date, label: `Installment ${d.number} due` }));
  const nextDue = (stats?.installmentDueDates ?? []).find(d => d.date >= today);
  const totalCollectedInRange = days.reduce((s, d) => s + d.collectedThatDay, 0);
  const paymentCount = days.reduce((s, d) => s + d.paymentsThatDay, 0);
  const bestDay = days.reduce<Day | null>((b, d) => (!b || d.collectedThatDay > b.collectedThatDay ? d : b), null);
  const change = (a?: number, b?: number) => (a == null || b == null ? null : b - a);

  const rangeBtn = (key: RangeKey, label: string) => (
    <button
      key={key}
      onClick={() => setRange(key)}
      className={`px-3 py-1.5 ${range === key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
    >
      {label}
    </button>
  );

  const tile = (label: string, value: React.ReactNode, sub?: React.ReactNode, cls = 'bg-white border border-gray-200') => (
    <div className={`rounded-lg px-3 py-2.5 ${cls}`}>
      <div className="text-[11px] uppercase tracking-wide text-gray-500">{label}</div>
      <div className="text-xl font-bold text-gray-900">{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-0.5">{sub}</div>}
    </div>
  );

  const delta = (v: number | null, goodWhenDown: boolean) =>
    v == null || v === 0 ? (
      <span>no change over the period</span>
    ) : (
      <span className={(v < 0) === goodWhenDown ? 'text-green-700' : 'text-red-700'}>
        {v > 0 ? '▲' : '▼'} {Math.abs(v).toLocaleString()} since {first ? shortDate(first.date) : ''}
      </span>
    );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg shadow p-4 flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold text-gray-900">Fee defaulters over time</h2>
          <p className="text-xs text-gray-500">
            {stats ? `${stats.academicYearName} · ${longDate(stats.from)} → ${longDate(stats.to)}` : ' '}
          </p>
        </div>
        <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-sm">
          {rangeBtn('year', 'School year')}
          {rangeBtn('90', '90 days')}
          {rangeBtn('30', '30 days')}
          {rangeBtn('custom', 'Custom')}
        </div>
        {range === 'custom' && (
          <div className="flex items-end gap-2 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-gray-600">From</span>
              <input type="date" value={customFrom} max={customTo} onChange={e => setCustomFrom(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1.5" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-gray-600">To</span>
              <input type="date" value={customTo} min={customFrom} max={today} onChange={e => setCustomTo(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1.5" />
            </label>
          </div>
        )}
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-md p-3 text-sm">{error}</div>}
      {loading && !stats && <div className="bg-white rounded-lg shadow p-6 text-center text-sm text-gray-500">Loading…</div>}

      {stats && last && (
        <>
          <div className={`grid grid-cols-2 lg:grid-cols-4 gap-2 ${loading ? 'opacity-60' : ''}`}>
            {tile('Defaulters (not fully paid)', last.notFullyPaid.toLocaleString(), delta(change(first?.notFullyPaid, last.notFullyPaid), true))}
            {tile('Behind on what was due', last.behind.toLocaleString(), delta(change(first?.behind, last.behind), true))}
            {tile('Collected of the year’s fees', last.pctCollected == null ? '—' : `${last.pctCollected}%`, `${fcfa(last.collected)} of ${fcfa(last.expected)}`)}
            {tile('Still to collect', fcfa(last.expected - last.collected), `${last.enrolled.toLocaleString()} students enrolled`)}
            {tile('Collected in this period', fcfa(totalCollectedInRange), `${paymentCount.toLocaleString()} payments · ${fcfa(totalCollectedInRange / Math.max(days.length, 1))} a day on average`)}
            {tile('Best day', bestDay && bestDay.collectedThatDay > 0 ? fcfa(bestDay.collectedThatDay) : '—', bestDay && bestDay.collectedThatDay > 0 ? longDate(bestDay.date) : undefined)}
            {tile('Collected of what was due', last.pctOfDue == null ? '—' : `${last.pctOfDue}%`, `${fcfa(last.due)} due by ${shortDate(last.date)}`)}
            {tile('Next installment due', nextDue ? longDate(nextDue.date) : '—', nextDue ? `Installment ${nextDue.number} (${nextDue.termName})` : 'No due date set in Academic Years')}
          </div>

          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Number of fee defaulters</h3>
            <DayChart
              dates={dates}
              marks={marks}
              yFormat={v => Math.round(v).toLocaleString()}
              series={[
                { label: 'Not fully paid (Fee Defaulters list)', color: '#dc2626', values: days.map(d => d.notFullyPaid), format: v => v.toLocaleString() },
                { label: 'Behind on what was due by that day', color: '#f59e0b', values: days.map(d => d.behind), format: v => v.toLocaleString() },
                { label: 'Students enrolled', color: '#9ca3af', values: days.map(d => d.enrolled), format: v => v.toLocaleString() },
              ]}
            />
          </div>

          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Percentage collected</h3>
            <DayChart
              dates={dates}
              marks={marks}
              yMax={100}
              yFormat={v => `${Math.round(v)}%`}
              series={[
                { label: 'Of the year’s fees', color: '#2563eb', values: days.map(d => d.pctCollected), format: v => `${v}%` },
                { label: 'Of what was due by that day', color: '#16a34a', values: days.map(d => d.pctOfDue), format: v => `${v}%` },
              ]}
            />
          </div>

          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Money collected each day</h3>
            <DayChart
              dates={dates}
              bars
              yFormat={v => (v >= 1e6 ? `${(v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(Math.round(v)))}
              series={[{ label: 'Payments dated that day', color: '#0d9488', values: days.map(d => d.collectedThatDay), format: v => fcfa(v) }]}
            />
          </div>

          <div className="bg-white rounded-lg shadow p-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">By class on {longDate(last.date)}</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Class</th>
                    <th className="px-3 py-2 text-right">Students</th>
                    <th className="px-3 py-2 text-right">Not fully paid</th>
                    <th className="px-3 py-2 text-right">Behind</th>
                    <th className="px-3 py-2 text-left">Collected</th>
                    <th className="px-3 py-2 text-right">Still to collect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {stats.byClass.map(c => (
                    <tr key={c.className} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-gray-900">{c.className}</td>
                      <td className="px-3 py-2 text-right">{c.students}</td>
                      <td className="px-3 py-2 text-right text-red-700">{c.notFullyPaid}</td>
                      <td className="px-3 py-2 text-right text-amber-700">{c.behind || ''}</td>
                      <td className="px-3 py-2 min-w-[160px]">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded bg-gray-100">
                            <div className="h-2 rounded bg-blue-600" style={{ width: `${Math.min(100, c.pctCollected ?? 0)}%` }} />
                          </div>
                          <span className="w-12 text-right text-xs text-gray-700">{c.pctCollected == null ? '—' : `${c.pctCollected}%`}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">{fcfa(c.outstanding)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-gray-500">
            Each day is rebuilt from the dates on the payment receipts: what a student had paid by a day is what they have paid now,
            minus the payments dated after it. Students count from their enrolment date; withdrawn students are left out.
            “Not fully paid” is the Fee Defaulters list’s rule. “Behind” counts students who owed part of what was due by that day:
            registration from enrolment, then each installment from its due date (fee deadlines in Academic Years).
          </p>
        </>
      )}
    </div>
  );
}
