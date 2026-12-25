import { useEffect, useRef, useState } from 'react';

export function useVoiceRecorder(maxDurationMs = 15000) {
  const [isRecording, setIsRecording] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const finishedRef = useRef<boolean>(false);
  const manualResolverRef = useRef<((blob: Blob | null) => void) | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const rec = recorderRef.current;
      if (rec) {
        try {
          if (rec.state !== 'inactive') {
            rec.onstop = null;
            rec.stop();
          }
        } catch {
          // Ignore unmount stop error
        }
        rec.stream.getTracks().forEach((t) => t.stop());
        recorderRef.current = null;
      }
    };
  }, []);

  const startRecording = async (
    onRecorded?: (blob: Blob | null, autoStopped: boolean) => void | Promise<void>
  ): Promise<boolean> => {
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('当前浏览器不支持麦克风录音');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeCandidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
      const chosenMime =
        mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
      const recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      finishedRef.current = false;
      manualResolverRef.current = null;
      let stoppedByTimer = false;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        const mime = recorder.mimeType || chosenMime || 'audio/mp4';
        const blob = chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: mime }) : null;
        recorder.stream.getTracks().forEach((t) => t.stop());
        recorderRef.current = null;
        setIsRecording(false);

        const resolver = manualResolverRef.current;
        manualResolverRef.current = null;
        if (resolver) {
          resolver(blob);
        }
        if (onRecorded) {
          void onRecorded(blob, stoppedByTimer);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      timerRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          stoppedByTimer = true;
          recorderRef.current.stop();
        }
      }, maxDurationMs);
      return true;
    } catch {
      setErrorMsg('未获得麦克风权限，请在平板设置中允许浏览器使用麦克风');
      return false;
    }
  };

  const stopRecording = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const recorder = recorderRef.current;
      if (!recorder || finishedRef.current) {
        setIsRecording(false);
        resolve(null);
        return;
      }
      if (recorder.state === 'inactive') {
        const mime = recorder.mimeType || 'audio/mp4';
        const blob = chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: mime }) : null;
        recorder.stream.getTracks().forEach((t) => t.stop());
        recorderRef.current = null;
        finishedRef.current = true;
        setIsRecording(false);
        resolve(blob);
        return;
      }
      manualResolverRef.current = resolve;
      recorder.stop();
    });
  };

  return { isRecording, errorMsg, startRecording, stopRecording };
}
