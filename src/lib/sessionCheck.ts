// Signing someone out is only right when the server has really ended their session.
//
// A request can come back 401 for reasons that say nothing about the session:
// the server is restarting during a deploy, a platform page asks for platform
// data while the admin is inside a school, an old page calls something that has
// moved. So before signing out, the session is checked with /auth/me, twice,
// a few seconds apart. Only two clear answers from the server ("this session is
// not valid": a 401 with the app's JSON body) end it. No answer, a 5xx, an
// error page from the proxy, a missing route... keep the person signed in.

import { getAuthToken } from '@/lib/auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';
const RECHECK_MS = 3000;

type Verdict = 'ended' | 'valid' | 'unknown';

async function askServer(token: string): Promise<Verdict> {
    try {
        const res = await fetch(`${API_BASE_URL}/auth/me`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
            cache: 'no-store',
        });
        if (res.ok) return 'valid';
        const fromApp = (res.headers.get('content-type') ?? '').includes('application/json');
        if (res.status === 401 && fromApp) return 'ended';
        return 'unknown';
    } catch {
        return 'unknown'; // no network, server down, connection reset
    }
}

let pending: Promise<boolean> | null = null;

/**
 * True only when the server has clearly ended the session now in use.
 * Concurrent callers share one check.
 */
export function sessionReallyEnded(): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    if (pending) return pending;
    pending = (async () => {
        const token = getAuthToken();
        if (!token) return true; // nothing to keep
        if ((await askServer(token)) !== 'ended') return false;
        await new Promise(r => setTimeout(r, RECHECK_MS));
        // Signed in again meanwhile (another tab, the platform switching session): not this one's call.
        if (getAuthToken() !== token) return false;
        return (await askServer(token)) === 'ended';
    })().finally(() => { pending = null; });
    return pending;
}
