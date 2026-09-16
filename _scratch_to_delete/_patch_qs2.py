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

apply(
    "import OptionButton from '../components/OptionButton';\nimport ResultSheet from '../components/ResultSheet';",
    "import OptionButton from '../components/OptionButton';\nimport ResultSheet from '../components/ResultSheet';\nimport AppleSignInButton from '../components/AppleSignInButton';",
    "import AppleSignInButton",
)

apply(
    "    const { user, isSignedIn, signInWithGoogle } = useAuth();",
    "    const { user, isSignedIn, signInWithGoogle, signInWithApple } = useAuth();",
    "destructure signInWithApple",
)

apply(
    """    const handleSignIn = async () => {
        try {
            await signInWithGoogle();
            setShowSignInModal(false);
            moveToNextQuestion();
        } catch (error) {
            Alert.alert(t('common.signin_failed'), t('common.try_again'));
        }
    };""",
    """    const handleSignIn = async () => {
        try {
            await signInWithGoogle();
            setShowSignInModal(false);
            moveToNextQuestion();
        } catch (error) {
            Alert.alert(t('common.signin_failed'), t('common.try_again'));
        }
    };

    const handleSignInApple = async () => {
        try {
            await signInWithApple();
            setShowSignInModal(false);
            moveToNextQuestion();
        } catch (error) {
            Alert.alert(t('common.signin_failed'), t('common.try_again'));
        }
    };""",
    "add handleSignInApple",
)

apply(
    """                        <TouchableOpacity onPress={handleSignIn} style={styles.googleButton}>
                            <Icon name="login" size={22} color="#FFFFFF" />
                            <Text style={styles.googleButtonText}>{t('common.signin')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => { setShowSignInModal(false); navigation.goBack(); }}>""",
    """                        <TouchableOpacity onPress={handleSignIn} style={styles.googleButton}>
                            <Icon name="login" size={22} color="#FFFFFF" />
                            <Text style={styles.googleButtonText}>{t('common.signin')}</Text>
                        </TouchableOpacity>
                        <AppleSignInButton style={{ marginTop: 10 }} onPress={handleSignInApple} />
                        <TouchableOpacity onPress={() => { setShowSignInModal(false); navigation.goBack(); }}>""",
    "render AppleSignInButton in modal",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
