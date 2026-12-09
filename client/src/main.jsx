import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import { initPlatformShell, isNative } from './platform';
import { initCapacitorRuntime } from './platform/capacitorInit';
import App from './App';
import './index.css';

initPlatformShell();
void initCapacitorRuntime();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register Exercise Media Service Worker on web (skipped inside native Capacitor shell)
if (!isNative() && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => console.warn('Exercise media SW registration failed:', err));
  });
}
