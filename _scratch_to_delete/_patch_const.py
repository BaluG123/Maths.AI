import sys
PATH = "src/utils/constants.ts"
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
    """// MathIQ Constants

export const APP_NAME = 'MathIQ';""",
    """// MathIQ Constants

import { Platform } from 'react-native';

export const APP_NAME = 'MathIQ';""",
    "import Platform",
)

apply(
    """// AdMob Unit IDs (test IDs — replace with real ones for production)
export const ADMOB_REWARD_AD_ID = 'ca-app-pub-2627956667785383/1005088037';
export const ADMOB_INTERSTITIAL_AD_ID = 'ca-app-pub-2627956667785383/9497346211';
export const ADMOB_APP_OPEN_AD_ID = 'ca-app-pub-2627956667785383/6623770866';
export const ADMOB_BANNER_AD_ID = 'ca-app-pub-2627956667785383/5310689196';""",
    """// AdMob Unit IDs — Android and iOS ALWAYS have separate App IDs and ad unit
// IDs in the AdMob console, even for "the same" ad placement. The Android
// IDs below are already live. For iOS you must create a separate iOS app
// entry in AdMob (see deploy_ios.md, step "AdMob for iOS") and paste its
// real ad unit IDs in here before shipping a release build — __DEV__ builds
// always use Google's official test IDs regardless, so debug testing works
// immediately either way.
const ANDROID_AD_IDS = {
    reward: 'ca-app-pub-2627956667785383/1005088037',
    interstitial: 'ca-app-pub-2627956667785383/9497346211',
    appOpen: 'ca-app-pub-2627956667785383/6623770866',
    banner: 'ca-app-pub-2627956667785383/5310689196',
};

// TODO(iOS launch): replace with your real iOS ad unit IDs from AdMob.
const IOS_AD_IDS = {
    reward: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    appOpen: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
    banner: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
};

const PLATFORM_AD_IDS = Platform.OS === 'ios' ? IOS_AD_IDS : ANDROID_AD_IDS;

export const ADMOB_REWARD_AD_ID = PLATFORM_AD_IDS.reward;
export const ADMOB_INTERSTITIAL_AD_ID = PLATFORM_AD_IDS.interstitial;
export const ADMOB_APP_OPEN_AD_ID = PLATFORM_AD_IDS.appOpen;
export const ADMOB_BANNER_AD_ID = PLATFORM_AD_IDS.banner;""",
    "platform-specific ad unit ids",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
