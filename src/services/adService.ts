// AdMob Service — Rewarded, Interstitial, and App Open ads
//
// Four rules this file exists to enforce:
//
//  1. An ad is a view controller. Never present one while a Modal, an Alert or
//     another ad owns the screen — on iOS that throws and the app dies on the
//     spot. Every show() goes through the screen coordinator.
//
//  2. Every promise here ALWAYS settles. The quiz awaits these before advancing
//     to the next question, so a promise that never resolves reads to the player
//     as "the app froze".
//
//  3. A failed load is never terminal. We retry with backoff, so one dropped
//     connection can't silently kill ads for the rest of the session.
//
//  4. If an ad isn't there, the player flows straight through and never learns
//     anything went wrong. Ads are never allowed to be why the app feels broken.

import { Platform } from 'react-native';
import mobileAds, {
    RewardedAd,
    RewardedAdEventType,
    InterstitialAd,
    AdEventType,
    AppOpenAd,
    TestIds,
    MaxAdContentRating,
} from 'react-native-google-mobile-ads';
import { requestTrackingPermission } from 'react-native-tracking-transparency';

import {
    ADMOB_REWARD_AD_ID,
    ADMOB_INTERSTITIAL_AD_ID,
    ADMOB_APP_OPEN_AD_ID,
} from '../utils/constants';
import { acquireScreen, releaseScreen, isScreenBusy } from '../utils/screenPresentation';

// ─── Tunables ───────────────────────────────────────────────────

// Backoff so a flaky connection recovers on its own without hammering AdMob.
const RETRY_DELAYS_MS = [3000, 8000, 20000, 45000, 90000];
// If an ad never reports back at all, stop trusting it and retry.
const LOAD_WATCHDOG_MS = 15000;
// How long we give show() to actually put something on screen before giving up.
const PRESENT_WATCHDOG_MS = 6000;
// Absolute ceiling on a presented ad, so a missing CLOSED event can't wedge the
// screen coordinator forever.
const PRESENTED_MAX_MS = 5 * 60 * 1000;

function retryDelay(attempt: number): number {
    return RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
}

// Timestamp of the last full-screen ad, used to stop ads stacking on each other.
let lastFullScreenAdAt = 0;

// ─── SDK Initialization ─────────────────────────────────────────

let adsInitialized = false;
let adsInitializing: Promise<void> | null = null;

export function initializeAds(): Promise<void> {
    if (adsInitialized) return Promise.resolve();
    if (adsInitializing) return adsInitializing;

    adsInitializing = (async () => {
        try {
            if (Platform.OS === 'ios') {
                // ATT puts a system dialog on screen. Hold the screen while it is
                // up so nothing — an App Open ad especially — presents over it.
                acquireScreen('att-prompt');
                try {
                    await requestTrackingPermission();
                } catch {
                    // ATT unavailable: the SDK still works, just non-personalised.
                } finally {
                    releaseScreen('att-prompt');
                }
            }
            await mobileAds().setRequestConfiguration({
                maxAdContentRating: MaxAdContentRating.T,
                tagForChildDirectedTreatment: false,
                tagForUnderAgeOfConsent: false,
            });
            await mobileAds().initialize();
            adsInitialized = true;
        } catch (error) {
            console.warn('[adService] Mobile Ads initialization failed:', error);
        } finally {
            adsInitializing = null;
        }
    })();

    return adsInitializing;
}

const REWARD_AD_UNIT_ID = __DEV__ ? TestIds.REWARDED : ADMOB_REWARD_AD_ID;
const INTERSTITIAL_AD_UNIT_ID = __DEV__ ? TestIds.INTERSTITIAL : ADMOB_INTERSTITIAL_AD_ID;
const APP_OPEN_AD_UNIT_ID = __DEV__ ? TestIds.APP_OPEN : ADMOB_APP_OPEN_AD_ID;

// ─── Generic ad slot ────────────────────────────────────────────

interface AdSlot {
    name: string;
    loadedEvent: string;
    factory: () => any;
    ad: any;
    loaded: boolean;
    loading: boolean;
    attempt: number;
    retryTimer: ReturnType<typeof setTimeout> | null;
    loadedAt: number;
    unsubscribers: Array<() => void>;
}

