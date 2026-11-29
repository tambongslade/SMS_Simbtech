'use client';

// Timetable history: look at the timetable as it was on any past day. The timetable is
// kept as "save points": each day it was changed starts a new version, which stays until
// the next change. Past days are read-only; a change always applies from today.

import React, { useState } from 'react';
import { ClockIcon } from '@heroicons/react/24/outline';
import { useLanguage } from '@/components/context/LanguageContext';

export interface TimetableHistoryChange {
  date: string;
  added: number;
  removed: number;
  subClasses: string[];
  changedBy: string[];
}

const SHOWN = 8;

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function TimetableHistoryBar({
  viewDate,
  setViewDate,
  isViewingPast,
  changes,
  today,
}: {
  viewDate: string | null;
  setViewDate: (date: string | null) => void;
  isViewingPast: boolean;
  changes: TimetableHistoryChange[];
  /** YYYY-MM-DD, the school's today. */
  today: string;
}) {
  const { t } = useLanguage();
  const [showAll, setShowAll] = useState(false);
  const list = showAll ? changes : changes.slice(0, SHOWN);
  // The version on screen started on the latest change day not after the viewed day.
  const shownDay = isViewingPast && viewDate ? viewDate : today;
  const versionStart = changes.find(c => c.date <= shownDay)?.date ?? null;

  return (
    <div className="bg-white rounded-lg shadow p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-gray-800 mr-auto">
          <ClockIcon className="h-5 w-5 text-gray-500" />
          {t('Timetable history')}
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-gray-600">{t('Show the timetable of')}</span>
          <input
            type="date"
            value={isViewingPast && viewDate ? viewDate : today}
            max={today}
            onChange={e => setViewDate(e.target.value || null)}
            className="rounded-md border border-gray-300 px-2 py-1.5"
          />
        </label>
        {isViewingPast && (
          <button
            type="button"
            onClick={() => setViewDate(null)}
            className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-sm hover:bg-blue-700"
          >
            {t('Back to today')}
          </button>
        )}
      </div>

      {isViewingPast && viewDate ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('You are looking at the timetable of')} <strong>{longDate(viewDate)}</strong>
          {versionStart ? ` (${t('in use since')} ${longDate(versionStart)})` : ''}. {t('It is read-only: changes apply from today.')}
        </div>
      ) : (
        <p className="text-xs text-gray-500">
          {t('Changes apply from today; past days keep the timetable they had.')}
          {versionStart ? ` ${t('Current version in use since')} ${longDate(versionStart)}.` : ''}
        </p>
      )}

      {changes.length > 0 ? (
        <div>
          <div className="text-xs text-gray-600 mb-1.5">{t('Days the timetable changed (click to see it)')}</div>
          <div className="flex flex-wrap gap-1.5">
            {list.map(c => {
              const active = c.date === versionStart;
              return (
                <button
                  key={c.date}
                  type="button"
                  onClick={() => setViewDate(c.date >= today ? null : c.date)}
                  title={`${c.subClasses.join(', ')}${c.changedBy.length ? ` — ${t('by')} ${c.changedBy.join(', ')}` : ''}`}
                  className={`rounded-full border px-2.5 py-1 text-xs ${active
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}
                >
                  {longDate(c.date)}
                  <span className="ml-1 text-gray-500">
                    · {c.subClasses.length} {c.subClasses.length === 1 ? t('class') : t('classes')}
                  </span>
                </button>
              );
            })}
            {changes.length > SHOWN && (
              <button type="button" onClick={() => setShowAll(v => !v)} className="px-2 py-1 text-xs text-blue-700 hover:underline">
                {showAll ? t('Show fewer') : `${t('Show all')} (${changes.length})`}
              </button>
            )}
          </div>
        </div>
      ) : (
        <p className="text-xs text-gray-400">{t('No change recorded yet: the timetable has been the same since the start of the year.')}</p>
      )}
    </div>
  );
}
