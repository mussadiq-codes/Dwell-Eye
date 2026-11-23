import { SETTINGS } from './config';

export type TrackingMessage = {
  type: 'session_ready' | 'tracking' | 'fit_result' | 'validation_result' | 'error' | 'reset_ok';
  session_id?: string; seq?: number; timestamp_ms?: number;
  pose?: { pitch: number; yaw: number; roll: number } | null;
  gaze?: [number, number] | null; valid?: boolean;
  calibration_version?: number; train_rmse?: number;
  passed?: boolean; mean_error?: number; max_error?: number; reason?: string; operation?: string;
  point_errors?: number[]; point_errors_px?: number[]; mean_error_px?: number; max_error_px?: number;
  model_method?: string; cv_rmse?: number; recommendation?: string;
};

export class NumericalConnection {
  private socket: WebSocket | null = null;
  private seq = 0;
  readonly sessionId = crypto.randomUUID();
  onMessage: (m: TrackingMessage) => void = () => undefined;
  onDisconnect: () => void = () => undefined;
  ready = false;

  async open(): Promise<void> {
    const url = SETTINGS.backendUrl;
    if (location.protocol === 'https:' && url.startsWith('ws://')) {
      throw new Error('HTTPS requires a secure wss:// backend.');
    }
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url); this.socket = socket;
      let settled = false;
      socket.onopen = () => {
        this.send('init', {consent: true, viewport: {width: innerWidth, height: innerHeight}});
      };
      socket.onmessage = event => {
        let msg: TrackingMessage;
        try { msg = JSON.parse(event.data) as TrackingMessage; } catch { return; }
        if (msg.session_id && msg.session_id !== this.sessionId) return;
        if (msg.type === 'session_ready') {
          this.ready = true;
          if (!settled) { settled = true; resolve(); }
        }
        if (msg.type === 'error' && !settled) { settled = true; reject(new Error(msg.reason || 'Backend initialization failed')); }
        this.onMessage(msg);
      };
      socket.onerror = () => { if (!settled) { settled = true; reject(new Error('Cannot connect to the local tracking backend. Start FastAPI first.')); } };
      socket.onclose = () => {
        this.ready = false;
        if (!settled) { settled = true; reject(new Error('The tracking backend closed the connection.')); }
        this.onDisconnect();
      };
    });
  }

  send(type: string, data: Record<string, unknown> = {}): number {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return -1;
    if (this.socket.bufferedAmount > 30_000) return -1; // no unbounded frame queue
    const seq = ++this.seq;
    this.socket.send(JSON.stringify({type, seq, session_id: this.sessionId, timestamp_ms: performance.now(), ...data}));
    return seq;
  }
  close(): void {
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    if (socket) { socket.onclose = null; socket.close(1000, 'Tracking stopped'); }
  }
}
