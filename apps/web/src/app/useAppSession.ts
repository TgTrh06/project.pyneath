import { useEffect, useRef, useState } from 'react';
import {
  getDefaultViewForRole,
  initializeAuth,
  logout,
  subscribeToAuth,
  type AuthSession,
} from '../shared/auth/auth';
import { pushToast } from '../shared/components/toast/toastStore';
import { useHashRouter } from './router';

const PUBLIC_VIEWS = new Set(['landing', 'login', 'register', 'demo']);

/** Owns session initialization, intended destination and account-navigation transitions. */
export function useAppSession() {
  const pendingRoute = useRef<string | null>(null);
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

  useEffect(() => {
    if (!session && !PUBLIC_VIEWS.has(route.view)) {
      pendingRoute.current = route.id ? `${route.view}/${route.id}` : route.view;
    }
    if (route.view === 'landing') pendingRoute.current = null;
  }, [route, session]);

  const signOut = () =>
    void logout()
      .then(() => {
        pendingRoute.current = null;
        navigate('landing');
      })
      .catch(() => {
        const msg = 'Chưa thể đăng xuất.';
        setNotice(msg);
        pushToast(msg, 'error');
      });

  const retryConnection = () => setRetry(value => value + 1);

  const authenticated = (preferredDestination?: string) => {
    setNotice('');
    const fallback = getDefaultViewForRole(session?.role);
    const destination = preferredDestination ?? pendingRoute.current ?? fallback;
    pendingRoute.current = null;
    navigate(destination);
  };

  const notify = (text: string) => {
    if (text) pushToast(text);
  };

  return { route, navigate, session, checking, notice, setNotice, notify, signOut, retryConnection, authenticated };
}
