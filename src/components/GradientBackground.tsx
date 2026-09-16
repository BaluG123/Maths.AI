// Gradient Background — reusable full-screen gradient wrapper.
//
// IMPORTANT: the gradient is rendered as a CHILDLESS background layer, with the
// screen's content in a sibling plain View. Do not put children back inside
// <LinearGradient>.
//
// react-native-linear-gradient (2.8.3) ships no Fabric implementation — there is
// no codegenConfig in its package.json — so under the New Architecture it runs
// through RCTLegacyViewManagerInteropComponentView. That interop shim mis-tracks
// child indices when children are inserted or removed, and throws:
//
//     -[__NSArrayM insertObject:atIndex:]: index 9 beyond bounds [0 .. 7]
//
// That is an Objective-C exception raised inside Fabric's mounting transaction:
// an instant, uncatchable crash. Every screen here has conditional children
// (toasts, overlays, the current question), so the gradient's child list changed
// constantly and it was hitting this regularly.
//
// With zero children the interop view never has a child array to mis-manage, so
// the failure mode is structurally impossible. Visually it is identical.

import React, { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme } from '../context/ThemeContext';

interface Props {
    children: ReactNode;
    style?: any;
}

function GradientBackground({ children, style }: Props) {
    const { colors } = useTheme();

    return (
        <View style={[styles.container, style]}>
            <LinearGradient
                colors={[colors.gradientStart, colors.gradientMiddle, colors.gradientEnd]}
                style={StyleSheet.absoluteFill}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                pointerEvents="none"
            />
            <View style={styles.content}>{children}</View>
        </View>
    );
}

export default React.memo(GradientBackground);

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    content: {
        flex: 1,
    },
});
