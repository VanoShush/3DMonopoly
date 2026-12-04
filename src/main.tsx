import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import App from './App';
import { useGame } from './store/gameStore';
import './styles.css';

if (import.meta.env.DEV) {
  (
    window as Window & { __VALLEY_GAME__?: typeof useGame }
  ).__VALLEY_GAME__ = useGame;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
