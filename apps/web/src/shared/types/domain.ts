export type View =
  | 'landing'
  | 'login'
  | 'register'
  | 'guest'
  | 'onboarding'
  | 'today'
  | 'path'
  | 'board'
  | 'progress'
  | 'coach'
  | 'settings';

export type AppRoute = { view: View; id?: string };
