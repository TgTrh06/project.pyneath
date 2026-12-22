import { useEffect, useState } from 'react';
import type { AuthSession } from '../../shared/auth/auth';

export function useSidebarState(session: AuthSession, detailId?: string) {
  const key = `pyneath.sidebar:${session.organizationId}:${session.subject}`;
  const [preference, setPreference] = useState<boolean | null>(() => {
    try {
      const value = localStorage.getItem(key);
      return value === 'compact' ? true : value === 'expanded' ? false : null;
    } catch {
      return null;
    }
  });
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1200);
  const [expandedDetail, setExpandedDetail] = useState<string>();
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    const resize = () => {
      setNarrow(window.innerWidth < 1200);
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => setExpandedDetail(undefined), [detailId]);

  const compact = detailId ? expandedDetail !== detailId : preference ?? narrow;
  function toggle() {
    if (detailId) {
      setExpandedDetail(compact ? detailId : undefined);
      return;
    }
    setPreference(!compact);
    try {
      localStorage.setItem(key, compact ? 'expanded' : 'compact');
    } catch {
      // Keep the session preference when storage is unavailable.
    }
  }
  return { compact, toggle, mobileOpen, setMobileOpen };
}
