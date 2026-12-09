// 1.2.0 (Phase 7): „100% lokal“-Status-Chip – zeigt ehrlich, ob Jarvis lokal oder über Cloud denkt.
// Klick schaltet „Nur lokal“ (Betriebsart offline) an/aus.
import { useEffect, useState } from 'react';
import type { LocalStatus } from '../../shared/localStatus';
import type { AiMode } from '../../shared/types';

interface Props {
  aiMode: AiMode;
  onToggleLocalOnly: (localOnly: boolean) => void;
}

export function LocalStatusChip({ aiMode, onToggleLocalOnly }: Props) {
  const [status, setStatus] = useState<LocalStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await window.jarvis.localStatus();
      if (alive && r.ok && r.value) setStatus(r.value);
    };
    void load();
    const id = window.setInterval(() => void load(), 10000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [aiMode]);

  const localOnly = aiMode === 'offline';
  const color = status?.chipColor === 'green' ? '#34d399' : status?.chipColor === 'red' ? '#f87171' : '#38bdf8';

  return (
    <button
      className="wake-pill"
      style={{ borderColor: color, color }}
      onClick={() => onToggleLocalOnly(!localOnly)}
      title={
        (status?.honestNote ?? 'Status wird geprüft …') +
        (localOnly ? ' Klick: Cloud wieder erlauben.' : ' Klick: Nur lokal – nichts verlässt den Laptop.')
      }
      aria-label={`Gehirn-Status: ${status?.chipText ?? 'wird geprüft'}. Klicken schaltet Nur-lokal ${localOnly ? 'aus' : 'an'}.`}
    >
      {status?.chipText ?? '⏳ Gehirn-Status …'}
    </button>
  );
}