function createSlot(name: string, loadedEvent: string, factory: () => any): AdSlot {
    return {
        name,
        loadedEvent,
        factory,
        ad: null,
        loaded: false,
        loading: false,
        attempt: 0,
        retryTimer: null,
        loadedAt: 0,
        unsubscribers: [],
    };
}

function teardown(slot: AdSlot): void {
    slot.unsubscribers.forEach(unsub => {
        try {
            unsub();
        } catch {
            // Detaching a listener must never throw into the caller.
        }
    });
    slot.unsubscribers = [];
}

function scheduleRetry(slot: AdSlot): void {
    if (slot.retryTimer) return;
    const delay = retryDelay(slot.attempt);
    slot.attempt += 1;
    slot.retryTimer = setTimeout(() => {
        slot.retryTimer = null;
        loadSlot(slot).catch(() => { });
    }, delay);
}

function loadSlot(slot: AdSlot): Promise<void> {
    if (slot.loaded || slot.loading) return Promise.resolve();

    return new Promise<void>(resolve => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
        };

        try {
            slot.loading = true;
            teardown(slot);

            const ad = slot.factory();
            slot.ad = ad;

            slot.unsubscribers.push(
                ad.addAdEventListener(slot.loadedEvent, () => {
                    slot.loaded = true;
                    slot.loading = false;
                    slot.loadedAt = Date.now();
                    slot.attempt = 0; // recovered — reset the backoff
                    finish();
                }),
            );

            slot.unsubscribers.push(
                ad.addAdEventListener(AdEventType.ERROR, (error: any) => {
                    slot.loaded = false;
                    slot.loading = false;
                    console.warn(`[adService] ${slot.name} failed to load:`, error?.message || error);
                    scheduleRetry(slot);
                    finish();
                }),
            );

            ad.load();

            // If neither LOADED nor ERROR ever arrives, don't leak a slot that is
            // permanently "loading" and can never serve again.
            setTimeout(() => {
                if (!slot.loaded) {
                    slot.loading = false;
                    scheduleRetry(slot);
                    finish();
                }
            }, LOAD_WATCHDOG_MS);
        } catch {
            slot.loading = false;
            scheduleRetry(slot);
            finish();
        }
    });
}

/**
 * Presents the slot's ad. Resolves true only if an ad was actually shown and
 * dismissed. Never rejects, never hangs, never presents over another surface.
 */
function showSlot(slot: AdSlot, onEarned?: () => void): Promise<boolean> {
    return new Promise<boolean>(resolve => {
        let settled = false;
        let opened = false;

        const finish = (shown: boolean) => {
            if (settled) return;
            settled = true;
            resolve(shown);
        };

        // Nothing ready: flow straight through, and quietly fetch the next one.
        if (!slot.ad || !slot.loaded) {
            loadSlot(slot).catch(() => { });
            finish(false);
            return;
        }

        // Something already owns the screen. Showing here is the crash — skip it.
        if (isScreenBusy()) {
            finish(false);
            return;
        }

        const owner = `ad:${slot.name}`;
        let released = false;
        const cleanup = () => {
            if (released) return;
            released = true;
            releaseScreen(owner);
            slot.loaded = false;
            teardown(slot);
            loadSlot(slot).catch(() => { }); // always keep one warm for next time
        };

        try {
            acquireScreen(owner);

            slot.unsubscribers.push(
                slot.ad.addAdEventListener(AdEventType.OPENED, () => {
                    opened = true;
                    lastFullScreenAdAt = Date.now();
                }),
            );

            slot.unsubscribers.push(
                slot.ad.addAdEventListener(AdEventType.CLOSED, () => {
                    lastFullScreenAdAt = Date.now();
                    cleanup();
                    finish(true);
                }),
            );

            slot.unsubscribers.push(
                slot.ad.addAdEventListener(AdEventType.ERROR, () => {
                    cleanup();
                    finish(false);
                }),
            );

            if (onEarned) {
                slot.unsubscribers.push(
                    slot.ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
                        onEarned();
                    }),
                );
            }

            slot.ad.show();

            // Never opened => it failed to present. Let the player move on.
            setTimeout(() => {
                if (!settled && !opened) {
                    cleanup();
                    finish(false);
                }
            }, PRESENT_WATCHDOG_MS);

            // Opened but CLOSED never arrived — release so the app isn't wedged.
            setTimeout(() => {
                cleanup();
                finish(false);
            }, PRESENTED_MAX_MS);
        } catch {
            cleanup();
            finish(false);
        }
    });
}

