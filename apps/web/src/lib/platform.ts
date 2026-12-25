/** True on macOS, iOS and iPadOS, where shortcuts use Cmd. Browser only. */
export function isApplePlatform(): boolean {
  return /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
}
