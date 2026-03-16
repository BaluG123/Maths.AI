// AdMob Service — Rewarded, Interstitial, and App Open ads
// Smart ad strategy: non-intrusive placement at natural break points

import {
    RewardedAd,
    RewardedAdEventType,
    InterstitialAd,
    AdEventType,
    AppOpenAd,
    TestIds,
} from 'react-native-google-mobile-ads';

import {
    ADMOB_REWARD_AD_ID,
    ADMOB_INTERSTITIAL_AD_ID,
    ADMOB_APP_OPEN_AD_ID,
} from '../utils/constants';

const REWARD_AD_UNIT_ID = __DEV__ ? TestIds.REWARDED : ADMOB_REWARD_AD_ID;
const INTERSTITIAL_AD_UNIT_ID = __DEV__ ? TestIds.INTERSTITIAL : ADMOB_INTERSTITIAL_AD_ID;
const APP_OPEN_AD_UNIT_ID = __DEV__ ? TestIds.APP_OPEN : ADMOB_APP_OPEN_AD_ID;

// ─── Rewarded Ad ────────────────────────────────────────────────

let rewardedAd: RewardedAd | null = null;
let isRewardedLoaded = false;
let isRewardedLoading = false;
let isRewardedShowing = false;

export function loadRewardAd(): Promise<void> {
    return new Promise((resolve, reject) => {
        if (isRewardedLoading) {
            resolve();
            return;
        }
        try {
            isRewardedLoading = true;
            rewardedAd = RewardedAd.createForAdRequest(REWARD_AD_UNIT_ID, {
                keywords: ['math', 'education', 'puzzle', 'brain'],
            });

            const unsubscribeLoaded = rewardedAd.addAdEventListener(
                RewardedAdEventType.LOADED,
                () => {
                    isRewardedLoaded = true;
                    isRewardedLoading = false;
                    unsubscribeLoaded();
                    resolve();
                },
            );

            const unsubscribeError = rewardedAd.addAdEventListener(
                AdEventType.ERROR,
                () => {
                    unsubscribeError();
                    isRewardedLoaded = false;
                    isRewardedLoading = false;
                    reject(new Error('Rewarded ad error'));
                },
            );

            rewardedAd.load();

            setTimeout(() => {
                if (!isRewardedLoaded) {
                    unsubscribeLoaded();
                    unsubscribeError();
                    isRewardedLoading = false;
                    reject(new Error('Ad load timeout'));
                }
            }, 10000);
        } catch (error) {
            isRewardedLoading = false;
            reject(error);
        }
    });
}

export function showRewardAd(): Promise<boolean> {
    return new Promise((resolve) => {
        if (!rewardedAd || !isRewardedLoaded) {
            loadRewardAd()
                .then(() => showRewardAd().then(resolve).catch(reject))
                .catch(() => {
                    resolve(true); // Graceful fallback
                });
            return;
        }
        if (isRewardedShowing) {
            resolve(false);
            return;
        }

        try {
            isRewardedShowing = true;
            let settled = false;

            const unsubscribeEarned = rewardedAd.addAdEventListener(
                RewardedAdEventType.EARNED_REWARD,
                () => {
                    unsubscribeEarned();
                    unsubscribeClosed();
                    unsubscribeError();
                    isRewardedLoaded = false;
                    isRewardedShowing = false;
                    loadRewardAd().catch(() => { });
                    if (!settled) {
                        settled = true;
                        resolve(true);
                    }
                },
            );

            const unsubscribeClosed = rewardedAd.addAdEventListener(
                AdEventType.CLOSED,
                () => {
                    unsubscribeEarned();
                    unsubscribeClosed();
                    unsubscribeError();
                    isRewardedLoaded = false;
                    isRewardedShowing = false;
                    loadRewardAd().catch(() => { });
                    if (!settled) {
                        settled = true;
                        resolve(false);
                    }
                },
            );

            const unsubscribeError = rewardedAd.addAdEventListener(
                AdEventType.ERROR,
                () => {
                    unsubscribeEarned();
                    unsubscribeClosed();
                    unsubscribeError();
                    isRewardedLoaded = false;
                    isRewardedShowing = false;
                    loadRewardAd().catch(() => { });
                    if (!settled) {
                        settled = true;
                        resolve(false);
                    }
                },
            );

            rewardedAd.show();
        } catch {
            isRewardedLoaded = false;
            isRewardedShowing = false;
            resolve(false);
        }
    });
}

export function isRewardAdReady(): boolean {
    return isRewardedLoaded;
}

// ─── Interstitial Ad ────────────────────────────────────────────

let interstitialAd: InterstitialAd | null = null;
let isInterstitialLoaded = false;
let isInterstitialLoading = false;
let isInterstitialShowing = false;

