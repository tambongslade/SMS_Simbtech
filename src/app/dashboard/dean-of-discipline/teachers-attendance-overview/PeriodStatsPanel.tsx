'use client';

// Teacher hours under the Teachers Attendance Overview. Every period a dean marks
// Present / Late / Absent on the teacher roll call counts as one hour here. For the
// day, the week, the month around the date being viewed, or a custom range: the hours
// each teacher was expected to teach, and how many were present / late / absent / not
// recorded, with totals and the attendance percentage. A dean only sees their sector
// (the server cuts the numbers down); the all-sector accounts see the whole school.

import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/components/context/LanguageContext';
import { sortSubClassesByLevel } from '@/lib/classOrdering';
import { type PeriodCounts, type PeriodStats, getTeacherAttendanceStats } from '@/lib/teacherAttendanceApi';

type Range = 'day' | 'week' | 'month' | 'custom';
type By = 'class' | 'teacher';
type SortKey = 'label' | 'scheduled' | 'present' | 'late' | 'absent' | 'notRecorded' | 'pct';

interface Row extends PeriodCounts {
  key: string;
  label: string;
}

// Share of the hours recorded so far that were actually taught (present or late).
const attendedPct = (c: PeriodCounts) => {
  const recorded = c.present + c.late + c.absent;
  return recorded ? Math.round(((c.present + c.late) / recorded) * 100) : null;
};

const pctClass = (pct: number) => (pct >= 90 ? 'text-green-700' : pct >= 75 ? 'text-yellow-700' : 'text-red-700');
const firstOfMonth = (iso: string) => `${iso.slice(0, 8)}01`;

