import sys
PATH = "src/services/NotificationService.ts"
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
    """import { Alert, Platform, PermissionsAndroid } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import i18n from '../i18n';""",
    """import { Alert, Platform, PermissionsAndroid } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import notifee, { TriggerType, RepeatFrequency, AndroidImportance } from '@notifee/react-native';
import i18n from '../i18n';

const DAILY_REMINDER_ID = 'daily-math-reminder';
const DAILY_REMINDER_HOUR = 19; // 7 PM local time — evening study nudge""",
    "imports + constants",
)

apply(
    """class NotificationService {
    private isInitialized = false;
    private setModalVisible: ((visible: boolean) => void) | null = null;""",
    """class NotificationService {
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
    }""",
    "androidChannelId helper",
)

apply(
    """    /**
     * Schedule a daily IQ challenge reminder based on user's name & selected language
     */
    async scheduleDailyReminder(userName: string) {
        // We use the current i18n instance which holds the user's selected language
        const title = i18n.t('common.notifications.daily_title', { defaultValue: 'MathIQ Challenge' });
        const bodyTemplate = i18n.t('common.notifications.daily_body', {
            defaultValue: 'Hey {name}, ready to test your IQ today?'
        });

        const personalizedBody = bodyTemplate.replace('{name}', userName);

        console.log(`[Notification Scheduled] Daily reminder for ${userName} in "${i18n.language}" at 10:00 AM`);
        console.log(`[Scheduled Content] ${title}: ${personalizedBody}`);

        // Mock scheduling logic - usually requires react-native-push-notification or Expo Notifications
        // For now, we simulate by confirming it's "set" for the current UI language.
    }""",
    """    /**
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
    }""",
    "real scheduleDailyReminder + cancelDailyReminder",
)

with open(PATH, "w", encoding="utf-8") as f:
    f.write(src)
print("Done.")
