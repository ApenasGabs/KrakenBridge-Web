export interface BrowserLiveTab {
  id: string;
  browserId: string | null;
  title: string;
  url: string;
  running: boolean;
  startedOn: number | null;
  timeAliveMs: number | null;
}

export interface BrowserLiveFrameMetadata {
  deviceWidth: number;
  deviceHeight: number;
  pageScaleFactor: number;
  scrollOffsetX: number;
  scrollOffsetY: number;
  timestamp: number;
}

export interface BrowserLiveFrame {
  targetId: string;
  url: string;
  title: string;
  data: string;
  mimeType: 'image/jpeg';
  metadata: BrowserLiveFrameMetadata;
  capturedAt: number;
  isLastSnapshot?: boolean;
}

export interface BrowserLiveHistoryEntry {
  targetId: string;
  url: string;
  title: string;
  seenAt: number;
}

export interface BrowserLiveSessionsResponse {
  available: boolean;
  browserlessConfigured: boolean;
  tabs: BrowserLiveTab[];
  activeTargetId: string | null;
  lastFrame: BrowserLiveFrame | null;
  history: BrowserLiveHistoryEntry[];
  error?: string;
}

export type BrowserLiveStreamState =
  | 'connecting'
  | 'streaming'
  | 'idle'
  | 'unavailable'
  | 'error';

export interface BrowserLiveStatusPayload {
  state: BrowserLiveStreamState;
  activeTargetId: string | null;
  message: string;
  tabCount: number;
}

export type BrowserLiveStreamEvent =
  | { type: 'sessions'; data: BrowserLiveSessionsResponse }
  | { type: 'frame'; data: BrowserLiveFrame }
  | { type: 'status'; data: BrowserLiveStatusPayload };

export interface BrowserLiveStreamOptions {
  targetId?: string | null;
  quality?: number;
  maxWidth?: number;
  maxHeight?: number;
}

export type BrowserLiveMouseButton = 'left' | 'right' | 'middle';

export type BrowserLiveSpecialKey =
  | 'Enter'
  | 'Backspace'
  | 'Tab'
  | 'Escape'
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'Delete'
  | 'Home'
  | 'End'
  | 'PageUp'
  | 'PageDown'
  | 'Space';

export type BrowserLiveInputAction =
  | { type: 'click'; x: number; y: number; button?: BrowserLiveMouseButton }
  | { type: 'dblclick'; x: number; y: number; button?: BrowserLiveMouseButton }
  | { type: 'wheel'; x: number; y: number; deltaX: number; deltaY: number }
  | { type: 'text'; text: string }
  | { type: 'key'; key: BrowserLiveSpecialKey }
  | { type: 'navigate'; url: string }
  | { type: 'back' }
  | { type: 'reload' };

export interface BrowserLiveInputResult {
  ok: boolean;
  targetId: string;
  actionType: BrowserLiveInputAction['type'];
  error?: string;
}

