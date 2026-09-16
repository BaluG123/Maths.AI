/**
 * Math.AI — Your AI Math Companion
 * Main Entry Point
 */

import React, { useEffect, useRef } from 'react';
import { StatusBar, AppState, AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { SoundProvider } from './src/context/SoundContext';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import NotificationService from './src/services/NotificationService';
import NotificationPermissionModal from './src/components/NotificationPermissionModal';
import { initializeAds, loadAppOpenAd, showAppOpenAd } from './src/services/adService';
import { acquireScreen, releaseScreen, runWhenScreenFree } from './src/utils/screenPresentation';

function AppContent() {
  const { isDark } = useTheme();
  const [isModalVisible, setIsModalVisible] = React.useState(false);
  const appState = useRef(AppState.currentState);

  React.useEffect(() => {
    NotificationService.bindModalControl(setIsModalVisible);

    // Startup is the most crash-prone moment in the app's life: the ATT prompt,
    // the notification prompt and an App Open ad can all try to take the screen
    // in the same second. Run them in a deliberate order, one at a time.
    (async () => {
      // 1. Tracking permission + Mobile Ads SDK (required before any ad loads).
      await initializeAds();

      // 2. Warm an App Open ad for LATER foregrounds — never for this one.
      loadAppOpenAd().catch(() => { });

      // 3. Only now ask about notifications, with the screen to itself.
      await NotificationService.initialize();
    })();
  }, []);

  // The permission modal is a real view controller on iOS. Register it so ads
  // and alerts wait for it instead of crashing into it.
  useEffect(() => {
    if (isModalVisible) {
      acquireScreen('notification-modal');
    } else {
      releaseScreen('notification-modal');
    }
  }, [isModalVisible]);

  // App Open Ad — only when the user genuinely returns from the background.
  //
  // The old check also matched 'inactive', which is the state the app enters for
  // every system dialog: the ATT prompt, the notification prompt, the Google and
  // Apple sign-in sheets, even our own interstitials. Each of those dismissing
  // fired an App Open ad straight into whatever was still on screen.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const returningFromBackground =
        appState.current === 'background' && nextState === 'active';

      if (returningFromBackground) {
        showAppOpenAd().catch(() => { });
      }
      appState.current = nextState;
    });

    return () => subscription.remove();
  }, []);

  const handleAccept = () => {
    setIsModalVisible(false);
    // Let our modal finish dismissing before the system prompt presents on top.
    runWhenScreenFree(() => {
      NotificationService.requestNativePermissions();
    }, 3000);
  };

  const handleDecline = () => {
    setIsModalVisible(false);
  };

  return (
    <NavigationContainer>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />
      <AppNavigator />
      <NotificationPermissionModal
        isVisible={isModalVisible}
        onAccept={handleAccept}
        onDecline={handleDecline}
      />
    </NavigationContainer>
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SoundProvider>
          <AuthProvider>
            <AppContent />
          </AuthProvider>
        </SoundProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