export function loadInterstitialAd(): Promise<void> {
    return new Promise((resolve, reject) => {
        if (isInterstitialLoading) {
            // If already loading, don't start another load loop.
            resolve();
            return;
        }
        try {
            isInterstitialLoading = true;
            interstitialAd = InterstitialAd.createForAdRequest(INTERSTITIAL_AD_UNIT_ID, {
                keywords: ['math', 'education', 'puzzle', 'brain'],
            });

            const unsubLoaded = interstitialAd.addAdEventListener(
                AdEventType.LOADED,
                () => {
                    isInterstitialLoaded = true;
                    isInterstitialLoading = false;
                    unsubLoaded();
                    unsubError();
                    resolve();
                },
            );

            const unsubError = interstitialAd.addAdEventListener(
                AdEventType.ERROR,
                () => {
                    unsubLoaded();
                    unsubError();
                    isInterstitialLoaded = false;
                    isInterstitialLoading = false;
                    reject(new Error('Interstitial ad error'));
                },
            );

            interstitialAd.load();

            setTimeout(() => {
                if (!isInterstitialLoaded) {
                    unsubLoaded();
                    unsubError();
                    isInterstitialLoading = false;
                    reject(new Error('Interstitial ad load timeout'));
                }
            }, 10000);
        } catch (error) {
            isInterstitialLoading = false;
            reject(error);
        }
    });
}

export function showInterstitialAd(): Promise<void> {
    return new Promise((resolve) => {
        if (!interstitialAd || !isInterstitialLoaded) {
            // Skip gracefully — don't block the user
            resolve();
            return;
        }
        if (isInterstitialShowing) {
            resolve();
            return;
        }

        try {
            isInterstitialShowing = true;
            let settled = false;
            const unsubClosed = interstitialAd.addAdEventListener(
                AdEventType.CLOSED,
                () => {
                    unsubClosed();
                    unsubError();
                    isInterstitialLoaded = false;
                    isInterstitialShowing = false;
                    loadInterstitialAd().catch(() => { });
                    if (!settled) {
                        settled = true;
                        resolve();
                    }
                },
            );

            const unsubError = interstitialAd.addAdEventListener(
                AdEventType.ERROR,
                () => {
                    unsubClosed();
                    unsubError();
                    isInterstitialLoaded = false;
                    isInterstitialShowing = false;
                    loadInterstitialAd().catch(() => { });
                    if (!settled) {
                        settled = true;
                        resolve();
                    }
                },
            );

            interstitialAd.show();
        } catch {
            isInterstitialLoaded = false;
            isInterstitialShowing = false;
            resolve(); // Don't block on failure
        }
    });
}

// ─── App Open Ad ────────────────────────────────────────────────

let appOpenAd: AppOpenAd | null = null;
let isAppOpenLoaded = false;
let appOpenLoadTime = 0;
const APP_OPEN_AD_EXPIRY = 4 * 60 * 60 * 1000; // 4 hours
let isAppOpenLoading = false;
let isAppOpenShowing = false;

export function loadAppOpenAd(): Promise<void> {
    return new Promise((resolve, reject) => {
        if (isAppOpenLoading) {
            resolve();
            return;
        }
        try {
            isAppOpenLoading = true;
            appOpenAd = AppOpenAd.createForAdRequest(APP_OPEN_AD_UNIT_ID, {
                keywords: ['math', 'education', 'puzzle', 'brain'],
            });

            const unsubLoaded = appOpenAd.addAdEventListener(
                AdEventType.LOADED,
                () => {
                    isAppOpenLoaded = true;
                    appOpenLoadTime = Date.now();
                    isAppOpenLoading = false;
                    unsubLoaded();
                    unsubError();
                    resolve();
                },
            );

            const unsubError = appOpenAd.addAdEventListener(
                AdEventType.ERROR,
                () => {
                    unsubLoaded();
                    unsubError();
                    isAppOpenLoaded = false;
                    isAppOpenLoading = false;
                    reject(new Error('App open ad error'));
                },
            );

            appOpenAd.load();

            setTimeout(() => {
                if (!isAppOpenLoaded) {
                    unsubLoaded();
                    unsubError();
                    isAppOpenLoading = false;
                    reject(new Error('App Open ad load timeout'));
                }
            }, 10000);
        } catch (error) {
            isAppOpenLoading = false;
            reject(error);
        }
    });
}

export function showAppOpenAd(): Promise<void> {
    return new Promise((resolve) => {
        // Check if ad is loaded and not expired
        if (!appOpenAd || !isAppOpenLoaded) {
            resolve();
            return;
        }
        if (isAppOpenShowing) {
            resolve();
            return;
        }

        // Don't show stale ads (over 4 hours old)
        if (Date.now() - appOpenLoadTime > APP_OPEN_AD_EXPIRY) {
            isAppOpenLoaded = false;
            loadAppOpenAd().catch(() => { });
            resolve();
            return;
        }

        try {
            isAppOpenShowing = true;
            let settled = false;
            const unsubClosed = appOpenAd.addAdEventListener(
                AdEventType.CLOSED,
                () => {
                    unsubClosed();
                    unsubError();
                    isAppOpenLoaded = false;
                    isAppOpenShowing = false;
                    loadAppOpenAd().catch(() => { });
                    if (!settled) {
                        settled = true;
                        resolve();
                    }
                },
            );

            const unsubError = appOpenAd.addAdEventListener(
                AdEventType.ERROR,
                () => {
                    unsubClosed();
                    unsubError();
                    isAppOpenLoaded = false;
                    isAppOpenShowing = false;
                    loadAppOpenAd().catch(() => { });
                    if (!settled) {
                        settled = true;
                        resolve();
                    }
                },
            );

            appOpenAd.show();
        } catch {
            isAppOpenLoaded = false;
            isAppOpenShowing = false;
            resolve();
        }
    });
}
