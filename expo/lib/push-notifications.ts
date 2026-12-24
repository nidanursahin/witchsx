import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { supabase } from "@/integrations/supabase/client";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerWitchPushToken(userId: string): Promise<void> {
  if (Platform.OS === "web") return;

  const projectId =
    Constants.easConfig?.projectId ??
    Constants.expoConfig?.extra?.eas?.projectId;

  if (!projectId) {
    console.warn("[WITCH Push] EAS projectId is missing; push registration skipped.");
    return;
  }

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "WITCH bildirimleri",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#8B5CF6",
        sound: "default",
      });
    }

    const current = await Notifications.getPermissionsAsync();
    let status = current.status;
    if (status !== "granted") {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== "granted") return;

    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.from("push_tokens").upsert(
      {
        user_id: userId,
        expo_push_token: tokenResult.data,
        platform: Platform.OS,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "expo_push_token" },
    );
    if (error) throw error;
  } catch (error) {
    console.warn("[WITCH Push] Could not register push token.", error);
  }
}
