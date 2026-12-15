import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { clearStoredSession, readVerifiedSession, validatedUser, tokenExpiresAt } from '../utils/session';

export default function useSession(pathname) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [sessionError, setSessionError] = useState('');
    const pending = useRef({ version: 0, controller: null });

    const clearSession = useCallback(() => {
        pending.current.version++;
        pending.current.controller?.abort();
        clearStoredSession(localStorage);
        setUser(null);
        setToken(null);
        setIsLoading(false);
        setSessionError('');
    }, []);

    const refreshSession = useCallback(async ({ quiet = false } = {}) => {
        pending.current.controller?.abort();
        const version = ++pending.current.version;
        const controller = new AbortController();
        pending.current.controller = controller;
        if (!quiet) setIsLoading(true);
        try {
            const session = await readVerifiedSession({
                api: axios, storage: localStorage, signal: controller.signal,
                url: `${import.meta.env.VITE_API_URL}/api/get-user`
            });
            if (controller.signal.aborted || version !== pending.current.version || session.stale) return;
            setUser(session.user);
            setToken(session.token);
            setSessionError('');
        } catch {
            if (controller.signal.aborted || version !== pending.current.version) return;
            setUser(null);
            setToken(null);
            setSessionError('Could not verify your session. Please try again.');
        } finally {
            if (!controller.signal.aborted && version === pending.current.version) setIsLoading(false);
        }
    }, []);

    const updateUser = useCallback(userData => {
        const verified = validatedUser(userData);
        pending.current.version++;
        pending.current.controller?.abort();
        localStorage.setItem('user', JSON.stringify(verified));
        setUser(verified);
        setIsLoading(false);
        setSessionError('');
    }, []);

    const authenticate = useCallback(session => {
        if (typeof session.token !== 'string' || !session.token) throw new Error('Invalid session response.');
        validatedUser(session.user);
        localStorage.setItem('token', session.token);
        setToken(session.token);
        updateUser(session.user);
    }, [updateUser]);

    // Only the first check blocks the page. Later route changes re-verify in the background,
    // so navigating never replaces the current page with a full-screen loader.
    const initialCheckDone = useRef(false);
    useEffect(() => {
        refreshSession({ quiet: initialCheckDone.current });
        initialCheckDone.current = true;
    }, [pathname, refreshSession]);

    useEffect(() => {
        const pendingRequests = pending.current;
        const interceptor = axios.interceptors.response.use(response => response, error => {
            const failedToken = error.config?.headers?.get?.('token') || error.config?.headers?.token;
            if (error.response?.status === 401 && failedToken && failedToken === localStorage.getItem('token')) clearSession();
            else if (error.response?.status === 403 && failedToken && failedToken === localStorage.getItem('token')) refreshSession({ quiet: true });
            return Promise.reject(error);
        });
        const refresh = () => refreshSession({ quiet: true });
        const visible = () => { if (document.visibilityState === 'visible') refresh(); };
        const storageChanged = event => { if (event.key === null || ['token', 'user'].includes(event.key)) refresh(); };
        window.addEventListener('focus', refresh);
        window.addEventListener('storage', storageChanged);
        document.addEventListener('visibilitychange', visible);
        const interval = setInterval(refresh, 60000);
        return () => {
            axios.interceptors.response.eject(interceptor);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('storage', storageChanged);
            document.removeEventListener('visibilitychange', visible);
            clearInterval(interval);
            pendingRequests.controller?.abort();
        };
    }, [clearSession, refreshSession]);

    useEffect(() => {
        const expiresAt = token && tokenExpiresAt(token);
        if (!expiresAt) return;
        let timer;
        const expire = () => {
            const remaining = expiresAt - Date.now();
            if (remaining <= 0) clearSession();
            else timer = setTimeout(expire, Math.min(remaining, 2147483647));
        };
        timer = setTimeout(expire, Math.max(0, Math.min(expiresAt - Date.now(), 2147483647)));
        return () => clearTimeout(timer);
    }, [token, clearSession]);

    return { user, isLoading, sessionError, authenticate, updateUser, clearSession, refreshSession };
}
