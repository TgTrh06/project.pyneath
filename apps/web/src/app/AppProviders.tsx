import { useEffect, type ReactNode } from "react";
import { domMax, LazyMotion, MotionConfig } from "motion/react";
import { ErrorBoundary } from "../shared/errors/ErrorBoundary";
import { installGlobalErrorLogging } from "../shared/logging/logger";

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => installGlobalErrorLogging(), []);
  return (
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="user">
        <ErrorBoundary>{children}</ErrorBoundary>
      </MotionConfig>
    </LazyMotion>
  );
}
