import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Failed, Glyph, Lines } from "@/components/witch/Parts";
import { listReadings, type ListReadingsOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { metaOf } from "@/lib/witch";

type Item = ListReadingsOutput["readings"][number];

export default function History() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setItems((await listReadings()).readings);
    } catch {
      setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={items ?? []}
      keyExtractor={(item) => item.id}
      contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group }]}
      ItemSeparatorComponent={() => <View className="ml-[34px] h-hairline bg-border" />}
      ListEmptyComponent={
        failed ? (
          <Failed message="Yorumlarınız yüklenemedi." onRetry={() => void load()} />
        ) : items === null ? (
          <Lines count={8} />
        ) : (
          <View className="items-start gap-item">
            <Text className="text-muted-foreground">Aldığınız fal ve harita yorumları burada saklanır.</Text>
            <Button onPress={() => router.replace("/")}>İlk yorumumu al</Button>
          </View>
        )
      }
      renderItem={({ item }) => {
        const meta = metaOf(item.kind);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${meta.title}, ${new Date(item.createdAt).toLocaleDateString("tr-TR")}`}
            onPress={() => router.push({ pathname: "/yorum/[id]", params: { id: item.id } })}
            className="min-h-[64px] flex-row items-center gap-item py-item active:opacity-70"
          >
            <Glyph name={meta.symbol} />
            <View className="flex-1 gap-inline">
              <View className="flex-row items-baseline justify-between gap-stack">
                <Text className="flex-1 font-semibold">{meta.title}</Text>
                <Text className="text-[13px] text-muted-foreground">{new Date(item.createdAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}</Text>
              </View>
              <Text className="text-[15px] text-muted-foreground" numberOfLines={2}>
                {item.preview}
              </Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}
