import sys
PATH = "src/services/adService.ts"
with open(PATH, "r", encoding="utf-8") as f:
    src = f.read()

def apply(old, new, label):
    global src
    c = src.count(old)
    if c != 1:
        print(f"!!! ABORT at '{label}': found {c}", file=sys.stderr)
        sys.exit(1)
    src = src.replace(old, new, 1)
    print("OK:", label)

apply(
    """// AdMob Service — Rewarded, Interstitial, and App Open ads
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
} from '../utils/constants';""",
    """// AdMob Service — Rewarded, Interstitial, and App Open ads
// Smart ad strategy: non-intrusive placement at natural break points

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

// ─── SDK Initialization ─────────────────────────────────────────
//
// Must run once at app launch, BEFORE any ad unit tries to load. On iOS we
// resolve App Tracking Transparency first — Apple requires the ATT prompt
// to be shown (or at least asked for) before any identifier-based ad
// request goes out, and Google's SDK will otherwise silently serve
// non-personalized ads only, which is safe but leaves money on the table
// if the user would have said yes.
let adsInitialized = false;

export async function initializeAds(): Promise<void> {
    if (adsInitialized) return;
    try {
        if (Platform.OS === 'ios') {
            try {
                await requestTrackingPermission();
            } catch {
                // If the ATT module isn't available for any reason, fall
                // through — the Mobile Ads SDK still works, just without
                // personalized ads.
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
    }
}""",
    "imports + initializeAds",
)

apply(
    """export function isRewardAdReady(): boolean {
    return isRewardedLoaded;
}""",
    """export function isRewardAdReady(): boolean {
    return isRewardedLoaded;
}

// ─── Interstitial Cadence Guard ─────────────────────────────────
// Keeps interstitials from ever firing back-to-back regardless of how the
// screen-level frequency counter is configured — the single most common
// way "ad-supported" apps end up feeling hostile and lose users.

const MIN_INTERSTITIAL_GAP_MS = 45 * 1000;
let lastInterstitialShownAt = 0;

export function canShowInterstitial(): boolean {
    return Date.now() - lastInterstitialShownAt > MIN_INTERSTITIAL_GAP_MS;
}

export function markInterstitialShown(): void {
    lastInterstitialShownAt = Date.now();
}""",
    "interstitial cadence guard",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
