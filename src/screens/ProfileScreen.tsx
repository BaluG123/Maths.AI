import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import GradientBackground from '../components/GradientBackground';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getRankInfo } from '../utils/rankCalculator';
import { getUserScore, getCompletedLevels } from '../utils/storageHelper';
import { getLeaderboard, getUserRank, UserRanking } from '../services/firebaseService';
import { useTranslation } from 'react-i18next';

export default function ProfileScreen({ navigation }: any) {
    const { t } = useTranslation();
    const { colors } = useTheme();
    const { user, isSignedIn, signInWithGoogle, signOut } = useAuth();
    const [score, setScore] = useState(0);
    const [completed, setCompleted] = useState(0);
    const [myRank, setMyRank] = useState(0);
    const [leaderboard, setLeaderboard] = useState<UserRanking[]>([]);

    const rankInfo = useMemo(() => getRankInfo(score), [score]);

    const load = useCallback(async () => {
        const [s, levels] = await Promise.all([getUserScore(), getCompletedLevels()]);
        setScore(s);
        setCompleted(levels.length);
        getLeaderboard(20).then(setLeaderboard).catch(() => setLeaderboard([]));
        if (isSignedIn && user?.uid) {
            getUserRank(user.uid).then((r) => setMyRank(r.rank || 0)).catch(() => setMyRank(0));
        } else {
            setMyRank(0);
        }
    }, [isSignedIn, user?.uid]);

    useEffect(() => {
        load();
        const unsub = navigation.addListener('focus', load);
        return unsub;
    }, [load, navigation]);

    return (
        <GradientBackground>
            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconTap}>
                        <Icon name="arrow-back-ios" size={18} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={[styles.headerTitle, { color: colors.text }]}>{t('common.profile', { defaultValue: 'Profile' })}</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('Settings')} style={styles.iconTap}>
                        <Icon name="settings" size={20} color={colors.textSecondary} />
                    </TouchableOpacity>
                </View>

                <View style={[styles.card, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
                    <View style={styles.profileRow}>
                        <View style={[styles.avatarWrap, { borderColor: colors.primary, backgroundColor: colors.surface }]}>
                            {isSignedIn && user?.photoURL ? (
                                <Image source={{ uri: user.photoURL }} style={styles.avatarImg} />
                            ) : (
                                <Icon name="person" size={36} color={colors.textSecondary} />
                            )}
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.name, { color: colors.text }]}>
                                {isSignedIn ? (user?.displayName || 'Player') : 'Guest'}
                            </Text>
                            <Text style={[styles.sub, { color: colors.textMuted }]}>
                                {isSignedIn ? (user?.email || '') : t('settings.guest', { defaultValue: 'Guest player' })}
                            </Text>
                        </View>
                        <View style={[styles.rankChip, { backgroundColor: `${rankInfo.color}20`, borderColor: rankInfo.color }]}>
                            <Icon name={rankInfo.icon} size={16} color={rankInfo.color} />
                            <Text style={[styles.rankChipText, { color: rankInfo.color }]}>{rankInfo.title}</Text>
                        </View>
                    </View>

                    <View style={styles.statsRow}>
                        <View style={[styles.statBox, { borderColor: colors.border }]}>
                            <Text style={[styles.statVal, { color: colors.text }]}>{score}</Text>
                            <Text style={[styles.statLbl, { color: colors.textMuted }]}>{t('common.score')}</Text>
                        </View>
                        <View style={[styles.statBox, { borderColor: colors.border }]}>
                            <Text style={[styles.statVal, { color: colors.text }]}>{completed}</Text>
                            <Text style={[styles.statLbl, { color: colors.textMuted }]}>{t('common.solved')}</Text>
                        </View>
                        <View style={[styles.statBox, { borderColor: colors.border }]}>
                            <Text style={[styles.statVal, { color: colors.text }]}>{myRank ? `#${myRank}` : '—'}</Text>
                            <Text style={[styles.statLbl, { color: colors.textMuted }]}>Global rank</Text>
                        </View>
                    </View>

                    {!isSignedIn ? (
                        <TouchableOpacity onPress={signInWithGoogle} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
                            <Icon name="login" size={18} color="#FFF" />
                            <Text style={styles.primaryBtnText}>{t('common.signin')}</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity onPress={signOut} style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                            <Icon name="logout" size={18} color={colors.textSecondary} />
                            <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>{t('common.logout')}</Text>
                        </TouchableOpacity>
                    )}
                </View>

                <View style={[styles.card, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
                    <View style={styles.leaderHeader}>
                        <Icon name="emoji-events" size={20} color={colors.secondary} />
                        <Text style={[styles.leaderTitle, { color: colors.text }]}>Global leaderboard</Text>
                    </View>
                    {leaderboard.length === 0 ? (
                        <Text style={{ color: colors.textMuted, fontWeight: '600' }}>No rankings yet.</Text>
                    ) : (
                        <View style={{ gap: 8 }}>
                            {leaderboard.map((p, idx) => {
                                const isMe = p.userId === user?.uid;
                                return (
                                    <View key={p.userId} style={[styles.leaderRow, { borderBottomColor: colors.border }]}>
                                        <Text style={[styles.leaderRank, { color: colors.textMuted }]}>{idx + 1}</Text>
                                        <Text style={[styles.leaderName, { color: colors.text, fontWeight: isMe ? '900' : '600' }]} numberOfLines={1}>
                                            {isMe ? 'You' : (p.displayName || 'Player')}
                                        </Text>
                                        <Text style={[styles.leaderScore, { color: colors.primary }]}>{p.score}</Text>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
                <View style={{ height: 30 }} />
            </ScrollView>
        </GradientBackground>
    );
}

const styles = StyleSheet.create({
    scroll: {
        paddingTop: 54,
        paddingHorizontal: 16,
        paddingBottom: 24,
        gap: 12,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    iconTap: {
        width: 40,
        height: 40,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '900',
        letterSpacing: 0.3,
    },
    card: {
        borderRadius: 20,
        borderWidth: 1,
        padding: 16,
    },
    profileRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    avatarWrap: {
        width: 64,
        height: 64,
        borderRadius: 32,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    avatarImg: {
        width: 60,
        height: 60,
        borderRadius: 30,
    },
    name: {
        fontSize: 18,
        fontWeight: '900',
    },
    sub: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 2,
    },
    rankChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
    },
    rankChipText: {
        fontSize: 12,
        fontWeight: '900',
    },
    statsRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
        marginBottom: 12,
    },
    statBox: {
        flex: 1,
        borderWidth: 1,
        borderRadius: 16,
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
    },
    statVal: {
        fontSize: 16,
        fontWeight: '900',
    },
    statLbl: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.3,
        textTransform: 'uppercase',
    },
    primaryBtn: {
        height: 48,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 8,
        marginTop: 6,
    },
    primaryBtnText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
    secondaryBtn: {
        height: 48,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 8,
        marginTop: 6,
        borderWidth: 1,
    },
    secondaryBtnText: {
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
    leaderHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    leaderTitle: {
        fontSize: 16,
        fontWeight: '900',
    },
    leaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: 0.5,
    },
    leaderRank: {
        width: 18,
        textAlign: 'center',
        fontWeight: '900',
    },
    leaderName: {
        flex: 1,
        fontSize: 13,
    },
    leaderScore: {
        fontSize: 13,
        fontWeight: '900',
    },
});

