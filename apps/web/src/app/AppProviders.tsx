import { useEffect, type ReactNode } from 'react';
import { LazyMotion, MotionConfig } from 'motion/react';
import { ErrorBoundary } from '../shared/errors/ErrorBoundary';
import { installGlobalErrorLogging } from '../shared/logging/logger';

const loadMotionFeatures = () => import('./motionFeatures').then(m => m.default);

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => installGlobalErrorLogging(), []);
  return (
    <LazyMotion features={loadMotionFeatures}>
      <MotionConfig reducedMotion="user">
        <ErrorBoundary>{children}</ErrorBoundary>
      </MotionConfig>
    </LazyMotion>
  );
}
