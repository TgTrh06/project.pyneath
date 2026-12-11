import type { SVGProps } from 'react';

export type StaticIconName =
  | 'home'
  | 'return'
  | 'projects'
  | 'dag'
  | 'planner'
  | 'habits'
  | 'assistant'
  | 'dashboard'
  | 'camps'
  | 'pacts'
  | 'memory'
  | 'settings'
  | 'menu'
  | 'account'
  | 'logout'
  | 'play'
  | 'upload'
  | 'check'
  | 'undo'
  | 'sparkle'
  | 'clock'
  | 'shield'
  | 'arrowRight';

const iconPaths: Record<Exclude<StaticIconName, 'account'>, string> = {
  home: 'M3 11 12 3l9 8M5 10v11h14V10M9 21v-7h6v7',
  return: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 0 12',
  projects: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',
  dag: 'M5 6h4v4H5V6Zm10 8h4v4h-4v-4Zm0-8h4v4h-4V6ZM9 8h6m-6 0c2.5 0 2.5 8 6 8',
  planner: 'M5 5h14v16H5zM8 2v6m8-6v6M5 10h14M9 14h2m4 0h2m-8 4h2m4 0h2',
  habits: 'M9 11l3 3L20 6M4 12a8 8 0 1 0 16 0',
  assistant: 'M4 6h16v10H8l-4 4V6Zm5 4h6m-6 3h4',
  dashboard: 'M4 20V4m0 16h16M8 16v-5m4 5V7m4 9v-8',
  camps: 'm12 3-9 18h18L12 3ZM12 12l-5 9m5-9 5 9',
  pacts: 'M16 11a4 4 0 1 0-8 0m12 9a6 6 0 0 0-12 0M5 20a5 5 0 0 1 3-4.6',
  memory: 'M5 3h14v18l-7-4-7 4V3Z',
  settings: 'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  play: 'm7 5 12 7-12 7V5Z',
  upload: 'M12 16V4m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  check: 'M5 12.5 9.5 17 19 7',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  sparkle: 'M12 3v3m0 12v3M3 12h3m12 0h3M6.3 6.3l2.1 2.1m7.2 7.2 2.1 2.1M17.7 6.3l-2.1 2.1M8.4 15.6l-2.1 2.1',
  clock: 'M12 6v6l4 2m5-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  shield: 'M12 3 4 6v6c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V6l-8-3Z',
  arrowRight: 'M5 12h14m-5-5 5 5-5 5',
};

export function StaticIcon({
  name,
  size = 20,
  ...rest
}: { name: StaticIconName; size?: number } & Omit<SVGProps<SVGSVGElement>, 'width' | 'height'>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...rest}>
      {name === 'account' ? (
        <>
          <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.6" />
          <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : (
        <path
          d={iconPaths[name]}
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
