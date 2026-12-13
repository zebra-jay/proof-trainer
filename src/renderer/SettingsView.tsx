import React, { useEffect, useState } from 'react';
import type { Settings } from '../shared/api';
import { DEFAULT_LEARNER_PREFERENCES, type LearnerPreferences } from '../core/learner-preferences';

export function SettingsView({ settings, onSaved }: { settings: Settings | null; onSaved: () => void }) {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [budget, setBudget] = useState(60);
  const [cap, setCap] = useState(15);
  const [msg, setMsg] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<LearnerPreferences>(DEFAULT_LEARNER_PREFERENCES);
  const [interestsText, setInterestsText] = useState(DEFAULT_LEARNER_PREFERENCES.topicInterests.join('\\n'));
  const [avoidancesText, setAvoidancesText] = useState('');
  const [preferenceMsg, setPreferenceMsg] = useState<string | null>(null);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);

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

  useEffect(() => {
    void window.api.getLearnerPreferences().then((saved) => {
      setPreferences(saved);
      setInterestsText(saved.topicInterests.join('\\n'));
      setAvoidancesText(saved.topicAvoidances.join('\\n'));
      setPreferencesLoaded(true);
    }).catch((e) => {
      setPreferenceMsg((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      setPreferencesLoaded(true);
    });
  }, []);

  async function savePreferences() {
    try {
      const saved = await window.api.saveLearnerPreferences({
        ...preferences,
        topicInterests: interestsText.split('\\n'),
        topicAvoidances: avoidancesText.split('\\n'),
      });
      setPreferences(saved);
      setInterestsText(saved.topicInterests.join('\\n'));
      setAvoidancesText(saved.topicAvoidances.join('\\n'));
      setPreferenceMsg('Preferences saved.');
    } catch (e) {
      setPreferenceMsg((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  }

  function updatePreference<K extends keyof LearnerPreferences>(key: K, value: LearnerPreferences[K]) {
    setPreferences((current) => ({ ...current, [key]: value }));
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

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Teaching preferences</h2>
        <p className="sub">
          These settings shape explanations and the mix of practice. They are soft preferences only:
          they never establish mathematical knowledge, mastery, or prerequisites, and topic interests are not a fixed curriculum.
        </p>
        {!preferencesLoaded ? <p className="sub">Loading preferences…</p> : <>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <label className="grow">Explanation depth
              <select value={preferences.explanationDepth} onChange={(e) => updatePreference('explanationDepth', e.target.value as LearnerPreferences['explanationDepth'])}>
                <option value="concise">Concise</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option>
              </select>
            </label>
            <label className="grow">Theory timing
              <select value={preferences.theoryTiming} onChange={(e) => updatePreference('theoryTiming', e.target.value as LearnerPreferences['theoryTiming'])}>
                <option value="just_in_time">Just in time</option><option value="brief_context">Brief context first</option><option value="deeper_when_needed">Deeper when needed</option>
              </select>
            </label>
          </div>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
            <label className="grow">Hint style
              <select value={preferences.hintStyle} onChange={(e) => updatePreference('hintStyle', e.target.value as LearnerPreferences['hintStyle'])}>
                <option value="focused_questions">Focused questions</option><option value="direct_hints">Direct hints</option><option value="worked_examples">Worked examples</option>
              </select>
            </label>
            <label className="grow">Problem variety
              <select value={preferences.problemVariety} onChange={(e) => updatePreference('problemVariety', e.target.value as LearnerPreferences['problemVariety'])}>
                <option value="broad_mix">Broad mix</option><option value="balanced">Balanced</option><option value="focused">Focused topic block</option>
              </select>
            </label>
          </div>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
            <label className="grow">Repetition
              <select value={preferences.repetition} onChange={(e) => updatePreference('repetition', e.target.value as LearnerPreferences['repetition'])}>
                <option value="targeted_only">Targeted repair / retention</option><option value="balanced">Balanced</option><option value="frequent">Frequent practice</option>
              </select>
            </label>
            <label className="grow">Challenge emphasis
              <select value={preferences.challengeEmphasis} onChange={(e) => updatePreference('challengeEmphasis', e.target.value as LearnerPreferences['challengeEmphasis'])}>
                <option value="balanced">Balanced</option><option value="strategic">Strategic demand</option><option value="technical">Technical demand</option>
              </select>
            </label>
          </div>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
            <label className="grow">Topic interests (one per line)
              <textarea rows={3} value={interestsText} onChange={(e) => setInterestsText(e.target.value)} placeholder="Real analysis&#10;Algebra&#10;Graph theory" />
            </label>
            <label className="grow">Topics to de-emphasize (one per line)
              <textarea rows={3} value={avoidancesText} onChange={(e) => setAvoidancesText(e.target.value)} placeholder="Topics you would prefer to see less often" />
            </label>
          </div>
          <div style={{ marginTop: 12 }}>
            <label className="row"><input type="checkbox" checked={preferences.explainLoadBearingMoves} onChange={(e) => updatePreference('explainLoadBearingMoves', e.target.checked)} /> Explain why important proof steps are needed</label>
            <label className="row"><input type="checkbox" checked={preferences.showProofDependencyMaps} onChange={(e) => updatePreference('showProofDependencyMaps', e.target.checked)} /> Show proof dependency maps</label>
            <label className="row"><input type="checkbox" checked={preferences.encourageBlankPageReconstruction} onChange={(e) => updatePreference('encourageBlankPageReconstruction', e.target.checked)} /> Encourage blank-page reconstruction after worked examples</label>
          </div>
          <label style={{ marginTop: 12 }}>Additional teaching preferences
            <textarea rows={4} value={preferences.additionalNotes} onChange={(e) => updatePreference('additionalNotes', e.target.value)} placeholder="Optional preferences about examples, pacing, notation, or exposition." />
          </label>
          <div className="row" style={{ marginTop: 14, gap: 12 }}>
            <button className="btn" onClick={savePreferences}>Save teaching preferences</button>
            {preferenceMsg && <span className="sub" style={{ margin: 0 }}>{preferenceMsg}</span>}
          </div>
        </>}
      </div>
    </>
  );
}
