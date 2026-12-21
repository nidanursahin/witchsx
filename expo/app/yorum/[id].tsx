import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { Failed, Heading, Lines } from "@/components/witch/Parts";
import { getReading, type GetReadingOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { metaOf } from "@/lib/witch";

export default function ReadingDetail() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [reading, setReading] = useState<GetReadingOutput | null>(null);
  const [failed, setFailed] = useState(false);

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

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.inset }]}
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
        </>
      ) : (
        <Lines count={10} />
      )}
    </ScrollView>
  );
}
