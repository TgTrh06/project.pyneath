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
  | 'session'
  | 'settings'
  | 'survey'
  | 'workspace-init';

export type AppRoute = { view: View; id?: string };
