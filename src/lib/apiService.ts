import { toast } from 'react-hot-toast';
import {
    knownOffline,
    maybeQueueWrite,
    maybeServeFromCache,
    rememberRead,
} from '@/lib/offline/interceptor';
import { translate } from '@/lib/i18n/translations';
import { humanizeCodesInText } from '@/lib/enumLabels';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'; // Fallback for safety

// Helper to get the token
const getAuthToken = (): string | null => {
    if (typeof window !== 'undefined') {
        return localStorage.getItem('token');
    }
    return null;
};

// Helper to clear auth data from localStorage
const clearAuthData = () => {
    if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('userData');
        localStorage.removeItem('userRole');
    }
};

// Server messages that mean the token itself is no good (auth.middleware.ts).
const TOKEN_REJECTED = /invalid token|token expired|invalidated|not active|no token provided/i;

// Ask the server whether the saved login still works (GET /auth/me only needs a valid token).
const sessionStillValid = async (): Promise<boolean> => {
    try {
        const r = await fetch(`${API_BASE_URL}/auth/me`, {
            headers: { Authorization: `Bearer ${getAuthToken()}` },
        });
        return r.status !== 401; // a network/5xx hiccup keeps the session
    } catch {
        return true;
    }
};

// Tell the server why a 401 ended (or did not end) the session; shows up in its log.
const reportSessionNote = (action: 'logout' | 'kept', endpoint: string, message: string) => {
    try {
        if (typeof window === 'undefined') return;
        const token = getAuthToken();
        fetch(`${API_BASE_URL}/auth/session-note`, {
            method: 'POST',
            keepalive: true,
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
                action,
                endpoint,
                message,
                page: window.location.pathname,
                app: /Capacitor|; wv\)/i.test(navigator.userAgent) ? 'mobile' : 'web',
            }),
        }).catch(() => { /* best effort */ });
    } catch { /* best effort */ }
};

// ── User-friendly error messages ──
// Backend error bodies range from clean sentences to Prisma dumps, validation
// arrays and whole HTML pages. Only clean, short server messages are shown to
// the user; everything else falls back to a friendly status-based message.
const FRIENDLY_BY_STATUS: Record<number, string> = {
    400: 'Some of the information sent was not valid. Please check and try again.',
    403: "You don't have permission to do this.",
    404: 'The requested information could not be found.',
    408: 'The request took too long. Please try again.',
    409: 'This conflicts with information that already exists.',
    422: 'Some of the information sent was not valid. Please check and try again.',
    429: 'Too many requests at once. Please wait a moment and try again.',
};

// Shown when the server has no such route (older backend, feature not deployed).
const FEATURE_UNAVAILABLE = "This feature isn't available yet.";

// Error toasts are raised outside React, so read the app language directly
// (LanguageContext stores it under 'app-language').
const tr = (message: string): string => {
    try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('app-language') === 'fr') {
            return translate(message, 'fr');
        }
    } catch { /* storage unavailable */ }
    return message;
};

const friendlyStatusMessage = (status: number): string =>
    FRIENDLY_BY_STATUS[status] ?? (status >= 500
        ? 'Something went wrong on the server. Please try again in a moment.'
        : 'The request could not be completed. Please try again.');

// Generic authorization wording ("Forbidden: Insufficient permissions.
// Required: SUPER_MANAGER or ...") must never reach the user — it leaks role
// codes and says nothing useful. Specific business rules ("Only the Bursar can
// ...") are kept.
const isGenericForbidden = (message: string): boolean =>
    /forbidden|insufficient|not authori[sz]ed|access denied|required:|requires one of|you have:/i.test(message);

// Express' catch-all ("Route not found") or its default "Cannot GET /x" page.
const isMissingRoute = (message: string): boolean =>
    /route not found|cannot (get|post|put|patch|delete)\b|endpoint not found|not implemented/i.test(message);

// Heuristics for messages that should never reach a user's screen.
const looksTechnical = (message: string): boolean =>
    message.length > 160
    || /<\/?[a-z][^>]*>/i.test(message) // HTML fragments / error pages
    || /\b(prisma|sql|query|traceback|stack|exception|econn|etimedout|enotfound|typeerror|referenceerror|undefined|null|jwt|token)\b/i.test(message)
    || /\n\s+at\s/.test(message); // stack traces

