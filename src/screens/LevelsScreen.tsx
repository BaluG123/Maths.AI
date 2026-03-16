import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { FlashList } from '@shopify/flash-list';
import GradientBackground from '../components/GradientBackground';
import ProfileAvatar from '../components/ProfileAvatar';
import LevelNode from '../components/LevelNode';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { getRankInfo } from '../utils/rankCalculator';
import { getCompletedLevels, getUnlockedLevel, getUserScore } from '../utils/storageHelper';
import { getLeaderboard, getUserRank, UserRanking } from '../services/firebaseService';

const { width } = Dimensions.get('window');

const TOTAL_LEVELS = 1000;

type LevelState = 'locked' | 'current' | 'completed';

function getState(levelNumber: number, unlockedLevel: number, completedSet: Set<number>): LevelState {
    if (completedSet.has(levelNumber)) return 'completed';
    if (levelNumber === unlockedLevel) return 'current';
    return 'locked';
}

export default function LevelsScreen({ navigation }: any) {
    const { t } = useTranslation();
    const { colors } = useTheme();
    const { isSignedIn, user } = useAuth();
    const [score, setScore] = useState(0);
    const [completedLevels, setCompletedLevels] = useState<number[]>([]);
    const [unlockedLevel, setUnlockedLevel] = useState(1);
    const [refreshing, setRefreshing] = useState(false);
    const [leaderboard, setLeaderboard] = useState<UserRanking[]>([]);
    const [myRank, setMyRank] = useState<number>(0);

    // Entrance
    const headerOpacity = useRef(new Animated.Value(0)).current;
    const headerTranslate = useRef(new Animated.Value(10)).current;

    const completedSet = useMemo(() => new Set(completedLevels), [completedLevels]);
    const rankInfo = useMemo(() => getRankInfo(score), [score]);

    const levels = useMemo(() => Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1), []);

    const load = useCallback(async () => {
        const [s, done, unlocked] = await Promise.all([getUserScore(), getCompletedLevels(), getUnlockedLevel()]);
        setScore(s);
        setCompletedLevels(done);
        setUnlockedLevel(Math.min(Math.max(1, unlocked), TOTAL_LEVELS));

        // Leaderboard (non-blocking)
        getLeaderboard(10).then(setLeaderboard).catch(() => setLeaderboard([]));
        if (isSignedIn && user?.uid) {
            getUserRank(user.uid)
                .then((r) => setMyRank(r.rank || 0))
                .catch(() => setMyRank(0));
        } else {
            setMyRank(0);
        }
    }, [isSignedIn, user?.uid]);

    useEffect(() => {
        load();
        Animated.parallel([
            Animated.timing(headerOpacity, { toValue: 1, duration: 450, useNativeDriver: true }),
            Animated.spring(headerTranslate, { toValue: 0, tension: 70, friction: 10, useNativeDriver: true }),
        ]).start();
    }, [headerOpacity, headerTranslate, load]);

    useEffect(() => {
        const unsubscribe = navigation.addListener('focus', () => {
            load();
        });
        return unsubscribe;
    }, [load, navigation]);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await load();
        } finally {
            setRefreshing(false);
        }
    }, [load]);

    const handlePressLevel = useCallback(
        (levelNumber: number) => {
            const state = getState(levelNumber, unlockedLevel, completedSet);
            if (state === 'locked') return;
            navigation.navigate('Question', { levelNumber });
        },
        [completedSet, navigation, unlockedLevel],
    );

    const renderItem = useCallback(
        ({ item, index }: { item: number; index: number }) => {
            const side = index % 2 === 0 ? 'left' : 'right';
            const state = getState(item, unlockedLevel, completedSet);
            return (
                <LevelNode
                    levelNumber={item}
                    side={side}
                    state={state}
                    onPress={() => handlePressLevel(item)}
                />
            );
        },
        [completedSet, handlePressLevel, unlockedLevel],
    );

    return (
        <GradientBackground>
            <Animated.View
                style={[
                    styles.header,
                    {
                        opacity: headerOpacity,
                        transform: [{ translateY: headerTranslate }],
                    },
                ]}
            >
                <View style={styles.headerLeft}>
                    <View style={[styles.rankDot, { backgroundColor: `${rankInfo.color}25`, borderColor: rankInfo.color }]}>
                        <Icon name={rankInfo.icon} size={18} color={rankInfo.color} />
                    </View>
                    <View>
                        <Text style={[styles.title, { color: colors.text }]}>{t('common.start')}</Text>
                        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                            {t('common.solved')}: {completedLevels.length} · {t('common.score')}: {score}
                        </Text>
                    </View>
                </View>

                <View style={styles.headerRight}>
                    <TouchableOpacity
                        onPress={() => navigation.navigate('Settings')}
                        style={[styles.iconBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                        activeOpacity={0.8}
                    >
                        <Icon name="settings" size={20} color={colors.textSecondary} />
                    </TouchableOpacity>
                    <ProfileAvatar onPress={() => navigation.navigate('Profile')} size={36} />
                </View>
            </Animated.View>

            <View style={styles.mapContainer}>
                {/* Subtle path backbone */}
                <View pointerEvents="none" style={[styles.pathBackbone, { backgroundColor: 'rgba(255,255,255,0.06)' }]} />

                <FlashList
                    data={levels}
                    renderItem={renderItem}
                    keyExtractor={(n) => String(n)}
                    estimatedItemSize={84}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textMuted} />}
                    ListHeaderComponent={
                        <View style={styles.heroCard}>
                            <View style={[styles.heroInner, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
                                <View style={styles.heroTopRow}>
                                    <Text style={[styles.heroTitle, { color: colors.text }]}>{t('common.tagline')}</Text>
                                    <View style={[styles.heroBadge, { backgroundColor: colors.primaryGlow }]}>
                                        <Text style={[styles.heroBadgeText, { color: colors.primary }]}>Level {unlockedLevel}</Text>
                                    </View>
                                </View>
                                <Text style={[styles.heroDesc, { color: colors.textSecondary }]}>
                                    Tap the glowing level to continue. Completed levels stay open for replay.
                                </Text>
                            </View>

                            <View style={[styles.leaderCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
                                <View style={styles.leaderHeader}>
                                    <View style={styles.leaderHeaderLeft}>
                                        <Icon name="emoji-events" size={18} color={colors.secondary} />
                                        <Text style={[styles.leaderTitle, { color: colors.text }]}>Global leaderboard</Text>
                                    </View>
                                    {myRank > 0 && (
                                        <View style={[styles.rankPill, { backgroundColor: colors.primaryGlow }]}>
                                            <Text style={[styles.rankPillText, { color: colors.primary }]}>Your rank #{myRank}</Text>
                                        </View>
                                    )}
                                </View>

                                {leaderboard.length === 0 ? (
                                    <Text style={[styles.leaderEmpty, { color: colors.textMuted }]}>No rankings yet.</Text>
                                ) : (
                                    <View style={styles.leaderList}>
                                        {leaderboard.slice(0, 5).map((p, idx) => {
                                            const isMe = p.userId === user?.uid;
                                            return (
                                                <View key={p.userId} style={[styles.leaderRow, { borderBottomColor: colors.border }]}>
                                                    <Text style={[styles.leaderRank, { color: colors.textMuted }]}>{idx + 1}</Text>
                                                    <Text
                                                        style={[styles.leaderName, { color: colors.text, fontWeight: isMe ? '800' : '500' }]}
                                                        numberOfLines={1}
                                                    >
                                                        {isMe ? 'You' : (p.displayName || 'Player')}
                                                    </Text>
                                                    <Text style={[styles.leaderScore, { color: colors.primary }]}>{p.score}</Text>
                                                </View>
                                            );
                                        })}
                                        <TouchableOpacity
                                            onPress={() => navigation.navigate('Profile')}
                                            style={styles.leaderMoreBtn}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={[styles.leaderMoreText, { color: colors.secondary }]}>View full leaderboard</Text>
                                            <Icon name="arrow-forward" size={16} color={colors.secondary} />
                                        </TouchableOpacity>
                                    </View>
                                )}
                            </View>
                        </View>
                    }
                    ListFooterComponent={<View style={{ height: 40 }} />}
                />
            </View>
        </GradientBackground>
    );
}

const styles = StyleSheet.create({
    header: {
        paddingTop: 54,
        paddingHorizontal: 16,
        paddingBottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    rankDot: {
        width: 38,
        height: 38,
        borderRadius: 19,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        fontSize: 18,
        fontWeight: '900',
        letterSpacing: 0.5,
    },
    subtitle: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 2,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    iconBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    mapContainer: {
        flex: 1,
        position: 'relative',
    },
    pathBackbone: {
        position: 'absolute',
        left: width / 2 - 2,
        top: 0,
        bottom: 0,
        width: 4,
        borderRadius: 2,
        opacity: 0.45,
    },
    listContent: {
        paddingBottom: 20,
    },
    heroCard: {
        paddingHorizontal: 16,
        paddingBottom: 8,
        paddingTop: 6,
    },
    heroInner: {
        borderRadius: 18,
        borderWidth: 1,
        padding: 14,
    },
    heroTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    heroTitle: {
        flex: 1,
        fontSize: 14,
        fontWeight: '800',
    },
    heroBadge: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
    },
    heroBadgeText: {
        fontSize: 12,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
    heroDesc: {
        marginTop: 8,
        fontSize: 12,
        fontWeight: '500',
        lineHeight: 18,
    },
    leaderCard: {
        marginTop: 12,
        borderRadius: 18,
        borderWidth: 1,
        padding: 14,
    },
    leaderHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        marginBottom: 10,
    },
    leaderHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    leaderTitle: {
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
    rankPill: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
    },
    rankPillText: {
        fontSize: 12,
        fontWeight: '900',
    },
    leaderEmpty: {
        fontSize: 12,
        fontWeight: '600',
        paddingVertical: 6,
    },
    leaderList: {
        gap: 6,
    },
    leaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 8,
        borderBottomWidth: 0.5,
    },
    leaderRank: {
        width: 18,
        fontSize: 12,
        fontWeight: '800',
        textAlign: 'center',
    },
    leaderName: {
        flex: 1,
        fontSize: 13,
    },
    leaderScore: {
        fontSize: 13,
        fontWeight: '900',
    },
    leaderMoreBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingTop: 8,
    },
    leaderMoreText: {
        fontSize: 12,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
});

