import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles/global.css';
import './i18n';
import { SettingsProvider } from './store/SettingsContext';
import { RecordsProvider } from './store/RecordsContext';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename="/games">
      <SettingsProvider>
        <RecordsProvider>
          <App />
        </RecordsProvider>
      </SettingsProvider>
    </BrowserRouter>
  </StrictMode>,
);
