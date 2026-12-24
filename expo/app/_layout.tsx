// Gesture handler must load before navigation modules (Expo Router requirement).
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import Constants from "expo-constants";
import { Stack, ThemeProvider, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colorScheme } from "nativewind";
import { useEffect, useLayoutEffect } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LovablePreviewErrorReporter } from "../components/lovable-preview-error-reporter";
import { isEmbeddedWeb, LovablePreviewSafeArea } from "../components/lovable-preview-safe-area";
import { LovablePreviewTextSelection } from "../components/lovable-preview-text-selection";
import { LovableSimulatorGuard } from "../components/lovable-simulator-guard";
import { platformStackOptions } from "../components/native/stackOptions";
import { OSBridge } from "../components/os/OSBridge";
import { ExpandHost } from "../components/ui/ExpandCard";
import { ReduceMotionSync, useEntranceReady } from "../lib/motion";
import { navigationThemes, useAppColorScheme, useThemeColors } from "../lib/theme";
import { ToastHost } from "../components/ui/Toast";
import { NotificationBell } from "../components/witch/Notifications";
import { LovableApiGate } from "../components/lovable-api-gate";
import { Marcellus_400Regular, useFonts } from "@expo-google-fonts/marcellus";
import { setTokenProvider } from "../lib/lovable-api";
import { supabase } from "../integrations/supabase/client";
import { registerWitchPushToken } from "../lib/push-notifications";
import * as Notifications from "expo-notifications";

// The backend API validates every signed-in request using its bearer token.
// Resolve the current session for each call so refreshed tokens are always used.
setTokenProvider(async () => {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    console.warn("[API] Could not read the current Supabase session.", error);
    return null;
  }
  return data.session?.access_token ?? null;
});

// Only Quick view has a document; the phone's type check has no DOM types.
declare const document: {
  documentElement: { classList: { toggle(token: string, force?: boolean): void } };
};

const userInterfaceStyle = Constants.expoConfig?.userInterfaceStyle ?? "light";

// A screen opened directly by a reload gets the home screen under it, so back works.
// Resolved from existing routes: an anchor naming a missing route throws on launch.
const homeRoutes =
  __DEV__ && isEmbeddedWeb
    ? require.context("./", true, /^\.\/(?:(?:\([^/]+\)\/)?index|\([^/]+\)\/_layout)\.[jt]sx?$/)
    : null;

/** Returns the route name of the app's home screen, or undefined when there is no single one. */
function findHomeRoute(routeFiles: string[]): string | undefined {
  const groups = routeFiles
    .filter((file) => /\/index\.[jt]sx?$/.test(file))
    .map((file) => /^\.\/(\([^/]+\))\//.exec(file)?.[1]);
  if (groups.includes(undefined)) return "index";
  if (groups.length !== 1) return undefined;
  // A group without its own _layout names its home route "(group)/index".
  const group = groups[0];
  // Expo Router splits an array group such as "(home,search)" into routes named per member.
  if (group?.includes(",")) return undefined;
  return routeFiles.some((file) => file.startsWith(`./${group}/_layout.`)) ? group : `${group}/index`;
}

export const unstable_settings = {
  get anchor() {
    return homeRoutes ? findHomeRoute(homeRoutes.keys()) : undefined;
  },
};

export default function RootLayout() {
  const scheme = useAppColorScheme();
  const entranceReady = useEntranceReady();
  const colors = useThemeColors();
  const router = useRouter();
  const [fontsLoaded] = useFonts({ Marcellus_400Regular });

  useEffect(() => {
    const register = (userId: string | undefined) => {
      if (userId) void registerWitchPushToken(userId);
    };
    void supabase.auth.getSession().then(({ data }) => register(data.session?.user.id));
    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const eventType = response.notification.request.content.data?.event_type;
      if (typeof eventType !== "string") {
        router.push("/bildirimler");
      } else if (["payment_approved", "payment_rejected"].includes(eventType)) {
        router.push("/pro");
      } else if (eventType.startsWith("session_")) {
        router.push("/seans");
      } else {
        router.push("/yonetim");
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      register(session?.user.id);
    });
    return () => {
      subscription.unsubscribe();
      responseSubscription.remove();
    };
  }, []);

  useLayoutEffect(() => {
    // Native applies app.json's userInterfaceStyle itself; on web nothing reads it, so seed NativeWind's store.
    if (Platform.OS !== "web") return;
    colorScheme.set(userInterfaceStyle === "automatic" ? "system" : userInterfaceStyle);
  }, []);

  useLayoutEffect(() => {
    // NativeWind's web store follows the OS while unpinned but only toggles <html>'s `dark` class from set().
    if (Platform.OS !== "web") return;
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  // A few milliseconds on Android and web, while storage answers which screens have had their entrance.
  if (!entranceReady || !fontsLoaded) return null;

  return (
    // Native gesture components need this root, and Expo Router does not provide it.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LovablePreviewErrorReporter>
          <LovablePreviewSafeArea>
            <LovableSimulatorGuard>
              <ThemeProvider value={navigationThemes[scheme]}>
                <LovablePreviewTextSelection />
                <ReduceMotionSync />
                <OSBridge />
                <StatusBar style="auto" />
                <ExpandHost>
                  <LovableApiGate>
                    <Stack
                      screenOptions={{
                        headerShown: true,
                        headerRight: () => <NotificationBell />,
                        headerShadowVisible: false,
                        headerBackTitle: "Geri",
                        headerTintColor: colors.primary,
                        headerTitleStyle: { fontFamily: "Marcellus_400Regular", color: colors.foreground },
                        headerStyle: Platform.OS === "web" ? { backgroundColor: colors.background } : undefined,
                        contentStyle: { backgroundColor: colors.background },
                        ...platformStackOptions,
                      }}
                    >
                      <Stack.Screen name="index" options={{ title: "" }} />
                      <Stack.Screen name="giris" options={{ headerShown: false }} />
                      <Stack.Screen name="fal/[kind]" options={{ title: "" }} />
                      <Stack.Screen name="gecmis" options={{ title: "Geçmiş yorumlarım" }} />
                      <Stack.Screen name="yorum/[id]" options={{ title: "" }} />
                      <Stack.Screen name="profil" options={{ title: "Profilim" }} />
                      <Stack.Screen name="pro" options={{ title: "PRO üyelik" }} />
                      <Stack.Screen name="seans" options={{ title: "Canlı seans" }} />
                      <Stack.Screen name="yonetim" options={{ title: "Yönetim" }} />
                      <Stack.Screen name="bildirimler" options={{ title: "Bildirimler" }} />
                      <Stack.Screen name="gizlilik" options={{ title: "Gizlilik politikası" }} />
                    </Stack>
                  </LovableApiGate>
                </ExpandHost>
                <ToastHost />
              </ThemeProvider>
            </LovableSimulatorGuard>
          </LovablePreviewSafeArea>
        </LovablePreviewErrorReporter>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
