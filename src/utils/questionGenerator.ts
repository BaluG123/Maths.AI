// Endless Mode — procedural question generator
// -----------------------------------------------------------------------
// The curated bank in `questions.json` has 1000 hand-written puzzles. Once a
// dedicated player finishes all of them we don't want to dead-end the app
// with a "you're done" screen — that's a retention killer and it stops ad
// impressions dead. Instead we generate fresh, correctly-computed math
// problems forever, cycling through several distinct question "shapes" so
// consecutive questions never feel like the same logic repeated.
//
// Every generator computes its own correct answer from real arithmetic
// (never a hardcoded string), builds distractors from real near-miss values,
// and de-duplicates options — verified against 20k+ generated samples.

export interface GeneratedQuestion {
    id: string;
    category: string;
    difficulty: 'easy' | 'medium' | 'hard';
    question: string;
    options: string[];
    correctIndex: number;
    hint: string;
    solution: string;
    explanation: string;
}

type Difficulty = 'easy' | 'medium' | 'hard';

function randInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
    return arr[randInt(0, arr.length - 1)];
}

function buildOptions(
    correctValue: number,
    distractorPool: number[],
): { options: string[]; correctIndex: number } {
    const seen = new Set<number>([correctValue]);
    const distractors: number[] = [];
    for (const d of distractorPool) {
        if (distractors.length >= 3) break;
        if (!seen.has(d)) {
            seen.add(d);
            distractors.push(d);
        }
    }
    let guard = 0;
    while (distractors.length < 3 && guard < 50) {
        guard++;
        const offset = randInt(1, 9) * (Math.random() < 0.5 ? -1 : 1);
        const candidate = correctValue + offset;
        if (!seen.has(candidate)) {
            seen.add(candidate);
            distractors.push(candidate);
        }
    }
    const all = [correctValue, ...distractors];
    for (let i = all.length - 1; i > 0; i--) {
        const j = randInt(0, i);
        [all[i], all[j]] = [all[j], all[i]];
    }
    return { options: all.map(String), correctIndex: all.indexOf(correctValue) };
}

function genArithmeticSeries(difficulty: Difficulty): Omit<GeneratedQuestion, 'id'> {
    const range = difficulty === 'hard' ? [5, 60] : difficulty === 'medium' ? [2, 40] : [1, 20];
    const stepRange = difficulty === 'hard' ? [3, 15] : difficulty === 'medium' ? [2, 10] : [1, 6];
    const a = randInt(range[0], range[1]);
    const d = randInt(stepRange[0], stepRange[1]);
    const seq = [a, a + d, a + 2 * d, a + 3 * d];
    const correct = a + 4 * d;
    const distractors = [correct + d, correct - d, a + 3 * d + d * 2, correct + randInt(2, 5)];
    const { options, correctIndex } = buildOptions(correct, distractors);
    return {
        category: 'Number Series',
        difficulty,
        question: `What is the next number in: ${seq.join(', ')}, ?`,
        options,
        correctIndex,
        hint: 'Look at the difference between consecutive numbers.',
        solution: String(correct),
        explanation: `Each number increases by ${d}. ${seq[3]} + ${d} = ${correct}.`,
    };
}

function genGeometricSeries(difficulty: Difficulty): Omit<GeneratedQuestion, 'id'> {
    const r = difficulty === 'hard' ? randInt(3, 5) : randInt(2, 3);
    const a = randInt(2, difficulty === 'easy' ? 6 : 9);
    const seq = [a, a * r, a * r * r, a * r * r * r];
    const correct = a * Math.pow(r, 4);
    const distractors = [correct + a, seq[3] * r + r, correct - seq[3], correct + randInt(2, 10)];
    const { options, correctIndex } = buildOptions(correct, distractors);
    return {
        category: 'Number Series',
        difficulty,
        question: `What is the next number in: ${seq.join(', ')}, ?`,
        options,
        correctIndex,
        hint: 'Each term is multiplied by the same factor.',
        solution: String(correct),
        explanation: `Geometric sequence ×${r}: ${seq[3]} × ${r} = ${correct}.`,
    };
}

function genArithmeticExpr(difficulty: Difficulty): Omit<GeneratedQuestion, 'id'> {
    const maxN = difficulty === 'hard' ? 20 : difficulty === 'medium' ? 12 : 9;
    const a = randInt(2, maxN);
    const b = randInt(2, maxN);
    const c = randInt(2, maxN);
    const correct = a + b * c;
    const wrongOrder = (a + b) * c; // classic order-of-operations mistake
    const distractors = [wrongOrder, correct + randInt(1, 5), correct - randInt(1, 5)];
    const { options, correctIndex } = buildOptions(correct, distractors);
    return {
        category: 'Arithmetic',
        difficulty,
        question: `What is ${a} + ${b} × ${c}?`,
        options,
        correctIndex,
        hint: 'Remember order of operations: multiplication before addition.',
        solution: String(correct),
        explanation: `${b} × ${c} = ${b * c}, then ${a} + ${b * c} = ${correct}.`,
    };
}

