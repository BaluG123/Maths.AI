// MathIQ Constants

import { Platform } from 'react-native';

export const APP_NAME = 'MathIQ';
export const APP_TAGLINE = 'Sharpen Your Mind. Test Your IQ.';
export const APP_VERSION = '1.0.0';

// Public URL of policies/privacy_policy.html. MUST be the same URL entered in
// App Store Connect → App Information → Privacy Policy URL (Guideline 5.1.2).
// TODO: confirm this is the exact live URL before archiving.
export const PRIVACY_POLICY_URL = 'https://sites.google.com/view/mathiqprivacypolicy/home';

// Numeric Apple ID from App Store Connect → App Information.
export const IOS_APP_STORE_ID = '6812436602';

// Free questions before sign-in required
export const FREE_QUESTION_LIMIT = 5;

// Trials per question before ad required
export const MAX_TRIALS_PER_QUESTION = 2;

// Loading delay for question transition (ms)
export const LOADING_DELAY = 2000;

// Auto-scroll delay after correct answer (ms)
export const CORRECT_ANSWER_DELAY = 1500;

// Splash screen duration (ms)
export const SPLASH_DURATION = 3000;

// AdMob Unit IDs — Android and iOS ALWAYS have separate App IDs and ad unit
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
    reward: 'ca-app-pub-2627956667785383/5384822025',
    interstitial: 'ca-app-pub-2627956667785383/3880168666',
    appOpen: 'ca-app-pub-2627956667785383/3389214078',
    banner: 'ca-app-pub-2627956667785383/7690229198',
};

const PLATFORM_AD_IDS = Platform.OS === 'ios' ? IOS_AD_IDS : ANDROID_AD_IDS;

export const ADMOB_REWARD_AD_ID = PLATFORM_AD_IDS.reward;
export const ADMOB_INTERSTITIAL_AD_ID = PLATFORM_AD_IDS.interstitial;
export const ADMOB_APP_OPEN_AD_ID = PLATFORM_AD_IDS.appOpen;
export const ADMOB_BANNER_AD_ID = PLATFORM_AD_IDS.banner;

// Show interstitial ad every N questions (natural break)
export const INTERSTITIAL_FREQUENCY = 5;

// Rank thresholds
export const RANK_TIERS = [
    { minScore: 0, title: 'Beginner', icon: 'school', color: '#8B93B0' },
    { minScore: 100, title: 'Thinker', icon: 'lightbulb-outline', color: '#FFD700' },
    { minScore: 300, title: 'Analyst', icon: 'trending-up', color: '#00D4AA' },
    { minScore: 600, title: 'Genius', icon: 'flash-on', color: '#6C63FF' },
    { minScore: 1000, title: 'Mastermind', icon: 'emoji-events', color: '#FF6B9D' },
    { minScore: 2000, title: 'Legendary', icon: 'auto-awesome', color: '#FF9800' },
    { minScore: 4000, title: 'Grandmaster', icon: 'workspace-premium', color: '#E040FB' },
];

// Score calculation
export const CORRECT_ANSWER_POINTS = 10;
export const STREAK_BONUS_MULTIPLIER = 2;
export const WRONG_ANSWER_PENALTY = 2;

// AsyncStorage keys (keep @mathai prefix to preserve user data)
export const STORAGE_KEYS = {
    COMPLETED_QUESTIONS: '@mathai_completed_questions',
    THEME_MODE: '@mathai_theme_mode',
    SOUND_ENABLED: '@mathai_sound_enabled',
    NOTIFICATIONS_ENABLED: '@mathai_notifications_enabled',
    USER_SCORE: '@mathai_user_score',
    USER_STREAK: '@mathai_user_streak',
    CURRENT_LEVEL: '@mathai_current_level',
    // Per-user opt-in for the public global leaderboard ('granted' | 'denied').
    LEADERBOARD_CONSENT_PREFIX: '@mathai_leaderboard_consent_',
};

// Question categories
export const CATEGORIES = [
    'Number Series',
    'Pattern Recognition',
    'Arithmetic',
    'Algebra',
    'Geometry',
    'Logic',
    'Probability',
    'Sequences',
    'Math Tricks',
    'Brain Teasers',
];
