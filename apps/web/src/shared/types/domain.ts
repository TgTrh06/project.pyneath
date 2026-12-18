export type View =
  | 'landing'
  | 'login'
  | 'register'
  | 'join'
  | 'lobby'
  | 'room'
  | 'inspector'
  | 'tournament'
  | 'settings';

export type AppRoute = { view: View; id?: string };
