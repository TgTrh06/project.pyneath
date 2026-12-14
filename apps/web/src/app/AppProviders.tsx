import { useEffect, type ReactNode } from "react";
import { domMax, LazyMotion, MotionConfig } from "motion/react";
import { TooltipProvider } from "../shared/components/ui";
import { ErrorBoundary } from "../shared/errors/ErrorBoundary";
import { installGlobalErrorLogging } from "../shared/logging/logger";

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => installGlobalErrorLogging(), []);
  return (
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={180}>
          <ErrorBoundary>{children}</ErrorBoundary>
        </TooltipProvider>
      </MotionConfig>
    </LazyMotion>
  );
}
