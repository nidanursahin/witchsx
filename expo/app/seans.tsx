import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { Failed, Field, Group, Heading, Lines, Row } from "@/components/witch/Parts";
import { createSessionRequest, listSessionRequests, type ListSessionRequestsOutput } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const TOPICS = ["Tarot", "Kahve falı", "Katina", "İskambil", "Rüya yorumu", "Dert danışma", "Harita bakımı"];
type Item = ListSessionRequestsOutput["requests"][number];

const STATUS: Record<string, string> = { bekliyor: "Dönüş bekleniyor", onaylandi: "Onaylandı", tamamlandi: "Tamamlandı", iptal: "İptal edildi" };

export default function Session() {
  const params = useLocalSearchParams<{ topic?: string }>();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [topic, setTopic] = useState(params.topic && TOPICS.includes(params.topic) ? params.topic : params.topic ? "Harita bakımı" : "Tarot");
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setItems((await listSessionRequests()).requests);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    setProblem(null);
    if (!when.trim()) {
      setProblem("Size uygun gün ve saati yazın.");
      return;
    }
    setBusy(true);
    try {
      const created = await createSessionRequest({ topic, preferredTime: when.trim(), ...(note.trim() ? { note: note.trim() } : {}) });
      success();
      setItems((now) => [created, ...(now ?? [])]);
      setSent(true);
      setWhen("");
      setNote("");
    } catch {
      setProblem("Talebiniz gönderilemedi. Yazdıklarınız duruyor; tekrar deneyin.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.group }]}
      >
        {sent ? (
          <View className="gap-item rounded-card bg-accent p-inset">
            <Text className="font-display text-[22px] leading-[28px] text-accent-foreground">Talebiniz alındı</Text>
            <Text className="text-accent-foreground">Canlı seans ücretimiz 800 TL’dir. Size uygun saat için en kısa sürede dönüş yapılacak. Durumunu aşağıdan izleyebilirsiniz.</Text>
            <Button variant="ghost" onPress={() => setSent(false)}>
              Yeni talep oluştur
            </Button>
          </View>
        ) : (
          <View className="gap-inset">
            <View className="gap-stack">
              <Heading>Birebir canlı seans</Heading>
              <Text className="text-muted-foreground">Birebir canlı seans ücreti 800 TL’dir. Konunuzu ve size uygun zamanı yazın; talebiniz değerlendirildiğinde seans saati için size dönüş yapılır.</Text>
            </View>
            <View className="flex-row flex-wrap gap-stack" accessibilityRole="radiogroup">
              {TOPICS.map((t) => {
                const selected = t === topic;
                return (
                  <Pressable
                    key={t}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setTopic(t)}
                    className={cn("min-h-[44px] justify-center rounded-full px-inset active:opacity-80", selected ? "bg-primary" : "bg-secondary")}
                  >
                    <Text className={selected ? "font-semibold text-primary-foreground" : "text-secondary-foreground"}>{t}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Field label="Size uygun gün ve saat" value={when} onChangeText={setWhen} placeholder="Örn. Cumartesi 20.00 sonrası" />
            <View className="gap-inline">
              <Text className="text-[15px] text-muted-foreground">Notunuz (isteğe bağlı)</Text>
              <Input accessibilityLabel="Notunuz" value={note} onChangeText={setNote} multiline maxLength={1000} textAlignVertical="top" className="min-h-[96px]" />
            </View>
            {problem ? <Text className="text-destructive">{problem}</Text> : null}
            <Button className="min-h-[52px]" disabled={busy} onPress={submit}>
              {busy ? "Gönderiliyor…" : "Talebi gönder"}
            </Button>
          </View>
        )}

        <View className="gap-item">
          <Heading>Taleplerim</Heading>
          {failed ? (
            <Failed message="Talepleriniz yüklenemedi." onRetry={() => void load()} />
          ) : items === null ? (
            <Lines count={3} />
          ) : items.length === 0 ? (
            <Text className="text-muted-foreground">Gönderdiğiniz seans talepleri burada görünür.</Text>
          ) : (
            <Group>
              {items.map((item, i) => (
                <Row
                  key={item.id}
                  title={item.topic}
                  detail={[item.preferredTime, item.ownerReply ? `Yanıt: ${item.ownerReply}` : null].filter(Boolean).join("\n") || undefined}
                  last={i === items.length - 1}
                  trailing={<Text className="text-[13px] text-muted-foreground">{STATUS[item.status] ?? "Diğer"}</Text>}
                />
              ))}
            </Group>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
