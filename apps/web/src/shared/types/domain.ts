export type View =
  | 'landing'
  | 'login'
  | 'register'
  | 'demo'
  | 'vendor'
  | 'accountant'
  | 'admin'
  | 'expenses'
  | 'settings';

export type AppRoute = {
  view: View;
  section?: string;
  id?: string;
};
