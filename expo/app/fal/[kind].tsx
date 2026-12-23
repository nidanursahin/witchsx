import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { Failed, Field, Glyph, Group, Heading, Lines, Row } from "@/components/witch/Parts";
import { ApiError, confirmDetails, createReading, type CreateReadingOutput } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { refreshMe, useMe } from "@/lib/me";
import { space, useThemeColors } from "@/lib/theme";
import { formatBirthDate, metaOf, toIsoDate } from "@/lib/witch";

export default function ReadingScreen() {
  const { kind = "" } = useLocalSearchParams<{ kind: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const meta = metaOf(kind);
  const { me, failed } = useMe();
  const service = me?.services.find((s) => s.kind === kind);

  const [confirming, setConfirming] = useState(false);
  const [question, setQuestion] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [photo, setPhoto] = useState<{ uri: string; data: string } | null>(null);
  const [partnerName, setPartnerName] = useState("");
  const [partnerBirth, setPartnerBirth] = useState(() => new Date(1995, 0, 15));
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<CreateReadingOutput | null>(null);

  // One shuffle per visit: the member picks face-down cards, so the order must not change under their finger.
  const deck = useMemo(() => {
    const cards = [...(meta.deck ?? [])];
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = cards[i];
      const b = cards[j];
      if (a !== undefined && b !== undefined) {
        cards[i] = b;
        cards[j] = a;
      }
    }
    return cards;
  }, [meta.deck]);

  const pick = meta.pick ?? 0;
  const needsText = meta.input === "text" || kind === "tarot" || kind === "katina";
  const ready =
    (meta.input !== "cards" || picked.length === pick) &&
    (!needsText || question.trim().length >= 3) &&
    (meta.input !== "photo" || photo !== null) &&
    (meta.input !== "partner" || partnerName.trim().length > 0);

  const toggleCard = (index: number) => {
    tick();
    setPicked((now) => (now.includes(index) ? now.filter((i) => i !== index) : now.length < pick ? [...now, index] : now));
  };

  const choosePhoto = async (camera: boolean) => {
    setProblem(null);
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setProblem("Kamera izni verilmedi. Galeriden bir fotoğraf seçebilir ya da izni telefonunuzun ayarlarından açabilirsiniz.");
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], base64: true, quality: 0.5 };
      const picked = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = picked.assets?.[0];
      if (picked.canceled || !asset?.base64) return;
      const mime = asset.mimeType === "image/png" || asset.mimeType === "image/webp" ? asset.mimeType : "image/jpeg";
      const data = `data:${mime};base64,${asset.base64}`;
      if (data.length > 6_500_000) {
        setProblem("Bu fotoğraf çok büyük. Lütfen daha küçük bir fotoğraf seçin.");
        return;
      }
      setPhoto({ uri: asset.uri, data });
    } catch {
      setProblem("Fotoğraf alınamadı. Tekrar deneyin.");
    }
  };

  const submit = async () => {
    setProblem(null);
    setWaiting(true);
    try {
      const reading = await createReading({
        kind: kind as Parameters<typeof createReading>[0]["kind"],
        ...(question.trim() ? { question: question.trim() } : {}),
        ...(meta.input === "cards" ? { cards: picked.map((i) => deck[i] ?? "") } : {}),
        ...(photo ? { photo: photo.data } : {}),
        ...(meta.input === "partner" ? { partner: { name: partnerName.trim(), birthDate: toIsoDate(partnerBirth) } } : {}),
      });
      success();
      setResult(reading);
      void refreshMe();
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.status === 409)) {
        await refreshMe();
        setProblem(error.status === 409
          ? "Doğum bilgilerinizi profilinizden tamamlayıp teyit edin; ardından haritanızı yeniden çıkarabilirsiniz."
          : "Bu yorum için erişim hakkınız bulunmuyor. Üyelik ve kalan haklarınızı kontrol edin.");
      } else {
        setProblem("Yorumunuz hazırlanamadı. Yazdıklarınız duruyor; tekrar deneyebilirsiniz.");
      }
    } finally {
      setWaiting(false);
    }
  };

  const confirm = async () => {
    setConfirming(true);
    setProblem(null);
    try {
      await confirmDetails();
      await refreshMe();
    } catch {
      setProblem("Bilgileriniz teyit edilemedi. Tekrar deneyin.");
    } finally {
      setConfirming(false);
    }
  };

  let body;
  if (!me) {
    body = failed ? <Failed message="Bilgileriniz yüklenemedi." onRetry={() => void refreshMe()} /> : <Lines count={6} />;
  } else if (result) {
    body = (
      <>
        <Text selectable className="leading-[26px]">
          {result.content}
        </Text>
        <View className="gap-item">
          {result.short ? (
            <View className="gap-item rounded-card bg-accent p-inset">
              <Text className="text-accent-foreground">Bu, ücretsiz tek soruluk kısa yorumunuzdu. Ayrıntılı yorum Fal PRO üyelere açıktır.</Text>
              <Button onPress={() => router.push("/pro")}>PRO üyeliği incele</Button>
            </View>
          ) : null}
          <Button variant="tinted" onPress={() => router.push({ pathname: "/seans", params: { topic: meta.title } })}>
            Bu konuda canlı seans talep et
          </Button>
          <Button variant="ghost" onPress={() => router.back()}>
            Bitti
          </Button>
        </View>
      </>
    );
  } else if (waiting) {
    body = (
      <View className="gap-inset" accessibilityLiveRegion="polite">
        <Heading>{`${meta.waiting}…`}</Heading>
        <Lines count={7} />
        <Text className="text-[13px] text-muted-foreground">Bu bir dakika kadar sürebilir. Ekrandan ayrılsanız da yorumunuz Geçmiş yorumlarım'a kaydedilir.</Text>
      </View>
    );
  } else if (!me.profile.confirmed) {
    body = (
      <>
        <View className="gap-stack">
          <Heading>Bilgileriniz doğru mu?</Heading>
          <Text className="text-muted-foreground">Fal ve haritalar yalnızca sizin için bakılır. Teyit ettikten sonra bu bilgiler değiştirilemez.</Text>
        </View>
        <Group>
          <Row title="Ad soyad" trailing={<Text className="text-muted-foreground">{`${me.profile.firstName ?? ""} ${me.profile.lastName ?? ""}`.trim() || "Belirtilmedi"}</Text>} />
          <Row title="Doğum yeri" trailing={<Text className="text-muted-foreground">{me.profile.birthPlace ?? "Belirtilmedi"}</Text>} />
          <Row title="Doğum tarihi" trailing={<Text className="text-muted-foreground">{formatBirthDate(me.profile.birthDate)}</Text>} />
          <Row title="Doğum saati" last trailing={<Text className="text-muted-foreground">{me.profile.birthTime ?? "Bilinmiyor"}</Text>} />
        </Group>
        <View className="gap-item">
          {problem ? <Text className="text-destructive">{problem}</Text> : null}
          {me.profile.complete ? (
            <Button className="min-h-[52px]" disabled={confirming} onPress={confirm}>
              {confirming ? "Teyit ediliyor…" : "Evet, bilgilerim doğru"}
            </Button>
          ) : null}
          <Button variant="tinted" onPress={() => router.push("/profil")}>
            {me.profile.complete ? "Bilgilerimi düzelt" : "Eksik bilgilerimi tamamla"}
          </Button>
        </View>
      </>
    );
  } else if (!service || service.locked) {
    body = (
      <>
        <View className="items-start gap-item">
          <Glyph name="lock.fill" size={34} />
          <Heading>{`${meta.title} ${service?.planName ?? "PRO"} üyeliğine dahil`}</Heading>
          {problem ? <Text className="text-destructive">{problem}</Text> : null}
          <Text className="text-muted-foreground">
            {service?.tier === "pro" && service.freeLeft === 0
              ? "Bu dönemki hakkınızı kullandınız. Hakkınız yenilendiğinde yeniden kullanabilirsiniz."
              : kind === "tarot" || kind === "katina"
                ? "Ücretsiz tek soru hakkınızı kullandınız. Yeni sorular ve ayrıntılı yorumlar için PRO üyelik gerekir."
                : kind === "ruya"
                  ? "Beş ücretsiz rüya yorumunuzu kullandınız. Sonraki yorumlar PRO üyelere açıktır."
                  : "Bu bölüm yalnızca PRO üyelere açıktır."}
          </Text>
        </View>
        <Button className="min-h-[52px]" onPress={() => router.push("/pro")}>
          PRO üyeliği incele
        </Button>
      </>
    );
  } else {
    body = (
      <>
        <View className="gap-stack">
          <Heading>{meta.title}</Heading>
          <Text className="text-muted-foreground">{meta.line}</Text>
          {service.freeLeft !== null ? (
            <Text className="text-[13px] font-semibold text-primary">
              {service.tier === "pro"
                ? `${service.freeLeft} ${kind === "ruya" || kind === "dert" ? "günlük" : "aylık"} hakkınız kaldı`
                : kind === "ruya" ? `${service.freeLeft} ücretsiz yorum hakkınız var` : "Ücretsiz tek soru hakkınız: kısa yorum alırsınız, ayrıntısı PRO'da"}
            </Text>
          ) : null}
        </View>

        {meta.ask ? (
          <View className="gap-inline">
            <Text className="text-[15px] text-muted-foreground">{meta.ask}</Text>
            <Input
              accessibilityLabel={meta.ask}
              value={question}
              onChangeText={setQuestion}
              placeholder={meta.placeholder}
              multiline
              maxLength={3000}
              textAlignVertical="top"
              className={meta.input === "text" ? "min-h-[180px]" : "min-h-[88px]"}
            />
          </View>
        ) : null}

        {meta.input === "cards" ? (
          <View className="gap-item">
            <Text className="text-[15px] text-muted-foreground">{`${pick} kart seçin (${picked.length}/${pick})`}</Text>
            <View className="flex-row flex-wrap gap-stack">
              {deck.map((card, index) => {
                const order = picked.indexOf(index);
                const chosen = order >= 0;
                return (
                  <Pressable
                    key={card}
                    accessibilityRole="button"
                    accessibilityLabel={chosen ? `${order + 1}. seçtiğiniz kart` : `Kapalı kart ${index + 1}`}
                    accessibilityState={{ selected: chosen }}
                    onPress={() => toggleCard(index)}
                    className="active:opacity-80"
                    style={{ width: 52, height: 78, transform: [{ translateY: chosen ? -6 : 0 }] }}
                  >
                    <Image
                      source={require("../../assets/card-back.png")}
                      style={{ width: 52, height: 78, borderRadius: 8, opacity: chosen || picked.length < pick ? 1 : 0.45 }}
                      contentFit="cover"
                    />
                    {chosen ? (
                      <View className="absolute inset-0 items-center justify-center rounded-[8px] border-2 border-primary bg-primary/40">
                        <Text className="font-display text-[22px] text-primary-foreground">{String(order + 1)}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {meta.input === "photo" ? (
          <View className="gap-item">
            <Text className="text-[15px] text-muted-foreground">Kapatıp soğuttuğunuz fincanın içini yakından çekin</Text>
            {photo ? <Image source={{ uri: photo.uri }} style={{ width: "100%", aspectRatio: 1, borderRadius: 24 }} contentFit="cover" accessibilityLabel="Seçtiğiniz fincan fotoğrafı" /> : null}
            <View className="flex-row gap-item">
              <Button variant="tinted" className="flex-1" onPress={() => void choosePhoto(true)}>
                Fotoğraf çek
              </Button>
              <Button variant="tinted" className="flex-1" onPress={() => void choosePhoto(false)}>
                Galeriden seç
              </Button>
            </View>
          </View>
        ) : null}

        {meta.input === "partner" ? (
          <View className="gap-inset">
            <Field label="Karşı tarafın adı" value={partnerName} onChangeText={setPartnerName} />
            <DateField label="Doğum tarihi" value={partnerBirth} onChange={setPartnerBirth} />
          </View>
        ) : null}

        <View className="gap-item">
          {problem ? <Text className="text-destructive">{problem}</Text> : null}
          <Button className={ready ? "min-h-[52px]" : "min-h-[52px] opacity-50"} disabled={!ready} onPress={submit}>
            {meta.action}
          </Button>
        </View>
      </>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ title: result || waiting ? meta.title : "" }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.group }]}
      >
        {body}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
