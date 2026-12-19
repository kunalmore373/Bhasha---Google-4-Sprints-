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

/**
 * Browser WebRTC client for Gemini Live Interactions API (gemini-live-1).
 * Uses native WebRTC audio RTP with hardware Acoustic Echo Cancellation (AEC)
 * + 1 FPS JPEG video frames streamed over the "events" DataChannel so switching
 * between real smartphone camera and Virtual Demo Forms requires zero renegotiation.
 */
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
      // 1. Request microphone with hardware AEC so speaker voice never triggers false barge-in
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // 2. Mint short-lived ephemeral token from our Cloud Run / Next.js backend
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

      this.clientAi = new GoogleGenAI({
        apiKey: this.authToken as string,
        apiVersion: "v1beta",
      });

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
            {
              transport: this.transport!,
              api_version: "v1beta",
            } as never,
            { timeout_ms: 30_000 } as never,
          );

          this.callbacks.onStateChange("connected");

          // Track active transcripts by transcript_id
          const activeTranscripts = new Map<
            string,
            { source: "user" | "model"; text: string; timestamp: number }
          >();

          for await (const raw of this.session.receive() as AsyncIterable<RawLiveEvent>) {
            if (this.stopped) break;
            const etype = raw.event_type;

            if (etype === "output.transcript.start" && raw.transcript_id) {
              const source = raw.source === "user" ? "user" : "model";
              activeTranscripts.set(raw.transcript_id, {
                source,
                text: "",
                timestamp: Date.now(),
              });
              if (source === "model") {
                this.callbacks.onStateChange("speaking");
              }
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
              if (raw.status === "idle") {
                this.callbacks.onStateChange("connected");
              } else if (raw.status === "in_progress") {
                this.callbacks.onStateChange("speaking");
              } else if (raw.status === "requires_action") {
                this.callbacks.onStateChange("thinking");
              }
            } else if (etype === "function_call" && raw.call_id && raw.name) {
              this.callbacks.onStateChange("thinking");
              const callId = raw.call_id;
              const fnName = raw.name;
              const args = raw.arguments ?? {};

              // Execute tool asynchronously without blocking the event loop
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
                      result: {
                        error: toolErr instanceof Error ? toolErr.message : "Tool execution failed",
                      },
                    });
                  }
                });
            } else if (etype === "interaction.requires_reconnection") {
              shouldReconnect = true;
              this.callbacks.onStateChange("reconnecting");
              try {
                this.session?.detach?.();
              } catch {
                // ignore detach error
              }
              break;
            } else if (etype === "interaction.completed" || etype === "interaction.cancelled") {
              this.stopped = true;
              break;
            } else if (etype === "error") {
              const errMsg = raw.error?.message || "Live stream error";
              this.callbacks.onError(errMsg);
              this.callbacks.onStateChange("error");
              return;
            }
          }
        } catch (err) {
          if (!this.stopped) {
            const msg = err instanceof Error ? err.message : "WebRTC connection lost";
            this.callbacks.onError(msg);
            this.callbacks.onStateChange("error");
          }
          return;
        }

        if (!shouldReconnect || this.stopped) break;
      }
    };

    // Launch receive loop asynchronously after initial connect handshake succeeds
    void runLoop();
  }

  /**
   * Streams a single JPEG frame over the WebRTC "events" DataChannel at max 1 FPS.
   * Automatically enforces < 42 KiB raw payload to stay safely under SCTP 64 KiB maxMessageSize.
   */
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
      let dataUrl = offscreen.toDataURL("image/jpeg", quality);
      let base64 = dataUrl.split(",")[1] ?? "";

      // Ensure JSON message fits safely inside 64 KiB WebRTC DataChannel limit
      if (base64.length > 52_000) {
        quality = 0.42;
        dataUrl = offscreen.toDataURL("image/jpeg", quality);
        base64 = dataUrl.split(",")[1] ?? "";
      }
      if (!base64 || base64.length > 60_000) return;

      this.lastVideoSentAt = now;
      await this.session.send({
        event_type: "input.video.append",
        mime_type: "image/jpeg",
        data: base64,
      });
    } catch {
      // Transient frame drop is safe at 1 FPS
    }
  }

  /**
   * Injects a discrete text prompt (e.g., urgent calibrated Trap Shield warning)
   * so gemini-live-1 speaks up immediately in the user's vernacular language.
   */
  async sendTextTurn(text: string): Promise<void> {
    if (this.stopped || !this.session) return;
    try {
      await this.session.send(text);
    } catch (err) {
      console.warn("Could not send discrete text turn:", err);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.transport && typeof this.transport.setAudioEnabled === "function") {
      this.transport.setAudioEnabled(!muted);
    } else if (this.mediaStream) {
      for (const track of this.mediaStream.getAudioTracks()) {
        track.enabled = !muted;
      }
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
    } catch {
      // ignore close errors
    } finally {
      this.session = null;
      this.transport = null;
      this.cleanupTracks();
      this.callbacks.onStateChange("idle");
    }
  }

  private cleanupTracks(): void {
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
  }
}
