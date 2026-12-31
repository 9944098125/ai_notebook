'use client';

import * as React from 'react';
import { Loader2, Mic, Pause, Play, Square, Volume2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { synthesizeAssistantSpeech, transcribeAssistantAudio } from '../api';

const MAX_RECORDING_DURATION_MS = 120_000;

export function VoiceInputButton({
  disabled,
  onTranscribed,
  onError,
}: {
  disabled?: boolean;
  onTranscribed: (text: string) => void;
  onError: (message: string) => void;
}) {
  const [recording, setRecording] = React.useState(false);
  const [transcribing, setTranscribing] = React.useState(false);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<BlobPart[]>([]);
  const durationTimerRef = React.useRef<number | null>(null);

  const cleanupMedia = React.useCallback(() => {
    if (durationTimerRef.current !== null) {
      window.clearTimeout(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
  }, []);

  React.useEffect(() => cleanupMedia, [cleanupMedia]);

  const handleToggle = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof MediaRecorder === 'undefined'
    ) {
      onError('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();
        if (blob.size === 0) return;
        setTranscribing(true);
        void transcribeAssistantAudio(blob)
          .then((res) => {
            if (res.text) {
              onTranscribed(res.text);
            }
          })
          .catch((err: unknown) => {
            onError(err instanceof Error ? err.message : 'Speech-to-text failed.');
          })
          .finally(() => setTranscribing(false));
      };

      recorder.start();
      setRecording(true);
      durationTimerRef.current = window.setTimeout(() => {
        if (recorderRef.current?.state === 'recording') {
          recorderRef.current.stop();
          setRecording(false);
          onError('Recording stopped at the 2-minute maximum duration.');
        }
      }, MAX_RECORDING_DURATION_MS);
    } catch {
      cleanupMedia();
      onError('Microphone permission denied or unavailable.');
    }
  };

  return (
    <Tooltip content={recording ? 'Stop recording' : 'Voice input (OpenAI STT)'}>
      <Button
        type="button"
        variant={recording ? 'destructive' : 'outline'}
        size="icon"
        disabled={disabled || transcribing}
        aria-label={recording ? 'Stop voice recording' : 'Start voice input'}
        onClick={() => void handleToggle()}
      >
        {transcribing ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : recording ? (
          <Square className="size-3.5" aria-hidden="true" />
        ) : (
          <Mic className="size-4" aria-hidden="true" />
        )}
      </Button>
    </Tooltip>
  );
}

export function SpeakResponseButton({
  text,
  disabled,
  onError,
}: {
  text: string;
  disabled?: boolean;
  onError?: (message: string) => void;
}) {
  const [loading, setLoading] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const urlRef = React.useRef<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const stopAndCleanup = React.useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setLoading(false);
    setPlaying(false);
    setPaused(false);
  }, []);

  React.useEffect(() => stopAndCleanup, [stopAndCleanup]);

  const handlePlayOrPause = async () => {
    if (audioRef.current) {
      if (paused) {
        await audioRef.current.play();
        setPaused(false);
      } else {
        audioRef.current.pause();
        setPaused(true);
      }
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const blob = await synthesizeAssistantSpeech(
        text.slice(0, 4000),
        undefined,
        controller.signal,
      );
      const objectUrl = URL.createObjectURL(blob);
      urlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audioRef.current = audio;
      audio.onended = () => stopAndCleanup();
      audio.onerror = () => {
        stopAndCleanup();
        onError?.('Unable to play synthesized audio.');
      };
      await audio.play();
      setPlaying(true);
      setPaused(false);
    } catch (err: unknown) {
      const aborted = err instanceof DOMException && err.name === 'AbortError';
      stopAndCleanup();
      if (!aborted) {
        onError?.(err instanceof Error ? err.message : 'Text-to-speech failed.');
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-0.5">
      <Tooltip
        content={playing ? (paused ? 'Resume audio' : 'Pause audio') : 'Read aloud (OpenAI TTS)'}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-[11px]"
          disabled={disabled || loading || !text.trim()}
          onClick={() => void handlePlayOrPause()}
        >
          {loading ? (
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          ) : playing ? (
            paused ? (
              <Play className="size-3" aria-hidden="true" />
            ) : (
              <Pause className="size-3" aria-hidden="true" />
            )
          ) : (
            <Volume2 className="size-3" aria-hidden="true" />
          )}
          <span>{playing ? (paused ? 'Resume' : 'Pause') : 'Listen'}</span>
        </Button>
      </Tooltip>
      {playing || loading ? (
        <Tooltip content={loading ? 'Cancel audio' : 'Stop audio'}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label={loading ? 'Cancel audio generation' : 'Stop audio playback'}
            onClick={stopAndCleanup}
          >
            <Square className="size-2.5" aria-hidden="true" />
          </Button>
        </Tooltip>
      ) : null}
    </span>
  );
}
