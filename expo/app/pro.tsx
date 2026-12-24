import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Failed, Glyph, Heading, Lines } from "@/components/witch/Parts";
import { readable } from "@/lib/layout";
import { refreshMe, useMe } from "@/lib/me";
import {
  createPaymentRequest,
  getPaymentDetails,
  type GetPaymentDetailsOutput,
} from "@/lib/api.gen";
import { supabase } from "@/integrations/supabase/client";
import { space } from "@/lib/theme";

const INCLUDES: Record<string, string[]> = {
  fal: [
    "Tarot: ayda 3 yorum",
    "Katina: ayda 3 yorum",
    "İskambil: ayda 3 yorum",
    "Kahve: ayda 10 yorum",
    "Rüya: günde 1 yorum",
    "Dert danışma: günde 1 yorum",
    "Her yorum için en fazla 3 ek soru",
  ],
  harita: [
    "Yıldız haritası",
    "Kader matrisi ve sinastri haritası",
    "Ay takvimi ve burç yorumlaması",
    "Solar arc, solar return, lunar return",
    "Gezegen saatleri ve transit harita",
    "Dert danışma: günde 1 yorum",
  ],
};

function decodeBase64(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = value.replace(/[^A-Za-z0-9+/]/g, "").replace(/=+$/, "");
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const character of clean) {
    const index = alphabet.indexOf(character);
    if (index < 0) continue;
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

export default function Pro() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, failed } = useMe();
  const [buying, setBuying] = useState<string | null>(null);
  const [payment, setPayment] = useState<GetPaymentDetailsOutput | null>(null);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const [receiptName, setReceiptName] = useState<string | null>(null);
  const [receiptPath, setReceiptPath] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Wait until the signed-in member has loaded before requesting bank details.
  // This avoids a cold-start race where the API call runs before the session is ready.
  const loadPaymentDetails = useCallback(async () => {
    setPaymentFailed(false);
    try {
      setPayment(await getPaymentDetails());
    } catch {
      setPaymentFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    void loadPaymentDetails();
  }, [me, loadPaymentDetails]);

  const buy = async (plan: "fal" | "harita") => {
    setProblem(null);
    if (!receiptPath) {
      setProblem("Ödeme yaptıktan sonra dekont fotoğrafını seçin.");
      return;
    }
    setBuying(plan);
    try {
      await createPaymentRequest({ plan, receiptPath });
      await refreshMe();
      setReceiptName(null);
      setReceiptPath(null);
    } catch {
      setProblem("Ödeme talebi gönderilemedi. Lütfen tekrar deneyin.");
    } finally {
      setBuying(null);
    }
  };

  const chooseReceipt = async () => {
    setProblem(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setProblem("Fotoğraf izni verilmedi. Telefon ayarlarından galeriyi açabilir ya da tekrar deneyebilirsiniz.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.6,
    });
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset?.base64) return;
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        setProblem("Önce oturum açmanız gerekiyor.");
        return;
      }
      const mime = asset.mimeType === "image/png" || asset.mimeType === "image/webp" ? asset.mimeType : "image/jpeg";
      const extension = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const bytes = decodeBase64(asset.base64);
      const path = `${auth.user.id}/${Date.now()}.${extension}`;
      const uploaded = await supabase.storage
        .from("payment-receipts")
        .upload(path, bytes, { contentType: mime, upsert: false });
      if (uploaded.error) throw uploaded.error;
      setReceiptPath(path);
      setReceiptName(asset.fileName ?? `Dekont.${extension}`);
    } catch {
      setProblem("Dekont yüklenemedi. Daha küçük bir fotoğraf seçip tekrar deneyin.");
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.group }]}
    >
      {!me ? (
        failed ? (
          <Failed message="Üyelik bilgileri yüklenemedi." onRetry={() => void refreshMe()} />
        ) : (
          <Lines count={8} />
        )
      ) : (
        <>
          {me.plans.map((plan) => (
            <View key={plan.id} className="gap-inset rounded-hero bg-card p-margin">
              <View className="flex-row items-baseline justify-between gap-stack">
                <Heading className="flex-1">{plan.name}</Heading>
                {plan.active ? <Text className="font-semibold text-primary">Etkin</Text> : null}
              </View>
              <View className="flex-row items-baseline gap-inline">
                <Text className="font-display text-[34px] leading-[42px] text-foreground">{String(plan.priceTl)}</Text>
                <Text className="text-muted-foreground">TL / ay</Text>
              </View>
              <View className="gap-stack">
                {(INCLUDES[plan.id] ?? []).map((line) => (
                  <View key={line} className="flex-row items-start gap-stack">
                    <Glyph name="checkmark" size={18} />
                    <Text className="flex-1">{line}</Text>
                  </View>
                ))}
              </View>
              {plan.active && plan.activeUntil ? (
                <Text className="text-[13px] text-muted-foreground">
                  {`${new Date(plan.activeUntil).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} tarihine kadar geçerli`}
                </Text>
              ) : plan.pending ? (
                <Text className="text-primary">Dekontunuz alındı. İncelenip onaylandığında üyeliğiniz etkinleşir.</Text>
              ) : (
                <View className="gap-stack">
                  <Button variant="ghost" onPress={() => void chooseReceipt()}>
                    {receiptName ? `Dekont seçildi: ${receiptName}` : "Dekont fotoğrafı seç"}
                  </Button>
                  <Button
                    variant="tinted"
                    disabled={buying !== null}
                    onPress={() => void buy(plan.id as "fal" | "harita")}
                  >
                    {buying === plan.id ? "Talep gönderiliyor…" : "Havale talebini gönder"}
                  </Button>
                </View>
              )}
            </View>
          ))}
          <View className="gap-item">
            {paymentFailed ? (
              <View className="gap-stack">
                <Text className="text-muted-foreground">Havale bilgileri şu anda yüklenemedi.</Text>
                <Button variant="ghost" onPress={() => void loadPaymentDetails()}>
                  Havale bilgilerini yeniden yükle
                </Button>
              </View>
            ) : payment ? (
              <View className="gap-stack rounded-card bg-card p-inset">
                <Heading>Havale/EFT bilgileri</Heading>
                <Text>Hesap sahibi: {payment.accountHolder}</Text>
                <Text selectable>IBAN: {payment.iban}</Text>
                <Text className="text-[13px] text-muted-foreground">
                  Açıklamaya kayıtlı adınız ve almak istediğiniz planı yazın. Dekontunuz incelenip onaylandıktan sonra üyeliğiniz etkinleşir.
                </Text>
              </View>
            ) : (
              <Lines count={4} />
            )}
            {problem ? <Text className="text-destructive">{problem}</Text> : null}
            <Button variant="tinted" onPress={() => router.push("/seans")}>
              Canlı seans talep et
            </Button>
          </View>
        </>
      )}
    </ScrollView>
  );
}
