// LeaderboardConsentOverlay — explicit opt-in before anything is uploaded to
// the public global leaderboard (App Store Review Guideline 5.1.2).
//
// Rendered as an inline overlay rather than a <Modal> for the same reason as the
// sign-in gate: a Modal is a real view controller on iOS and collides with ads
// and alerts.

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../context/ThemeContext';
import { PRIVACY_POLICY_URL } from '../utils/constants';

interface Props {
    visible: boolean;
    onAccept: () => void;
    onDecline: () => void;
}

export default function LeaderboardConsentOverlay({ visible, onAccept, onDecline }: Props) {
    const { t } = useTranslation();
    const { colors } = useTheme();

    if (!visible) return null;

    return (
        <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={[styles.iconWrapper, { backgroundColor: colors.primaryGlow }]}>
                    <Icon name="emoji-events" size={36} color={colors.primary} />
                </View>
                <Text style={[styles.title, { color: colors.text }]}>
                    {t('leaderboard_consent.title', { defaultValue: 'Join the Global Leaderboard?' })}
                </Text>
                <Text style={[styles.body, { color: colors.textSecondary }]}>
                    {t('leaderboard_consent.body', {
                        defaultValue:
                            'If you join, your name, profile photo and score will be uploaded to our server (Google Firebase) and shown publicly to other MathIQ players. Your email address is never shown or shared.',
                    })}
                </Text>
                <Text style={[styles.body, { color: colors.textMuted, fontSize: 13 }]}>
                    {t('leaderboard_consent.note', {
                        defaultValue:
                            'You can keep playing either way, and change this anytime in Settings.',
                    })}
                </Text>
                <TouchableOpacity onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => { })}>
                    <Text style={[styles.link, { color: colors.primary }]}>
                        {t('settings.privacy_policy', { defaultValue: 'Privacy Policy' })}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    onPress={onAccept}
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                    <Text style={styles.primaryBtnText}>
                        {t('leaderboard_consent.accept', { defaultValue: 'Join Leaderboard' })}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onDecline} style={styles.secondaryBtn}>
                    <Text style={[styles.secondaryBtnText, { color: colors.textMuted }]}>
                        {t('leaderboard_consent.decline', { defaultValue: 'Not now' })}
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
        zIndex: 1000,
        elevation: 1000,
    },
    card: {
        width: '100%',
        maxWidth: 360,
        borderRadius: 24,
        borderWidth: 1,
        padding: 24,
        alignItems: 'center',
    },
    iconWrapper: {
        width: 72,
        height: 72,
        borderRadius: 36,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '800',
        textAlign: 'center',
        marginBottom: 12,
    },
    body: {
        fontSize: 15,
        lineHeight: 21,
        textAlign: 'center',
        marginBottom: 10,
    },
    link: {
        fontSize: 14,
        fontWeight: '600',
        textDecorationLine: 'underline',
        marginBottom: 18,
    },
    primaryBtn: {
        width: '100%',
        paddingVertical: 14,
        borderRadius: 16,
        alignItems: 'center',
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    secondaryBtn: {
        paddingVertical: 14,
    },
    secondaryBtnText: {
        fontSize: 15,
        fontWeight: '600',
    },
});
