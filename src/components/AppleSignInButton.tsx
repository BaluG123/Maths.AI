// AppleSignInButton — wraps Apple's own native button component.
// Apple requires apps to use their official Sign in with Apple button
// styling (not a re-skinned custom button) — doing otherwise risks
// App Review rejection under the Sign in with Apple guidelines.

import React from 'react';
import { Platform, StyleSheet, ViewStyle } from 'react-native';
import { AppleButton } from '@invertase/react-native-apple-authentication';

interface Props {
    onPress: () => void;
    style?: ViewStyle;
}

export default function AppleSignInButton({ onPress, style }: Props) {
    if (Platform.OS !== 'ios') {
        return null;
    }
    return (
        <AppleButton
            buttonStyle={AppleButton.Style.BLACK}
            buttonType={AppleButton.Type.SIGN_IN}
            style={[styles.button, style]}
            onPress={onPress}
        />
    );
}

const styles = StyleSheet.create({
    button: {
        width: '100%',
        height: 54,
        borderRadius: 18,
    },
});
