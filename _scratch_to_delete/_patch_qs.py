#!/usr/bin/env python3
"""Patches QuestionScreen.tsx in place with exact, verified string replacements.
Aborts loudly (raises) if any anchor isn't found exactly once, so a partial /
corrupted patch can never be silently written."""
import sys

PATH = "src/screens/QuestionScreen.tsx"

with open(PATH, "r", encoding="utf-8") as f:
    src = f.read()

original_len = len(src)


def apply(old, new, label):
    global src
    count = src.count(old)
    if count != 1:
        print(f"!!! ABORT at '{label}': expected 1 occurrence, found {count}", file=sys.stderr)
        sys.exit(1)
    src = src.replace(old, new, 1)
    print(f"OK: {label}")


# ── 1. imports ──────────────────────────────────────────────────────────
apply(
    """import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    Dimensions,
    TouchableOpacity,
    Alert,
    Modal,
    Animated,
    Easing,
    Platform,
    Linking,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import GradientBackground from '../components/GradientBackground';
import LoadingOverlay from '../components/LoadingOverlay';
import ProfileAvatar from '../components/ProfileAvatar';
import OptionButton from '../components/OptionButton';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useTranslation } from 'react-i18next';
import {
    FREE_QUESTION_LIMIT,
    MAX_TRIALS_PER_QUESTION,
    LOADING_DELAY,
    CORRECT_ANSWER_DELAY,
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
} from '../utils/storageHelper';
import { saveUserScore } from '../services/firebaseService';
import { showRewardAd, loadRewardAd, loadInterstitialAd, showInterstitialAd } from '../services/adService';
import questionsData from '../data/questions.json';""",
    """import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    Dimensions,
    TouchableOpacity,
    Alert,
    Modal,
    Animated,
    Easing,
    Platform,
    Linking,
    Vibration,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialIcons';
import GradientBackground from '../components/GradientBackground';
import LoadingOverlay from '../components/LoadingOverlay';
import ProfileAvatar from '../components/ProfileAvatar';
import OptionButton from '../components/OptionButton';
import ResultSheet from '../components/ResultSheet';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { useTranslation } from 'react-i18next';
import {
    FREE_QUESTION_LIMIT,
    MAX_TRIALS_PER_QUESTION,
    LOADING_DELAY,
    CORRECT_ANSWER_DELAY,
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
} from '../utils/storageHelper';
import { saveUserScore } from '../services/firebaseService';
import {
    showRewardAd,
    loadRewardAd,
    loadInterstitialAd,
    showInterstitialAd,
    canShowInterstitial,
    markInterstitialShown,
} from '../services/adService';
import { getPlayOrder } from '../utils/questionOrder';
import { generateEndlessBatch } from '../utils/questionGenerator';
import questionsData from '../data/questions.json';

const ENDLESS_UNLOCK_KEY = '@mathai_endless_unlocked';""",
    "imports",
)

# ── 2. new state (result sheet) ─────────────────────────────────────────
apply(
    "    const [showSignInModal, setShowSignInModal] = useState(false);",
    """    const [showSignInModal, setShowSignInModal] = useState(false);
    const [resultVisible, setResultVisible] = useState(false);
    interface ResultData {
        kind: 'correct' | 'reveal';
        title: string;
        category: string;
        difficulty: string;
        solutionText: string;
        explanationText: string;
        pointsEarned?: number;
        streak?: number;
    }
    const [resultData, setResultData] = useState<ResultData | null>(null);""",
    "resultVisible/resultData state",
)

# ── 3. refs: questionsRef + endlessModeRef ──────────────────────────────
apply(
    "    const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);",
    """    const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
    const questionsRef = useRef<Question[]>([]);
    const endlessModeRef = useRef(false);""",
    "questionsRef/endlessModeRef",
)

# ── 4. useSound destructure — add soundEnabled ──────────────────────────
apply(
    "    const { playCorrectSound, playWrongSound, playLevelUpSound } = useSound();",
    "    const { playCorrectSound, playWrongSound, playLevelUpSound, soundEnabled } = useSound();",
    "soundEnabled destructure",
)

# ── 5. sync questionsRef with questions state ───────────────────────────
apply(
    """    useEffect(() => {
        animateCardEntrance();
    }, [currentIndex]);""",
    """    useEffect(() => {
        animateCardEntrance();
    }, [currentIndex]);

    useEffect(() => {
        questionsRef.current = questions;
    }, [questions]);""",
    "questionsRef sync effect",
)

