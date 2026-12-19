"use client";

import { GoogleGenAI, InteractionWebRTCTransport } from "@google/genai";
import type { LanguageCode, TranscriptEntry } from "./types";

export type LiveConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "speaking"
  | "thinking"
  | "reconnecting"
  | "error";

export interface LiveToolCallPayload {
  callId: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LiveWebRTCCallbacks {
  onStateChange: (state: LiveConnectionState) => void;
  onTranscriptUpdate: (entry: TranscriptEntry) => void;
  onBargeIn: () => void;
  onToolCall: (call: LiveToolCallPayload) => Promise<Record<string, unknown>>;
  onError: (message: string) => void;
}

interface RawLiveEvent {
  event_type?: string;
  transcript_id?: string;
  source?: string;
  transcription_type?: string;
  text?: string;
  status?: string;
  call_id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  error?: { code?: string; message?: string };
}

export class BhashaSetuLiveClient {
  private callbacks: LiveWebRTCCallbacks;
  private audioElement: HTMLAudioElement;
  private mediaStream: MediaStream | null = null;
  private transport: InteractionWebRTCTransport | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private session: any = null;
  private clientAi: GoogleGenAI | null = null;
  private interactionId: string | null = null;
  private authToken: string | null = null;
  private stopped = false;
  private muted = false;
  private lastVideoSentAt = 0;

  constructor(audioElement: HTMLAudioElement, callbacks: LiveWebRTCCallbacks) {
    this.audioElement = audioElement;
    this.callbacks = callbacks;
  }

  async start(language: LanguageCode): Promise<void> {
    this.stopped = false;
    this.callbacks.onStateChange("connecting");

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });

