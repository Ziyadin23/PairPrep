import { describe, expect, it } from 'vitest';
import { isLoopbackHost } from './address';

describe('isLoopbackHost', () => {
  it('recognises loopback and unspecified addresses', () => {
    expect(isLoopbackHost('localhost')).toBe(true);
    expect(isLoopbackHost('LOCALHOST')).toBe(true);
    expect(isLoopbackHost('app.localhost')).toBe(true);
    expect(isLoopbackHost('127.0.0.1')).toBe(true);
    expect(isLoopbackHost('127.255.0.4')).toBe(true);
    expect(isLoopbackHost('::1')).toBe(true);
    expect(isLoopbackHost('[::1]')).toBe(true);
    expect(isLoopbackHost('0.0.0.0')).toBe(true);
  });

  it('treats LAN IPs and public hostnames as shareable', () => {
    expect(isLoopbackHost('192.168.1.20')).toBe(false);
    expect(isLoopbackHost('10.69.107.187')).toBe(false);
    expect(isLoopbackHost('pairprep.dev')).toBe(false);
    expect(isLoopbackHost('127.example.com')).toBe(false);
    expect(isLoopbackHost('127.0.0.999')).toBe(false);
  });
});
