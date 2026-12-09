import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth.jsx';
import App from './App.jsx';
import { installGlobalErrorHandlers } from './services/systemLogger.js';
import { initAppearance } from './utils/themeCustomizer.js';
import './index.css';

installGlobalErrorHandlers();
initAppearance();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
