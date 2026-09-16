import { Alert, Platform, PermissionsAndroid } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import notifee, { TriggerType, RepeatFrequency, AndroidImportance } from '@notifee/react-native';
import i18n from '../i18n';

const DAILY_REMINDER_ID = 'daily-math-reminder';
const DAILY_REMINDER_HOUR = 19; // 7 PM local time — evening study nudge

export interface NotificationPayload {
    title: string;
    body: string;
    userName?: string;
    language?: string;
}

class NotificationService {
    private isInitialized = false;
    private setModalVisible: ((visible: boolean) => void) | null = null;
    private androidChannelId: string | null = null;

    private async getAndroidChannelId(): Promise<string> {
        if (this.androidChannelId) return this.androidChannelId;
        if (Platform.OS === 'android') {
            this.androidChannelId = await notifee.createChannel({
                id: 'daily-reminders',
                name: 'Daily Challenges',
                importance: AndroidImportance.DEFAULT,
            });
        } else {
            this.androidChannelId = 'daily-reminders';
        }
        return this.androidChannelId;
    }

    /**
     * handler for background messages (needed by index.js)
     */
    async backgroundMessageHandler(remoteMessage: any) {
        console.log('[NotificationService] Message handled in the background!', JSON.stringify(remoteMessage));
    }

    /**
     * Connect the UI modal to the service
     */
    bindModalControl(callback: (visible: boolean) => void) {
        this.setModalVisible = callback;
    }

    /**
     * Start Firebase Messaging listeners & request permissions
     */
    async initialize() {
        if (this.isInitialized) return;

        try {
            // Check if we already have permission
            const authStatus = await messaging().hasPermission();
            const alreadyEnabled =
                authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
                authStatus === messaging.AuthorizationStatus.PROVISIONAL;

            if (alreadyEnabled) {
                this.setupListeners();
                return;
            }

            // If not, trigger our custom premium prompt first
            if (this.setModalVisible) {
                console.log('[NotificationService] Requesting custom UI prompt...');
                this.setModalVisible(true);
            } else {
                // Fallback to direct request if modal isn't bound (e.g. background init)
                this.requestNativePermissions();
            }
        } catch (error) {
            console.error('[NotificationService] Initialization failed:', error);
        }
    }

    /**
     * The actual native permission request (called after user clicks 'OK' on our modal)
     */
    async requestNativePermissions() {
        try {
            // Android 13+ requires explicit POST_NOTIFICATIONS permission
            if (Platform.OS === 'android' && Platform.Version >= 33) {
                const granted = await PermissionsAndroid.request(
                    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
                    {
                        title: i18n.t('common.notifications.permission_title', { defaultValue: 'Notification Permission' }),
                        message: i18n.t('common.notifications.permission_message', { defaultValue: 'MathIQ needs permission to send you daily challenges and updates.' }),
                        buttonNeutral: i18n.t('common.maybe_later', { defaultValue: 'Maybe Later' }),
                        buttonNegative: i18n.t('common.cancel', { defaultValue: 'Cancel' }),
                        buttonPositive: i18n.t('common.save', { defaultValue: 'OK' }),
                    }
                );

                if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
                    console.log('[NotificationService] Notification permission denied on Android');
                }
            }

            const authStatus = await messaging().requestPermission();
            const enabled =
                authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
                authStatus === messaging.AuthorizationStatus.PROVISIONAL;

            if (enabled) {
                this.setupListeners();
            }
        } catch (error) {
            console.error('[NotificationService] Native request failed:', error);
        }
    }

    private async setupListeners() {
        if (this.isInitialized) return;

        try {
            console.log('[NotificationService] Setting up listeners...');

            // Get FCM token for manual engagement
            const token = await messaging().getToken();
            console.log('[NotificationService] FCM Token:', token);

            // Foreground message handler
            messaging().onMessage(async remoteMessage => {
                console.log('[NotificationService] A new FCM message arrived!', JSON.stringify(remoteMessage));
                this.showLocalNotification({
                    title: remoteMessage.notification?.title || 'MathIQ',
                    body: remoteMessage.notification?.body || '',
                });
            });

            // Background/Quit handler
            messaging().onNotificationOpenedApp(remoteMessage => {
                console.log('[NotificationService] Notification caused app to open from background:', remoteMessage.notification);
            });

            this.isInitialized = true;
        } catch (e) {
            console.error('[NotificationService] Listener setup error:', e);
        }
    }

    /**
     * Show a simulated/actual local notification
     * (Currently using Alert/Console as a bridge until a dedicated local notif library is added)
     */
    async showLocalNotification(payload: NotificationPayload) {
        const { title, body, userName } = payload;

        let message = body;
        if (userName) {
            message = message.replace('{name}', userName);
        }

        console.log(`[Notification] ${title}: ${message}`);

        if (__DEV__) {
            Alert.alert(title, message);
        }
    }

    /**
     * Schedule a real, repeating daily local notification nudging the user
     * back to a challenge. Re-running this (e.g. on every sign-in, or when
     * the user changes language/name) replaces the previous trigger instead
     * of stacking duplicates.
     */
    async scheduleDailyReminder(userName: string) {
        const title = i18n.t('common.notifications.daily_title', { defaultValue: 'MathIQ Challenge' });
        const bodyTemplate = i18n.t('common.notifications.daily_body', {
            defaultValue: 'Hey {name}, ready to test your IQ today?'
        });
        const personalizedBody = bodyTemplate.replace('{name}', userName);

        try {
            await notifee.cancelTriggerNotification(DAILY_REMINDER_ID);

            const fireDate = new Date();
            fireDate.setHours(DAILY_REMINDER_HOUR, 0, 0, 0);
            if (fireDate.getTime() <= Date.now()) {
                fireDate.setDate(fireDate.getDate() + 1);
            }

            await notifee.createTriggerNotification(
                {
                    id: DAILY_REMINDER_ID,
                    title,
                    body: personalizedBody,
                    android: {
                        channelId: await this.getAndroidChannelId(),
                        pressAction: { id: 'default' },
                        smallIcon: 'ic_launcher',
                    },
                    ios: {
                        sound: 'default',
                    },
                },
                {
                    type: TriggerType.TIMESTAMP,
                    timestamp: fireDate.getTime(),
                    repeatFrequency: RepeatFrequency.DAILY,
                },
            );
            console.log(`[NotificationService] Daily reminder scheduled for ${DAILY_REMINDER_HOUR}:00 (${i18n.language})`);
        } catch (error) {
            console.error('[NotificationService] Failed to schedule daily reminder:', error);
        }
    }

    /**
     * Cancel the recurring daily reminder (e.g. on sign-out or if the user
     * disables notifications in Settings).
     */
    async cancelDailyReminder() {
        try {
            await notifee.cancelTriggerNotification(DAILY_REMINDER_ID);
        } catch {
            // non-fatal
        }
    }

    /**
     * Send welcome notification on sign-in
     */
    async sendWelcomeNotification(userName: string) {
        const title = i18n.t('common.notifications.welcome_title', { defaultValue: 'Welcome to MathIQ!' });
        const bodyTemplate = i18n.t('common.notifications.welcome_body', {
            defaultValue: 'Glad to have you with us, {name}. Let\'s solve some math!'
        });

        const personalizedBody = bodyTemplate.replace('{name}', userName);

        this.showLocalNotification({ title, body: personalizedBody });
    }
}

export default new NotificationService();
