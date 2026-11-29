'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { ArrowPathIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { useAuth } from '@/components/context/AuthContext';
import { useLanguage } from '@/components/context/LanguageContext';
import { Modal } from '@/components/ui';
import { sortSubClassesByLevel } from '@/lib/classOrdering';
import {
  type OverviewPeriod,
  type OverviewSlot,
  type TeacherAttendanceStatus,
  type TeacherWeekOverview,
  getTeacherAttendanceWeekOverview,
  markAllTeachersPresent,
} from '@/lib/teacherAttendanceApi';
// The very same helpers the school-wide timetable view builds its tables with,
// so these tables have the same rows (bell-schedule groups, day headers, periods)
// and the same columns (sub-classes in academic order).
import {
  DAYS_ORDER,
  buildPeriodRows,
  formatTimeRange,
  isAssignablePeriod,
  type PeriodDefinition,
  type PeriodRow,
  type PeriodType,
} from '@/app/dashboard/super-manager/timetable/components/TimetableContext';
import DeanAssignmentsModal from './DeanAssignmentsModal';
import EditAttendanceModal, { type EditTarget } from './EditAttendanceModal';
import PeriodStatsPanel from './PeriodStatsPanel';
import MyClassesPanel from './MyClassesPanel';

// The tables refresh themselves so a period the discipline masters just saved
// shows up without anyone reloading the page.
const AUTO_REFRESH_MS = 30_000;

// Roles allowed to choose which classes each Dean of Discipline is responsible for.
const ASSIGNER_ROLES = ['SUPER_MANAGER', 'MANAGER', 'PRINCIPAL', 'VICE_PRINCIPAL', 'DISCIPLINE_COORDINATOR'];

const toIso = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const mondayOf = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toIso(d);
};
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return toIso(d);
};

// The stored period-set name says "F1–F4", but Form 5 follows the first-cycle schedule too.
const cycleName = (ps: { code: string; name: string }) => (ps.code === 'FIRST_CYCLE' ? 'First Cycle (F1–F5)' : ps.name);

// School days are Monday-Friday: a weekend date snaps back to the previous Friday.
const toWeekday = (iso: string) => {
  const dow = new Date(`${iso}T00:00:00`).getDay(); // 0 = Sunday
  return dow === 0 ? addDays(iso, -2) : dow === 6 ? addDays(iso, -1) : iso;
};
// The next (dir = 1) or previous (dir = -1) school day.
const stepWeekday = (iso: string, dir: 1 | -1): string => {
  let d = addDays(iso, dir);
  while ([0, 6].includes(new Date(`${d}T00:00:00`).getDay())) d = addDays(d, dir);
  return d;
};

const normalizePeriod = (p: OverviewPeriod): PeriodDefinition => {
  const type: PeriodType =
    p.type === 'BREAK' || p.type === 'PREP' || p.type === 'TEACHING' ? p.type : p.isBreak ? 'BREAK' : 'TEACHING';
  return {
    id: String(p.id),
    name: p.name ?? '',
    dayOfWeek: p.dayOfWeek ?? '',
    startTime: p.startTime ?? '',
    endTime: p.endTime ?? '',
    sequence: Number(p.sequence ?? 0),
    type,
    isBreak: p.isBreak ?? type === 'BREAK',
    periodSetId: p.periodSetId != null ? String(p.periodSetId) : null,
  };
};

type CellState = TeacherAttendanceStatus | 'PENDING' | 'UPCOMING';
type ViewMode = 'mine' | 'school' | 'class';

interface Group {
  key: string;
  name: string;
  rows: PeriodRow[];
  columns: { id: number; name: string; className: string }[];
}

