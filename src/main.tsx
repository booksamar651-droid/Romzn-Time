import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __applySwUpdate?: () => Promise<void>;
  }
}

if ('serviceWorker' in navigator) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('noor:sw-update-ready'));
    },
  });
  window.__applySwUpdate = async () => {
    await updateSW(true);
  };
}

createRoot(document.getElementById('root')!).render(<App />);