# ── 6. initQuestions rewrite ─────────────────────────────────────────────
apply(
    """    const initQuestions = async () => {
        const completed = await getCompletedQuestions();
        const allQuestions = (questionsData as Question[]).filter(
            q => !completed.includes(q.id),
        );
        if (!isMountedRef.current) return;

        if (allQuestions.length === 0) {
            setQuestions([]);
            // Avoid FlatList initialScrollIndex crash when no items exist
            Alert.alert(t('quiz.congrats'), t('quiz.completed_all'), [
                { text: t('common.back'), onPress: () => navigation.goBack() },
            ]);
            return;
        }

        setQuestions(allQuestions);

        const s = await getUserScore();""",
    """    const initQuestions = async () => {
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

        const s = await getUserScore();""",
    "initQuestions rewrite",
)

# ── 7. getDisplayFields helper (before handleOptionPress) ───────────────
apply(
    "    const handleOptionPress = useCallback(",
    """    const getDisplayFields = useCallback(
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

    const handleOptionPress = useCallback(""",
    "getDisplayFields helper",
)

# ── 8. correct-answer branch: replace toast+timeout with ResultSheet ────
apply(
    """            if (isCorrect) {
                playCorrectSound();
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

                // 🎉 Celebration feedback
                const msg = CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)];
                showFeedback('correct', msg, earnedPoints);

                // Rate app prompt at milestones
                maybeShowRateApp(newAnswered);

                if (isSignedIn && user) {
                    saveUserScore(
                        user.uid,
                        user.displayName || '',
                        user.photoURL || '',
                        user.email || '',
                        newScore,
                        levelNumber,
                        levelNumber,
                        newStreak,
                    ).catch(() => { });
                }

                setTimeout(() => {
                    moveToNextQuestion();
                }, CORRECT_ANSWER_DELAY);
            } else {""",
    """            if (isCorrect) {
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

                if (isSignedIn && user) {
                    saveUserScore(
                        user.uid,
                        user.displayName || '',
                        user.photoURL || '',
                        user.email || '',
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
                const revealTimeout = setTimeout(() => {
                    if (!isMountedRef.current) return;
                    const found = questionsRef.current.find(q => q.id === questionId);
                    if (found) {
                        const fields = getDisplayFields(found);
                        setResultData({
                            kind: 'correct',
                            title: msg,
                            category: found.category,
                            difficulty: found.difficulty,
                            solutionText: fields.solution,
                            explanationText: fields.explanation,
                            pointsEarned: earnedPoints,
                            streak: newStreak,
                        });
                        setResultVisible(true);
                    } else {
                        moveToNextQuestion();
                    }
                }, 550);
                timeoutsRef.current.push(revealTimeout);
            } else {""",
    "correct-answer branch -> ResultSheet",
)

# ── 9. dependency array for handleOptionPress ───────────────────────────
apply(
    "        [answered, trials, optionStates, score, streak, levelNumber, isSignedIn, user, playCorrectSound, playWrongSound, questionsAnswered],\n    );",
    "        [answered, trials, optionStates, score, streak, levelNumber, isSignedIn, user, playCorrectSound, playWrongSound, questionsAnswered, soundEnabled, getDisplayFields],\n    );",
    "handleOptionPress deps",
)

# ── 10. moveToNextQuestion rewrite (endless mode + ad cooldown) ─────────
apply(
    """    const moveToNextQuestion = async () => {
        const nextIndex = currentIndex + 1;

        if (nextIndex >= questions.length || nextIndex >= 1000) {
            Alert.alert(t('quiz.congrats'), t('quiz.completed_all'), [
                { text: t('common.back'), onPress: () => navigation.goBack() },
            ]);
            return;
        }

        const nextLevel = levelNumber + 1;
        setLevelNumber(nextLevel);

        if (nextLevel > FREE_QUESTION_LIMIT && !isSignedIn) {
            setShowSignInModal(true);
            return;
        }

        // Show interstitial ad at natural break points
        if (questionsAnswered > 0 && questionsAnswered % INTERSTITIAL_FREQUENCY === 0) {
            try {
                await showInterstitialAd();
            } catch {
                // Don't block on ad failure
            }
        }

        setIsLoading(true);""",
    """    const moveToNextQuestion = async () => {
        setResultVisible(false);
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
                        Alert.alert(
                            '🎉 Endless Mode unlocked!',
                            "You've solved every curated puzzle! MathIQ will keep generating fresh challenges so you can keep the streak going.",
                        );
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

        if (nextLevel > FREE_QUESTION_LIMIT && !isSignedIn) {
            setShowSignInModal(true);
            return;
        }

        // Show interstitial ad at natural break points — gated by a cooldown
        // so a fast player never gets back-to-back interstitials.
        if (
            questionsAnswered > 0 &&
            questionsAnswered % INTERSTITIAL_FREQUENCY === 0 &&
            canShowInterstitial()
        ) {
            try {
                await showInterstitialAd();
                markInterstitialShown();
            } catch {
                // Don't block on ad failure
            }
        }

        setIsLoading(true);""",
    "moveToNextQuestion rewrite",
)