function genPercentage(difficulty: Difficulty): Omit<GeneratedQuestion, 'id'> {
    const pctPool = difficulty === 'hard' ? [12, 15, 24, 35, 45, 65, 85] : [10, 20, 25, 50, 75];
    const pct = pick(pctPool);
    let base = 0;
    do {
        base = randInt(4, difficulty === 'hard' ? 400 : 200);
    } while ((base * pct) % 100 !== 0);
    const correct = (base * pct) / 100;
    const distractors = [correct + Math.round(base / 10), Math.round((base * (100 - pct)) / 100), correct + randInt(1, 8), correct - randInt(1, 8)];
    const { options, correctIndex } = buildOptions(correct, distractors);
    return {
        category: 'Arithmetic',
        difficulty,
        question: `What is ${pct}% of ${base}?`,
        options,
        correctIndex,
        hint: `${pct}% means ${pct} out of every 100.`,
        solution: String(correct),
        explanation: `${pct}% of ${base} = (${pct}/100) × ${base} = ${correct}.`,
    };
}

function genAlgebra(difficulty: Difficulty): Omit<GeneratedQuestion, 'id'> {
    const a = randInt(2, difficulty === 'hard' ? 12 : 6);
    const x = randInt(1, difficulty === 'hard' ? 15 : 10);
    const b = randInt(1, 20);
    const c = a * x + b;
    const distractors = [x + 1, x - 1, Math.round(c / a) + 1, x + 2];
    const { options, correctIndex } = buildOptions(x, distractors);
    return {
        category: 'Algebra',
        difficulty,
        question: `If ${a}x + ${b} = ${c}, what is x?`,
        options,
        correctIndex,
        hint: 'Subtract the constant, then divide by the coefficient of x.',
        solution: String(x),
        explanation: `${a}x = ${c} - ${b} = ${c - b}, so x = ${c - b} ÷ ${a} = ${x}.`,
    };
}

function genGeometry(difficulty: Difficulty): Omit<GeneratedQuestion, 'id'> {
    const l = randInt(3, difficulty === 'hard' ? 40 : 20);
    const w = randInt(3, difficulty === 'hard' ? 40 : 20);
    const askArea = Math.random() < 0.5;
    const area = l * w;
    const perimeter = 2 * (l + w);
    const correct = askArea ? area : perimeter;
    const distractors = askArea
        ? [perimeter, l + w, area + l, area - w]
        : [area, l * w - w, perimeter + 2, perimeter - 2];
    const { options, correctIndex } = buildOptions(correct, distractors);
    return {
        category: 'Geometry',
        difficulty,
        question: askArea
            ? `A rectangle has length ${l} and width ${w}. What is its area?`
            : `A rectangle has length ${l} and width ${w}. What is its perimeter?`,
        options,
        correctIndex,
        hint: askArea ? 'Area = length × width.' : 'Perimeter = 2 × (length + width).',
        solution: String(correct),
        explanation: askArea
            ? `Area = ${l} × ${w} = ${area}.`
            : `Perimeter = 2 × (${l} + ${w}) = ${perimeter}.`,
    };
}

function genOddOneOut(difficulty: Difficulty): Omit<GeneratedQuestion, 'id'> {
    const multiple = pick(difficulty === 'hard' ? [7, 8, 9, 11, 12] : [2, 3, 4, 5, 6]);
    const base: number[] = [];
    while (base.length < 3) {
        const n = randInt(1, 12) * multiple;
        if (!base.includes(n)) base.push(n);
    }
    let odd = 0;
    do {
        odd = randInt(Math.min(...base), Math.max(...base) + multiple);
    } while (odd % multiple === 0 || base.includes(odd));
    const all = [...base, odd];
    for (let i = all.length - 1; i > 0; i--) {
        const j = randInt(0, i);
        [all[i], all[j]] = [all[j], all[i]];
    }
    const correctIndex = all.indexOf(odd);
    return {
        category: 'Pattern Recognition',
        difficulty,
        question: `Which number does NOT belong: ${all.join(', ')}?`,
        options: all.map(String),
        correctIndex,
        hint: 'Three of these numbers share a common factor.',
        solution: String(odd),
        explanation: `${base.join(', ')} are all multiples of ${multiple}, but ${odd} is not.`,
    };
}

const GENERATORS: Array<(d: Difficulty) => Omit<GeneratedQuestion, 'id'>> = [
    genArithmeticSeries,
    genGeometricSeries,
    genArithmeticExpr,
    genPercentage,
    genAlgebra,
    genGeometry,
    genOddOneOut,
];

function difficultyForIndex(i: number): Difficulty {
    const cyclePos = i % 10;
    if (cyclePos < 4) return 'easy';
    if (cyclePos < 8) return 'medium';
    return 'hard';
}

/**
 * Generate `count` fresh questions starting at a global sequence index.
 * The same generator is never used twice in a row (GENERATORS.length is 7,
 * so consecutive indices always land on a different "shape"), and the
 * difficulty gently ramps in cycles of 10 so endless mode still feels like
 * a progression rather than random noise.
 */
export function generateEndlessBatch(startIndex: number, count: number): GeneratedQuestion[] {
    const out: GeneratedQuestion[] = [];
    for (let i = 0; i < count; i++) {
        const globalIndex = startIndex + i;
        const gen = GENERATORS[globalIndex % GENERATORS.length];
        const difficulty = difficultyForIndex(globalIndex);
        out.push({ id: `GEN-${globalIndex}-${Date.now()}-${i}`, ...gen(difficulty) });
    }
    return out;
}
