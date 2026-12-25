export type View =
  | 'login'
  | 'demo'
  | 'overview'
  | 'expenses'
  | 'review-queue'
  | 'fraud-center'
  | 'reports'
  | 'vendor-submit'
  | 'vendor-statements'
  | 'notifications'
  | 'guide'
  | 'vendors'
  | 'audit'
  | 'users'
  | 'settings';

export type AppRoute = {
  view: View;
  section?: string;
  id?: string;
};
