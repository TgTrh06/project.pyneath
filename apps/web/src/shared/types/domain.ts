export type View =
  | 'login'
  | 'demo'
  | 'overview'
  | 'expenses'
  | 'vendors'
  | 'audit'
  | 'users'
  | 'settings';

export type AppRoute = {
  view: View;
  section?: string;
  id?: string;
};
