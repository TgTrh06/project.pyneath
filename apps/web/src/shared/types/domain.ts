export type View =
  | 'landing'
  | 'login'
  | 'register'
  | 'demo'
  | 'vendor'
  | 'accountant'
  | 'admin'
  | 'settings';

export type AppRoute = {
  view: View;
  section?: string;
  id?: string;
};
