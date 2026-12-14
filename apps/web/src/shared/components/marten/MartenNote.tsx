import type { ReactNode } from 'react';
import { MartenIllustration, type IllustrationPose } from './MartenIllustration';

export function MartenNote({ children, pose = 'sit' }: { children: ReactNode; pose?: IllustrationPose }) {
  return (
    <div className="my-3 flex items-center gap-3">
      <MartenIllustration className={`shrink-0 pointer-events-none marten-note__figure--${pose}`} pose={pose} />
      <p className="m-0 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        <span className="mb-0.5 block text-xs font-bold tracking-wide text-chestnut">Marten</span>
        {children}
      </p>
    </div>
  );
}
