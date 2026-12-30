import test from 'node:test';
import assert from 'node:assert/strict';
import { extractQrToken } from '../src/lib/securePs05Service.js';

const valid = 'a4f6b0b1-7a29-4d22-8a3f-2bb5c6d7e8f9';

test('extracts a raw secure UUID QR token', () => {
  assert.equal(extractQrToken(valid), valid);
});

test('extracts secure token from token query parameter', () => {
  assert.equal(extractQrToken('https://newauto.example/verify?token='+valid), valid);
});

test('extracts secure token from qr query parameter', () => {
  assert.equal(extractQrToken('https://newauto.example/verify?qr='+valid), valid);
});

test('accepts urn:uuid wrapper', () => {
  assert.equal(extractQrToken('urn:uuid:'+valid), valid);
});

test('rejects empty QR content', () => {
  assert.throws(() => extractQrToken(''), /empty/i);
});

test('rejects legacy plate text instead of treating it as secure token', () => {
  assert.throws(() => extractQrToken('KA-14-AB-1234'), /valid secure vehicle token/i);
});

test('rejects malformed UUIDs', () => {
  assert.throws(() => extractQrToken('1234-not-a-uuid'), /valid secure vehicle token/i);
});
