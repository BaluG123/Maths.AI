import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';

type LevelState = 'locked' | 'current' | 'completed';

interface Props {
    levelNumber: number;
    state: LevelState;
    side: 'left' | 'right';
    onPress?: () => void;
}

function LevelNode({ levelNumber, state, side, onPress }: Props) {
    const { colors } = useTheme();
    const pulse = useRef(new Animated.Value(1)).current;
    const glow = useRef(new Animated.Value(state === 'current' ? 1 : 0)).current;

    useEffect(() => {
        if (state === 'current') {
            const pulseAnim = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulse, { toValue: 1.06, duration: 700, useNativeDriver: true }),
                    Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
                ]),
            );
            pulseAnim.start();
            Animated.loop(
                Animated.sequence([
                    Animated.timing(glow, { toValue: 0.2, duration: 900, useNativeDriver: true }),
                    Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }),
                ]),
            ).start();
            return () => pulseAnim.stop();
        }
        if (state === 'completed') {
            const donePulse = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulse, { toValue: 1.03, duration: 1200, useNativeDriver: true }),
                    Animated.timing(pulse, { toValue: 1, duration: 1200, useNativeDriver: true }),
                ]),
            );
            donePulse.start();
            return () => donePulse.stop();
        }
        return;
    }, [glow, pulse, state]);

    const disabled = state === 'locked';
    const conf = useMemo(() => {
        switch (state) {
            case 'completed':
                return {
                    bg: colors.correctBg,
                    border: colors.correct,
                    icon: 'check',
                    iconColor: colors.correct,
                    labelColor: colors.text,
                };
            case 'current':
                return {
                    bg: colors.primaryGlow,
                    border: colors.primary,
                    icon: 'play-arrow',
                    iconColor: colors.primary,
                    labelColor: colors.text,
                };
            default:
                return {
                    bg: colors.surfaceElevated,
                    border: colors.border,
                    icon: 'lock',
                    iconColor: colors.textMuted,
                    labelColor: colors.textMuted,
                };
        }
    }, [colors, state]);

    return (
        <View style={[styles.row, side === 'left' ? styles.rowLeft : styles.rowRight]}>
            <Animated.View style={{ transform: [{ scale: pulse }] }}>
                {/* Shadow wrapper avoids Android square-corner artifacts */}
                <View
                    style={[
                        styles.shadowWrap,
                        {
                            shadowColor: state === 'current' ? colors.primary : '#000',
                            opacity: disabled ? 0.6 : 1,
                        },
                    ]}
                >
                    <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={disabled}
                        onPress={onPress}
                        style={[
                            styles.node,
                            {
                                backgroundColor: conf.bg,
                                borderColor: conf.border,
                            },
                        ]}
                    >
                    {state === 'current' && (
                        <Animated.View
                            pointerEvents="none"
                            style={[
                                styles.glowRing,
                                {
                                    borderColor: colors.primary,
                                    opacity: glow,
                                },
                            ]}
                        />
                    )}

                    <View style={styles.iconCircle}>
                        <Icon name={conf.icon} size={20} color={conf.iconColor} />
                    </View>
                    <Text style={[styles.levelText, { color: conf.labelColor }]}>Level {levelNumber}</Text>
                    </TouchableOpacity>
                </View>
            </Animated.View>
        </View>
    );
}

export default React.memo(LevelNode);

const styles = StyleSheet.create({
    row: {
        width: '100%',
        paddingVertical: 14,
    },
    rowLeft: {
        alignItems: 'flex-start',
        paddingLeft: 24,
    },
    rowRight: {
        alignItems: 'flex-end',
        paddingRight: 24,
    },
    shadowWrap: {
        borderRadius: 18,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.18,
        shadowRadius: 18,
        elevation: 6,
    },
    node: {
        width: 150,
        height: 56,
        borderRadius: 18,
        borderWidth: 1,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        overflow: 'hidden',
    },
    glowRing: {
        position: 'absolute',
        left: -6,
        right: -6,
        top: -6,
        bottom: -6,
        borderRadius: 24,
        borderWidth: 2,
    },
    iconCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.08)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    levelText: {
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 0.2,
    },
});

