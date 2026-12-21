import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Failed, Glyph, Heading, Lines } from "@/components/witch/Parts";
import { readable } from "@/lib/layout";
import { refreshMe, useMe } from "@/lib/me";
import { space } from "@/lib/theme";

const INCLUDES: Record<string, string[]> = {
  fal: ["Sınırsız tarot ve katina, ayrıntılı yorumlarıyla", "Kahve falı ve iskambil falı", "Sınırsız rüya yorumu", "Dert danışma"],
  harita: ["Yıldız haritası", "Kader matrisi ve sinastri haritası", "Ay takvimi ve burç yorumlaması", "Solar arc, solar return, lunar return", "Gezegen saatleri ve transit harita", "Dert danışma"],
};

export default function Pro() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, failed } = useMe();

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
              ) : null}
            </View>
          ))}
          <View className="gap-item">
            <Text className="text-muted-foreground">Üyelik satın alma çok yakında açılıyor. O zamana kadar ücretsiz haklarınızı kullanabilir, canlı seans talep edebilirsiniz.</Text>
            <Button variant="tinted" onPress={() => router.push("/seans")}>
              Canlı seans talep et
            </Button>
          </View>
        </>
      )}
    </ScrollView>
  );
}