const humanizeServerMessage = (raw: unknown, status: number): string => {
    // NestJS-style validation errors arrive as an array of strings.
    const message = Array.isArray(raw)
        ? raw.filter((m): m is string => typeof m === 'string').slice(0, 3).join('. ')
        : typeof raw === 'string' ? raw.trim() : '';
    if (status === 404 && (!message || isMissingRoute(message))) return tr(FEATURE_UNAVAILABLE);
    if (status === 403 && (!message || isGenericForbidden(message))) return tr(friendlyStatusMessage(403));
    if (!message || looksTechnical(message)) return tr(friendlyStatusMessage(status));
    if (isMissingRoute(message)) return tr(FEATURE_UNAVAILABLE);
    // Any enum code left in an otherwise readable message (EXPRESS_UNION,
    // SUPER_MANAGER ...) is turned into words.
    const readable = humanizeCodesInText(message);
    return tr(readable.charAt(0).toUpperCase() + readable.slice(1));
};

interface RequestOptions extends RequestInit {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body?: any; // Allow any body type for flexibility, will be stringified if object
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    params?: any; // Allow params object for query parameters
    // Suppress the automatic error toast. Use for probe requests whose failure
    // the caller handles itself (e.g. falling back to an older endpoint).
    silent?: boolean;
}

// An API failure that still carries the HTTP status, so callers can branch on
// it (404 -> endpoint not deployed) instead of matching on message text.
export class ApiError extends Error {
    status: number;
    // Parsed JSON error body when the server sent one (e.g. { code, balance, ... }),
    // so callers can branch on machine-readable codes like OVERPAYMENT_CONFIRMATION_REQUIRED.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(message: string, status: number, data?: any) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.data = data;
    }
}

type ExpectedResponseType = 'json' | 'blob' | 'text' | 'arrayBuffer'; // Add more as needed

