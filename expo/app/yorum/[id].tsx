import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { Failed, Heading, Lines } from "@/components/witch/Parts";
import { askReadingFollowup, getReading, type GetReadingOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { metaOf } from "@/lib/witch";

export default function ReadingDetail() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [reading, setReading] = useState<GetReadingOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const [followupQuestion, setFollowupQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [followupError, setFollowupError] = useState("");

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setReading(await getReading({ id }));
    } catch {
      setFailed(true);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitFollowup = async () => {
    const question = followupQuestion.trim();
    if (!question || asking) return;
    setAsking(true);
    setFollowupError("");
    try {
      await askReadingFollowup({ id, question });
      setFollowupQuestion("");
      await load();
    } catch (error) {
      setFollowupError(error instanceof Error ? error.message : "Ek soru gönderilemedi. Lütfen tekrar deneyin.");
    } finally {
      setAsking(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.inset }]}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: reading ? metaOf(reading.kind).title : "" }} />
      {failed ? (
        <Failed message="Bu yorum açılamadı." onRetry={() => void load()} />
      ) : reading ? (
        <>
          <View className="gap-inline">
            <Heading>{metaOf(reading.kind).title}</Heading>
            <Text className="text-[13px] text-muted-foreground">
              {new Date(reading.createdAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}
            </Text>
          </View>
          {reading.question ? <Text className="rounded-card bg-card p-inset text-muted-foreground">{reading.question}</Text> : null}
          <Text selectable className="leading-[26px]">
            {reading.content}
          </Text>
          {reading.canFollowup ? (
            <View className="gap-inline rounded-card bg-card p-inset">
              <View className="gap-1">
                <Heading>Ek sorular</Heading>
                <Text className="text-[13px] text-muted-foreground">
                  Bu yorum için {reading.followupsRemaining} / 3 ek soru hakkınız kaldı.
                </Text>
              </View>
              {reading.followups.map((item) => (
                <View key={item.id} className="gap-2 border-b border-border pb-3">
                  <Text className="font-semibold">{item.question}</Text>
                  <Text className="leading-[24px]">{item.answer ?? "Yanıt hazırlanıyor..."}</Text>
                </View>
              ))}
              {reading.followupsRemaining > 0 ? (
                <>
                  <TextInput
                    value={followupQuestion}
                    onChangeText={setFollowupQuestion}
                    placeholder="Bu yorum hakkında ek sorunuzu yazın..."
                    placeholderTextColor="#888888"
                    multiline
                    maxLength={1200}
                    textAlignVertical="top"
                    className="min-h-24 rounded-xl border border-border bg-background p-3 text-foreground"
                  />
                  {followupError ? <Text className="text-destructive">{followupError}</Text> : null}
                  <Pressable
                    accessibilityRole="button"
                    disabled={!followupQuestion.trim() || asking}
                    onPress={() => void submitFollowup()}
                    className="items-center rounded-full bg-primary px-4 py-3 disabled:opacity-50"
                  >
                    <Text className="font-semibold text-primary-foreground">{asking ? "Yanıt hazırlanıyor..." : "Ek soruyu gönder"}</Text>
                  </Pressable>
                </>
              ) : (
                <Text className="text-[13px] text-muted-foreground">Bu yorum için ek soru hakkınız doldu.</Text>
              )}
            </View>
          ) : null}
        </>
      ) : (
        <Lines count={10} />
      )}
    </ScrollView>
  );
}
