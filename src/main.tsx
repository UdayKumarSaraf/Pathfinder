import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { PlatformConfigProvider } from './context/PlatformConfigContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Register Service Worker with auto-update so installed devices stay current in real time
registerSW({
  immediate: true,
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AuthProvider>
      <PlatformConfigProvider>
        <App />
      </PlatformConfigProvider>
    </AuthProvider>
  </ErrorBoundary>
);
