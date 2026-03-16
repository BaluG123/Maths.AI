import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';

interface Props {
    visible: boolean;
    levelNumber: number;
    pointsEarned: number;
    onNext: () => void;
    onBackToLevels: () => void;
}

export default function LevelCompleteModal({ visible, levelNumber, pointsEarned, onNext, onBackToLevels }: Props) {
    const { colors } = useTheme();
    const opacity = useRef(new Animated.Value(0)).current;
    const scale = useRef(new Animated.Value(0.92)).current;
    const confetti = useRef(new Animated.Value(0)).current;

    const title = useMemo(() => `Level ${levelNumber} Complete!`, [levelNumber]);

    useEffect(() => {
        if (!visible) return;
        opacity.setValue(0);
        scale.setValue(0.92);
        confetti.setValue(0);
        Animated.parallel([
            Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
            Animated.spring(scale, { toValue: 1, tension: 90, friction: 9, useNativeDriver: true }),
            Animated.timing(confetti, { toValue: 1, duration: 800, useNativeDriver: true }),
        ]).start();
    }, [confetti, opacity, scale, visible]);

    const confettiRotate = confetti.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '18deg'],
    });
    const confettiY = confetti.interpolate({
        inputRange: [0, 1],
        outputRange: [-14, 0],
    });

    return (
        <Modal visible={visible} transparent animationType="fade">
            <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
                <Animated.View style={[styles.card, { backgroundColor: colors.surface, opacity, transform: [{ scale }] }]}>
                    <View style={[styles.badge, { backgroundColor: colors.correctBg, borderColor: colors.correct }]}>
                        <Icon name="verified" size={22} color={colors.correct} />
                        <Text style={[styles.badgeText, { color: colors.correct }]}>{title}</Text>
                    </View>

                    <Animated.View style={[styles.celebrateRow, { transform: [{ translateY: confettiY }, { rotate: confettiRotate }] }]}>
                        <Text style={[styles.big, { color: colors.text }]}>Great job!</Text>
                        <Text style={[styles.small, { color: colors.textSecondary }]}>
                            +{pointsEarned} points
                        </Text>
                    </Animated.View>

                    <View style={styles.actions}>
                        <TouchableOpacity
                            onPress={onBackToLevels}
                            style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.surfaceElevated }]}
                            activeOpacity={0.85}
                        >
                            <Icon name="map" size={18} color={colors.textSecondary} />
                            <Text style={[styles.secondaryText, { color: colors.textSecondary }]}>Levels</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={onNext}
                            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.primaryText}>Next</Text>
                            <Icon name="arrow-forward" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 22,
    },
    card: {
        width: '100%',
        maxWidth: 380,
        borderRadius: 24,
        padding: 18,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 18,
        elevation: 16,
    },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 16,
        borderWidth: 1,
    },
    badgeText: {
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
    celebrateRow: {
        marginTop: 14,
        paddingVertical: 8,
        alignItems: 'center',
        gap: 6,
    },
    big: {
        fontSize: 22,
        fontWeight: '900',
        letterSpacing: 0.3,
    },
    small: {
        fontSize: 14,
        fontWeight: '700',
        opacity: 0.9,
    },
    actions: {
        marginTop: 16,
        flexDirection: 'row',
        gap: 12,
    },
    secondaryBtn: {
        flex: 1,
        height: 48,
        borderRadius: 16,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 8,
    },
    secondaryText: {
        fontSize: 14,
        fontWeight: '800',
    },
    primaryBtn: {
        flex: 1,
        height: 48,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 8,
    },
    primaryText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.2,
    },
});

