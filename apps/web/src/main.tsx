import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { AppProviders } from './app/AppProviders';
import './index.css';
import { initializeLocale } from './shared/i18n';
import { initializeTheme } from './shared/theme/theme';

initializeTheme();
initializeLocale();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
);
