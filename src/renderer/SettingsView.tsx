import React, { useEffect, useState } from 'react';
import type { Settings } from '../shared/api';

export function SettingsView({ settings, onSaved }: { settings: Settings | null; onSaved: () => void }) {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [budget, setBudget] = useState(60);
  const [cap, setCap] = useState(15);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setModel(settings.model);
      setBudget(settings.budgetMinutes);
      setCap(settings.stuckCapMinutes);
    }
  }, [settings]);

  async function save() {
    try {
      await window.api.saveSettings({ apiKey: apiKey || undefined, model, budgetMinutes: budget, stuckCapMinutes: cap });
      setApiKey('');
      setMsg('Saved.');
      onSaved();
    } catch (e) {
      setMsg((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  }

  return (
    <>
      <h1>Settings</h1>
      <p className="sub">The key is optional. Scheduling, spaced repetition, offline hints and self-grading work without it. A key enables Socratic chat, PDF extraction and automated proof judging. Updates are checked automatically against GitHub Releases and downloaded updates install when you quit. Everything is stored on this computer; the key is only sent to Anthropic.</p>
      <div className="card">
        <label>Anthropic API key {settings?.apiKeySet && <span className="pill">set</span>}</label>
        <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={settings?.apiKeySet ? 'Leave blank to keep the current key' : 'sk-ant-…'} />
        <label>Model</label>
        <input value={model} onChange={(e) => setModel(e.target.value)} />
        <label>Daily budget (minutes)</label>
        <input type="number" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
        <label>Stuck cap (minutes without progress before a hint is raised)</label>
        <input type="number" value={cap} onChange={(e) => setCap(Number(e.target.value))} />
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn" onClick={save}>Save</button>
          {msg && <span className="sub" style={{ margin: 0 }}>{msg}</span>}
        </div>
      </div>
    </>
  );
}
