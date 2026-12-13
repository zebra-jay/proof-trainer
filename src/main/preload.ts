import { contextBridge, ipcRenderer } from 'electron';
import type { Api } from '../shared/api';

// Kept self-contained (type-only import above) so the preload works with the sandbox on.
// A test checks this list against API_METHODS.
const METHODS: Array<keyof Api> = [
  'getSettings',
  'saveSettings',
  'getLearnerPreferences',
  'saveLearnerPreferences',
  'listProblems',
  'getCoverage',
  'setCoverageAlias',
  'removeCoverageAlias',
  'getDiagnostic',
  'startDiagnostic',
  'submitDiagnosticResult',
  'cancelDiagnostic',
  'listSlices',
  'activateSlice',
  'retireSlice',
  'listSubjects',
  'addSubject',
  'addProblem',
  'deleteProblem',
  'today',
  'startAttempt',
  'submitPlan',
  'sendMessage',
  'requestHint',
  'pollStuck',
  'submitSolution',
  'finishAttempt',
  'pickPdf',
  'previewImport',
  'previewProblemJson',
  'commitProblemJson',
  'commitImport',
];

const api = Object.fromEntries(METHODS.map((m) => [m, (...args: unknown[]) => ipcRenderer.invoke(`api:${m}`, ...args)]));
contextBridge.exposeInMainWorld('api', api);
