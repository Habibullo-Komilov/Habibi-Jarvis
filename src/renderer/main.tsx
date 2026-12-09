import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './theme.css';

// Fehler der Oberfläche ins Protokoll (jarvis.log) – nur die Fehlermeldung, keine Inhalte
const report = (m: unknown) => {
  try {
    window.jarvis?.uiError(m instanceof Error ? `${m.name}: ${m.message}` : String(m));
  } catch {
    /* nie selbst abstürzen */
  }
};
window.addEventListener('error', (e) => report(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => report(e.reason));

/** Fängt Abstürze der Oberfläche ab: kurze Meldung statt schwarzem Bildschirm, dann neu laden. */
class SafetyNet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    report(error);
    setTimeout(() => location.reload(), 3000);
  }
  render() {
    if (this.state.failed)
      return (
        <div style={{ color: '#4dc3ff', background: '#000', height: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'sans-serif', fontSize: 18 }}>
          Ein Fehler ist aufgetreten – Jarvis startet die Oberfläche gleich neu …
        </div>
      );
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <SafetyNet>
    <App />
  </SafetyNet>
);
