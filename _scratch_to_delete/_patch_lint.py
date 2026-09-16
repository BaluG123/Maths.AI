import sys
PATH = "src/screens/QuestionScreen.tsx"
with open(PATH, "r", encoding="utf-8") as f:
    src = f.read()

def apply(old, new, label):
    global src
    c = src.count(old)
    if c != 1:
        print(f"!!! ABORT at '{label}': found {c}", file=sys.stderr)
        sys.exit(1)
    src = src.replace(old, new, 1)
    print("OK:", label)

# Remove now-unused CORRECT_ANSWER_DELAY import (its only use was the old
# auto-advance timer, which ResultSheet's explicit Continue button replaced).
apply(
    """import {
    FREE_QUESTION_LIMIT,
    MAX_TRIALS_PER_QUESTION,
    LOADING_DELAY,
    CORRECT_ANSWER_DELAY,
    CORRECT_ANSWER_POINTS,
    WRONG_ANSWER_PENALTY,
    STREAK_BONUS_MULTIPLIER,
    INTERSTITIAL_FREQUENCY,
} from '../utils/constants';""",
    """import {
    FREE_QUESTION_LIMIT,
    MAX_TRIALS_PER_QUESTION,
    LOADING_DELAY,
    CORRECT_ANSWER_POINTS,
    WRONG_ANSWER_PENALTY,
    STREAK_BONUS_MULTIPLIER,
    INTERSTITIAL_FREQUENCY,
} from '../utils/constants';""",
    "remove unused CORRECT_ANSWER_DELAY import",
)

# Remove the two display fields that were only read by the inline solution
# card we replaced with ResultSheet (displayQuestion/displayOptions/displayHint
# just above are still used and stay untouched).
apply(
    """        const displayQuestion = localizedData?.question || item.question;
        const displayOptions = localizedData?.options || item.options;
        const displayHint = localizedData?.hint || item.hint;
        const displaySolution = localizedData?.solution || item.solution;
        const displayExplanation = localizedData?.explanation || item.explanation;""",
    """        const displayQuestion = localizedData?.question || item.question;
        const displayOptions = localizedData?.options || item.options;
        const displayHint = localizedData?.hint || item.hint;""",
    "remove unused displaySolution/displayExplanation",
)

# Tidy the one unused-catch-binding we introduced ourselves (the sibling
# handleSignIn already had this pre-existing pattern; harmless either way,
# but easy to keep clean on the code we just added).
apply(
    """    const handleSignInApple = async () => {
        try {
            await signInWithApple();
            setShowSignInModal(false);
            moveToNextQuestion();
        } catch (error) {
            Alert.alert(t('common.signin_failed'), t('common.try_again'));
        }
    };""",
    """    const handleSignInApple = async () => {
        try {
            await signInWithApple();
            setShowSignInModal(false);
            moveToNextQuestion();
        } catch {
            Alert.alert(t('common.signin_failed'), t('common.try_again'));
        }
    };""",
    "drop unused catch binding in handleSignInApple",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
