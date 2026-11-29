'use client';

// Examination structure > a sequence's setup:
//  - when teachers may submit marks (opens / closes; after closing they can no longer submit)
//  - how its mark is made, per group of classes: N continuous assessments (CAs) carrying X%
//    together and a final exam carrying the rest. Classes in no group sit one exam.
// Example: Sequence 2 — Form 5 and Upper Sixth: 3 CAs (40%) + final exam (60%);
// every other class: one exam.

import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { XMarkIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import apiService from '@/lib/apiService';
import { useLanguage } from '@/components/context/LanguageContext';
import { sortClassesByLevel } from '@/lib/classOrdering';

interface ClassItem { id: number; name: string }
interface Group { key: string; id?: number; name: string; caCount: number; caWeight: number; classIds: number[] }

export interface SequenceSetupTarget { id: number; sequenceNumber: number; termName?: string | null }

/** ISO -> value for <input type="datetime-local"> in the browser's time zone. */
const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
let seq = 0;
const newKey = () => `g${++seq}`;

export function SequenceSetupModal({
  sequence,
  onClose,
  onSaved,
}: {
  sequence: SequenceSetupTarget | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { t } = useLanguage();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [opensAt, setOpensAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!sequence) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiService.get<{ data: any }>(`/exams/${sequence.id}/structure`),
      apiService.get<{ data: any[] }>('/classes?limit=200'),
    ])
      .then(([structure, cls]) => {
        if (cancelled) return;
        const s = structure.data;
        setOpensAt(toLocalInput(s?.sequence?.submissionOpensAt));
        setClosesAt(toLocalInput(s?.sequence?.submissionDeadline));
        setGroups((s?.schemes || []).map((g: any) => ({
          key: newKey(), id: g.id, name: g.name || '', caCount: g.caCount, caWeight: g.caWeight, classIds: g.classIds || [],
        })));
        setClasses(sortClassesByLevel((cls.data || []).map((c: any) => ({ id: c.id, name: c.name }))));
      })
      .catch(e => toast.error(e?.message || t('Could not load the sequence setup.')))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [sequence, t]);

  const takenBy = useMemo(() => {
    const m = new Map<number, string>();
    groups.forEach(g => g.classIds.forEach(id => m.set(id, g.key)));
    return m;
  }, [groups]);
  const oneExamClasses = classes.filter(c => !takenBy.has(c.id));

  const update = (key: string, patch: Partial<Group>) => setGroups(prev => prev.map(g => (g.key === key ? { ...g, ...patch } : g)));
  const toggleClass = (g: Group, classId: number) =>
    update(g.key, { classIds: g.classIds.includes(classId) ? g.classIds.filter(id => id !== classId) : [...g.classIds, classId] });

  if (!sequence) return null;

  const problems: string[] = [];
  if (opensAt && closesAt && new Date(opensAt) >= new Date(closesAt)) problems.push(t('The closing date and time must be after the opening date and time.'));
  groups.forEach((g, i) => {
    if (g.classIds.length === 0) problems.push(`${t('Group')} ${i + 1}: ${t('choose at least one class.')}`);
    if (g.caCount > 0 && (g.caWeight <= 0 || g.caWeight >= 100)) problems.push(`${t('Group')} ${i + 1}: ${t('the CAs must carry between 1% and 99%.')}`);
  });

  const save = async () => {
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setSaving(true);
    try {
      await apiService.patch(`/exams/${sequence.id}/window`, { opensAt: fromLocalInput(opensAt), closesAt: fromLocalInput(closesAt) });
      await apiService.put(`/exams/${sequence.id}/assessment-schemes`, {
        schemes: groups.map(g => ({
          id: g.id,
          name: g.name.trim() || null,
          caCount: g.caCount,
          caWeight: g.caCount > 0 ? g.caWeight : 0,
          examWeight: g.caCount > 0 ? 100 - g.caWeight : 100,
          classIds: g.classIds,
        })),
      });
      toast.success(t('Sequence setup saved.'));
      onSaved?.();
      onClose();
    } catch (e: any) {
      toast.error(e?.message || t('Could not save the sequence setup.'));
    } finally {
      setSaving(false);
    }
  };

  const describe = (g: Group) =>
    g.caCount > 0
      ? `${g.caCount} ${g.caCount === 1 ? 'CA' : 'CAs'} (${g.caWeight}%) + ${t('final exam')} (${100 - g.caWeight}%)`
      : t('One exam');

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-3xl rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h3 className="text-lg font-semibold text-gray-900">
            {t('Set up')} {t('Sequence')} {sequence.sequenceNumber}
            {sequence.termName ? <span className="ml-2 text-sm font-normal text-gray-500">{sequence.termName}</span> : null}
          </h3>
          <button onClick={onClose} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label={t('Close')}>
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <p className="p-6 text-center text-sm text-gray-500">{t('Loading...')}</p>
        ) : (
          <div className="space-y-6 p-5">
            <section>
              <h4 className="text-sm font-semibold text-gray-900">{t('When teachers can submit marks')}</h4>
              <p className="mb-2 text-xs text-gray-500">
                {t('Teachers can submit marks only while the sequence is open and between these times. After closing, they can no longer submit. Leave empty for no limit.')}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-xs text-gray-600">{t('Opens')}</span>
                  <input type="datetime-local" value={opensAt} onChange={e => setOpensAt(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1.5" />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-xs text-gray-600">{t('Closes')}</span>
                  <input type="datetime-local" value={closesAt} min={opensAt || undefined} onChange={e => setClosesAt(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1.5" />
                </label>
              </div>
            </section>

            <section>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-gray-900">{t('How the sequence mark is made')}</h4>
                  <p className="text-xs text-gray-500">
                    {t('Add a group for classes that have CAs. Each CA and the final exam are marked out of 20; the sequence mark is the CA average and the exam weighted by these percentages.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGroups(prev => [...prev, { key: newKey(), name: '', caCount: 3, caWeight: 40, classIds: [] }])}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-300 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50"
                >
                  <PlusIcon className="h-4 w-4" /> {t('Add a group')}
                </button>
              </div>

              <div className="space-y-3">
                {groups.map((g, i) => (
                  <div key={g.key} className="rounded-md border border-gray-200 p-3">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-gray-800">{t('Group')} {i + 1}</span>
                      <input
                        value={g.name}
                        onChange={e => update(g.key, { name: e.target.value })}
                        placeholder={t('Name (optional), e.g. Exam classes')}
                        className="min-w-0 flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm"
                      />
                      <span className="text-xs text-indigo-700">{describe(g)}</span>
                      <button type="button" onClick={() => setGroups(prev => prev.filter(x => x.key !== g.key))} className="rounded p-1 text-red-600 hover:bg-red-50" aria-label={t('Remove group')}>
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <label className="flex flex-col gap-1 text-sm">
                        <span className="text-xs text-gray-600">{t('Number of CAs')}</span>
                        <input
                          type="number" min={0} max={10} value={g.caCount}
                          onChange={e => update(g.key, { caCount: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
                          className="rounded-md border border-gray-300 px-2 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-sm">
                        <span className="text-xs text-gray-600">{t('CAs together carry (%)')}</span>
                        <input
                          type="number" min={1} max={99} value={g.caCount > 0 ? g.caWeight : 0} disabled={g.caCount === 0}
                          onChange={e => update(g.key, { caWeight: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                          className="rounded-md border border-gray-300 px-2 py-1.5 disabled:bg-gray-100"
                        />
                      </label>
                      <div className="flex flex-col gap-1 text-sm">
                        <span className="text-xs text-gray-600">{t('Final exam carries (%)')}</span>
                        <div className="rounded-md border border-gray-200 bg-gray-50 px-2 py-1.5">{g.caCount > 0 ? 100 - g.caWeight : 100}</div>
                      </div>
                    </div>
                    <div className="text-xs text-gray-600 mb-1">{t('Classes')}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {classes.map(c => {
                        const mine = g.classIds.includes(c.id);
                        const other = !mine && takenBy.has(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            disabled={other}
                            onClick={() => toggleClass(g, c.id)}
                            title={other ? t('Already in another group') : undefined}
                            className={`rounded-full border px-2.5 py-1 text-xs ${mine
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : other
                                ? 'border-gray-200 bg-gray-100 text-gray-400 line-through'
                                : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {groups.length === 0 && (
                  <p className="rounded-md bg-gray-50 p-3 text-sm text-gray-600">{t('No group: every class sits one exam for this sequence.')}</p>
                )}
              </div>

              {groups.length > 0 && (
                <p className="mt-3 text-xs text-gray-600">
                  <strong>{t('One exam')}:</strong> {oneExamClasses.length ? oneExamClasses.map(c => c.name).join(', ') : t('none')}
                </p>
              )}
            </section>

            {problems.length > 0 && (
              <ul className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 list-disc pl-6">
                {problems.map(p => <li key={p}>{p}</li>)}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button onClick={onClose} className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">{t('Cancel')}</button>
          <button onClick={save} disabled={saving || loading} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? t('Saving...') : t('Save')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- summary on the structure page

export interface SequenceSetupSummaryData {
  opensAt: string | null;
  closesAt: string | null;
  isOpenNow: boolean;
  closedReason: string | null;
  groups: { label: string; text: string }[];
}

/** Loads the setup (window + CA groups) of several sequences, for the structure page. */
export function useSequenceSetups() {
  const [setups, setSetups] = useState<Record<number, SequenceSetupSummaryData>>({});
  const load = React.useCallback(async (sequenceIds: number[]) => {
    if (sequenceIds.length === 0) { setSetups({}); return; }
    try {
      const [cls, ...structures] = await Promise.all([
        apiService.get<{ data: any[] }>('/classes?limit=200'),
        ...sequenceIds.map(id => apiService.get<{ data: any }>(`/exams/${id}/structure`).catch(() => null)),
      ]);
      const names = new Map<number, string>((cls.data || []).map((c: any) => [c.id, c.name]));
      const next: Record<number, SequenceSetupSummaryData> = {};
      sequenceIds.forEach((id, i) => {
        const s = structures[i]?.data;
        if (!s) return;
        next[id] = {
          opensAt: s.sequence?.submissionOpensAt ?? null,
          closesAt: s.sequence?.submissionDeadline ?? null,
          isOpenNow: !!s.window?.isOpen,
          closedReason: s.window?.closedReason ?? null,
          groups: (s.schemes || []).map((g: any) => ({
            label: g.name || (g.classIds || []).map((c: number) => names.get(c) ?? `#${c}`).join(', '),
            text: g.caCount > 0 ? `${g.caCount} ${g.caCount === 1 ? 'CA' : 'CAs'} (${g.caWeight}%) + exam (${g.examWeight}%)` : 'one exam',
          })),
        };
      });
      setSetups(next);
    } catch {
      // The summary is a convenience; the page works without it.
    }
  }, []);
  return { setups, loadSetups: load };
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function SequenceSetupSummary({ setup, onSetUp, disabled }: { setup?: SequenceSetupSummaryData; onSetUp: () => void; disabled?: boolean }) {
  const { t } = useLanguage();
  return (
    <div className="mt-1 space-y-1 text-xs text-gray-600">
      <div>
        <span className="font-medium text-gray-700">{t('Mark submission')}: </span>
        {setup?.opensAt || setup?.closesAt
          ? `${setup?.opensAt ? `${t('from')} ${when(setup.opensAt)}` : ''}${setup?.opensAt && setup?.closesAt ? ' ' : ''}${setup?.closesAt ? `${t('until')} ${when(setup.closesAt)}` : ''}`
          : t('no time limit')}
        {setup && (
          <span className={`ml-2 rounded-full px-2 py-0.5 ${setup.isOpenNow ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
            {setup.isOpenNow ? t('teachers can submit now') : t('teachers cannot submit now')}
          </span>
        )}
      </div>
      <div>
        <span className="font-medium text-gray-700">{t('Marks')}: </span>
        {setup?.groups.length
          ? <>{setup.groups.map(g => `${g.label}: ${g.text}`).join(' · ')} · {t('other classes: one exam')}</>
          : t('one exam for every class')}
      </div>
      <button
        type="button"
        onClick={onSetUp}
        disabled={disabled}
        className="mt-1 rounded border border-indigo-200 px-2 py-1 text-xs text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
      >
        {t('Set up dates and CAs')}
      </button>
    </div>
  );
}
