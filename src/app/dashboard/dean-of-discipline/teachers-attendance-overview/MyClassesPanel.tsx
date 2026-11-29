'use client';

// "My classes" tab of the Teachers Attendance Overview: a dean picks a period of today and
// sees, for each class assigned to them, the teacher who should be teaching it then; they
// mark each one present / late / absent ("All present" ticks every row at once) and save.
// Same records as the timetable and the Teacher Attendance page; today only, until 7 PM.

import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useLanguage } from '@/components/context/LanguageContext';
import { sortSubClassesByLevel } from '@/lib/classOrdering';
import {
  type OverviewPeriod,
  type TeacherAttendanceStatus,
  type TeacherWeekOverview,
  saveTeacherAttendanceDay,
} from '@/lib/teacherAttendanceApi';

const STATUSES: { value: TeacherAttendanceStatus; label: string; on: string; off: string }[] = [
  { value: 'PRESENT', label: 'Present', on: 'bg-green-600 text-white', off: 'bg-green-50 text-green-700 hover:bg-green-100' },
  { value: 'LATE', label: 'Late', on: 'bg-yellow-500 text-white', off: 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100' },
  { value: 'ABSENT', label: 'Absent', on: 'bg-red-600 text-white', off: 'bg-red-50 text-red-700 hover:bg-red-100' },
];

const minutes = (hhmm?: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const hm = (t?: string) => (t || '').slice(0, 5);

interface Row {
  slotId: number;
  className: string;
  time: string;
  teacher: string;
  subject: string;
  recorded: TeacherAttendanceStatus | null;
}

export default function MyClassesPanel({
  data,
  readOnlyReason,
  onSaved,
  onGoToday,
}: {
  data: TeacherWeekOverview;
  /** Why marking is not possible now (e.g. after 7 PM), or null. */
  readOnlyReason: string | null;
  onSaved: () => void;
  /** The loaded week does not contain today: go back to it. */
  onGoToday: () => void;
}) {
  const { t } = useLanguage();
  const today = data.today;
  const todayDay = data.days.find(d => d.date === today)?.dayOfWeek ?? null;
  const mine = useMemo(() => new Set(data.mySubClassIds), [data.mySubClassIds]);

  const blocks = useMemo(
    () =>
      sortSubClassesByLevel(
        data.subclasses.filter(b => mine.has(b.subClass.id)).map(b => ({ ...b.subClass, block: b }))
      ).map(x => x.block),
    [data.subclasses, mine]
  );

  // Today's teaching periods of my classes, grouped by position (P1, P2...). Two bell
  // schedules can give one position different times; the label shows them all.
  const periodOptions = useMemo(() => {
    const bySeq = new Map<number, { seq: number; name: string; times: Set<string>; periods: OverviewPeriod[] }>();
    for (const b of blocks) {
      for (const p of b.periods) {
        if (p.dayOfWeek !== todayDay) continue;
        if ((p.type ?? (p.isBreak ? 'BREAK' : 'TEACHING')) !== 'TEACHING') continue;
        const o = bySeq.get(p.sequence) ?? { seq: p.sequence, name: p.name, times: new Set<string>(), periods: [] };
        o.times.add(`${hm(p.startTime)}–${hm(p.endTime)}`);
        o.periods.push(p);
        bySeq.set(p.sequence, o);
      }
    }
    return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  }, [blocks, todayDay]);

  // Default: the period happening now, else the next one, else the first.
  const [seq, setSeq] = useState<number | null>(null);
  useEffect(() => {
    if (seq !== null || periodOptions.length === 0) return;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const happening = periodOptions.find(o => o.periods.some(p => (minutes(p.startTime) ?? 1e9) <= nowMin && nowMin < (minutes(p.endTime) ?? -1)));
    const next = periodOptions.find(o => o.periods.some(p => (minutes(p.startTime) ?? -1) > nowMin));
    setSeq((happening ?? next ?? periodOptions[0]).seq);
  }, [periodOptions, seq]);

  const attendance = useMemo(() => {
    const m = new Map<number, TeacherAttendanceStatus>();
    for (const a of data.attendance) if (a.date === today) m.set(a.teacherPeriodId, a.status);
    return m;
  }, [data.attendance, today]);

  const rows = useMemo<Row[]>(() => {
    if (seq === null) return [];
    const out: Row[] = [];
    for (const b of blocks) {
      const p = b.periods.find(x => x.dayOfWeek === todayDay && x.sequence === seq);
      if (!p) continue;
      for (const s of b.slots) {
        if (s.periodId !== p.id || !s.teacherId) continue;
        out.push({
          slotId: s.id,
          className: b.subClass.name,
          time: `${hm(p.startTime)}–${hm(p.endTime)}`,
          teacher: s.teacherName || '—',
          subject: s.subjectName || '',
          recorded: attendance.get(s.id) ?? null,
        });
      }
    }
    return out;
  }, [blocks, seq, todayDay, attendance]);

  const [choice, setChoice] = useState<Map<number, TeacherAttendanceStatus>>(new Map());
  const [allPresent, setAllPresent] = useState(false);
  const [saving, setSaving] = useState(false);
  // A new period (or fresh data after saving) starts from what is recorded.
  useEffect(() => { setChoice(new Map()); setAllPresent(false); }, [seq, data]);

  const statusOf = (r: Row) => choice.get(r.slotId) ?? r.recorded;
  const changed = rows.filter(r => choice.has(r.slotId) && choice.get(r.slotId) !== r.recorded);
  const locked = !!readOnlyReason;

  const pick = (r: Row, s: TeacherAttendanceStatus) => {
    setChoice(prev => new Map(prev).set(r.slotId, s));
    if (s !== 'PRESENT') setAllPresent(false);
  };
  const toggleAll = (on: boolean) => {
    setAllPresent(on);
    setChoice(on ? new Map(rows.map(r => [r.slotId, 'PRESENT' as TeacherAttendanceStatus])) : new Map());
  };

  const save = async () => {
    if (!changed.length) { toast(t('No changes to save')); return; }
    setSaving(true);
    try {
      await saveTeacherAttendanceDay({
        date: today,
        academicYearId: data.academicYearId,
        entries: changed.map(r => ({ teacherPeriodId: r.slotId, status: choice.get(r.slotId)! })),
      });
      toast.success(`${changed.length} ${changed.length === 1 ? t('teacher saved') : t('teachers saved')}`);
      onSaved();
    } catch (e: any) {
      toast.error(e?.message || t('Failed to save teacher attendance.'));
    } finally {
      setSaving(false);
    }
  };

  if (!todayDay) {
    return (
      <div className="rounded-lg bg-white p-6 text-center text-sm text-gray-600 shadow">
        {t('This tab works on today.')}{' '}
        <button onClick={onGoToday} className="font-medium text-blue-700 hover:underline">{t('Go to today')}</button>
      </div>
    );
  }
  if (blocks.length === 0) {
    return <div className="rounded-lg bg-white p-6 text-center text-sm text-gray-500 shadow">{t('No classes have been assigned to you yet. A Manager or Super Manager can assign them.')}</div>;
  }

  const option = periodOptions.find(o => o.seq === seq);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-lg bg-white p-3 shadow">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-gray-600">{t('Period')} · {t('today')}</span>
          <select
            value={seq ?? ''}
            onChange={e => setSeq(Number(e.target.value))}
            className="rounded-md border border-gray-300 bg-white px-3 py-2"
          >
            {periodOptions.map(o => (
              <option key={o.seq} value={o.seq}>{o.name} · {[...o.times].join(' / ')}</option>
            ))}
          </select>
        </label>
        <label className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${allPresent ? 'border-green-600 bg-green-50 text-green-800' : 'border-gray-300 text-gray-700'} ${locked || rows.length === 0 ? 'opacity-50' : ''}`}>
          <input type="checkbox" checked={allPresent} disabled={locked || rows.length === 0} onChange={e => toggleAll(e.target.checked)} className="h-4 w-4" />
          {t('All present')}
        </label>
        <button
          onClick={save}
          disabled={locked || saving || changed.length === 0}
          className="ml-auto rounded-md bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? t('Saving…') : `${t('Save')}${changed.length ? ` (${changed.length})` : ''}`}
        </button>
      </div>

      {readOnlyReason && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">{readOnlyReason}</div>
      )}

      <div className="overflow-hidden rounded-lg bg-white shadow">
        <div className="border-b px-3 py-2 text-sm text-gray-600">
          {option ? <><strong className="text-gray-900">{option.name}</strong> · </> : null}
          {rows.length} {rows.length === 1 ? t('teacher due in your classes') : t('teachers due in your classes')}
        </div>
        {rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">{t('No teacher is due in your classes at this period.')}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {rows.map(r => {
              const current = statusOf(r);
              return (
                <li key={r.slotId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <div className="min-w-[9rem]">
                    <div className="text-sm font-semibold text-gray-900">{r.className}</div>
                    <div className="text-xs text-gray-500">{r.time}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-gray-900">{r.teacher}</div>
                    <div className="text-xs text-gray-500">{r.subject}{r.recorded ? ` · ${t('recorded')}: ${t(r.recorded === 'PRESENT' ? 'Present' : r.recorded === 'LATE' ? 'Late' : 'Absent')}` : ` · ${t('not recorded yet')}`}</div>
                  </div>
                  <div className="flex gap-1">
                    {STATUSES.map(s => (
                      <button
                        key={s.value}
                        type="button"
                        disabled={locked}
                        onClick={() => pick(r, s.value)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${current === s.value ? s.on : s.off}`}
                      >
                        {t(s.label)}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
