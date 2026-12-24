import { useCallback, useEffect, useRef, useState } from 'react';
import {
  initializeAuth,
  logout,
  subscribeToAuth,
  type AuthSession,
} from '../shared/auth/auth';
import { clearToasts, pushToast } from '../shared/components/toast/toastStore';
import { canOpenRoute, getDefaultHashForRole, useHashRouter } from './router';

const PUBLIC_VIEWS = new Set(['landing', 'login', 'register', 'demo']);

/** Owns session initialization, intended destination and account-navigation transitions. */
export function useAppSession() {
  // Keep the full destination in the hash during sign-in. Only its owner lives in memory.
  const previousOwner = useRef<string | null>(null);
  const { route, navigate } = useHashRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAuth(setSession);
    setChecking(true);
    void initializeAuth()
      .then(value => {
        if (active) {
          setSession(value);
          setNotice('');
        }
      })
      .catch(() => setNotice('Chưa thể kết nối dịch vụ tài khoản.'))
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [retry]);

  const owner = session && JSON.stringify([session.organizationId, session.subject, session.role]);
  const switched = !!owner && previousOwner.current !== null && previousOwner.current !== owner;
  const denied = !!session && !PUBLIC_VIEWS.has(route.view) && !canOpenRoute(session.role, route);
  const redirect = !!session && (switched || denied || route.view === 'login' || route.view === 'register');

  useEffect(() => {
    if (checking) return;
    if (!session || switched) clearToasts();
    if (!session) return;
    previousOwner.current = owner;
    if (redirect) {
      let destination = getDefaultHashForRole(session.role);
      if (session.role === 'admin') {
        try {
          if (localStorage.getItem('verune.workspace:' + owner) === 'approval') destination = 'expenses';
        } catch { /* Use the default workspace if storage is unavailable. */ }
      }
      navigate(destination, true);
      if (denied || switched) pushToast('Đã chuyển về trang làm việc phù hợp với tài khoản hiện tại.', 'info');
    }
  }, [session, checking, owner, redirect, denied, switched, navigate]);

  useEffect(() => {
    if (!session || session.role !== 'admin' || route.view !== 'admin' || redirect) return;
    const space = ['metrics', 'audit', 'master-data', 'users'].includes(route.section ?? '') ? 'management' : 'approval';
    try { localStorage.setItem('verune.workspace:' + owner, space); } catch { /* Session navigation still works. */ }
  }, [session, route.view, route.section, owner, redirect]);

  const signOut = () =>
    void logout()
      .then(() => {
        previousOwner.current = null;
        navigate('landing');
      })
      .catch(() => {
        const msg = 'Chưa thể đăng xuất.';
        setNotice(msg);
        pushToast(msg, 'error');
      });

  const retryConnection = () => setRetry(value => value + 1);

  const authenticated = () => setNotice('');

  const notify = useCallback((text: string) => {
    if (text) pushToast(text);
  }, []);

  return { route, navigate, session, checking: checking || redirect, notice, setNotice, notify, signOut, retryConnection, authenticated };
}
