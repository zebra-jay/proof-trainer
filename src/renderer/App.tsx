import React, { useCallback, useEffect, useState } from 'react';
import type { TodayInfo, Settings } from '../shared/api';
import { Today } from './Today';
import { Library } from './Library';
import { Import } from './Import';
import { SettingsView } from './SettingsView';
import { Session } from './Session';
import { Slices } from './Slices';
import { Progress } from './Progress';
import { Diagnostic } from './Diagnostic';
import { Topics } from './Topics';
import { Study } from './Study';

type Tab = 'today' | 'topics' | 'study' | 'diagnostic' | 'progress' | 'library' | 'import' | 'slices' | 'settings';

export function App() {
  const [tab, setTab] = useState<Tab>('study');
  const [session, setSession] = useState(false);
  const [today, setToday] = useState<TodayInfo | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setToday(await window.api.today());
      setSettings(await window.api.getSettings());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (session) {
    return (
      <div className="app">
        <div className="main">
          <div className="wrap">
            <Session
              onExit={() => {
                setSession(false);
                void refresh();
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <div className="nav">
        <span className="brand">Proof Trainer</span>
        {(['today', 'topics', 'study', 'diagnostic', 'progress', 'library', 'import', 'slices', 'settings'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <div className="main">
        <div className="wrap">
          {error && <div className="err">{error}</div>}
          {tab === 'today' && <Today today={today} settings={settings} onStart={() => setSession(true)} goTo={setTab} />}
          {tab === 'topics' && <Topics today={today} onNavigate={setTab} onRefresh={refresh} />}
          {tab === 'study' && <Study onOpenLibrary={() => setTab('library')} onOpenToday={() => setTab('today')} />}
          {tab === 'diagnostic' && <Diagnostic />}
          {tab === 'progress' && <Progress today={today} />}
          {tab === 'library' && <Library onChange={refresh} />}
          {tab === 'import' && <Import onChange={refresh} goTo={setTab} />}
          {tab === 'slices' && <Slices onChange={refresh} />}
          {tab === 'settings' && <SettingsView settings={settings} onSaved={refresh} />}
        </div>
      </div>
    </div>
  );
}
