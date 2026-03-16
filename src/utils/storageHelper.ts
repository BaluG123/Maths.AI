// AsyncStorage helper for tracking completed questions, user prefs, and scores

import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from './constants';

// ---- Completed Questions ----

export async function getCompletedQuestions(): Promise<string[]> {
    try {
        const data = await AsyncStorage.getItem(STORAGE_KEYS.COMPLETED_QUESTIONS);
        return data ? JSON.parse(data) : [];
    } catch {
        return [];
    }
}

export async function markQuestionCompleted(questionId: string): Promise<void> {
    try {
        const completed = await getCompletedQuestions();
        if (!completed.includes(questionId)) {
            completed.push(questionId);
            await AsyncStorage.setItem(
                STORAGE_KEYS.COMPLETED_QUESTIONS,
                JSON.stringify(completed),
            );
        }
    } catch (e) {
        console.warn('Failed to mark question completed:', e);
    }
}

export async function isQuestionCompleted(questionId: string): Promise<boolean> {
    const completed = await getCompletedQuestions();
    return completed.includes(questionId);
}

// ---- Theme Mode ----

export async function getThemeMode(): Promise<'dark' | 'light'> {
    try {
        const mode = await AsyncStorage.getItem(STORAGE_KEYS.THEME_MODE);
        return (mode as 'dark' | 'light') || 'dark';
    } catch {
        return 'dark';
    }
}

export async function setThemeMode(mode: 'dark' | 'light'): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.THEME_MODE, mode);
}

// ---- Sound ----

export async function getSoundEnabled(): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(STORAGE_KEYS.SOUND_ENABLED);
        return val === null ? true : val === 'true';
    } catch {
        return true;
    }
}

export async function setSoundEnabled(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.SOUND_ENABLED, String(enabled));
}

// ---- Notifications ----

export async function getNotificationsEnabled(): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_ENABLED);
        return val === null ? true : val === 'true';
    } catch {
        return true;
    }
}

export async function setNotificationsEnabled(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_ENABLED, String(enabled));
}

// ---- Score ----

export async function getUserScore(): Promise<number> {
    try {
        const val = await AsyncStorage.getItem(STORAGE_KEYS.USER_SCORE);
        return val ? parseInt(val, 10) : 0;
    } catch {
        return 0;
    }
}

export async function setUserScore(score: number): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.USER_SCORE, String(score));
}

// ---- Streak ----

export async function getUserStreak(): Promise<number> {
    try {
        const val = await AsyncStorage.getItem(STORAGE_KEYS.USER_STREAK);
        return val ? parseInt(val, 10) : 0;
    } catch {
        return 0;
    }
}

export async function setUserStreak(streak: number): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.USER_STREAK, String(streak));
}

// ---- Current Level (question index) ----

export async function getCurrentLevel(): Promise<number> {
    try {
        const val = await AsyncStorage.getItem(STORAGE_KEYS.CURRENT_LEVEL);
        return val ? parseInt(val, 10) : 1;
    } catch {
        return 1;
    }
}

export async function setCurrentLevel(level: number): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_LEVEL, String(level));
}

// ---- Completed Levels (Candy Crush style progression) ----

export async function getCompletedLevels(): Promise<number[]> {
    try {
        const data = await AsyncStorage.getItem(STORAGE_KEYS.COMPLETED_LEVELS);
        const parsed = data ? JSON.parse(data) : [];
        if (!Array.isArray(parsed)) return [];
        return parsed
            .map((n) => (typeof n === 'number' ? n : parseInt(String(n), 10)))
            .filter((n) => Number.isFinite(n) && n > 0);
    } catch {
        return [];
    }
}

export async function setCompletedLevels(levels: number[]): Promise<void> {
    const normalized = Array.from(
        new Set(
            (levels || [])
                .map((n) => (typeof n === 'number' ? n : parseInt(String(n), 10)))
                .filter((n) => Number.isFinite(n) && n > 0),
        ),
    ).sort((a, b) => a - b);
    await AsyncStorage.setItem(STORAGE_KEYS.COMPLETED_LEVELS, JSON.stringify(normalized));
}

export async function markLevelCompleted(levelNumber: number): Promise<void> {
    try {
        const levels = await getCompletedLevels();
        if (!levels.includes(levelNumber)) {
            levels.push(levelNumber);
            await setCompletedLevels(levels);
        }
    } catch (e) {
        console.warn('Failed to mark level completed:', e);
    }
}

export async function isLevelCompleted(levelNumber: number): Promise<boolean> {
    const levels = await getCompletedLevels();
    return levels.includes(levelNumber);
}

export async function getUnlockedLevel(): Promise<number> {
    try {
        const completed = await getCompletedLevels();
        if (completed.length === 0) return 1;
        const max = Math.max(...completed);
        return Number.isFinite(max) ? max + 1 : 1;
    } catch {
        return 1;
    }
}

export async function resetLevelProgress(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEYS.COMPLETED_LEVELS);
    await setCurrentLevel(1);
}

export async function resetGameProgress(): Promise<void> {
    await resetLevelProgress();
    await AsyncStorage.setItem(STORAGE_KEYS.USER_SCORE, '0');
    await AsyncStorage.setItem(STORAGE_KEYS.USER_STREAK, '0');
}
