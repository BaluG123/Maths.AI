import sys
PATH = "src/screens/SettingsScreen.tsx"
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
    "import NotificationService from '../services/NotificationService';",
    "import NotificationService from '../services/NotificationService';\nimport AppleSignInButton from '../components/AppleSignInButton';",
    "import AppleSignInButton",
)

apply(
    "    const { user, isSignedIn, signInWithGoogle, signOut, deleteAccount } = useAuth();",
    "    const { user, isSignedIn, signInWithGoogle, signInWithApple, signOut, deleteAccount } = useAuth();",
    "destructure signInWithApple",
)

apply(
    """                            <TouchableOpacity
                                onPress={signInWithGoogle}
                                style={[styles.signInBtn, { backgroundColor: colors.primary }]}>
                                <Icon name="login" size={18} color="#FFFFFF" />
                                <Text style={styles.signInBtnText}>{t('common.signin')}</Text>
                            </TouchableOpacity>""",
    """                            <TouchableOpacity
                                onPress={signInWithGoogle}
                                style={[styles.signInBtn, { backgroundColor: colors.primary }]}>
                                <Icon name="login" size={18} color="#FFFFFF" />
                                <Text style={styles.signInBtnText}>{t('common.signin')}</Text>
                            </TouchableOpacity>
                            <AppleSignInButton
                                style={{ marginTop: 10 }}
                                onPress={async () => {
                                    try {
                                        await signInWithApple();
                                    } catch {
                                        Alert.alert(t('common.signin_failed'), t('common.try_again'));
                                    }
                                }}
                            />""",
    "render AppleSignInButton",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
