'use client';

// Updates and restarts, as people already in the app see them.
//
// While the server restarts (an update), requests fail or come back 502/503/504.
// Instead of error messages (and, before, being signed out), a full-screen notice
// shows the maintenance scene. It checks the server every 10 s and reloads the
// page by itself once it answers again, so pages pick up where they were.

import { useEffect, useState } from 'react';
import { useLanguage } from '@/components/context/LanguageContext';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';
const HEALTH_URL = `${API_BASE_URL}/health`;
const SCENE = '/maintenance/scene.svg';

// Requests from anywhere in the app report trouble here (fetch is wrapped once).
let notify: (() => void) | null = null;
let wrapped = false;
function watchRequests(original: typeof fetch) {
  if (wrapped) return;
  wrapped = true;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const toApi = url.startsWith(API_BASE_URL) && url !== HEALTH_URL;
    try {
      const res = await original(input, init);
      // Checked against the health endpoint before anything is shown.
      if (toApi && res.status >= 500) notify?.();
      return res;
    } catch (err) {
      if (toApi && navigator.onLine) notify?.();
      throw err;
    }
  };
}

export default function MaintenanceNotice() {
  const { language } = useLanguage();
  const fr = language === 'fr';
  const [down, setDown] = useState(false);

  useEffect(() => {
    // Loaded now, so the picture is there even while the app itself restarts.
    const img = new Image();
    img.src = SCENE;

    const original = window.fetch.bind(window);
    const serverUp = () => original(HEALTH_URL, { cache: 'no-store' }).then((r) => r.ok).catch(() => false);

    // A failing request: is the server really away (not one bad call or a lost connection)?
    let checking = false;
    notify = () => {
      if (checking) return;
      checking = true;
      serverUp().then((up) => { if (!up && navigator.onLine) setDown(true); }).finally(() => { checking = false; });
    };
    watchRequests(window.fetch.bind(window));
    return () => { notify = null; };
  }, []);

  // While the notice is open: check every 10 s, reload once the server is back.
  useEffect(() => {
    if (!down) return;
    const id = setInterval(async () => {
      const up = await fetch(HEALTH_URL, { cache: 'no-store' }).then((r) => r.ok).catch(() => false);
      if (up) window.location.reload();
    }, 10_000);
    return () => clearInterval(id);
  }, [down]);

  if (!down) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-gradient-to-br from-sky-100 via-blue-100 to-blue-50 p-4 sm:p-6" role="alertdialog" aria-live="assertive" translate="no">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white/70 shadow-2xl ring-1 ring-blue-200/60">
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG with its own animation */}
        <img src={SCENE} alt="" className="block w-full px-4 pt-4" />
        <div className="bg-[#0f3a73] px-6 pb-7 pt-10 text-center text-white sm:px-8" style={{ clipPath: 'polygon(0 10%, 100% 0, 100% 100%, 0 100%)' }}>
          <h2 className="text-2xl font-bold">{fr ? 'Maintenance en cours' : 'Maintenance in progress'}</h2>
          <p className="mt-2 text-slate-300">
            {fr ? "L'application est en cours de mise à jour. Vos données sont en sécurité et vous restez connecté." : 'The app is being updated. Your data is safe and you stay signed in.'}
          </p>
          <div className="mt-5 rounded-2xl border border-white/20 bg-white/10 p-4">
            {fr ? 'Retour dans quelques instants.' : 'Back in a few moments.'}
          </div>
          <p className="mt-4 text-xs text-slate-400">
            {fr ? "L'application reprend toute seule dès que le serveur répond de nouveau." : 'The app picks up by itself as soon as the server answers again.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:scale-105 hover:bg-orange-600"
          >
            {fr ? 'Réessayer maintenant' : 'Try again now'}
          </button>
        </div>
      </div>
    </div>
  );
}
