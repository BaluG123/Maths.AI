// Question Order — fixes "every question feels like the same logic"
// -----------------------------------------------------------------------
// The 1000-question bank in questions.json is stored grouped by category
// (100 "Number Series" back to back, then 100 "Pattern Recognition", etc).
// Because QuestionScreen used to play the array in file order, every user
// was silently doing 100 near-identical Number Series puzzles before ever
// seeing a different kind of logic — that's the real cause of "questions
// feel repetitive", not the content itself.
//
// This module builds a shuffled, ROUND-ROBIN order that interleaves every
// category (so category N+1 is (almost) never the same as category N),
// ramps difficulty within each category (easy -> medium -> hard), and
// persists the resulting order per install so a player's "Level" numbering
// stays stable across app restarts.

import AsyncStorage from '@react-native-async-storage/async-storage';

const ORDER_KEY = '@mathai_question_order_v1';

interface Orderable {
    id: string;
    category: string;
    difficulty: string;
}

function shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

const DIFFICULTY_RANK: Record<string, number> = { easy: 0, medium: 1, hard: 2 };

function buildFreshOrder<T extends Orderable>(allQuestions: T[]): T[] {
    const byCategory = new Map<string, T[]>();
    for (const q of allQuestions) {
        const list = byCategory.get(q.category) || [];
        list.push(q);
        byCategory.set(q.category, list);
    }

    // Shuffle the category sequence itself once per install, and shuffle +
    // difficulty-sort within each category so it still ramps up.
    const categoryLists = shuffle([...byCategory.values()]).map(list =>
        shuffle(list).sort(
            (a, b) => (DIFFICULTY_RANK[a.difficulty] ?? 1) - (DIFFICULTY_RANK[b.difficulty] ?? 1),
        ),
    );

    const ordered: T[] = [];
    let remaining = true;
    while (remaining) {
        remaining = false;
        for (const list of categoryLists) {
            const next = list.shift();
            if (next) {
                ordered.push(next);
                remaining = true;
            }
        }
    }
    return ordered;
}

/**
 * Returns the full 1000-question bank in a stable, variety-first play order.
 * The order is generated once per install and cached in AsyncStorage so
 * re-opening the app doesn't reshuffle progress out from under the player.
 */
export async function getPlayOrder<T extends Orderable>(allQuestions: T[]): Promise<T[]> {
    try {
        const saved = await AsyncStorage.getItem(ORDER_KEY);
        if (saved) {
            const ids: string[] = JSON.parse(saved);
            const byId = new Map(allQuestions.map(q => [q.id, q]));
            const ordered = ids.map(id => byId.get(id)).filter(Boolean) as T[];
            if (ordered.length === allQuestions.length) {
                return ordered;
            }
            // Bank size changed (e.g. an app update added questions) — fall
            // through and regenerate, but this is rare.
        }
    } catch {
        // fall through to generating a fresh order
    }

    const ordered = buildFreshOrder(allQuestions);
    try {
        await AsyncStorage.setItem(ORDER_KEY, JSON.stringify(ordered.map(q => q.id)));
    } catch {
        // non-fatal — worst case we reshuffle next launch
    }
    return ordered;
}
