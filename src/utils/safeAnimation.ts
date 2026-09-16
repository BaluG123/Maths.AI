// Animation lifecycle safety
// -----------------------------------------------------------------------
// Why this file exists:
//
// With `useNativeDriver: true` an animation is handed to the native side, which
// then holds a reference to the native views it is driving. If React unmounts
// those views while the animation is still in flight, the New Architecture
// (Fabric) tries to recycle a view the animation driver is still using and the
// process aborts with:
//
//     RCTComponentViewRegistry _enqueueComponentViewWithComponentHandle:
//     componentViewDescriptor:
//
// That is a hard SIGABRT crash, not a catchable JS error. Android tolerates the
// same teardown, which is why this class of bug reads as "iOS-only".
//
// Stopping the animation before the views go away makes the teardown safe.
// Everything animated in this app routes its cleanup through here.

import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

type Composite = Animated.CompositeAnimation;

/**
 * Guarantees every supplied Animated.Value is stopped when the component
 * unmounts. Stopping a value also halts any loop driving it, because a stopped
 * animation reports `finished: false` and Animated.loop only re-runs on a
 * finished iteration.
 */
export function useAnimationCleanup(...values: Animated.Value[]): void {
    const tracked = useRef<Animated.Value[]>(values);
    tracked.current = values;

    useEffect(() => {
        return () => {
            tracked.current.forEach(value => {
                try {
                    value.stopAnimation();
                } catch {
                    // Never let cleanup throw during unmount.
                }
            });
        };
    }, []);
}

/**
 * For long-lived compositions (notably Animated.loop). Track the composite when
 * you start it and it is stopped on unmount along with its values.
 *
 *   const anim = useTrackedAnimations(fadeValue, glowValue);
 *   anim.track(Animated.loop(...)).start();
 */
export function useTrackedAnimations(...values: Animated.Value[]) {
    const composites = useRef<Composite[]>([]);
    const tracked = useRef<Animated.Value[]>(values);
    tracked.current = values;

    useEffect(() => {
        return () => {
            composites.current.forEach(composite => {
                try {
                    composite.stop();
                } catch {
                    // Ignore — we are tearing down.
                }
            });
            composites.current = [];

            tracked.current.forEach(value => {
                try {
                    value.stopAnimation();
                } catch {
                    // Ignore — we are tearing down.
                }
            });
        };
    }, []);

    return {
        track(composite: Composite): Composite {
            composites.current.push(composite);
            return composite;
        },
        stopAll(): void {
            composites.current.forEach(composite => {
                try {
                    composite.stop();
                } catch {
                    // Ignore.
                }
            });
            composites.current = [];
        },
    };
}
