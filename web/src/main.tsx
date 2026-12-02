import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/phone.css';
import './styles/help-panel.css';
import './styles/hood.css';
import { App } from './App';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
