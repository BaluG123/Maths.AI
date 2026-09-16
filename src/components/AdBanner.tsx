// AdBanner — Non-intrusive banner ad component
// Themed to match app design, placed at natural content boundaries.
//
// A banner that fails to fill used to leave a padded, empty grey slab in the
// layout, which reads as "this app is broken" far more than a missing ad ever
// would. Now it takes up no space at all until it actually has something to
// show, and it quietly retries a few times with backoff in case the failure was
// only a dropped connection.

import React from 'react';
import { View, StyleSheet } from 'react-native';
import { BannerAd, BannerAdSize, TestIds } from 'react-native-google-mobile-ads';
import { useTheme } from '../context/ThemeContext';
import { ADMOB_BANNER_AD_ID } from '../utils/constants';

const BANNER_AD_UNIT_ID = __DEV__ ? TestIds.BANNER : ADMOB_BANNER_AD_ID;

const MAX_RETRIES = 3;
const RETRY_BASE_MS = 8000;

interface Props {
    style?: any;
}

function AdBanner({ style }: Props) {
    const { colors } = useTheme();
    const [loaded, setLoaded] = React.useState(false);
    const [givenUp, setGivenUp] = React.useState(false);
    const [attemptKey, setAttemptKey] = React.useState(0);
    const retries = React.useRef(0);
    const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    React.useEffect(() => {
        return () => {
            if (timer.current) clearTimeout(timer.current);
        };
    }, []);

    const handleLoaded = React.useCallback(() => {
        retries.current = 0;
        setLoaded(true);
    }, []);

    const handleFailed = React.useCallback(() => {
        setLoaded(false);

        if (retries.current >= MAX_RETRIES) {
            // Out of retries: stay collapsed and stop asking. No error, no gap,
            // nothing for the player to notice.
            setGivenUp(true);
            return;
        }

        const delay = RETRY_BASE_MS * Math.pow(2, retries.current);
        retries.current += 1;
        timer.current = setTimeout(() => setAttemptKey(k => k + 1), delay);
    }, []);

    if (givenUp) return null;

    return (
        <View
            style={[
                styles.container,
                loaded ? { backgroundColor: colors.surface } : styles.collapsed,
                loaded ? style : null,
            ]}
        >
            <BannerAd
                key={attemptKey}
                unitId={BANNER_AD_UNIT_ID}
                size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
                requestOptions={{
                    keywords: ['math', 'education', 'puzzle', 'brain', 'learning'],
                }}
                onAdLoaded={handleLoaded}
                onAdFailedToLoad={handleFailed}
            />
        </View>
    );
}

export default React.memo(AdBanner);

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 4,
        marginTop: 16,
        borderRadius: 12,
        overflow: 'hidden',
    },
    // Takes zero vertical space until an ad has actually filled.
    collapsed: {
        height: 0,
        marginTop: 0,
        paddingVertical: 0,
    },
});