// Centralized API request function
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function request<T = any>(
    endpoint: string,
    options: RequestOptions = {},
    expectedResponseType: ExpectedResponseType = 'json' // Added parameter with default
): Promise<T> {
    const token = getAuthToken();
    const headers: HeadersInit = {
        ...options.headers,
        // 'Accept': 'application/json', // Accept header might change based on expectedResponseType
    };

    if (expectedResponseType === 'json') {
        headers['Accept'] = 'application/json';
    }
    // For 'blob', the browser will typically set Accept based on context, or you might not need one.
    // Or, you could set it specifically if your API requires it for blobs:
    // else if (expectedResponseType === 'blob') {
    //     headers['Accept'] = 'application/octet-stream'; // Or specific MIME type
    // }


    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    // Extract and format query parameters
    let url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
    if (options.params) {
        const queryString = new URLSearchParams(options.params).toString();
        url = `${url}?${queryString}`;
    }

    // The endpoint with its query string attached — the cache is keyed on the
    // exact URL the caller asked for, not the bare path.
    const method = (options.method ?? 'GET').toUpperCase();
    const offlineEndpoint = options.params
        ? `${endpoint}${endpoint.includes('?') ? '&' : '?'}${new URLSearchParams(options.params).toString()}`
        : endpoint;

    // Already known to be offline: skip the doomed request entirely. A write
    // goes to the queue, a read comes back from cache, and only if neither is
    // possible do we fall through and let fetch produce the real error.
    if (knownOffline()) {
        if (method !== 'GET') {
            const queued = await maybeQueueWrite(method, endpoint, options.body, options.silent);
            if (queued) return queued as T;
        } else {
            const cached = await maybeServeFromCache<T>(offlineEndpoint, expectedResponseType);
            if (cached) return cached;
        }
    }

    // Stringify body if it's an object and Content-Type is not already set to something else
    let body = options.body;
    if (typeof body === 'object' && body !== null && !(body instanceof FormData) && !(headers['Content-Type'] || headers['content-type'])) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(body);
    }


    try {
        const response = await fetch(url, {
            ...options,
            headers,
            body,
        });

        if (response.status === 401) {
            // Parent portal sessions are matricule-based with no JWT — a 401 from
            // a staff-only endpoint must not log the parent out or redirect.
            if (typeof window !== 'undefined' && !getAuthToken() && localStorage.getItem('parentPortal')) {
                throw new Error('Unauthorized');
            }
            // Only end the session when the login itself is bad. Any other 401
            // (a role-restricted endpoint, a freshly deployed route) must not
            // wipe a good login.
            let serverMsg = '';
            try { serverMsg = String((await response.clone().json())?.error ?? ''); } catch { /* non-JSON */ }
            const noToken = !getAuthToken();
            const tokenBad = noToken || TOKEN_REJECTED.test(serverMsg) || !(await sessionStillValid());
            reportSessionNote(tokenBad ? 'logout' : 'kept', endpoint, serverMsg);
            if (!tokenBad) {
                const msg = tr("You don't have access to this, or it is not available right now.");
                if (!options.silent) toast.error(msg, { id: 'api-error' });
                throw new ApiError(msg, 401, { error: serverMsg });
            }
            // Unauthorized — server details ("jwt expired", "invalid token"…) are
            // never useful to the user mid-session.
            clearAuthData();
            toast.error(tr('Your session has expired. Please log in again.'), { id: 'api-error' });
            if (typeof window !== 'undefined') {
                // Ensure this only runs client-side
                window.location.href = '/'; // Redirect to login
            }
            // Throw an error to stop further processing in the calling function
            throw new Error('Unauthorized');
        }

        if (!response.ok) {
            // Handle other errors (4xx, 5xx)
            let serverMessage: unknown;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            let errorBody: any;
            try {
                const errorData = await response.json();
                errorBody = errorData;
                serverMessage = errorData?.message ?? errorData?.error;
            } catch {
                // Non-JSON body (e.g. an HTML error page) — never show it to the user.
            }
            const errorMessage = humanizeServerMessage(serverMessage, response.status);
            if (!options.silent) {
                // A shared toast id keeps repeated/parallel failures from stacking.
                toast.error(errorMessage, { id: 'api-error' });
            }
            throw new ApiError(errorMessage, response.status, errorBody);
        }

        // For 204 No Content or similar, where response.json() would fail
        if (response.status === 204 || response.headers.get("content-length") === "0") {
            return undefined as T;
        }

        // Handle response based on expectedResponseType
        switch (expectedResponseType) {
            case 'blob':
                return response.blob() as Promise<T>;
            case 'text':
                return response.text() as Promise<T>;
            case 'arrayBuffer':
                return response.arrayBuffer() as Promise<T>;
            case 'json':
            default: {
                const json = await response.json();
                // Keep it for the next blackout. Best-effort and non-blocking.
                if (method === 'GET') rememberRead(offlineEndpoint, expectedResponseType, json);
                return json as T;
            }
        }
    } catch (error) {
        // Log network errors or errors from response.json()
        console.error('API Service Error:', error);
        // fetch throws TypeError when the server is unreachable — the raw
        // "Failed to fetch" message means nothing to users. Re-throw with the
        // friendly text so components that toast error.message stay readable.
        if (error instanceof TypeError) {
            // The connection died mid-request. navigator.onLine can still say
            // "online" here (captive portals, a dead uplink), so this is the
            // real detection point, not just a fallback for the check above.
            if (method !== 'GET') {
                const queued = await maybeQueueWrite(method, endpoint, options.body, options.silent);
                if (queued) return queued as T;
            } else {
                const cached = await maybeServeFromCache<T>(offlineEndpoint, expectedResponseType);
                if (cached) return cached;
            }
            const friendly = tr('Could not reach the server. Please check your internet connection and try again.');
            // A silent probe (e.g. "is the AI assistant available?") must never alarm the user:
            // its caller just treats the failure as "not available".
            if (!options.silent) toast.error(friendly, { id: 'api-error' });
            throw new Error(friendly);
        }
        throw error; // Re-throw the error so the calling component can handle it if needed
    }
}

// Export specific methods for convenience
export const apiService = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    get: <T = any>(endpoint: string, options?: Omit<RequestOptions, 'body' | 'method'>, expectedResponseType?: ExpectedResponseType) =>
        request<T>(endpoint, { ...options, method: 'GET' }, expectedResponseType),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    post: <T = any, B = any>(endpoint: string, body: B, options?: Omit<RequestOptions, 'body' | 'method'>, expectedResponseType?: ExpectedResponseType) =>
        request<T>(endpoint, { ...options, method: 'POST', body }, expectedResponseType),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    put: <T = any, B = any>(endpoint: string, body: B, options?: Omit<RequestOptions, 'body' | 'method'>, expectedResponseType?: ExpectedResponseType) =>
        request<T>(endpoint, { ...options, method: 'PUT', body }, expectedResponseType),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete: <T = any>(endpoint: string, options?: Omit<RequestOptions, 'body' | 'method'>, expectedResponseType?: ExpectedResponseType) =>
        request<T>(endpoint, { ...options, method: 'DELETE' }, expectedResponseType),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    patch: <T = any, B = any>(endpoint: string, body: B, options?: Omit<RequestOptions, 'body' | 'method'>, expectedResponseType?: ExpectedResponseType) =>
        request<T>(endpoint, { ...options, method: 'PATCH', body }, expectedResponseType),
};

export default apiService;