export type View =
  | 'landing'
  | 'login'
  | 'register'
  | 'guest'
  | 'studio'
  | 'instructor'
  | 'benchmarks'
  | 'settings';

export type AppRoute = { view: View; id?: string };
