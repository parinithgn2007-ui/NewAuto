export function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export async function computeSha256(blob) {
  const buffer = await blob.arrayBuffer();
  if (
    typeof window !== 'undefined' &&
    window.crypto &&
    window.crypto.subtle &&
    typeof window.crypto.subtle.digest === 'function'
  ) {
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error(
    'Web Crypto SHA-256 is unavailable in this browser context (requires HTTPS or localhost).'
  );
}

export async function buildEvidenceRecord({ file, sourceType, capturedAt }) {
  const isLive = sourceType === 'live';
  const timestamp = capturedAt || new Date().toISOString();
  const sha256 = await computeSha256(file);
  const previewUrl = URL.createObjectURL(file);

  return {
    filename:
      file.name ||
      `smg-ride-evidence-${Date.now()}.${file.type?.startsWith('audio') ? 'webm' : 'webm'}`,
    mimeType: file.type || 'application/octet-stream',
    fileSize: file.size || 0,
    fileSizeLabel: formatFileSize(file.size || 0),
    sha256,
    capturedAt: timestamp,
    sourceType: isLive ? 'Live In-App Capture' : 'Device Upload',
    verificationStatus: isLive
      ? 'Verified Live Capture'
      : 'Manual Review — External Upload',
    integrityLevel: isLive ? 'verified' : 'review',
    disclaimer: isLive
      ? 'Recorded directly via browser MediaRecorder with immediate client-side SHA-256 fingerprinting. Officers should still verify visual/audio consistency; AI/deepfake content cannot be 100% blocked on the client side alone.'
      : 'Uploaded from device storage. SHA-256 hash protects against post-upload alteration, but AI-generated, edited, or deepfake content cannot be 100% blocked on the client side alone and requires manual officer review.',
    previewUrl,
  };
}

export function extractPersistedEvidence(evidence) {
  if (!evidence) return null;
  return {
    evidence_filename: evidence.filename,
    evidence_size: evidence.fileSize,
    evidence_mime: evidence.mimeType,
    evidence_hash: evidence.sha256,
    evidence_timestamp: evidence.capturedAt,
    evidence_source: evidence.sourceType,
    evidence_status: evidence.verificationStatus,
  };
}

export function shortHash(hash = '') {
  if (!hash || hash.length < 18) return hash || '—';
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}
