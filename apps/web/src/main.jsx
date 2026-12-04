import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { ErrorBoundary } from './app/ErrorBoundary.jsx';
import { AuthProvider } from './auth/AuthContext.jsx';
import { initUi } from './app/uiTheme.js';
import './styles/prototype.css';
import './styles/app.css';
import './styles/focus.css';

initUi();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