# ── 11. handleWatchAd -> trigger ResultSheet reveal on success ─────────
apply(
    """    const handleWatchAd = async (questionId: string) => {
        try {
            const rewarded = await showRewardAd();
            if (rewarded) {
                setShowSolution(prev => ({ ...prev, [questionId]: true }));
            }
        } catch {
            setShowSolution(prev => ({ ...prev, [questionId]: true }));
        }
    };""",
    """    const revealSolutionSheet = useCallback(
        (questionId: string) => {
            setShowSolution(prev => ({ ...prev, [questionId]: true }));
            const found = questionsRef.current.find(q => q.id === questionId);
            if (found) {
                const fields = getDisplayFields(found);
                setResultData({
                    kind: 'reveal',
                    title: t('quiz.solution'),
                    category: found.category,
                    difficulty: found.difficulty,
                    solutionText: fields.solution,
                    explanationText: fields.explanation,
                });
                setResultVisible(true);
            }
        },
        [getDisplayFields, t],
    );

    const handleWatchAd = async (questionId: string) => {
        try {
            const rewarded = await showRewardAd();
            if (rewarded) {
                revealSolutionSheet(questionId);
            }
        } catch {
            revealSolutionSheet(questionId);
        }
    };""",
    "handleWatchAd -> revealSolutionSheet",
)

# ── 12. remove inline solution/explanation card (superseded by sheet) ──
apply(
    """                    {/* Solution & Explanation */}
                    {(solutionVisible || questionOptionStates.includes('correct')) && (
                        <View style={[styles.solutionCard, {
                            backgroundColor: colors.correctBg,
                            borderColor: colors.correct,
                        }]}>
                            <View style={styles.solutionHeader}>
                                <Icon name="verified" size={20} color={colors.correct} />
                                <Text style={[styles.solutionTitle, { color: colors.correct }]}>{t('quiz.solution')}</Text>
                            </View>
                            <Text style={[styles.solutionText, { color: colors.text }]}>{t('quiz.answer')}: {displaySolution}</Text>
                            <Text style={[styles.explanationText, { color: colors.textSecondary }]}>{displayExplanation}</Text>

                            {triedMaxAndFailed && solutionVisible && (
                                <TouchableOpacity
                                    onPress={moveToNextQuestion}
                                    style={[styles.nextButton, { backgroundColor: colors.primary }]}>
                                    <Text style={styles.nextButtonText}>{t('quiz.next')}</Text>
                                    <Icon name="arrow-forward" size={18} color="#FFFFFF" />
                                </TouchableOpacity>
                            )}
                        </View>
                    )}

                    <View style={{ height: 40 }} />""",
    """                    <View style={{ height: 40 }} />""",
    "remove inline solution card",
)

# ── 13. drop the 1000-item hard caps ─────────────────────────────────────
apply(
    "        const total = Math.min(questions.length, 1000);",
    "        const total = questions.length;",
    "progressDots total cap",
)
apply(
    "                    data={questions.slice(0, 1000)}",
    "                    data={questions}",
    "FlatList data cap",
)
apply(
    "                    {currentIndex + 1}/{Math.min(questions.length, 1000)}",
    "                    {currentIndex + 1}/{questions.length}",
    "progress text cap",
)

# ── 14. render ResultSheet near the Sign-In modal ───────────────────────
apply(
    """                        <TouchableOpacity onPress={() => { setShowSignInModal(false); navigation.goBack(); }}>
                            <Text style={[styles.laterText, { color: colors.textMuted }]}>{t('common.maybe_later')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </GradientBackground>
    );
}""",
    """                        <TouchableOpacity onPress={() => { setShowSignInModal(false); navigation.goBack(); }}>
                            <Text style={[styles.laterText, { color: colors.textMuted }]}>{t('common.maybe_later')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            <ResultSheet
                visible={resultVisible}
                kind={resultData?.kind || 'correct'}
                colors={colors}
                title={resultData?.title || ''}
                category={resultData?.category || ''}
                difficultyLabel={getDifficultyConfig(resultData?.difficulty || 'easy').label}
                difficultyColor={getDifficultyConfig(resultData?.difficulty || 'easy').color}
                solutionText={resultData?.solutionText || ''}
                explanationText={resultData?.explanationText || ''}
                pointsEarned={resultData?.pointsEarned}
                streak={resultData?.streak}
                continueLabel={t('quiz.next')}
                onContinue={moveToNextQuestion}
            />
        </GradientBackground>
    );
}""",
    "render ResultSheet",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)

print(f"\nDone. {original_len} -> {len(src)} bytes.")
