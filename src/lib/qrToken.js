/** Normalize and validate opaque PS-05 UUID QR tokens. Legacy plate QR is demo-only. */
export function extractQrToken(input) {
  const value = String(input || '').trim();
  if (!value) throw new Error('QR content is empty.');
  let token = value;
  try {
    const url = new URL(value);
    token = url.searchParams.get('token') || url.searchParams.get('qr') || value;
  } catch {
    // Scanner may provide the raw opaque token.
  }
  const normalized = String(token).trim().replace(/^urn:uuid:/i, '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalized)) {
    throw new Error('QR does not contain a valid secure vehicle token. Legacy plate-number QR is demo-only.');
  }
  return normalized;
}