      const res = await fetch("/api/live/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language }),
      });

      const data = await res.json();
      if (!res.ok || !data.interactionId || !data.authToken) {
        throw new Error(data.error || "Could not create Gemini Live session");
      }

      this.interactionId = data.interactionId;
      this.authToken = data.authToken;

      this.clientAi = new GoogleGenAI({ apiKey: this.authToken as string, apiVersion: "v1beta" });
      this.transport = new InteractionWebRTCTransport({
        mediaStream: this.mediaStream as never,
        audioElement: this.audioElement as never,
      });

      await this.connectAndReceiveLoop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to connect live voice session";
      this.callbacks.onStateChange("error");
      this.callbacks.onError(msg);
      this.cleanupTracks();
    }
  }

  private async connectAndReceiveLoop(): Promise<void> {
    if (!this.clientAi || !this.interactionId || !this.transport) return;

    const runLoop = async () => {
      while (!this.stopped) {
        let shouldReconnect = false;
        try {
          this.session = await this.clientAi!.interactions.connect(
            this.interactionId!,
            { transport: this.transport!, api_version: "v1beta" } as never,
            { timeout_ms: 30_000 } as never,
          );
          this.callbacks.onStateChange("connected");

          const activeTranscripts = new Map<
            string,
            { source: "user" | "model"; text: string; timestamp: number }
          >();

          for await (const raw of this.session.receive() as AsyncIterable<RawLiveEvent>) {
            if (this.stopped) break;
            const etype = raw.event_type;

            if (etype === "output.transcript.start" && raw.transcript_id) {
              const source = raw.source === "user" ? "user" : "model";
              activeTranscripts.set(raw.transcript_id, { source, text: "", timestamp: Date.now() });
              if (source === "model") this.callbacks.onStateChange("speaking");
            } else if (etype === "output.transcript.delta" && raw.transcript_id && raw.text) {
              const entry = activeTranscripts.get(raw.transcript_id);
              if (entry && raw.transcription_type !== "interim") {
                entry.text += raw.text;
                this.callbacks.onTranscriptUpdate({
                  id: raw.transcript_id,
                  source: entry.source,
                  text: entry.text,
                  timestamp: entry.timestamp,
                  isFinal: false,
                });
              }
            } else if (etype === "output.transcript.stop" && raw.transcript_id) {
              const entry = activeTranscripts.get(raw.transcript_id);
              if (entry && entry.text.trim()) {
                this.callbacks.onTranscriptUpdate({
                  id: raw.transcript_id,
                  source: entry.source,
                  text: entry.text.trim(),
                  timestamp: entry.timestamp,
                  isFinal: true,
                });
              }
              activeTranscripts.delete(raw.transcript_id);
            } else if (etype === "output.interrupted") {
              this.callbacks.onBargeIn();
              this.callbacks.onStateChange("connected");
            } else if (etype === "interaction.status_update") {
              if (raw.status === "idle") this.callbacks.onStateChange("connected");
              else if (raw.status === "in_progress") this.callbacks.onStateChange("speaking");
              else if (raw.status === "requires_action") this.callbacks.onStateChange("thinking");
            } else if (etype === "function_call" && raw.call_id && raw.name) {
              this.callbacks.onStateChange("thinking");
              const callId = raw.call_id;
              const fnName = raw.name;
              const args = raw.arguments ?? {};

              this.callbacks
                .onToolCall({ callId, name: fnName, args })
                .then(async (result) => {
                  if (!this.stopped && this.session) {
                    await this.session.send({
                      event_type: "function_result",
                      call_id: callId,
                      name: fnName,
                      is_error: false,
                      result,
                    });
                  }
                })
                .catch(async (toolErr) => {
                  if (!this.stopped && this.session) {
                    await this.session.send({
                      event_type: "function_result",
                      call_id: callId,
                      name: fnName,
                      is_error: true,
                      result: { error: toolErr instanceof Error ? toolErr.message : "Tool failed" },
                    });
                  }
                });
            } else if (etype === "interaction.requires_reconnection") {
              shouldReconnect = true;
              this.callbacks.onStateChange("reconnecting");
              try {
                this.session?.detach?.();
              } catch {}
              break;
            } else if (etype === "interaction.completed" || etype === "interaction.cancelled") {
              this.stopped = true;
              break;
            } else if (etype === "error") {
              this.callbacks.onError(raw.error?.message || "Live stream error");
              this.callbacks.onStateChange("error");
              return;
            }
          }
        } catch (err) {
          if (!this.stopped) {
            this.callbacks.onError(err instanceof Error ? err.message : "WebRTC connection lost");
            this.callbacks.onStateChange("error");
          }
          return;
        }
        if (!shouldReconnect || this.stopped) break;
      }
    };

    void runLoop();
  }

  async sendVideoFrameFromCanvas(sourceCanvas: HTMLCanvasElement): Promise<void> {
    if (this.stopped || !this.session) return;
    const now = Date.now();
    if (now - this.lastVideoSentAt < 1000) return;

    try {
      const targetMaxWidth = 640;
      const scale = Math.min(1, targetMaxWidth / Math.max(1, sourceCanvas.width));
      const w = Math.round(sourceCanvas.width * scale);
      const h = Math.round(sourceCanvas.height * scale);

      const offscreen = document.createElement("canvas");
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(sourceCanvas, 0, 0, w, h);

      let quality = 0.62;
      let base64 = offscreen.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
      if (base64.length > 52_000) {
        quality = 0.42;
        base64 = offscreen.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
      }
      if (!base64 || base64.length > 60_000) return;

      this.lastVideoSentAt = now;
      await this.session.send({
        event_type: "input.video.append",
        mime_type: "image/jpeg",
        data: base64,
      });
    } catch {}
  }

  async sendTextTurn(text: string): Promise<void> {
    if (this.stopped || !this.session) return;
    try {
      await this.session.send(text);
    } catch {}
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.transport && typeof this.transport.setAudioEnabled === "function") {
      this.transport.setAudioEnabled(!muted);
    } else if (this.mediaStream) {
      for (const track of this.mediaStream.getAudioTracks()) track.enabled = !muted;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  async stop(): Promise<void> {
    this.stopped = true;
    try {
      if (this.session?.complete) {
        await Promise.race([
          this.session.complete(),
          new Promise((resolve) => setTimeout(resolve, 1200)),
        ]);
      }
    } catch {} finally {
      this.session = null;
      this.transport = null;
      this.cleanupTracks();
      this.callbacks.onStateChange("idle");
    }
  }

  private cleanupTracks(): void {
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) track.stop();
      this.mediaStream = null;
    }
  }
}
