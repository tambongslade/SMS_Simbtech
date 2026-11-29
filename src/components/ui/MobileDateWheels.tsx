'use client';

// iPhone-style date picker for phones. Mounted once in the app layout: on a touch screen
// narrower than a tablet, tapping any <input type="date"> opens a sheet from the bottom with
// three wheels (day, month, year) instead of the browser's own picker. "Done" writes the date
// into the field the same way typing would (React's onChange fires), so every date field of
// the app gets it without changing the forms. Computers keep the normal date box.

import React, { useCallback, useEffect, useRef, useState } from 'react';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ITEM = 40; // px per row
const VISIBLE = 5; // rows shown

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const parseIso = (v: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : null;
};

function isPhone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 768;
}

/** Writes a value into an input so React's onChange sees it. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function labelFor(input: HTMLInputElement): string {
  if (input.id) {
    const l = document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
    if (l?.textContent) return l.textContent.replace('*', '').trim();
  }
  const wrap = input.closest('label');
  if (wrap?.textContent) return wrap.textContent.replace('*', '').trim();
  const prev = input.parentElement?.querySelector('label');
  if (prev?.textContent) return prev.textContent.replace('*', '').trim();
  return input.getAttribute('aria-label') || input.placeholder || 'Date';
}

/** One scrolling column that snaps to a row; the middle row is the chosen one. */
function Wheel({ items, index, onChange, width }: { items: string[]; index: number; onChange: (i: number) => void; width: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const settingRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = index * ITEM;
    if (Math.abs(el.scrollTop - target) > 1) {
      settingRef.current = true;
      el.scrollTo({ top: target });
      window.setTimeout(() => { settingRef.current = false; }, 50);
    }
  }, [index, items.length]);

  const onScroll = () => {
    if (settingRef.current) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ITEM)));
      el.scrollTo({ top: i * ITEM, behavior: 'smooth' });
      if (i !== index) onChange(i);
    }, 90);
  };

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      className="relative overflow-y-scroll overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ height: ITEM * VISIBLE, width, scrollSnapType: 'y mandatory' }}
    >
      <div style={{ height: ITEM * Math.floor(VISIBLE / 2) }} />
      {items.map((label, i) => {
        const dist = Math.abs(i - index);
        return (
          <button
            key={label + i}
            type="button"
            onClick={() => onChange(i)}
            className="flex w-full items-center justify-center"
            style={{
              height: ITEM,
              scrollSnapAlign: 'center',
              fontSize: dist === 0 ? 21 : dist === 1 ? 18 : 16,
              fontWeight: dist === 0 ? 600 : 400,
              color: dist === 0 ? '#111827' : dist === 1 ? '#6b7280' : '#c4c7cc',
              transform: `perspective(400px) rotateX(${Math.max(-60, Math.min(60, (i - index) * 18))}deg)`,
            }}
          >
            {label}
          </button>
        );
      })}
      <div style={{ height: ITEM * Math.floor(VISIBLE / 2) }} />
    </div>
  );
}

export function MobileDateWheels() {
  const [target, setTarget] = useState<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('Date');
  const [y, setY] = useState(2000);
  const [m, setM] = useState(0);
  const [d, setD] = useState(1);
  const [range, setRange] = useState<{ min: number; max: number }>({ min: 1940, max: 2040 });
  const openedAt = useRef(0);

  const open = useCallback((input: HTMLInputElement) => {
    const now = new Date();
    const min = parseIso(input.min);
    const max = parseIso(input.max);
    const lowY = min?.y ?? 1940;
    const highY = max?.y ?? now.getFullYear() + 10;
    const current = parseIso(input.value);
    // No value yet: a birth date starts around 15 years ago, anything else at today.
    const isBirth = /birth|dob|naissance/i.test(`${input.name} ${input.id} ${labelFor(input)}`);
    const start = current ?? (isBirth ? { y: now.getFullYear() - 15, m: 0, d: 1 } : { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() });
    const sy = Math.min(highY, Math.max(lowY, start.y));
    setRange({ min: lowY, max: highY });
    setY(sy);
    setM(start.m);
    setD(Math.min(start.d, daysIn(sy, start.m)));
    setTitle(labelFor(input));
    openedAt.current = Date.now();
    setTarget(input);
  }, []);

  useEffect(() => {
    const isDateInput = (el: EventTarget | null): el is HTMLInputElement =>
      el instanceof HTMLInputElement && el.type === 'date' && !el.disabled && !el.readOnly && !el.dataset.nativeDate;
    // Tapping the field: finger down only stops the browser's own picker; the click that
    // follows opens the wheels (opening on finger down would let that click land on the
    // sheet's background and close it at once).
    const onPointer = (e: Event) => {
      if (!isPhone() || !isDateInput(e.target)) return;
      e.preventDefault();
      if (e.type === 'click') open(e.target);
    };
    // Reached by "next field" on the keyboard: same.
    const onFocus = (e: FocusEvent) => {
      if (!isPhone() || !isDateInput(e.target)) return;
      (e.target as HTMLInputElement).blur();
      open(e.target as HTMLInputElement);
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('click', onPointer, true);
    document.addEventListener('focusin', onFocus, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('click', onPointer, true);
      document.removeEventListener('focusin', onFocus, true);
    };
  }, [open]);

  // Keep the day valid when the month or year changes (31 -> 30, 29 Feb...).
  useEffect(() => { setD(prev => Math.min(prev, daysIn(y, m))); }, [y, m]);

  if (!target) return null;

  const years = Array.from({ length: range.max - range.min + 1 }, (_, i) => String(range.min + i));
  const days = Array.from({ length: daysIn(y, m) }, (_, i) => String(i + 1));
  const close = () => setTarget(null);
  const done = () => {
    let value = `${y}-${pad(m + 1)}-${pad(d)}`;
    if (target.min && value < target.min) value = target.min;
    if (target.max && value > target.max) value = target.max;
    setNativeValue(target, value);
    close();
  };
  const clear = () => { setNativeValue(target, ''); close(); };
  const shown = new Date(y, m, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div
      className="fixed inset-0 z-[1000] flex flex-col justify-end bg-black/40"
      // A tap on the dark background closes; not the tap that just opened it.
      onClick={() => { if (Date.now() - openedAt.current > 400) close(); }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b px-4 py-3">
          <button type="button" onClick={close} className="text-base text-gray-500">Cancel</button>
          <div className="text-center">
            <div className="text-xs text-gray-500">{title}</div>
            <div className="text-sm font-semibold text-gray-900">{shown}</div>
          </div>
          <button type="button" onClick={done} className="text-base font-semibold text-blue-600">Done</button>
        </div>
        <div className="relative flex justify-center gap-1 px-3 py-3">
          {/* the highlighted row in the middle, like the iPhone */}
          <div className="pointer-events-none absolute inset-x-4 rounded-lg bg-gray-100" style={{ top: 12 + ITEM * Math.floor(VISIBLE / 2), height: ITEM }} />
          <div className="relative flex">
            <Wheel items={days} index={d - 1} onChange={i => setD(i + 1)} width="4rem" />
            <Wheel items={MONTHS} index={m} onChange={setM} width="9.5rem" />
            <Wheel items={years} index={y - range.min} onChange={i => setY(range.min + i)} width="5rem" />
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-3 h-16 bg-gradient-to-b from-white to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-3 h-16 bg-gradient-to-t from-white to-transparent" />
        </div>
        {!target.required && (
          <div className="border-t px-4 py-2 text-center">
            <button type="button" onClick={clear} className="text-sm text-red-600">Clear date</button>
          </div>
        )}
      </div>
    </div>
  );
}
