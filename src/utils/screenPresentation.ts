// Screen Presentation Coordinator
//
// On iOS every <Modal>, Alert, permission prompt and full-screen ad is a real
// UIViewController. UIKit raises an NSException — an immediate, unrecoverable
// crash — if you present one while another is already presented or is still
// animating away. Android quietly tolerates exactly the same code, which is why
// this class of bug only ever surfaced on iOS.
//
// The rule enforced here: anything that takes over the whole screen announces
// itself, and anything that wants the screen waits its turn instead of fighting
// for it. Waiting is always preferable to crashing, and skipping is always
// preferable to making the player wait.

const SETTLE_MS = 400; // UIKit present/dismiss animation + a safety margin
const DEFAULT_WAIT_MS = 6000;

const holders = new Set<string>();
let freeAt = 0;
let waiters: Array<() => void> = [];

function drain(): void {
    if (holders.size > 0) return;
    const delay = Math.max(0, freeAt - Date.now());
    setTimeout(() => {
        if (holders.size > 0) return;
        const pending = waiters;
        waiters = [];
        pending.forEach(resume => {
            try {
                resume();
            } catch {
                // A misbehaving waiter must never break the queue for everyone else.
            }
        });
    }, delay);
}

/** Mark the screen as taken. Always pair with releaseScreen. */
export function acquireScreen(owner: string): void {
    holders.add(owner);
}

/** Hand the screen back and open the settle window for the dismiss animation. */
export function releaseScreen(owner: string): void {
    holders.delete(owner);
    freeAt = Date.now() + SETTLE_MS;
    drain();
}

/** True while something is presented, or still animating away. */
export function isScreenBusy(): boolean {
    return holders.size > 0 || Date.now() < freeAt;
}

/**
 * Resolves once nothing owns the screen. Resolves false if the wait timed out —
 * callers then skip their presentation rather than risk a collision.
 */
export function waitForFreeScreen(timeoutMs: number = DEFAULT_WAIT_MS): Promise<boolean> {
    if (!isScreenBusy()) return Promise.resolve(true);

    return new Promise<boolean>(resolve => {
        let settled = false;
        const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
        };
        waiters.push(() => finish(true));
        setTimeout(() => finish(false), timeoutMs);
        drain();
    });
}

/** Run fn only once the screen is genuinely free. Returns false if it gave up. */
export async function runWhenScreenFree(
    fn: () => void | Promise<void>,
    timeoutMs: number = DEFAULT_WAIT_MS,
): Promise<boolean> {
    const free = await waitForFreeScreen(timeoutMs);
    if (!free) return false;
    try {
        await fn();
        return true;
    } catch {
        return false;
    }
}

/** Escape hatch for hard resets (e.g. navigating away from a stuck screen). */
export function resetScreenPresentation(): void {
    holders.clear();
    freeAt = 0;
    waiters = [];
}
