import { useEffect, useRef, useState } from 'react';

export function useVoiceRecorder(maxDurationMs = 15000) {
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const finishedRef = useRef<boolean>(false);
  const unmountedRef = useRef<boolean>(false);
  const requestingRef = useRef<boolean>(false);
  const manualResolverRef = useRef<((blob: Blob | null) => void) | null>(null);

  const clearTimers = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  };

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      clearTimers();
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
    if (requestingRef.current) return false;
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('当前浏览器不支持麦克风录音');
      return false;
    }
    requestingRef.current = true;
    setIsRequestingPermission(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      requestingRef.current = false;
      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      setIsRequestingPermission(false);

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
        clearTimers();
        const mime = recorder.mimeType || chosenMime || 'audio/mp4';
        const blob = chunksRef.current.length > 0 ? new Blob(chunksRef.current, { type: mime }) : null;
        recorder.stream.getTracks().forEach((t) => t.stop());
        recorderRef.current = null;
        if (!unmountedRef.current) {
          setIsRecording(false);
          setRemainingSeconds(0);
        }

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
      const deadlineMs = Date.now() + maxDurationMs;
      setRemainingSeconds(Math.max(1, Math.ceil(maxDurationMs / 1000)));
      setIsRecording(true);

      countdownRef.current = window.setInterval(() => {
        const remainMs = deadlineMs - Date.now();
        if (remainMs <= 0) {
          setRemainingSeconds(1);
        } else {
          setRemainingSeconds(Math.max(1, Math.ceil(remainMs / 1000)));
        }
      }, 200);

      timerRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          stoppedByTimer = true;
          recorderRef.current.stop();
        }
      }, maxDurationMs);
      return true;
    } catch {
      requestingRef.current = false;
      if (!unmountedRef.current) {
        setIsRequestingPermission(false);
        setErrorMsg('未获得麦克风权限，请在平板设置中允许浏览器使用麦克风');
      }
      return false;
    }
  };

  const stopRecording = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      clearTimers();
      const recorder = recorderRef.current;
      if (!recorder || finishedRef.current) {
        setIsRecording(false);
        setRemainingSeconds(0);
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
        setRemainingSeconds(0);
        resolve(blob);
        return;
      }
      manualResolverRef.current = resolve;
      recorder.stop();
    });
  };

  return {
    isRequestingPermission,
    isRecording,
    remainingSeconds,
    errorMsg,
    startRecording,
    stopRecording,
  };
}
