export type View =
  | 'landing'
  | 'login'
  | 'register'
  | 'return'
  | 'projects'
  | 'planner'
  | 'habits'
  | 'assistant'
  | 'dashboard'
  | 'camps'
  | 'camp'
  | 'pact'
  | 'pacts'
  | 'session'
  | 'memory'
  | 'settings'
  | 'invite';

export type AppRoute = { view: View; id?: string };
