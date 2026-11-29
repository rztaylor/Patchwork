// Dev aid: lets DOM code report to a file in the vault, since the console is not visible during
// automated checks. Remove before release (see the release checklist in the spec).
let sink: ((msg: string) => void) | null = null;
export function setDebugSink(fn: ((msg: string) => void) | null): void { sink = fn; }
export function debugLog(msg: string): void { try { sink?.(msg); } catch { /* ignore */ } }