export default function TeachersAttendanceOverviewPage() {
  const { selectedAcademicYear, selectedRole } = useAuth();
  const { t } = useLanguage();

  const isDean = selectedRole === 'DEAN_OF_DISCIPLINE';
  const canAssign = !!selectedRole && ASSIGNER_ROLES.includes(selectedRole);

  const [anchor, setAnchor] = useState(() => toWeekday(toIso(new Date()))); // the day being viewed (or any day of the viewed week)
  const [span, setSpan] = useState<'day' | 'week'>('day'); // school view: daily (default) or weekly
  const weekStart = mondayOf(anchor);
  const dayName = DAYS_ORDER[(new Date(`${anchor}T00:00:00`).getDay() + 6) % 7] ?? '';
  const [data, setData] = useState<TeacherWeekOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [search, setSearch] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [mode, setMode] = useState<ViewMode | null>(null); // null until the role is known
  // Page tab: the attendance timetable or the teacher hours (kept in the address as #hours).
  const [section, setSection] = useState<'timetable' | 'mine' | 'hours'>('timetable');
  useEffect(() => {
    if (window.location.hash === '#hours') setSection('hours');
    if (window.location.hash === '#my-classes') setSection('mine');
  }, []);
  const chooseSection = (s: 'timetable' | 'mine' | 'hours') => {
    setSection(s);
    try {
      window.history.replaceState(null, '', s === 'hours' ? '#hours' : s === 'mine' ? '#my-classes' : window.location.pathname);
    } catch {
      /* not important */
    }
  };
  const [cycle, setCycle] = useState<string>('all'); // school view: 'all' or a period-set id
  const [classId, setClassId] = useState<number | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [markConfirmOpen, setMarkConfirmOpen] = useState(false);
  const [isMarking, setIsMarking] = useState(false);

  // A dean lands on their own classes; everyone else on the whole school.
  useEffect(() => {
    if (mode === null && selectedRole) setMode('school');
  }, [mode, selectedRole]);
  const activeMode: ViewMode = mode ?? 'school';

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoading(true);
      try {
        const res = await getTeacherAttendanceWeekOverview(weekStart, selectedAcademicYear?.id);
        setData(res);
        setLastUpdated(new Date());
      } catch (error) {
        if (!silent) {
          toast.error(
            error instanceof Error && error.message ? error.message : t('Failed to load teachers attendance overview.')
          );
        }
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [weekStart, selectedAcademicYear?.id, t]
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const dateByDay = useMemo(() => {
    const m: Record<string, string> = {};
    (data?.days ?? []).forEach(d => {
      m[d.dayOfWeek] = d.date;
    });
    return m;
  }, [data]);

  // slots of one sub-class + period (several teachers can share a slot)
  const slotsByCell = useMemo(() => {
    const m = new Map<string, OverviewSlot[]>();
    (data?.subclasses ?? []).forEach(block => {
      block.slots.forEach(slot => {
        const key = `${block.subClass.id}|${slot.periodId}`;
        const arr = m.get(key) ?? [];
        arr.push(slot);
        m.set(key, arr);
      });
    });
    return m;
  }, [data]);

  const attendanceByKey = useMemo(() => {
    const m = new Map<string, { id: number; status: TeacherAttendanceStatus; reason?: string | null; recordedBy?: { name: string } | null }>();
    (data?.attendance ?? []).forEach(a => m.set(`${a.teacherPeriodId}|${a.date}`, a));
    return m;
  }, [data]);

  // Every sub-class in academic order, for the class picker and the assignment screen.
  const allSubClasses = useMemo(
    () =>
      sortSubClassesByLevel((data?.subclasses ?? []).map(b => ({ ...b.subClass }))).map(sc => ({
        id: sc.id,
        name: sc.name,
        className: sc.className,
      })),
    [data]
  );

  // Default the class picker to the first class (or the dean's first) once data is in.
  useEffect(() => {
    if (classId != null || allSubClasses.length === 0) return;
    const mineFirst = allSubClasses.find(sc => data?.mySubClassIds.includes(sc.id));
    setClassId((mineFirst ?? allSubClasses[0]).id);
  }, [classId, allSubClasses, data]);

  // The bell-schedule cycles present in the data (first / second cycle).
  const cycles = useMemo(() => {
    const seen = new Map<string, { key: string; code: string; label: string }>();
    (data?.subclasses ?? []).forEach(b => {
      if (!b.periodSet) return;
      const key = String(b.periodSet.id);
      if (seen.has(key)) return;
      const label =
        b.periodSet.code === 'FIRST_CYCLE' ? t('First cycle') : b.periodSet.code === 'SECOND_CYCLE' ? t('Second cycle') : cycleName(b.periodSet);
      seen.set(key, { key, code: b.periodSet.code, label });
    });
    return Array.from(seen.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [data, t]);

  // Which sub-classes the current tab shows.
  const scopeIds = useMemo<Set<number> | null>(() => {
    if (activeMode === 'mine') return new Set(data?.mySubClassIds ?? []);
    if (activeMode === 'class') return classId != null ? new Set([classId]) : new Set();
    if (cycle !== 'all') {
      return new Set((data?.subclasses ?? []).filter(b => b.periodSet && String(b.periodSet.id) === cycle).map(b => b.subClass.id));
    }
    return null; // whole school
  }, [activeMode, data, classId, cycle]);
  const inScope = useCallback((id: number) => scopeIds === null || scopeIds.has(id), [scopeIds]);

  // One matrix per bell schedule, exactly like the school-wide timetable view.
  const groups = useMemo<Group[]>(() => {
    const bySet = new Map<string, Group>();
    sortSubClassesByLevel((data?.subclasses ?? []).map(b => ({ ...b.subClass, block: b }))).forEach(({ block }) => {
      if (!inScope(block.subClass.id)) return;
      if (!block.periodSet || block.periods.length === 0) return;
      const key = String(block.periodSet.id);
      let group = bySet.get(key);
      if (!group) {
        group = { key, name: cycleName(block.periodSet), rows: buildPeriodRows(block.periods.map(normalizePeriod)), columns: [] };
        bySet.set(key, group);
      }
      group.columns.push({ id: block.subClass.id, name: block.subClass.name, className: block.subClass.className });
    });
    return Array.from(bySet.values());
  }, [data, inScope]);

  // The single class shown by the class view: its own bell schedule as rows.
  const classBlock = useMemo(
    () => (data?.subclasses ?? []).find(b => b.subClass.id === classId) ?? null,
    [data, classId]
  );
  const classRows = useMemo(
    () => (classBlock && classBlock.periods.length > 0 ? buildPeriodRows(classBlock.periods.map(normalizePeriod)) : []),
    [classBlock]
  );

  const statusOf = (slot: OverviewSlot, date: string | undefined): CellState => {
    const rec = date ? attendanceByKey.get(`${slot.id}|${date}`) : undefined;
    if (rec) return rec.status;
    return date && data && date > data.today ? 'UPCOMING' : 'PENDING';
  };

  // Present / late / absent are coloured; anything not recorded (yet) stays grey.
  const STATUS_TEXT: Record<CellState, { label: string; text: string; bg: string }> = {
    PRESENT: { label: t('Present'), text: 'text-green-950', bg: 'bg-green-400' },
    LATE: { label: t('Late'), text: 'text-yellow-950', bg: 'bg-yellow-300' },
    ABSENT: { label: t('Absent'), text: 'text-red-950', bg: 'bg-red-400' },
    PENDING: { label: t('Not recorded yet'), text: 'text-gray-500', bg: 'bg-gray-200' },
    UPCOMING: { label: '', text: 'text-gray-400', bg: 'bg-gray-200' },
  };

  const term = search.trim().toLowerCase();
  const matchesFilters = (slot: OverviewSlot, state: CellState) => {
    if (term && !(slot.teacherName ?? '').toLowerCase().includes(term)) return false;
    if (onlyIssues && state !== 'LATE' && state !== 'ABSENT') return false;
    return true;
  };
  const filtering = term !== '' || onlyIssues;

  const summary = useMemo(() => {
    const acc = { present: 0, late: 0, absent: 0, pending: 0 };
    (data?.subclasses ?? []).forEach(block => {
      if (!inScope(block.subClass.id)) return;
      block.slots.forEach(slot => {
        if (slot.periodType && !isAssignablePeriod(slot.periodType)) return;
        if (span === 'day' && slot.day !== dayName) return; // daily view: just that day
        const date = dateByDay[slot.day];
        if (!date || !data) return;
        const rec = attendanceByKey.get(`${slot.id}|${date}`);
        if (rec) acc[rec.status.toLowerCase() as 'present' | 'late' | 'absent'] += 1;
        else if (date <= data.today) acc.pending += 1; // due, but not recorded yet
      });
    });
    return acc;
  }, [data, dateByDay, attendanceByKey, inScope, span, dayName]);

  // ---- Mark all present (one day at a time) ----------------------------------
  // Scope follows the tab: whole school, the dean's own classes, or the chosen class.
  const markScopeSubClassIds = useMemo<number[] | undefined>(() => {
    if (activeMode === 'mine') return data?.mySubClassIds ?? [];
    if (activeMode === 'class') return classId != null ? [classId] : [];
    return undefined;
  }, [activeMode, data, classId]);

  const isFutureDay = useCallback(
    (day: string) => !!data && !!dateByDay[day] && dateByDay[day] > data.today,
    [data, dateByDay]
  );

  // Which days can be edited: never a future day; and a Dean of Discipline only today, until
  // 7 PM (Manager / Super Manager can also correct past days). The server enforces the same rule
  // and says whether today is still open (deanEditOpen, refreshed with the tables).
  const canEditDay = useCallback(
    (day: string) => {
      const date = dateByDay[day];
      if (!data || !date || isFutureDay(day)) return false;
      return isDean ? date === data.today && data.deanEditOpen !== false : true;
    },
    [data, dateByDay, isFutureDay, isDean]
  );

  // A Dean of Discipline fills their own sector only (an all-sector dean can look at every
  // sector but still fills only theirs). The server enforces the same rule.
  const mySet = useMemo(() => new Set(data?.mySubClassIds ?? []), [data]);
  const canEditClass = useCallback((subClassId: number) => !isDean || mySet.has(subClassId), [isDean, mySet]);
  const sectorOnly = data?.scope === 'sector';

  // "Mark all present" always acts on today (one day only). Empty when today is not a
  // school day inside the week being shown.
  const markDay = useMemo(
    () => (data ? DAYS_ORDER.find(d => dateByDay[d] === data.today) ?? '' : ''),
    [data, dateByDay]
  );

  // Periods on the chosen day, inside the current scope, with nothing recorded yet.
  const unrecordedForMarkDay = useMemo(() => {
    const date = dateByDay[markDay];
    if (!data || !date) return 0;
    let n = 0;
    data.subclasses.forEach(block => {
      if (!inScope(block.subClass.id)) return;
      block.slots.forEach(slot => {
        if (slot.day !== markDay || !slot.teacherId) return;
        if (slot.periodType && !isAssignablePeriod(slot.periodType)) return;
        if (!attendanceByKey.has(`${slot.id}|${date}`)) n += 1;
      });
    });
    return n;
  }, [data, dateByDay, markDay, inScope, attendanceByKey]);

  const scopeLabel =
    activeMode === 'mine' ? t('your classes') : activeMode === 'class'
      ? allSubClasses.find(sc => sc.id === classId)?.name ?? ''
      : t('the whole school');

  const canMarkAll =
    !!markDay &&
    !(markScopeSubClassIds && markScopeSubClassIds.length === 0) &&
    !(isDean && activeMode === 'class' && classId != null && !mySet.has(classId));

  const confirmMarkAll = async () => {
    const date = dateByDay[markDay];
    if (!date) return;
    setIsMarking(true);
    try {
      const res = await markAllTeachersPresent(date, markScopeSubClassIds, selectedAcademicYear?.id);
      toast.success(
        `${res.created} ${t('periods marked present')}${res.alreadyRecorded ? ` (${res.alreadyRecorded} ${t('already recorded, left unchanged')})` : ''}`
      );
      setMarkConfirmOpen(false);
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t('Failed to mark teachers present.'));
    } finally {
      setIsMarking(false);
    }
  };

  // Open the edit dialog for one slot on one day. Upcoming days can't be edited yet.
  const openEdit = (slot: OverviewSlot, day: string, period: PeriodDefinition) => {
    const date = dateByDay[day];
    if (!date || !canEditDay(day) || !canEditClass(slot.subClassId)) return;
    setEditTarget({
      slot,
      date,
      dayLabel: day.charAt(0) + day.slice(1).toLowerCase(),
      periodLabel: `${period.name} · ${formatTimeRange(period.startTime, period.endTime)}`,
      className: (data?.subclasses ?? []).find(b => b.subClass.id === slot.subClassId)?.subClass.name ?? '',
      existing: attendanceByKey.get(`${slot.id}|${date}`),
    });
  };

  // One timetable cell: teacher name + Present / Late / Absent, tinted by status.
  const renderCell = (subClassId: number, period: PeriodDefinition | undefined, day: string) => {
    if (!period) {
      return (
        <td key={`${subClassId}-${day}-none`} className="px-1 py-1 text-center text-[10px] text-gray-300 border-r border-b h-11">
          —
        </td>
      );
    }
    if (!isAssignablePeriod(period.type)) {
      return (
        <td key={`${subClassId}-${day}-${period.id}`} className="px-1 py-1 text-center text-[10px] text-gray-600 border-r border-b bg-gray-100 h-11">
          <div className="truncate">{period.type === 'PREP' ? t('Preps') : t('Break')}</div>
        </td>
      );
    }

    const slots = slotsByCell.get(`${subClassId}|${period.id}`) ?? [];
    if (slots.length === 0) {
      return <td key={`${subClassId}-${day}-${period.id}`} className="px-1 py-1 border-r border-b bg-white h-11" />;
    }

    const date = dateByDay[day];
    const items = slots.map(slot => {
      const state = statusOf(slot, date);
      const rec = date ? attendanceByKey.get(`${slot.id}|${date}`) : undefined;
      return { slot, state, rec, dim: filtering && !matchesFilters(slot, state) };
    });

    const title = items
      .map(({ slot, state, rec }) =>
        [
          `${slot.subjectName ?? '?'} - ${slot.teacherName ?? t('No teacher')}`,
          STATUS_TEXT[state].label,
          rec?.reason ? `${t('Reason')}: ${rec.reason}` : '',
          rec?.recordedBy ? `${t('Recorded by')} ${rec.recordedBy.name}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      )
      .join('\n');

    const single = items.length === 1;
    const clickable = !!date && canEditDay(day) && canEditClass(subClassId);
    const click = clickable ? 'cursor-pointer hover:brightness-95' : '';
    return (
      <td
        key={`${subClassId}-${day}-${period.id}`}
        className={`px-0.5 py-0.5 text-center text-xs border-r border-b h-11 ${single ? STATUS_TEXT[items[0].state].bg : 'bg-white'} ${
          single && items[0].dim ? 'opacity-30' : ''
        } ${single ? click : ''}`}
        title={clickable ? `${title}\n${t('Click to change')}` : title}
        onClick={single && clickable ? () => openEdit(items[0].slot, day, period) : undefined}
      >
        <div className={`h-full flex flex-col justify-center ${single ? 'space-y-0' : 'gap-0.5'}`}>
          {items.map(({ slot, state, dim }, i) => (
            <div
              key={slot.id}
              className={`${!single ? `${STATUS_TEXT[state].bg} rounded px-0.5 py-0.5` : ''} ${!single && dim ? 'opacity-30' : ''} ${
                i > 0 && !single ? 'mt-0.5' : ''
              } ${!single ? click : ''}`}
              onClick={!single && clickable ? () => openEdit(slot, day, period) : undefined}
            >
              <div className={`break-words font-semibold leading-[1.15] px-0.5 ${single ? 'text-[11px]' : 'text-[10px]'}`}>
                {slot.teacherName ?? t('No teacher')}
              </div>
              {STATUS_TEXT[state].label && (
                <div className={`break-words font-semibold leading-[1.15] px-0.5 ${STATUS_TEXT[state].text} ${single ? 'text-[10px]' : 'text-[9px]'}`}>
                  {STATUS_TEXT[state].label}
                </div>
              )}
              <div className={`break-words text-gray-500 leading-[1.15] px-0.5 ${single ? 'text-[10px]' : 'text-[9px]'}`}>
                {slot.subjectName ?? ''}
              </div>
            </div>
          ))}
        </div>
      </td>
    );
  };

  const dayHeader = (day: string) => (
    <>
      {day.charAt(0) + day.slice(1).toLowerCase()}
      {dateByDay[day] && <span className="ml-2 text-xs font-normal text-blue-700">{dateByDay[day]}</span>}
    </>
  );

  // The whole school in ONE table: each bell schedule (cycle) is a block of columns -- its own
  // Period and Time columns, then its classes -- and the next cycle continues to the right in
  // the same scroll area. Rows are lined up by position (1st period, 2nd period...), so the
  // times of two cycles on the same row may differ; each block shows its own times.
  const renderSchoolTables = () => {
    if (groups.length === 0) return null;
    const days = span === 'day' ? DAYS_ORDER.filter(d => d === dayName) : DAYS_ORDER;
    const rowCount = Math.max(...groups.map(g => g.rows.length));
    const totalCols = groups.reduce((n, g) => n + 2 + g.columns.length, 0);
    const blockEdge = (gi: number) => (gi > 0 ? 'border-l-4 border-l-gray-300' : '');
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          {groups.map(g => (
            <span key={g.key} className="text-xs text-gray-600">
              <span className="font-semibold text-gray-900">{g.name}</span> · {g.columns.length} {g.columns.length === 1 ? t('class') : t('classes')}
            </span>
          ))}
          {groups.length > 1 && <span className="text-xs text-gray-400">{t('Scroll right for the next cycle.')}</span>}
        </div>

        <div className="w-full border rounded-lg">
          {/* Scrolls in both directions inside a fixed height so the class header rows and
              the current day's row can stay pinned to the top while you scroll. */}
          <div className="overflow-auto max-h-[80vh]">
            <div className="inline-block min-w-full">
              <table className="min-w-full text-xs border-separate border-spacing-0">
                <thead>
                  {groups.length > 1 && (
                    <tr className="h-6">
                      {groups.map((g, gi) => (
                        <th key={g.key} colSpan={2 + g.columns.length}
                          className={`sticky top-0 z-20 bg-gray-100 px-2 py-0.5 text-left text-[11px] font-semibold text-gray-800 border-b ${blockEdge(gi)}`}>
                          <div className="sticky left-0 inline-block">{g.name}</div>
                        </th>
                      ))}
                    </tr>
                  )}
                  <tr className="h-7">
                    {groups.map((g, gi) => (
                      <React.Fragment key={g.key}>
                        <th className={`sticky ${groups.length > 1 ? 'top-6' : 'top-0'} z-20 bg-gray-50 px-1 py-1 text-left text-[10px] font-medium text-gray-500 uppercase tracking-wider border-r border-b w-14 ${blockEdge(gi)}`}>
                          {t('Period')}
                        </th>
                        <th className={`sticky ${groups.length > 1 ? 'top-6' : 'top-0'} z-20 bg-gray-50 px-1 py-1 text-left text-[10px] font-medium text-gray-500 uppercase tracking-wider border-r border-b w-[78px]`}>
                          {t('Time')}
                        </th>
                        {g.columns.map(col => (
                          <th
                            key={col.id}
                            className={`sticky ${groups.length > 1 ? 'top-6' : 'top-0'} z-20 bg-gray-50 px-1 py-1 text-left text-[10px] font-medium uppercase tracking-wider border-r border-b text-gray-500`}
                            title={col.name}
                            style={{ minWidth: '96px', width: '118px', maxWidth: '118px' }}
                          >
                            <div className="truncate">{col.name}</div>
                          </th>
                        ))}
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                {/* One tbody per day: the day row is pinned under the class headers and is
                    replaced by the next day's row as you scroll into it. */}
                {days.map(day => (
                  <tbody key={day} className="bg-white">
                    <tr>
                      <td
                        colSpan={totalCols}
                        className={`sticky ${groups.length > 1 ? 'top-[52px]' : 'top-7'} z-10 bg-blue-50 py-1 border-b text-xs font-bold text-blue-900`}
                      >
                        {/* pinned to the left edge too, so the day name stays visible however far you scroll sideways */}
                        <div className="sticky left-0 inline-block px-3">{dayHeader(day)}</div>
                      </td>
                    </tr>
                    {Array.from({ length: rowCount }, (_, i) => (
                      <tr key={`${day}-${i}`} className="hover:bg-gray-50">
                        {groups.map((g, gi) => {
                          const row = g.rows[i];
                          if (!row) {
                            // This cycle has fewer periods: leave its block empty on this row.
                            return (
                              <td key={g.key} colSpan={2 + g.columns.length} className={`border-b bg-gray-50 ${blockEdge(gi)}`} />
                            );
                          }
                          const period = row.byDay[day];
                          return (
                            <React.Fragment key={g.key}>
                              <td className={`px-1 py-1 text-center text-[11px] font-medium border-r border-b w-14 ${blockEdge(gi)}`}>{(period ?? row.label).name}</td>
                              <td className="px-1 py-1 text-center text-[10px] text-gray-600 border-r border-b w-[78px]">
                                <div className="whitespace-nowrap">{formatTimeRange((period ?? row.label).startTime, (period ?? row.label).endTime)}</div>
                              </td>
                              {g.columns.map(col => renderCell(col.id, period, day))}
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // One class, laid out like the school timetable's class view: periods down, days across.
  const renderClassTable = () => {
    if (!classBlock) return <div className="p-4 text-center text-gray-500">{t('Choose a class.')}</div>;
    if (classRows.length === 0) {
      return <div className="p-4 text-center text-gray-500">{t('This class has no timetable yet.')}</div>;
    }
    // Daily view: just that day's column, same cell size as the weekly grid.
    const days = span === 'day' ? DAYS_ORDER.filter(d => d === dayName) : DAYS_ORDER;
    const dayWidth = span === 'day' ? { width: '240px', minWidth: '240px' } : undefined;
    return (
      <div className={`border rounded-lg ${span === 'day' ? 'w-fit max-w-full' : 'w-full'}`}>
        <div className="overflow-auto max-h-[80vh]">
          <table className={`${span === 'day' ? '' : 'min-w-full'} text-xs border-separate border-spacing-0`}>
            <thead className="bg-gray-50 sticky top-0 z-20">
              <tr>
                <th className="px-2 py-1.5 text-left text-[10px] font-medium text-gray-500 uppercase tracking-wider border-r border-b sticky left-0 bg-gray-50 z-30 min-w-[84px]">
                  {t('Period')} / {t('Time')}
                </th>
                {days.map(day => (
                  <th key={day} style={dayWidth} className="sticky top-0 bg-gray-50 px-2 py-1.5 text-center text-[11px] font-medium text-gray-500 uppercase tracking-wider border-r border-b min-w-[112px]">
                    {day.charAt(0) + day.slice(1).toLowerCase()}
                    {dateByDay[day] && <div className="text-[10px] font-normal normal-case text-gray-400">{dateByDay[day]}</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white">
              {classRows.map(row => (
                <tr key={row.sequence} className="hover:bg-gray-50">
                  <th className="px-1 py-1 border-r border-b bg-gray-50 font-medium text-gray-800 sticky left-0 z-10 min-w-[84px]">
                    <div className="text-center text-xs font-semibold">{row.label.name}</div>
                    <div className="text-[10px] text-gray-500 font-normal text-center whitespace-nowrap">
                      {formatTimeRange(row.label.startTime, row.label.endTime)}
                    </div>
                  </th>
                  {days.map(day => renderCell(classBlock.subClass.id, row.byDay[day], day))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const thisWeek = mondayOf(toIso(new Date()));
  const rangeLabel = data ? `${data.weekStart} → ${data.weekEnd}` : weekStart;
  // A dean limited to their sector gets only that sector from the server, so "School view"
  // is their sector. A dean who sees every sector also gets a "My sector" tab.
  const tabs: { key: ViewMode; label: string }[] = [
    { key: 'school', label: sectorOnly ? t('My sector') : t('School view') },
    ...(isDean && !sectorOnly && (data?.mySubClassIds.length ?? 0) > 0 ? [{ key: 'mine' as ViewMode, label: t('My sector') }] : []),
    { key: 'class', label: t('Class view') },
  ];

  const emptyMine =
    (activeMode === 'mine' && (data?.mySubClassIds.length ?? 0) === 0) ||
    (sectorOnly && (data?.subclasses.length ?? 0) === 0);

  return (
    <div className="p-3 md:p-4 space-y-2 w-full">
      {/* Two tabs: the attendance timetable, and the teacher hours on their own. */}
      <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-sm" role="tablist">
        {([
          { key: 'timetable', label: t('Timetable') },
          // Only for someone with classes assigned (a dean): mark their classes period by period.
          ...((data?.mySubClassIds.length ?? 0) > 0 ? [{ key: 'mine', label: t('My classes') }] : []),
          { key: 'hours', label: t('Teacher hours') },
        ] as { key: 'timetable' | 'mine' | 'hours'; label: string }[]).map(s => (
          <button
            key={s.key}
            role="tab"
            aria-selected={section === s.key}
            onClick={() => chooseSection(s.key)}
            className={`px-4 py-1.5 font-medium ${section === s.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'mine' && data && (data.mySubClassIds.length ?? 0) > 0 ? (
        <MyClassesPanel
          data={data}
          readOnlyReason={isDean && data.deanEditOpen === false ? t("Today's teacher attendance is closed (7 PM). It is counted as recorded.") : null}
          onSaved={() => load(true)}
          onGoToday={() => setAnchor(toWeekday(toIso(new Date())))}
        />
      ) : section === 'hours' ? (
        emptyMine ? (
          <div className="p-6 text-center text-gray-500 bg-white rounded-lg shadow text-sm">
            {t('No classes have been assigned to you yet. A Manager or Super Manager can assign them.')}
          </div>
        ) : (
          <PeriodStatsPanel
            date={anchor}
            academicYearId={selectedAcademicYear?.id}
            refreshKey={lastUpdated?.getTime()}
            focusSubClassId={activeMode === 'class' ? classId : null}
          />
        )
      ) : (
      <>
      {/* Row 1: title, view tabs, cycle / class picker, assign button */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-base sm:text-lg font-bold text-gray-900 mr-1">{t('Teachers Attendance Overview')}</h2>
        <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-xs" role="tablist">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setMode(tab.key)}
              className={`px-2.5 py-1 font-medium ${activeMode === tab.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {activeMode === 'school' && cycles.length > 0 && (
          <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-xs" role="group" aria-label={t('Cycle')}>
            {[{ key: 'all', label: t('Whole school') }, ...cycles].map(c => (
              <button
                key={c.key}
                onClick={() => setCycle(c.key)}
                className={`px-2.5 py-1 ${cycle === c.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        {activeMode === 'class' && (
          <select
            value={classId ?? ''}
            onChange={e => setClassId(Number(e.target.value) || null)}
            className="rounded-md border border-gray-300 px-2 py-1 text-xs bg-white"
            aria-label={t('Class')}
          >
            {allSubClasses.map(sc => (
              <option key={sc.id} value={sc.id}>
                {sc.className} — {sc.name}
              </option>
            ))}
          </select>
        )}
        {canAssign && (
          <button
            onClick={() => setAssignOpen(true)}
            className="ml-auto px-2.5 py-1 rounded-md bg-blue-600 text-white hover:bg-blue-700 text-xs"
          >
            {t('Assign classes to deans')}
          </button>
        )}
      </div>

      <EditAttendanceModal
        target={editTarget}
        academicYearId={selectedAcademicYear?.id}
        onClose={() => setEditTarget(null)}
        onSaved={() => load(true)}
      />

      <Modal isOpen={markConfirmOpen} onClose={() => !isMarking && setMarkConfirmOpen(false)} title={t('Mark all present')} size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-700">
            {t('Mark')} <strong>{unrecordedForMarkDay}</strong> {t('unrecorded periods as present for')}{' '}
            <strong>
              {markDay ? markDay.charAt(0) + markDay.slice(1).toLowerCase() : ''} {dateByDay[markDay]}
            </strong>{' '}
            ({scopeLabel})?
          </p>
          <p className="text-xs text-gray-500">
            {t('Only this day is affected. Periods already recorded as present, late or absent are not changed.')}
          </p>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setMarkConfirmOpen(false)}
              disabled={isMarking}
              className="px-4 py-2 rounded-md bg-gray-100 text-gray-700 hover:bg-gray-200 text-sm"
            >
              {t('Cancel')}
            </button>
            <button
              onClick={confirmMarkAll}
              disabled={isMarking}
              className="px-4 py-2 rounded-md bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 text-sm font-medium"
            >
              {isMarking ? t('Saving...') : t('Confirm')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Row 2: one compact toolbar */}
      <div className="bg-white rounded-lg shadow px-2 py-1.5 flex flex-wrap items-center gap-2 text-xs">
        <div className="inline-flex rounded-md border border-gray-300 overflow-hidden" role="group" aria-label={t('View')}>
          {([
            { key: 'day', label: t('Daily') },
            { key: 'week', label: t('Weekly') },
          ] as { key: 'day' | 'week'; label: string }[]).map(o => (
            <button
              key={o.key}
              onClick={() => {
                setSpan(o.key);
                if (o.key === 'day') setAnchor(a => toWeekday(a));
              }}
              className={`px-2.5 py-1 ${span === o.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAnchor(span === 'day' ? stepWeekday(anchor, -1) : addDays(anchor, -7))}
            className="p-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700"
            aria-label={span === 'day' ? t('Previous day') : t('Previous week')}
          >
            <ChevronLeftIcon className="w-3.5 h-3.5" />
          </button>
          <span className="font-medium text-gray-800 text-center whitespace-nowrap px-1">
            {span === 'day' ? `${dayName.charAt(0) + dayName.slice(1).toLowerCase()} ${anchor}` : rangeLabel}
          </span>
          <button
            onClick={() => setAnchor(span === 'day' ? stepWeekday(anchor, 1) : addDays(anchor, 7))}
            className="p-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700"
            aria-label={span === 'day' ? t('Next day') : t('Next week')}
          >
            <ChevronRightIcon className="w-3.5 h-3.5" />
          </button>
          {(span === 'day' ? anchor !== toWeekday(toIso(new Date())) : weekStart !== thisWeek) && (
            <button
              onClick={() => setAnchor(toWeekday(toIso(new Date())))}
              className="px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100"
            >
              {span === 'day' ? t('Today') : t('This week')}
            </button>
          )}
        </div>
        <input
          type="date"
          value={anchor}
          title={t('Go to date')}
          onChange={e => e.target.value && setAnchor(span === 'day' ? toWeekday(e.target.value) : e.target.value)}
          className="rounded border border-gray-300 px-1.5 py-0.5 text-xs"
        />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('Search teacher')}
          className="flex-1 min-w-[140px] rounded border border-gray-300 px-2 py-1 text-xs"
        />
        <label className="flex items-center gap-1 text-gray-700 whitespace-nowrap">
          <input
            type="checkbox"
            checked={onlyIssues}
            onChange={e => setOnlyIssues(e.target.checked)}
            className="h-3.5 w-3.5 text-blue-600 border-gray-300 rounded"
          />
          {t('Only late or absent')}
        </label>
        <button
          onClick={() => load()}
          title={t('Refresh')}
          className="p-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
        >
          <ArrowPathIcon className="w-3.5 h-3.5" />
        </button>
        {/* Mark all present -- TODAY only, only unrecorded periods; class view only. */}
        {activeMode === 'class' && (
          <button
            onClick={() => setMarkConfirmOpen(true)}
            disabled={!canMarkAll || unrecordedForMarkDay === 0}
            title={markDay
              ? `${unrecordedForMarkDay} ${t('periods not recorded yet')} · ${scopeLabel}`
              : t('Today is not a school day in the week shown. Go to this week to mark today.')}
            className="px-2.5 py-1 rounded-md bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 font-medium whitespace-nowrap"
          >
            {t('Mark all present')}{markDay ? ` (${unrecordedForMarkDay})` : ''}
          </button>
        )}
      </div>

      {/* Row 3: counts + legend */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {(['PRESENT', 'LATE', 'ABSENT', 'PENDING'] as CellState[]).map(st => {
          const count = st === 'PRESENT' ? summary.present : st === 'LATE' ? summary.late : st === 'ABSENT' ? summary.absent : summary.pending;
          return (
            <span key={st} className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${STATUS_TEXT[st].bg} ${STATUS_TEXT[st].text}`}>
              {STATUS_TEXT[st].label}: {count}
            </span>
          );
        })}
        <span className="text-gray-400 ml-auto">
          {isDean
            ? data?.deanEditOpen === false
              ? t("Today's teacher attendance is closed (7 PM). It is counted as recorded.")
              : t("Fill your sector's classes for today. You can fill and change today's attendance until 7 PM.")
            : t('Click any cell to change present / late / absent.')}
          {lastUpdated && ` · ${t('Updated')} ${lastUpdated.toLocaleTimeString()}`}
        </span>
      </div>

      {isLoading && !data ? (
        <div className="p-4 text-center text-gray-500">{t('Loading...')}</div>
      ) : emptyMine ? (
        <div className="p-6 text-center text-gray-500 bg-white rounded-lg shadow text-sm">
          {t('No classes have been assigned to you yet. A Manager or Super Manager can assign them.')}
        </div>
      ) : activeMode === 'class' ? (
        renderClassTable()
      ) : groups.length === 0 ? (
        <div className="p-4 text-center text-gray-500">{t('No timetable found for this academic year.')}</div>
      ) : (
        renderSchoolTables()
      )}
      </>
      )}

      {canAssign && (
        <DeanAssignmentsModal
          isOpen={assignOpen}
          onClose={() => setAssignOpen(false)}
          subClasses={allSubClasses}
          academicYearId={selectedAcademicYear?.id}
          onSaved={() => load(true)}
        />
      )}
    </div>
  );
}
