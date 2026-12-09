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