export default function PeriodStatsPanel({
  date,
  academicYearId,
  refreshKey,
  focusSubClassId,
}: {
  date: string;
  academicYearId?: number;
  /** Changes whenever the overview reloads, so the numbers follow new records. */
  refreshKey?: number;
  /** When set (class view), that class is highlighted and listed first. */
  focusSubClassId?: number | null;
}) {
  const { t } = useLanguage();
  const [range, setRange] = useState<Range>('week');
  const [by, setBy] = useState<By>('teacher');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'label', desc: false });
  const [customFrom, setCustomFrom] = useState(() => firstOfMonth(date));
  const [customTo, setCustomTo] = useState(date);
  const [stats, setStats] = useState<PeriodStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const customFromQ = range === 'custom' && customFrom && customTo ? customFrom : '';
  const customToQ = range === 'custom' && customFrom && customTo ? customTo : '';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getTeacherAttendanceStats(date, academicYearId, customFromQ ? { from: customFromQ, to: customToQ } : null)
      .then(s => {
        if (!cancelled) {
          setStats(s);
          setError(null);
        }
      })
      .catch(e => {
        if (!cancelled) setError(e instanceof Error && e.message ? e.message : t('Failed to load statistics.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, academicYearId, refreshKey, t, customFromQ, customToQ]);

  const current = stats ? (range === 'custom' ? stats.custom ?? null : stats[range]) : null;

  const rows = useMemo<Row[]>(() => {
    if (!current) return [];
    let list: Row[];
    if (by === 'class') {
      list = sortSubClassesByLevel(current.bySubClass.map(s => ({ ...s }))).map(s => ({
        ...s,
        key: `c${s.id}`,
        label: s.className && !s.name.toUpperCase().startsWith(s.className.toUpperCase()) ? `${s.className} ${s.name}` : s.name,
      }));
    } else {
      list = current.byTeacher.map(s => ({ ...s, key: `t${s.id}`, label: s.name }));
    }
    const q = search.trim().toLowerCase();
    if (q) list = list.filter(r => r.label.toLowerCase().includes(q));

    // Classes keep the school order until a column is chosen; teachers sort by name.
    if (!(by === 'class' && sort.key === 'label')) {
      const value = (r: Row): number | string =>
        sort.key === 'label' ? r.label : sort.key === 'pct' ? attendedPct(r) ?? -1 : r[sort.key];
      list = [...list].sort((a, b) => {
        const va = value(a);
        const vb = value(b);
        const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number);
        return sort.desc ? -cmp : cmp;
      });
    }
    if (by === 'class' && focusSubClassId) {
      const i = list.findIndex(r => r.key === `c${focusSubClassId}`);
      if (i > 0) list = [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
    }
    return list;
  }, [current, by, search, sort, focusSubClassId]);

  const rangeLabel = current ? (current.from === current.to ? current.from : `${current.from} → ${current.to}`) : '';
  // Teacher hours count combined classes once; the per-class view counts each class's period,
  // so its Total row adds up the classes instead.
  const totals = current?.totals;
  const totalPct = totals ? attendedPct(totals) : null;
  const footer = useMemo<PeriodCounts | null>(() => {
    if (!current) return null;
    if (by === 'teacher') return current.totals;
    const sum: PeriodCounts = { scheduled: 0, present: 0, late: 0, absent: 0, notRecorded: 0, upcoming: 0 };
    for (const s of current.bySubClass) for (const k of Object.keys(sum) as (keyof PeriodCounts)[]) sum[k] += s[k];
    return sum;
  }, [current, by]);
  const footerPct = footer ? attendedPct(footer) : null;

  const tile = (label: string, value: number | string, cls: string) => (
    <div className={`rounded-lg px-3 py-2 ${cls}`}>
      <div className="text-[11px] uppercase tracking-wide opacity-80">{label}</div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  );

  const header = (key: SortKey, label: string, cls = 'text-right') => (
    <th className={`px-3 py-2 ${cls}`}>
      <button
        type="button"
        onClick={() => setSort(s => ({ key, desc: s.key === key ? !s.desc : key !== 'label' }))}
        className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-gray-800"
      >
        {label}
        {sort.key === key && <span aria-hidden>{sort.desc ? '▼' : '▲'}</span>}
      </button>
    </th>
  );

  return (
    <div className="bg-white rounded-lg shadow p-4 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-base font-semibold text-gray-900 mr-auto">
          {t('Teacher hours')}
          {rangeLabel && <span className="ml-2 text-xs font-normal text-gray-500">{rangeLabel}</span>}
        </h3>
        <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-sm" role="group" aria-label={t('Period')}>
          {([
            { key: 'day', label: t('Day') },
            { key: 'week', label: t('Week') },
            { key: 'month', label: t('Month') },
            { key: 'custom', label: t('Custom range') },
          ] as { key: Range; label: string }[]).map(o => (
            <button
              key={o.key}
              onClick={() => setRange(o.key)}
              className={`px-3 py-1.5 ${range === o.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-sm" role="group" aria-label={t('Group by')}>
          {([
            { key: 'teacher', label: t('Per teacher') },
            { key: 'class', label: t('Per class') },
          ] as { key: By; label: string }[]).map(o => (
            <button
              key={o.key}
              onClick={() => {
                setBy(o.key);
                setSearch('');
                setSort({ key: 'label', desc: false });
              }}
              className={`px-3 py-1.5 ${by === o.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {range === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-600">{t('From')}</span>
            <input
              type="date"
              value={customFrom}
              max={customTo || undefined}
              onChange={e => setCustomFrom(e.target.value)}
              className="rounded-md border border-gray-300 px-2 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-600">{t('To')}</span>
            <input
              type="date"
              value={customTo}
              min={customFrom || undefined}
              onChange={e => setCustomTo(e.target.value)}
              className="rounded-md border border-gray-300 px-2 py-1.5"
            />
          </label>
        </div>
      )}

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-md p-3 text-sm">{error}</div>}

      {totals && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {tile(t('Expected hours'), totals.scheduled.toLocaleString(), 'bg-blue-50 text-blue-900')}
            {tile(t('Hours present'), totals.present.toLocaleString(), 'bg-green-400 text-green-950')}
            {tile(t('Hours late'), totals.late.toLocaleString(), 'bg-yellow-300 text-yellow-950')}
            {tile(t('Hours absent'), totals.absent.toLocaleString(), 'bg-red-400 text-red-950')}
            {tile(t('Hours not recorded'), totals.notRecorded.toLocaleString(), 'bg-gray-200 text-gray-700')}
            {tile(t('Attendance'), totalPct == null ? '—' : `${totalPct}%`, 'bg-white text-gray-900 border border-gray-200')}
          </div>
          {totals.notRecorded > 0 && (
            <div className="rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700">
              <strong>{totals.notRecorded.toLocaleString()}</strong>{' '}
              {t('hours in this range have not been recorded yet (grey on the timetable).')}
              {totals.upcoming > 0 && (
                <span className="text-gray-500">
                  {' '}
                  {totals.upcoming.toLocaleString()} {t('more are still to come.')}
                </span>
              )}
            </div>
          )}
        </>
      )}

      <input
        type="text"
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder={by === 'class' ? t('Search class') : t('Search teacher')}
        className="w-full sm:w-72 rounded-md border border-gray-300 px-3 py-2 text-sm"
      />

      <div className="overflow-auto max-h-[60vh] border rounded-lg">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 sticky top-0">
            <tr className="text-xs text-gray-500">
              {header('label', by === 'class' ? t('Class') : t('Teacher'), 'text-left')}
              {header('scheduled', t('Expected hours'))}
              {header('present', t('Present'), 'text-right text-green-700')}
              {header('late', t('Late'), 'text-right text-yellow-700')}
              {header('absent', t('Absent'), 'text-right text-red-700')}
              {header('notRecorded', t('Not recorded'))}
              {header('pct', t('Attendance'))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && !current ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-400">{t('Loading...')}</td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-400">{t('No hours to teach in this period.')}</td>
              </tr>
            ) : (
              rows.map(r => {
                const pct = attendedPct(r);
                const focused = by === 'class' && focusSubClassId != null && r.key === `c${focusSubClassId}`;
                return (
                  <tr key={r.key} className={focused ? 'bg-blue-50' : 'hover:bg-gray-50'}>
                    <td className="px-3 py-2 font-medium text-gray-900">{r.label}</td>
                    <td className="px-3 py-2 text-right font-semibold">{r.scheduled}</td>
                    <td className="px-3 py-2 text-right text-green-700">{r.present}</td>
                    <td className="px-3 py-2 text-right text-yellow-700">{r.late}</td>
                    <td className="px-3 py-2 text-right text-red-700 font-semibold">{r.absent || ''}</td>
                    <td className="px-3 py-2 text-right text-gray-500">{r.notRecorded || ''}</td>
                    <td className="px-3 py-2 text-right">
                      {pct == null ? <span className="text-gray-300">—</span> : <span className={pctClass(pct)}>{pct}%</span>}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {footer && rows.length > 0 && (
            <tfoot className="bg-gray-100 sticky bottom-0 font-semibold">
              <tr>
                <td className="px-3 py-2 text-gray-900">{t('Total')}</td>
                <td className="px-3 py-2 text-right">{footer.scheduled}</td>
                <td className="px-3 py-2 text-right text-green-700">{footer.present}</td>
                <td className="px-3 py-2 text-right text-yellow-700">{footer.late}</td>
                <td className="px-3 py-2 text-right text-red-700">{footer.absent}</td>
                <td className="px-3 py-2 text-right text-gray-600">{footer.notRecorded}</td>
                <td className="px-3 py-2 text-right">
                  {footerPct == null ? '—' : <span className={pctClass(footerPct)}>{footerPct}%</span>}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="text-xs text-gray-500">
        {t(
          'One period = one hour. Expected hours = timetabled teaching periods with a teacher on school days (holidays excluded). Attendance = hours present or late, out of the hours recorded.'
        )}{' '}
        {t('Combined classes (one teacher, several classes at once) count as one hour.')}
      </p>
    </div>
  );
}
