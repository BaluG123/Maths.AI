// QuestionScreen — Premium horizontal-swipe quiz with glassmorphism UI
// Features: per-page horizontal scroll, animated cards, interstitial ads, reward ad, sign-in gate
// Polish: celebration overlay, encouragement toast, heart lives, auto-hint, rate app

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Dimensions,
    TouchableOpacity,
    Alert,
    Animated,
    Easing,
    Platform,
    Linking,
    Vibration,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialIcons';
import GradientBackground from '../components/GradientBackground';
import ProfileAvatar from '../components/ProfileAvatar';
import OptionButton from '../components/OptionButton';
import AppleSignInButton from '../components/AppleSignInButton';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useTranslation } from 'react-i18next';
import {
    FREE_QUESTION_LIMIT,
    MAX_TRIALS_PER_QUESTION,
    CORRECT_ANSWER_POINTS,
    WRONG_ANSWER_PENALTY,
    STREAK_BONUS_MULTIPLIER,
    INTERSTITIAL_FREQUENCY,
} from '../utils/constants';
import {
    getCompletedQuestions,
    markQuestionCompleted,
    getUserScore,
    setUserScore,
    getUserStreak,
    setUserStreak,
    getLeaderboardConsent,
    setLeaderboardConsent,
    LeaderboardConsent,
} from '../utils/storageHelper';
import LeaderboardConsentOverlay from '../components/LeaderboardConsentOverlay';
import { saveUserScore } from '../services/firebaseService';
import {
    showRewardAd,
    loadRewardAd,
    loadInterstitialAd,
    showInterstitialAd,
    canShowInterstitial,
    markInterstitialShown,
} from '../services/adService';
import {
    acquireScreen,
    releaseScreen,
    waitForFreeScreen,
    runWhenScreenFree,
} from '../utils/screenPresentation';
import { getPlayOrder } from '../utils/questionOrder';
import { generateEndlessBatch } from '../utils/questionGenerator';
import questionsData from '../data/questions.json';

const ENDLESS_UNLOCK_KEY = '@mathai_endless_unlocked';

const { width } = Dimensions.get('window');

// Lazy-load localized questions & build O(1) lookup map
let _localizedMap: Map<string, any> | null = null;
function getLocalizedMap(): Map<string, any> {
    if (!_localizedMap) {
        try {
            const data = require('../data/localized_questions.json');
            _localizedMap = new Map();
            for (const item of data) {
                _localizedMap.set(item.id, item);
            }
        } catch {
            _localizedMap = new Map();
        }
    }
    return _localizedMap;
}

interface Question {
    id: string;
    category: string;
    difficulty: string;
    question: string;
    options: string[];
    correctIndex: number;
    hint: string;
    solution: string;
    explanation: string;
}

type OptionState = 'default' | 'correct' | 'wrong' | 'selected';

// Encouraging messages after wrong answer
const ENCOURAGEMENTS = [
    "Almost! Give it another shot 💪",
    "So close! Think again 🧠",
    "Not quite — you've got this! 🎯",
    "Keep trying, you're learning! 📚",
    "Good attempt! Try once more 🔥",
];

// Celebration messages on correct answer
const CELEBRATIONS = [
    "Brilliant! 🎉",
    "Genius move! 🧠✨",
    "Nailed it! 🎯",
    "Perfect! 💫",
    "Outstanding! 🏆",
    "You're on fire! 🔥",
    "Incredible! ⚡",
];

// Rate app milestones
const RATE_APP_MILESTONES = [10, 25, 50];

