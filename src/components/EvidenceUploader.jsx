import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Video,
  Mic,
  Square,
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  Lock,
  Clock,
  FileAudio,
  FileVideo,
} from 'lucide-react';
import {
  buildEvidenceRecord,
  formatFileSize,
  shortHash,
} from '../utils/evidenceIntegrity';
import { formatDateTime } from '../utils/formatters';

export default function EvidenceUploader({
  evidence,
  onEvidenceChange,
  compact = false,
  title = 'Safety Evidence (Optional Video / Audio)',
  subtitle = 'Attach a short clip of the auto number plate or ride audio. Generates a client-side SHA-256 integrity hash.',
}) {
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const liveVideoRef = useRef(null);
  const timerRef = useRef(null);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [recordingMode, setRecordingMode] = useState(null); // 'audio' | 'video' | null
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [copiedHash, setCopiedHash] = useState(false);

  const isMediaSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined';

  const stopStream = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setRecordingMode(null);
    setRecordingSeconds(0);
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopStream();
    };
  }, []);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (!file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
      setError('Please select a valid video or audio file.');
      return;
    }

    setProcessing(true);
    try {
      const record = await buildEvidenceRecord({
        file,
        sourceType: 'upload',
        capturedAt: new Date().toISOString(),
      });
      onEvidenceChange(record);
    } catch (err) {
      setError(err?.message || 'Unable to compute SHA-256 integrity hash.');
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const startLiveCapture = async (mode) => {
    setError('');
    if (!isMediaSupported) {
      setError(
        'Live MediaRecorder capture is not supported in this browser. Please use the file upload button instead.'
      );
      return;
    }

    try {
      const constraints =
        mode === 'video' ? { video: { facingMode: 'environment' }, audio: true } : { audio: true };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (mode === 'video' && liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
      }

      const preferredTypes =
        mode === 'video'
          ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
          : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/mp4'];
      const mimeType = preferredTypes.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';

      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const finalMime =
          recorder.mimeType || (mode === 'video' ? 'video/webm' : 'audio/webm');
        const ext = finalMime.includes('mp4') ? 'mp4' : finalMime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const capturedAt = new Date().toISOString();
        const fileName = `live-${mode}-${capturedAt.replace(/[:.]/g, '-')}.${ext}`;
        const file = new File([blob], fileName, { type: finalMime });

        stopStream();
        if (blob.size === 0) {
          setError('No media data was captured. Please try again or upload a file.');
          return;
        }

        setProcessing(true);
        try {
          const record = await buildEvidenceRecord({
            file,
            sourceType: 'live',
            capturedAt,
          });
          onEvidenceChange(record);
        } catch (err) {
          setError(err?.message || 'Unable to verify recorded clip.');
        } finally {
          setProcessing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingMode(mode);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      stopStream();
      setError(
        err?.name === 'NotAllowedError'
          ? 'Camera/microphone permission was denied. You can upload a saved video or audio file instead.'
          : 'Could not start live recorder on this device. Please use "Upload File" below.'
      );
    }
  };

  const stopLiveCapture = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopStream();
    }
  };

  const handleCopyHash = async () => {
    if (!evidence?.sha256) return;
    try {
      await navigator.clipboard.writeText(evidence.sha256);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleClear = () => {
    if (evidence?.previewUrl) {
      try {
        URL.revokeObjectURL(evidence.previewUrl);
      } catch {
        // ignore
      }
    }
    setError('');
    onEvidenceChange(null);
  };

  const formattedTimer = `${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(
    recordingSeconds % 60
  ).padStart(2, '0')}`;

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-slate-50/80 ${
        compact ? 'p-3.5' : 'p-4'
      } space-y-3`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-navy-800 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-autoamber-600" />
            {title}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Active Live Recording State */}
      {recordingMode && (
        <div className="rounded-xl border border-rose-200 bg-white p-3 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-rose-700">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600 animate-pulse" />
              Recording Live {recordingMode === 'video' ? 'Video' : 'Audio'} ({formattedTimer})
            </span>
            <button
              type="button"
              onClick={stopLiveCapture}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop &amp; Hash
            </button>
          </div>
          {recordingMode === 'video' && (
            <video
              ref={liveVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full max-h-44 rounded-lg bg-slate-900 object-cover"
            />
          )}
        </div>
      )}

      {/* Processing SHA-256 Indicator */}
      {processing && (
        <div className="rounded-xl border border-navy-200 bg-white px-3.5 py-3 flex items-center gap-2.5 text-xs font-medium text-navy-800">
          <Loader2 className="w-4 h-4 animate-spin text-autoamber-600" />
          <span>Generating SHA-256 anti-tamper hash via Web Crypto API...</span>
        </div>
      )}

      {/* Capture / Upload Controls */}
      {!evidence && !recordingMode && !processing && (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,audio/*"
            onChange={handleFileUpload}
            className="hidden"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-navy-800 border border-slate-300 hover:border-navy-600 hover:bg-navy-50 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-navy-700" />
              <span>Upload Video / Audio</span>
            </button>

            {isMediaSupported && (
              <>
                <button
                  type="button"
                  onClick={() => startLiveCapture('video')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-navy-800 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-700 transition-colors"
                >
                  <Video className="w-3.5 h-3.5 text-autoamber-400" />
                  <span>Record Live Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => startLiveCapture('audio')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-autoamber-500 px-3 py-2 text-xs font-bold text-navy-900 hover:bg-autoamber-400 transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Record Audio Clip</span>
                </button>
              </>
            )}
          </div>

          {!isMediaSupported && (
            <p className="text-[11px] text-slate-500">
              Live browser recording is unavailable here; use <strong>Upload Video / Audio</strong> from your device.
            </p>
          )}
        </div>
      )}

      {/* Anti-Tamper Verification Result Card */}
      {evidence && !processing && (
        <div
          className={`rounded-xl border bg-white p-3.5 space-y-3 shadow-sm ${
            evidence.integrityLevel === 'verified'
              ? 'border-emerald-300'
              : 'border-amber-300'
          }`}
        >
          {/* Integrity Badge Row */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${
                evidence.integrityLevel === 'verified'
                  ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                  : 'bg-amber-50 text-amber-900 ring-amber-200'
              }`}
            >
              {evidence.integrityLevel === 'verified' ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              )}
              {evidence.verificationStatus}
            </span>

            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>

          {/* Media Preview */}
          {evidence.previewUrl &&
            (evidence.mimeType?.startsWith('video/') ? (
              <video
                src={evidence.previewUrl}
                controls
                playsInline
                className="w-full max-h-48 rounded-lg bg-slate-900"
              />
            ) : (
              <audio src={evidence.previewUrl} controls className="w-full h-9" />
            ))}

          {/* Cryptographic Metadata */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-slate-500">
                {evidence.mimeType?.startsWith('video/') ? (
                  <FileVideo className="w-3.5 h-3.5 text-navy-600" />
                ) : (
                  <FileAudio className="w-3.5 h-3.5 text-navy-600" />
                )}
                File
              </span>
              <span className="font-medium text-navy-900 truncate max-w-[210px]" title={evidence.filename}>
                {evidence.filename} ({evidence.fileSizeLabel || formatFileSize(evidence.fileSize)})
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Source Type</span>
              <span className="font-semibold text-navy-800">{evidence.sourceType}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Clock className="w-3 h-3" />
                Captured / Hashed
              </span>
              <span className="font-medium text-slate-700">
                {formatDateTime(evidence.capturedAt)}
              </span>
            </div>

            <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-slate-500 shrink-0 font-semibold">SHA-256</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <code
                  className="font-mono text-[10px] text-navy-900 bg-white border border-slate-200 rounded px-1.5 py-0.5 truncate"
                  title={evidence.sha256}
                >
                  {shortHash(evidence.sha256)}
                </code>
                <button
                  type="button"
                  onClick={handleCopyHash}
                  className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-navy-800 transition-colors"
                  title="Copy full SHA-256 hash"
                >
                  {copiedHash ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Transparent AI/Deepfake Limitation Note */}
          <p className="text-[10.5px] leading-relaxed text-slate-500">
            {evidence.disclaimer ||
              'Note: Client-side SHA-256 verifies file integrity after capture, but AI/deepfake content cannot be 100% blocked on the client side alone.'}
          </p>
        </div>
      )}
    </div>
  );
}
