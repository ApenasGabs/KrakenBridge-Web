import type { ModelOption } from '../types';

export const DEFAULT_AGY_MODEL = 'gemini-4-hydrogen-high';

export const DEFAULT_MODEL_OPTIONS: ModelOption[] = [
  // Google Antigravity (AGY)
  { id: 'gemini-4-hydrogen-high', name: 'Gemini 4 Hydrogen (High)', agent: 'antigravity' },
  { id: 'gemini-4-hydrogen-medium', name: 'Gemini 4 Hydrogen (Medium)', agent: 'antigravity' },
  { id: 'gemini-4-hydrogen-low', name: 'Gemini 4 Hydrogen (Low)', agent: 'antigravity' },
  { id: 'gemini-4-neon-high', name: 'Gemini 4 Neon (High)', agent: 'antigravity' },
  { id: 'gemini-4-neon-medium', name: 'Gemini 4 Neon (Medium)', agent: 'antigravity' },
  { id: 'gemini-4-neon-low', name: 'Gemini 4 Neon (Low)', agent: 'antigravity' },
  { id: 'gemini-4-carbon-high', name: 'Gemini 4 Carbon (High)', agent: 'antigravity' },
  { id: 'gemini-4-carbon-medium', name: 'Gemini 4 Carbon (Medium)', agent: 'antigravity' },
  { id: 'claude-opus-5-5-high', name: 'Claude Opus 5.5 High', agent: 'antigravity' },
  { id: 'claude-sonnet-5-5-high', name: 'Claude Sonnet 5.5 High', agent: 'antigravity' },
  // Claude Code CLI
  { id: 'claude-3-7-sonnet-20250219', name: 'Claude 3.7 Sonnet', agent: 'claude' },
  { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', agent: 'claude' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5 (CLI)', agent: 'claude' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5 (CLI)', agent: 'claude' },
  { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', agent: 'claude' }
];