export default function QuestionScreen({ navigation }: any) {
    const { t, i18n } = useTranslation();
    const { colors } = useTheme();
    const { user, isSignedIn, signInWithGoogle, signInWithApple } = useAuth();
    const { playCorrectSound, playWrongSound, playLevelUpSound, soundEnabled } = useSound();
    const isMountedRef = useRef(true);
    const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
    const questionsRef = useRef<Question[]>([]);
    const endlessModeRef = useRef(false);

    const [questions, setQuestions] = useState<Question[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [trials, setTrials] = useState<{ [key: string]: number }>({});
    const [optionStates, setOptionStates] = useState<{ [key: string]: OptionState[] }>({});
    const [showHint, setShowHint] = useState<{ [key: string]: boolean }>({});
    const [showSolution, setShowSolution] = useState<{ [key: string]: boolean }>({});
    const [answered, setAnswered] = useState<{ [key: string]: boolean }>({});
    const [showSignInModal, setShowSignInModal] = useState(false);
    // Per-question celebration copy for the inline result panel. No overlay,
    // no backdrop, no separate view tree — just part of the card.
    const [resultInfo, setResultInfo] = useState<{ [key: string]: { title: string; points: number } }>({});
    const [score, setScore] = useState(0);
    const [streak, setStreak] = useState(0);
    const [levelNumber, setLevelNumber] = useState(1);
    const [questionsAnswered, setQuestionsAnswered] = useState(0);

    // Global leaderboard opt-in (Guideline 5.1.2). Scores are only uploaded
    // once the signed-in player has explicitly agreed.
    const [showLeaderboardConsent, setShowLeaderboardConsent] = useState(false);
    const leaderboardConsentRef = useRef<LeaderboardConsent>(null);

    // Feedback overlays
    const [feedbackType, setFeedbackType] = useState<'correct' | 'wrong' | null>(null);
    const [feedbackMessage, setFeedbackMessage] = useState('');
    const [pointsEarned, setPointsEarned] = useState(0);

    // Animations
    const headerOpacity = useRef(new Animated.Value(0)).current;
    const scoreScale = useRef(new Animated.Value(1)).current;
    const streakBounce = useRef(new Animated.Value(1)).current;
    const cardEntrance = useRef(new Animated.Value(0)).current;
    const levelGlow = useRef(new Animated.Value(0.4)).current;
    const dotScale = useRef(new Animated.Value(1)).current;
    const feedbackOpacity = useRef(new Animated.Value(0)).current;
    const feedbackScale = useRef(new Animated.Value(0.5)).current;
    const feedbackSlide = useRef(new Animated.Value(50)).current;

    useEffect(() => {
        isMountedRef.current = true;
        initQuestions();
        loadRewardAd().catch(() => { });
        loadInterstitialAd().catch(() => { });

        Animated.timing(headerOpacity, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
        }).start();

        // Pulsing level glow
        const levelGlowLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(levelGlow, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
                Animated.timing(levelGlow, { toValue: 0.4, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
            ]),
        );
        levelGlowLoop.start();

        // Pulsing dot
        const dotLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(dotScale, { toValue: 1.4, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
                Animated.timing(dotScale, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
            ]),
        );
        dotLoop.start();

        return () => {
            isMountedRef.current = false;
            for (const tId of timeoutsRef.current) clearTimeout(tId);
            timeoutsRef.current = [];

            // These two loops never end on their own. Leaving them driving views
            // that Fabric is about to recycle is a hard, uncatchable crash, so
            // stop them — and every other value on this screen — explicitly.
            levelGlowLoop.stop();
            dotLoop.stop();
            [
                headerOpacity,
                scoreScale,
                streakBounce,
                cardEntrance,
                levelGlow,
                dotScale,
                feedbackOpacity,
                feedbackScale,
                feedbackSlide,
            ].forEach(value => {
                try {
                    value.stopAnimation();
                } catch {
                    // Never throw while tearing down.
                }
            });
        };
    }, []);

    const animateCardEntrance = () => {
        cardEntrance.setValue(0);
        Animated.spring(cardEntrance, {
            toValue: 1,
            tension: 60,
            friction: 8,
            useNativeDriver: true,
        }).start();
    };

    useEffect(() => {
        animateCardEntrance();
    }, [currentIndex]);

    useEffect(() => {
        questionsRef.current = questions;
    }, [questions]);

    const initQuestions = async () => {
        const completed = await getCompletedQuestions();
        const bank = questionsData as Question[];
        // Variety fix: play the bank in a shuffled, category-interleaved
        // order instead of file order (which was 100 Number Series in a
        // row, then 100 Pattern Recognition, etc — the real reason the app
        // felt like "the same logic every question").
        const ordered = await getPlayOrder(bank);
        const remaining = ordered.filter(q => !completed.includes(q.id));
        if (!isMountedRef.current) return;

        if (remaining.length === 0) {
            // The full curated bank is already finished — start straight in
            // Endless Mode instead of dead-ending the session.
            endlessModeRef.current = true;
            setQuestions(generateEndlessBatch(0, 50) as unknown as Question[]);
        } else {
            endlessModeRef.current = false;
            setQuestions(remaining);
        }

        const s = await getUserScore();
        if (!isMountedRef.current) return;
        setScore(s);
        const st = await getUserStreak();
        if (!isMountedRef.current) return;
        setStreak(st);
        setLevelNumber(completed.length + 1);
    };

    const animateScore = () => {
        Animated.sequence([
            Animated.timing(scoreScale, { toValue: 1.3, duration: 150, useNativeDriver: true }),
            Animated.spring(scoreScale, { toValue: 1, tension: 80, friction: 5, useNativeDriver: true }),
        ]).start();
    };

    const animateStreak = () => {
        Animated.sequence([
            Animated.timing(streakBounce, { toValue: 1.4, duration: 200, useNativeDriver: true }),
            Animated.spring(streakBounce, { toValue: 1, tension: 100, friction: 6, useNativeDriver: true }),
        ]).start();
    };

    // ─── Feedback Toast ─────────────────────────────────────────

    const showFeedback = (type: 'correct' | 'wrong', message: string, points?: number) => {
        setFeedbackType(type);
        setFeedbackMessage(message);
        setPointsEarned(points || 0);

        feedbackOpacity.setValue(0);
        feedbackScale.setValue(0.5);
        feedbackSlide.setValue(50);

        Animated.parallel([
            Animated.spring(feedbackOpacity, { toValue: 1, tension: 80, friction: 8, useNativeDriver: true }),
            Animated.spring(feedbackScale, { toValue: 1, tension: 80, friction: 6, useNativeDriver: true }),
            Animated.spring(feedbackSlide, { toValue: 0, tension: 60, friction: 8, useNativeDriver: true }),
        ]).start();

        // Auto-dismiss
        const tId = setTimeout(() => {
            if (!isMountedRef.current) return;
            Animated.parallel([
                Animated.timing(feedbackOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
                Animated.timing(feedbackSlide, { toValue: -30, duration: 300, useNativeDriver: true }),
            ]).start(() => {
                setFeedbackType(null);
            });
        }, type === 'correct' ? 1200 : 1800);
        timeoutsRef.current.push(tId);
    };

    // ─── Rate App ───────────────────────────────────────────────

    const maybeShowRateApp = (totalAnswered: number) => {
        // iOS: Guideline 5.6.1 disallows custom "rate us" prompts. Rating on iOS
        // is offered only from the user-initiated "Rate MathIQ" row in Settings.
        if (Platform.OS === 'ios') return;
        if (!RATE_APP_MILESTONES.includes(totalAnswered)) return;

        // The celebration sheet is on screen the moment this fires. Queue the
        // prompt so it only appears once the player has dismissed it — an Alert
        // presented over a Modal is an instant crash on iOS.
        const storeUrl = 'https://play.google.com/store/apps/details?id=com.devuniverse';

        setTimeout(() => {
            runWhenScreenFree(() => {
                acquireScreen('rate-alert');
                Alert.alert(
                    '⭐ Enjoying MathIQ?',
                    `You've solved ${totalAnswered} questions! Would you like to rate us?`,
                    [
                        {
                            text: 'Later',
                            style: 'cancel',
                            onPress: () => releaseScreen('rate-alert'),
                        },
                        {
                            text: 'Rate Now ⭐',
                            onPress: () => {
                                releaseScreen('rate-alert');
                                Linking.openURL(storeUrl).catch(() => { });
                            },
                        },
                    ],
                    { onDismiss: () => releaseScreen('rate-alert') },
                );
            }, 30000);
        }, 2000);
    };

    // Load this account's leaderboard consent; ask once if they haven't decided.
    useEffect(() => {
        let cancelled = false;
        leaderboardConsentRef.current = null;
        if (!isSignedIn || !user) {
            setShowLeaderboardConsent(false);
            return;
        }
        getLeaderboardConsent(user.uid).then(consent => {
            if (cancelled) return;
            leaderboardConsentRef.current = consent;
            if (consent === null) {
                setShowLeaderboardConsent(true);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [isSignedIn, user?.uid]);

    useEffect(() => {
        if (showLeaderboardConsent) {
            acquireScreen('leaderboard-consent');
        } else {
            releaseScreen('leaderboard-consent');
        }
    }, [showLeaderboardConsent]);

    const handleLeaderboardAccept = () => {
        setShowLeaderboardConsent(false);
        if (!user) return;
        leaderboardConsentRef.current = 'granted';
        setLeaderboardConsent(user.uid, 'granted');
        // Upload what they already have now that they've agreed.
        saveUserScore(
            user.uid,
            user.displayName || '',
            user.photoURL || '',
            score,
            levelNumber,
            levelNumber,
            streak,
        ).catch(() => { });
    };

    const handleLeaderboardDecline = () => {
        setShowLeaderboardConsent(false);
        if (!user) return;
        leaderboardConsentRef.current = 'denied';
        setLeaderboardConsent(user.uid, 'denied');
    };

    // Modals are real view controllers on iOS. Registering them here is what
    // lets ads, alerts and other modals wait their turn instead of colliding.
    useEffect(() => {
        if (showSignInModal) {
            acquireScreen('signin-modal');
        } else {
            releaseScreen('signin-modal');
        }
    }, [showSignInModal]);

    const getDisplayFields = useCallback(
        (q: Question) => {
            const currentLang = i18n.language;
            let localizedData: any = null;
            if (currentLang !== 'en') {
                const map = getLocalizedMap();
                localizedData = map.get(q.id)?.[currentLang] || null;
            }
            return {
                question: localizedData?.question || q.question,
                options: localizedData?.options || q.options,
                hint: localizedData?.hint || q.hint,
                solution: localizedData?.solution || q.solution,
                explanation: localizedData?.explanation || q.explanation,
            };
        },
        [i18n.language],
    );

    const handleOptionPress = useCallback(
        (questionId: string, optionIndex: number, correctIndex: number) => {
            if (answered[questionId]) return;

            const currentTrials = (trials[questionId] || 0) + 1;
            const isCorrect = optionIndex === correctIndex;

            const states = [...(optionStates[questionId] || ['default', 'default', 'default', 'default'])];
            if (isCorrect) {
                states[optionIndex] = 'correct';
            } else {
                states[optionIndex] = 'wrong';
            }

            setOptionStates(prev => ({ ...prev, [questionId]: states }));
            setTrials(prev => ({ ...prev, [questionId]: currentTrials }));

            if (isCorrect) {
                playCorrectSound();
                if (soundEnabled) {
                    Vibration.vibrate(12);
                }
                setAnswered(prev => ({ ...prev, [questionId]: true }));

                const streakBonus = streak > 0 ? streak * STREAK_BONUS_MULTIPLIER : 0;
                const earnedPoints = CORRECT_ANSWER_POINTS + streakBonus;
                const newScore = score + earnedPoints;
                const newStreak = streak + 1;
                const newAnswered = questionsAnswered + 1;
                setScore(newScore);
                setStreak(newStreak);
                setUserScore(newScore);
                setUserStreak(newStreak);
                markQuestionCompleted(questionId);
                setQuestionsAnswered(newAnswered);

                animateScore();
                animateStreak();

                // Rate app prompt at milestones
                maybeShowRateApp(newAnswered);

                // Only players who opted in to the public leaderboard are uploaded.
                if (isSignedIn && user && leaderboardConsentRef.current === 'granted') {
                    saveUserScore(
                        user.uid,
                        user.displayName || '',
                        user.photoURL || '',
                        newScore,
                        levelNumber,
                        levelNumber,
                        newStreak,
                    ).catch(() => { });
                }

                // Let the option's own green "correct" flash play for a beat,
                // then bring up the explanation sheet. The player stays in
                // control of when they move on — no more auto-advancing them
                // away from the explanation before they've read it, and no
                // more ads/sign-in prompts ambushing them mid-celebration.
                const msg = CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)];
                setResultInfo(prev => ({
                    ...prev,
                    [questionId]: { title: msg, points: earnedPoints },
                }));
            } else {
                playWrongSound();
                setStreak(0);
                setUserStreak(0);

                const newScore = Math.max(0, score - WRONG_ANSWER_PENALTY);
                setScore(newScore);
                setUserScore(newScore);

                // 💡 Auto-reveal hint after first wrong attempt
                if (currentTrials === 1) {
                    setShowHint(prev => ({ ...prev, [questionId]: true }));
                }

                // 💪 Encouragement feedback
                if (currentTrials < MAX_TRIALS_PER_QUESTION) {
                    const msg = ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)];
                    showFeedback('wrong', msg);
                }

                if (currentTrials >= MAX_TRIALS_PER_QUESTION) {
                    setAnswered(prev => ({ ...prev, [questionId]: true }));
                    showFeedback('wrong', "No worries! Watch the solution 📖");
                }
            }
        },
        [answered, trials, optionStates, score, streak, levelNumber, isSignedIn, user, playCorrectSound, playWrongSound, questionsAnswered, soundEnabled, getDisplayFields],
    );

    const moveToNextQuestion = async () => {
        const nextIndex = currentIndex + 1;
        const currentTotal = questionsRef.current.length;

        if (nextIndex >= currentTotal) {
            // Ran off the end of the loaded set — either the curated bank
            // just finished (unlock Endless Mode) or we're already in
            // Endless Mode and need the next generated batch.
            if (!endlessModeRef.current) {
                endlessModeRef.current = true;
                try {
                    const alreadySeen = await AsyncStorage.getItem(ENDLESS_UNLOCK_KEY);
                    if (!alreadySeen) {
                        await AsyncStorage.setItem(ENDLESS_UNLOCK_KEY, '1');
                        await runWhenScreenFree(() => {
                            acquireScreen('endless-alert');
                            Alert.alert(
                                '🎉 Endless Mode unlocked!',
                                "You've solved every curated puzzle! MathIQ will keep generating fresh challenges so you can keep the streak going.",
                                [{ text: 'OK', onPress: () => releaseScreen('endless-alert') }],
                                { onDismiss: () => releaseScreen('endless-alert') },
                            );
                        }, 4000);
                    }
                } catch {
                    // non-fatal
                }
            }
            const more = generateEndlessBatch(currentTotal, 50);
            setQuestions(prev => [...prev, ...(more as unknown as Question[])]);
        } else if (endlessModeRef.current && currentTotal - nextIndex < 10) {
            // Stay topped up so Endless Mode never has a visible pause.
            const more = generateEndlessBatch(currentTotal, 50);
            setQuestions(prev => [...prev, ...(more as unknown as Question[])]);
        }

        const nextLevel = levelNumber + 1;
        setLevelNumber(nextLevel);

        // The waits below only apply to the two paths that actually put
        // something on screen (the sign-in gate and an interstitial). The
        // ordinary "next question" never waits for anything.

        if (nextLevel > FREE_QUESTION_LIMIT && !isSignedIn) {
            await waitForFreeScreen(2000);
            setShowSignInModal(true);
            return;
        }

        // Show interstitial ad at natural break points — gated by a cooldown
        // so a fast player never gets back-to-back interstitials. If no ad is
        // ready, or it can't present, the player just moves on and the cooldown
        // isn't spent, so the next break point still gets a chance.
        if (
            questionsAnswered > 0 &&
            questionsAnswered % INTERSTITIAL_FREQUENCY === 0 &&
            canShowInterstitial()
        ) {
            try {
                // If anything else owns the screen, showInterstitialAd()
                // skips itself rather than colliding — either way the
                // player moves straight on.
                await waitForFreeScreen(2000);
                const adWasShown = await showInterstitialAd();
                if (adWasShown) {
                    markInterstitialShown();
                }
            } catch {
                // Don't block on ad failure
            }
        }

        // Advancing is now just "show a different question". No list to scroll,
        // no cells to recycle, nothing to race against.
        setCurrentIndex(nextIndex);
        playLevelUpSound();
    };

    // Held in a ref so each question row can call the current version without
    // listing it as a dependency (which would rebuild every row on each render).
    const moveToNextRef = useRef(moveToNextQuestion);
    useEffect(() => {
        moveToNextRef.current = moveToNextQuestion;
    });

    const revealSolutionSheet = useCallback((questionId: string) => {
        setShowSolution(prev => ({ ...prev, [questionId]: true }));
    }, []);

    const handleWatchAd = async (questionId: string) => {
        try {
            const rewarded = await showRewardAd();
            if (rewarded) {
                revealSolutionSheet(questionId);
            }
        } catch {
            revealSolutionSheet(questionId);
        }
    };

    const handleSignIn = async () => {
        try {
            await signInWithGoogle();
            setShowSignInModal(false);
            // Let the modal finish dismissing before anything else presents.
            await waitForFreeScreen(2000);
            moveToNextQuestion();
        } catch {
            // Give the Google sheet time to dismiss before we present an alert.
            setTimeout(() => {
                Alert.alert(t('common.signin_failed'), t('common.try_again'));
            }, 500);
        }
    };

    const handleSignInApple = async () => {
        try {
            await signInWithApple();
            setShowSignInModal(false);
            await waitForFreeScreen(2000);
            moveToNextQuestion();
        } catch {
            setTimeout(() => {
                Alert.alert(t('common.signin_failed'), t('common.try_again'));
            }, 500);
        }
    };

    const getDifficultyConfig = (difficulty: string) => {
        switch (difficulty) {
            case 'hard':
                return { color: colors.wrong, bg: colors.wrongBg, label: '🔥 Hard' };
            case 'medium':
                return { color: '#FFC107', bg: 'rgba(255, 193, 7, 0.15)', label: '⚡ Medium' };
            default:
                return { color: colors.correct, bg: colors.correctBg, label: '🌱 Easy' };
        }
    };

    // Progress dots (show up to 7 dots around current question)
    const progressDots = useMemo(() => {
        const total = questions.length;
        const maxVisible = 7;
        let start = Math.max(0, currentIndex - Math.floor(maxVisible / 2));
        let end = Math.min(total, start + maxVisible);
        if (end - start < maxVisible) {
            start = Math.max(0, end - maxVisible);
        }
        return { start, end, total };
    }, [currentIndex, questions.length]);

    const renderQuestionItem = useCallback(({ item, index }: { item: Question; index: number }) => {
        const questionTrials = trials[item.id] || 0;
        const questionAnswered = answered[item.id] || false;
        const questionOptionStates = optionStates[item.id] || ['default', 'default', 'default', 'default'];
        const hintVisible = showHint[item.id] || false;
        const solutionVisible = showSolution[item.id] || false;
        const triedMaxAndFailed = questionTrials >= MAX_TRIALS_PER_QUESTION && !questionOptionStates.includes('correct');
        const isActive = index === currentIndex;
        const diffConfig = getDifficultyConfig(item.difficulty);

        // Localization
        const currentLang = i18n.language;
        let localizedData = null;
        if (currentLang !== 'en') {
            const map = getLocalizedMap();
            localizedData = map.get(item.id)?.[currentLang] || null;
        }

        const displayQuestion = localizedData?.question || item.question;
        const displayOptions = localizedData?.options || item.options;
        const displayHint = localizedData?.hint || item.hint;
        const displaySolution = localizedData?.solution || item.solution;
        const displayExplanation = localizedData?.explanation || item.explanation;
        const answeredRight = questionOptionStates.includes('correct');
        const showResult = answeredRight || solutionVisible;
        const info = resultInfo[item.id];

        return (
            <View style={[styles.pageContainer, { width }]}>
                <Animated.ScrollView
                    showsVerticalScrollIndicator={false}
                    bounces={true}
                    contentContainerStyle={styles.pageScroll}
                    style={{
                        opacity: isActive ? cardEntrance.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.3, 1],
                        }) : 1,
                        transform: isActive ? [{
                            translateY: cardEntrance.interpolate({
                                inputRange: [0, 1],
                                outputRange: [30, 0],
                            }),
                        }] : [],
                    }}
                >
                    {/* Question Number + Difficulty Header */}
                    <View style={styles.questionHeader}>
                        <View style={styles.qNumberContainer}>
                            <Text style={[styles.qNumberLabel, { color: colors.textMuted }]}>QUESTION</Text>
                            <Text style={[styles.qNumber, { color: colors.primary }]}>
                                {levelNumber + (index - currentIndex)}
                            </Text>
                        </View>
                        <View style={styles.badgeRow}>
                            <View style={[styles.badge, { backgroundColor: colors.primaryGlow }]}>
                                <Icon name="category" size={12} color={colors.primary} />
                                <Text style={[styles.badgeText, { color: colors.primary }]}>{item.category}</Text>
                            </View>
                            <View style={[styles.badge, { backgroundColor: diffConfig.bg }]}>
                                <Text style={[styles.badgeText, { color: diffConfig.color }]}>{diffConfig.label}</Text>
                            </View>
                        </View>
                    </View>

                    {/* Glassmorphism Question Card */}
                    <View style={[styles.glassCard, {
                        backgroundColor: Platform.OS === 'ios'
                            ? 'rgba(255, 255, 255, 0.06)'
                            : colors.surfaceElevated,
                        borderColor: 'rgba(255, 255, 255, 0.12)',
                        shadowColor: colors.primary,
                    }]}>
                        <View style={[styles.cardAccentBar, { backgroundColor: diffConfig.color }]} />
                        <Text style={[styles.questionText, { color: colors.text }]}>
                            {displayQuestion}
                        </Text>
                    </View>

                    {/* Options */}
                    <View style={styles.optionsContainer}>
                        {displayOptions.map((option: string, optIdx: number) => (
                            <OptionButton
                                key={optIdx}
                                label={option}
                                index={optIdx}
                                onPress={() => handleOptionPress(item.id, optIdx, item.correctIndex)}
                                disabled={questionAnswered || questionOptionStates[optIdx] === 'wrong'}
                                state={questionOptionStates[optIdx] as OptionState}
                            />
                        ))}
                    </View>

                    {/* Inline result — part of the card, not an overlay. Nothing is
                        presented over the app, so nothing can ever block it. */}
                    {showResult && (
                        <View
                            style={[
                                styles.resultPanel,
                                {
                                    backgroundColor: colors.surfaceElevated,
                                    borderColor: answeredRight ? colors.correct : colors.secondary,
                                },
                            ]}
                        >
                            <View style={styles.resultTop}>
                                <View
                                    style={[
                                        styles.resultIcon,
                                        { backgroundColor: answeredRight ? colors.correctBg : colors.secondaryGlow },
                                    ]}
                                >
                                    <Icon
                                        name={answeredRight ? 'check-circle' : 'lightbulb'}
                                        size={21}
                                        color={answeredRight ? colors.correct : colors.secondary}
                                    />
                                </View>
                                <Text style={[styles.resultTitle, { color: colors.text }]} numberOfLines={1}>
                                    {answeredRight ? (info?.title || t('quiz.next')) : t('quiz.solution')}
                                </Text>
                                {answeredRight && !!info?.points && (
                                    <View style={[styles.resultPoints, { backgroundColor: colors.correctBg }]}>
                                        <Text style={[styles.resultPointsText, { color: colors.correct }]}>
                                            +{info.points}
                                        </Text>
                                    </View>
                                )}
                            </View>

                            <Text style={[styles.resultAnswerLabel, { color: colors.textMuted }]}>ANSWER</Text>
                            <Text
                                style={[
                                    styles.resultAnswer,
                                    { color: answeredRight ? colors.correct : colors.secondary },
                                ]}
                            >
                                {displaySolution}
                            </Text>

                            {!!displayExplanation && (
                                <Text style={[styles.resultExplanation, { color: colors.textSecondary }]}>
                                    {displayExplanation}
                                </Text>
                            )}

                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => moveToNextRef.current()}
                                style={[styles.resultNextBtn, { backgroundColor: colors.primary }]}
                            >
                                <Text style={styles.resultNextText}>{t('quiz.next')}</Text>
                                <Icon name="arrow-forward" size={19} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* ❤️ Heart-based Lives Indicator */}
                    <View style={styles.livesRow}>
                        <View style={styles.heartsContainer}>
                            {Array.from({ length: MAX_TRIALS_PER_QUESTION }).map((_, i) => (
                                <View key={i} style={styles.heartWrapper}>
                                    <Icon
                                        name={i < (MAX_TRIALS_PER_QUESTION - questionTrials) ? 'favorite' : 'favorite-border'}
                                        size={22}
                                        color={i < (MAX_TRIALS_PER_QUESTION - questionTrials) ? '#FF4D6D' : colors.border}
                                    />
                                </View>
                            ))}
                        </View>
                        <Text style={[styles.livesText, { color: colors.textMuted }]}>
                            {MAX_TRIALS_PER_QUESTION - questionTrials} {MAX_TRIALS_PER_QUESTION - questionTrials === 1 ? 'life' : 'lives'} left
                        </Text>
                    </View>

                    {/* Hint — auto-revealed after first wrong, or user can tap */}
                    {!hintVisible && questionTrials === 0 && (
                        <TouchableOpacity
                            onPress={() => setShowHint(prev => ({ ...prev, [item.id]: true }))}
                            style={[styles.hintButton, {
                                borderColor: colors.secondary,
                                backgroundColor: 'rgba(0, 212, 170, 0.05)',
                            }]}>
                            <Icon name="lightbulb-outline" size={18} color={colors.secondary} />
                            <Text style={[styles.hintButtonText, { color: colors.secondary }]}>{t('quiz.show_hint')}</Text>
                        </TouchableOpacity>
                    )}

                    {/* Hint card — visible after user taps or after first wrong answer */}
                    {hintVisible && (
                        <View style={[styles.hintCard, {
                            backgroundColor: colors.secondaryGlow,
                            borderColor: colors.secondary,
                        }]}>
                            <View style={styles.hintIconContainer}>
                                <Icon name="lightbulb" size={20} color={colors.secondary} />
                            </View>
                            <View style={styles.hintTextContainer}>
                                <Text style={[styles.hintLabel, { color: colors.secondary }]}>💡 Hint</Text>
                                <Text style={[styles.hintText, { color: colors.text }]}>{displayHint}</Text>
                            </View>
                        </View>
                    )}

                    {/* Watch Ad button */}
                    {triedMaxAndFailed && !solutionVisible && (
                        <TouchableOpacity
                            onPress={() => handleWatchAd(item.id)}
                            style={[styles.adButton, { backgroundColor: colors.accent }]}>
                            <Icon name="play-circle-outline" size={22} color="#FFFFFF" />
                            <Text style={styles.adButtonText}>{t('quiz.watch_ad')}</Text>
                        </TouchableOpacity>
                    )}

                    {/* Never let a player dead-end on a question they gave up on. */}
                    {triedMaxAndFailed && !solutionVisible && (
                        <TouchableOpacity onPress={() => moveToNextRef.current()} style={styles.skipLink}>
                            <Text style={[styles.skipLinkText, { color: colors.textMuted }]}>
                                {t('quiz.next')}
                            </Text>
                        </TouchableOpacity>
                    )}

                    <View style={{ height: 40 }} />
                </Animated.ScrollView>
            </View>
        );
    }, [trials, answered, optionStates, showHint, showSolution, resultInfo, currentIndex, levelNumber, colors, i18n.language, cardEntrance, t]);

    // The one question on screen right now.
    const currentQuestion = questions[currentIndex];

    return (
        <GradientBackground>
            {/* Header */}
            <Animated.View style={[styles.header, { opacity: headerOpacity }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <View style={[styles.backButtonBg, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
                        <Icon name="arrow-back-ios" size={18} color={colors.text} style={{ marginLeft: 4 }} />
                    </View>
                </TouchableOpacity>

                {/* Animated Level Badge */}
                <View style={styles.levelBadge}>
                    <Animated.View style={[styles.levelGlowRing, {
                        borderColor: colors.primary,
                        opacity: levelGlow,
                    }]} />
                    <View style={[styles.levelInner, { backgroundColor: colors.primaryGlow }]}>
                        <Text style={[styles.levelText, { color: colors.textMuted }]}>{t('quiz.level')}</Text>
                        <Text style={[styles.levelNumber, { color: colors.primary }]}>{levelNumber}</Text>
                    </View>
                </View>

                {/* Score with animation */}
                <Animated.View style={[styles.scoreContainer, { transform: [{ scale: scoreScale }] }]}>
                    <Icon name="star" size={16} color={colors.secondary} />
                    <Text style={[styles.scoreText, { color: colors.text }]}>{score}</Text>
                </Animated.View>

                {/* Streak with bounce */}
                {streak > 0 && (
                    <Animated.View style={[styles.streakBadge, {
                        backgroundColor: colors.wrongBg,
                        transform: [{ scale: streakBounce }],
                    }]}>
                        <Text style={styles.streakText}>🔥 {streak}</Text>
                    </Animated.View>
                )}

                <ProfileAvatar onPress={() => navigation.navigate('Settings')} size={34} />
            </Animated.View>

            {/* Animated Step-Dot Progress */}
            <View style={styles.progressContainer}>
                {Array.from({ length: progressDots.end - progressDots.start }).map((_, i) => {
                    const dotIndex = progressDots.start + i;
                    const isCurrent = dotIndex === currentIndex;
                    const isPast = dotIndex < currentIndex;
                    return (
                        <View key={dotIndex} style={styles.dotWrapper}>
                            {isCurrent ? (
                                <Animated.View style={[
                                    styles.dot,
                                    styles.dotCurrent,
                                    {
                                        backgroundColor: colors.primary,
                                        transform: [{ scale: dotScale }],
                                        shadowColor: colors.primary,
                                    },
                                ]} />
                            ) : (
                                <View style={[
                                    styles.dot,
                                    {
                                        backgroundColor: isPast ? colors.correct : colors.border,
                                        opacity: isPast ? 0.7 : 0.3,
                                    },
                                ]} />
                            )}
                        </View>
                    );
                })}
                <Text style={[styles.progressText, { color: colors.textMuted }]}>
                    {currentIndex + 1}/{questions.length}
                </Text>
            </View>

            {/* One question at a time, rendered directly.
                There is deliberately NO FlatList here. A virtualised list
                recycles its cell views, and recycling a cell while the screen
                is transitioning is what crashed the app on iOS. The list was
                never earning its keep either — scrolling was disabled, so it
                only ever moved programmatically. Rendering a single question
                removes that machinery completely and is far lighter.
                The keyed Fragment gives every question a clean subtree, so no
                state or animation is ever carried over from the last one. */}
            {currentQuestion ? (
                <React.Fragment key={currentQuestion.id}>
                    {renderQuestionItem({ item: currentQuestion, index: currentIndex })}
                </React.Fragment>
            ) : (
                <View style={styles.emptyState}>
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('quiz.completed_all')}</Text>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.emptyBackBtn, { backgroundColor: colors.primary }]}>
                        <Text style={styles.emptyBackText}>{t('common.back')}</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* ── Feedback Toast Overlay ── */}
            {feedbackType && (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.feedbackOverlay,
                        {
                            opacity: feedbackOpacity,
                            transform: [{ scale: feedbackScale }, { translateY: feedbackSlide }],
                        },
                    ]}
                >
                    <View style={[
                        styles.feedbackCard,
                        {
                            backgroundColor: feedbackType === 'correct'
                                ? 'rgba(0, 230, 118, 0.95)'
                                : 'rgba(255, 82, 82, 0.92)',
                        },
                    ]}>
                        <Icon
                            name={feedbackType === 'correct' ? 'celebration' : 'sentiment-dissatisfied'}
                            size={28}
                            color="#FFF"
                        />
                        <View style={styles.feedbackTextContainer}>
                            <Text style={styles.feedbackText}>{feedbackMessage}</Text>
                            {feedbackType === 'correct' && pointsEarned > 0 && (
                                <Text style={styles.feedbackPoints}>+{pointsEarned} pts</Text>
                            )}
                        </View>
                    </View>
                </Animated.View>
            )}

            {/* Sign-In Modal */}
            {/* Rendered inline rather than in a <Modal>: on iOS a Modal is a real
                view controller, with presentation rules and a separate view tree
                for Fabric to tear down. An overlay avoids both and looks the
                same on Android and iOS. */}
            {showSignInModal && (
                <View style={[styles.signInOverlay, { backgroundColor: colors.overlay }]}>
                    <View style={[styles.modalContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <View style={[styles.modalIconWrapper, { backgroundColor: colors.primaryGlow }]}>
                            <Icon name="lock-open" size={40} color={colors.primary} />
                        </View>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>
                            {t('common.unlock')}
                        </Text>
                        <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                            {t('common.unlock_desc')}
                        </Text>
                        <TouchableOpacity onPress={handleSignIn} style={styles.googleButton}>
                            <Icon name="login" size={22} color="#FFFFFF" />
                            <Text style={styles.googleButtonText}>{t('common.signin')}</Text>
                        </TouchableOpacity>
                        <AppleSignInButton style={{ marginTop: 10 }} onPress={handleSignInApple} />
                        <TouchableOpacity onPress={() => { setShowSignInModal(false); navigation.goBack(); }}>
                            <Text style={[styles.laterText, { color: colors.textMuted }]}>{t('common.maybe_later')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            <LeaderboardConsentOverlay
                visible={showLeaderboardConsent && !showSignInModal}
                onAccept={handleLeaderboardAccept}
                onDecline={handleLeaderboardDecline}
            />

        </GradientBackground>
    );
}

const styles = StyleSheet.create({
    // ─── Header ─────────────────────────
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 50,
        paddingBottom: 10,
        gap: 10,
    },
    backButton: {
        padding: 4,
    },
    backButtonBg: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
    },
    levelBadge: {
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    levelGlowRing: {
        position: 'absolute',
        width: 52,
        height: 52,
        borderRadius: 26,
        borderWidth: 2,
    },
    levelInner: {
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 16,
    },
    levelText: {
        fontSize: 8,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    levelNumber: {
        fontSize: 18,
        fontWeight: '900',
    },
    scoreContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginLeft: 'auto',
        backgroundColor: 'rgba(255,255,255,0.05)',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 16,
    },
    scoreText: {
        fontSize: 15,
        fontWeight: '700',
    },
    streakBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 14,
    },
    streakText: {
        fontSize: 13,
        fontWeight: '700',
    },

    // ─── Progress Dots ──────────────────
    progressContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 20,
        gap: 6,
    },
    dotWrapper: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    dotCurrent: {
        width: 10,
        height: 10,
        borderRadius: 5,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.6,
        shadowRadius: 6,
        elevation: 4,
    },
    progressText: {
        fontSize: 11,
        fontWeight: '600',
        marginLeft: 8,
    },

    emptyState: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
        gap: 14,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '800',
        textAlign: 'center',
    },
    emptyBackBtn: {
        paddingVertical: 12,
        paddingHorizontal: 22,
        borderRadius: 22,
    },
    emptyBackText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '800',
    },

    // ─── Page Container ─────────────────
    pageContainer: {
        flex: 1,
    },
    pageScroll: {
        paddingHorizontal: 20,
        paddingTop: 4,
        paddingBottom: 40,
    },

    // ─── Question Header ────────────────
    questionHeader: {
        marginBottom: 16,
    },
    qNumberContainer: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 8,
        marginBottom: 10,
    },
    qNumberLabel: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 2,
    },
    qNumber: {
        fontSize: 28,
        fontWeight: '900',
    },
    badgeRow: {
        flexDirection: 'row',
        gap: 8,
    },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
    },
    badgeText: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },

    // ─── Glassmorphism Card ─────────────
    glassCard: {
        borderWidth: 1,
        borderRadius: 24,
        padding: 0,
        marginBottom: 24,
        overflow: 'hidden',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 24,
        elevation: 8,
    },
    cardAccentBar: {
        height: 4,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
    },
    questionText: {
        fontSize: 19,
        fontWeight: '600',
        lineHeight: 30,
        padding: 24,
        paddingTop: 20,
    },

    // ─── Options ────────────────────────
    optionsContainer: {
        marginBottom: 8,
    },

    // ─── Heart Lives ────────────────────
    livesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        marginBottom: 16,
    },
    heartsContainer: {
        flexDirection: 'row',
        gap: 4,
    },
    heartWrapper: {
        // Individual heart
    },
    livesText: {
        fontSize: 12,
        fontWeight: '600',
    },

    // ─── Hint ───────────────────────────
    hintButton: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        gap: 6,
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderWidth: 1,
        borderRadius: 20,
        marginBottom: 14,
    },
    hintButtonText: {
        fontSize: 14,
        fontWeight: '600',
    },
    hintCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        marginBottom: 14,
    },
    hintIconContainer: {
        marginTop: 2,
    },
    hintTextContainer: {
        flex: 1,
    },
    hintLabel: {
        fontSize: 12,
        fontWeight: '700',
        marginBottom: 4,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    hintText: {
        fontSize: 14,
        fontWeight: '400',
        lineHeight: 20,
    },

    // ─── Ad Button ──────────────────────
    adButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 24,
        marginBottom: 14,
        alignSelf: 'center',
    },
    adButtonText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
    },

    // ─── Solution ───────────────────────
    solutionCard: {
        borderWidth: 1,
        borderRadius: 16,
        padding: 16,
        marginBottom: 14,
    },
    solutionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    solutionTitle: {
        fontSize: 16,
        fontWeight: '700',
    },
    solutionText: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 8,
    },
    explanationText: {
        fontSize: 14,
        fontWeight: '400',
        lineHeight: 22,
    },
    nextButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 20,
        marginTop: 12,
        alignSelf: 'center',
    },
    nextButtonText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
    },

    // ─── Feedback Toast ─────────────────
    feedbackOverlay: {
        position: 'absolute',
        top: 110,
        left: 24,
        right: 24,
        alignItems: 'center',
        zIndex: 999,
    },
    feedbackCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 20,
        borderRadius: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.25,
        shadowRadius: 12,
        elevation: 10,
    },
    feedbackTextContainer: {
        flex: 1,
    },
    feedbackText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
    },
    feedbackPoints: {
        color: 'rgba(255,255,255,0.85)',
        fontSize: 13,
        fontWeight: '600',
        marginTop: 2,
    },

    // ─── Inline result panel ────────────
    resultPanel: {
        borderWidth: 1.5,
        borderRadius: 20,
        padding: 16,
        marginTop: 18,
    },
    resultTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 14,
    },
    resultIcon: {
        width: 38,
        height: 38,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    resultTitle: {
        flex: 1,
        fontSize: 16,
        fontWeight: '800',
        letterSpacing: -0.3,
    },
    resultPoints: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
    },
    resultPointsText: {
        fontSize: 14,
        fontWeight: '900',
    },
    resultAnswerLabel: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 0.9,
        marginBottom: 4,
    },
    resultAnswer: {
        fontSize: 19,
        fontWeight: '800',
        marginBottom: 10,
    },
    resultExplanation: {
        fontSize: 14,
        lineHeight: 21,
        marginBottom: 16,
    },
    resultNextBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 52,
        borderRadius: 16,
    },
    resultNextText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '800',
    },
    skipLink: {
        alignItems: 'center',
        paddingVertical: 14,
        marginTop: 2,
    },
    skipLinkText: {
        fontSize: 13.5,
        fontWeight: '700',
        textDecorationLine: 'underline',
    },

    // ─── Modal ──────────────────────────
    signInOverlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
        zIndex: 900,
        elevation: 900,
    },
    modalContainer: {
        borderRadius: 28,
        borderWidth: 1,
        padding: 32,
        alignItems: 'center',
        width: '100%',
        maxWidth: 360,
        elevation: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
    },
    modalIconWrapper: {
        width: 80,
        height: 80,
        borderRadius: 40,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 22,
        fontWeight: '700',
        marginBottom: 12,
        textAlign: 'center',
    },
    modalSubtitle: {
        fontSize: 14,
        fontWeight: '400',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 24,
    },
    googleButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#4285F4',
        paddingVertical: 14,
        paddingHorizontal: 28,
        borderRadius: 24,
        marginBottom: 16,
        elevation: 4,
    },
    googleButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    laterText: {
        fontSize: 14,
        fontWeight: '500',
        paddingVertical: 8,
    },
});