// ─── Rewarded Ad ────────────────────────────────────────────────

const rewardedSlot = createSlot('rewarded', RewardedAdEventType.LOADED, () =>
    RewardedAd.createForAdRequest(REWARD_AD_UNIT_ID, {
        keywords: ['math', 'education', 'puzzle', 'brain'],
    }),
);

export function loadRewardAd(): Promise<void> {
    return loadSlot(rewardedSlot);
}

export function isRewardAdReady(): boolean {
    return rewardedSlot.loaded;
}

/**
 * Returns true if the player has earned their reward. If the ad can't load or
 * can't present, we grant it anyway — the player should never be punished for
 * our ad stack having a bad day.
 */
export async function showRewardAd(): Promise<boolean> {
    if (!rewardedSlot.loaded) {
        await loadSlot(rewardedSlot);
    }
    if (!rewardedSlot.loaded) {
        return true; // Unavailable — grant the reward rather than block progress.
    }

    let earned = false;
    const shown = await showSlot(rewardedSlot, () => {
        earned = true;
    });

    if (!shown) return true; // Couldn't present — grant it anyway.
    return earned;
}

// ─── Interstitial Cadence Guard ─────────────────────────────────
// Keeps interstitials from ever firing back-to-back regardless of how the
// screen-level frequency counter is configured — the single most common way
// "ad-supported" apps end up feeling hostile and lose users.

const MIN_INTERSTITIAL_GAP_MS = 45 * 1000;
let lastInterstitialShownAt = 0;

export function canShowInterstitial(): boolean {
    return Date.now() - lastInterstitialShownAt > MIN_INTERSTITIAL_GAP_MS;
}

export function markInterstitialShown(): void {
    lastInterstitialShownAt = Date.now();
}

// ─── Interstitial Ad ────────────────────────────────────────────

const interstitialSlot = createSlot('interstitial', AdEventType.LOADED, () =>
    InterstitialAd.createForAdRequest(INTERSTITIAL_AD_UNIT_ID, {
        keywords: ['math', 'education', 'puzzle', 'brain'],
    }),
);

export function loadInterstitialAd(): Promise<void> {
    return loadSlot(interstitialSlot);
}

/** Resolves true only if an ad was actually shown. Never blocks the player. */
export function showInterstitialAd(): Promise<boolean> {
    return showSlot(interstitialSlot);
}

// ─── App Open Ad ────────────────────────────────────────────────

const APP_OPEN_EXPIRY_MS = 4 * 60 * 60 * 1000; // Google's own freshness window
const APP_OPEN_MIN_GAP_MS = 30 * 1000;
const APP_OPEN_COLD_START_GRACE_MS = 8000;
const APP_LAUNCHED_AT = Date.now();

const appOpenSlot = createSlot('app-open', AdEventType.LOADED, () =>
    AppOpenAd.createForAdRequest(APP_OPEN_AD_UNIT_ID, {
        keywords: ['math', 'education', 'puzzle', 'brain'],
    }),
);

export function loadAppOpenAd(): Promise<void> {
    return loadSlot(appOpenSlot);
}

export async function showAppOpenAd(): Promise<void> {
    // Don't ambush someone the instant they open the app, and don't collide with
    // the ATT / notification prompts that fire during those first seconds.
    if (Date.now() - APP_LAUNCHED_AT < APP_OPEN_COLD_START_GRACE_MS) return;

    // Returning from our OWN interstitial/rewarded ad also looks like a
    // foreground event. Never chain a second ad onto the first.
    if (Date.now() - lastFullScreenAdAt < APP_OPEN_MIN_GAP_MS) return;

    // A stale App Open ad is worse than none — drop it and fetch a fresh one.
    if (appOpenSlot.loadedAt && Date.now() - appOpenSlot.loadedAt > APP_OPEN_EXPIRY_MS) {
        appOpenSlot.loaded = false;
        loadSlot(appOpenSlot).catch(() => { });
        return;
    }

    if (isScreenBusy()) return;

    await showSlot(appOpenSlot);
}
