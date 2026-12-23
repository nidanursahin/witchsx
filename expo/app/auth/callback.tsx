import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { supabase } from "@/integrations/supabase/client";
import { useThemeColors } from "@/lib/theme";

export default function AuthCallback() {
  const router = useRouter();
  const colors = useThemeColors();
  const url = Linking.useURL();
  const [message, setMessage] = useState("E-posta onayınız tamamlanıyor…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!url) return;
    let active = true;
    void (async () => {
      try {
        const parsed = new URL(url);
        const params = new URLSearchParams(parsed.search);
        const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ""));
        fragment.forEach((value, key) => params.set(key, value));

        const code = params.get("code");
        const accessToken = params.get("access_token");
        const refreshToken = params.get("refresh_token");
        let error: Error | null = null;

        if (code) {
          const result = await supabase.auth.exchangeCodeForSession(code);
          error = result.error;
        } else if (accessToken && refreshToken) {
          const result = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
          error = result.error;
        } else {
          error = new Error(params.get("error_description") ?? "Onay bağlantısında oturum bilgisi bulunamadı.");
        }

        if (error) throw error;
        if (active) {
          setMessage("E-posta adresiniz onaylandı. WITCH'e yönlendiriliyorsunuz…");
          router.replace("/");
        }
      } catch (cause) {
        if (!active) return;
        setFailed(true);
        setMessage(cause instanceof Error ? cause.message : "E-posta onayı tamamlanamadı. Yeni bir onay bağlantısı isteyin.");
      }
    })();
    return () => {
      active = false;
    };
  }, [url, router]);

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      {!failed ? <ActivityIndicator color={colors.primary} /> : null}
      <Text className="text-center">{message}</Text>
      {failed ? <Button onPress={() => router.replace("/giris")}>Giriş ekranına dön</Button> : null}
    </View>
  );
}
