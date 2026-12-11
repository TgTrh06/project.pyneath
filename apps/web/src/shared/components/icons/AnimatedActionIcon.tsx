import { Component, type ReactNode } from 'react';
import UseAnimations from 'react-useanimations';
import type { Animation, Interaction } from 'react-useanimations';
import activity from 'react-useanimations/lib/activity';
import alertTriangle from 'react-useanimations/lib/alertTriangle';
import checkBox from 'react-useanimations/lib/checkBox';
import loading2 from 'react-useanimations/lib/loading2';
import lock from 'react-useanimations/lib/lock';
import playPause from 'react-useanimations/lib/playPause';
import refresh2 from 'react-useanimations/lib/refresh2';
import trash2 from 'react-useanimations/lib/trash2';

export type AnimatedIconName =
  | 'checkBox'
  | 'lock'
  | 'playPause'
  | 'loading2'
  | 'activity'
  | 'alertTriangle'
  | 'trash2'
  | 'refresh2';

const ANIMATIONS: Record<AnimatedIconName, Animation> = {
  checkBox,
  lock,
  playPause,
  loading2,
  activity,
  alertTriangle,
  trash2,
  refresh2,
};

function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

class IconErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function FallbackGlyph({ name, size }: { name: AnimatedIconName; size: number }) {
  const paths: Record<AnimatedIconName, string> = {
    checkBox: 'M5 12.5 9.5 17 19 7',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5v-9Z',
    playPause: 'm7 5 11 7-11 7V5Z',
    loading2: 'M12 3a9 9 0 1 0 9 9',
    activity: 'M3 12h4l3-7 4 14 3-7h4',
    alertTriangle: 'm12 4 9 16H3L12 4Zm0 6v4m0 3h.01',
    trash2: 'M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13',
    refresh2: 'M20 11A8 8 0 1 0 6.3 17.7M20 4v7h-7',
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d={paths[name]} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AnimatedActionIcon({
  name,
  size = 20,
  active,
  autoplay,
  loop,
  interaction,
  label,
}: {
  name: AnimatedIconName;
  size?: number;
  active?: boolean;
  autoplay?: boolean;
  loop?: boolean | number;
  interaction?: Interaction;
  label?: string;
}) {
  const reduced = prefersReducedMotion();
  const isLiveLoop = name === 'loading2' || name === 'activity';
  const resolvedInteraction: Interaction | undefined =
    interaction ?? (isLiveLoop ? (autoplay ? 'loop' : 'hover-replay') : 'click-replay');

  const staticFallback = <FallbackGlyph name={name} size={size} />;

  return (
    <span
      className="animated-action-icon"
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    >
      {reduced ? (
        staticFallback
      ) : (
        <IconErrorBoundary fallback={staticFallback}>
          <UseAnimations
            animation={ANIMATIONS[name]}
            size={size}
            strokeColor="currentColor"
            fillColor="currentColor"
            active={active}
            autoplay={isLiveLoop ? Boolean(autoplay) : false}
            loop={loop ?? (isLiveLoop && Boolean(autoplay))}
            interaction={resolvedInteraction}
          />
        </IconErrorBoundary>
      )}
    </span>
  );
}
