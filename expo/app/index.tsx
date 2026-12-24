import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeaderActions } from "@/components/native";
import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Failed, Glyph, Group, Heading, Lines, Row } from "@/components/witch/Parts";
import { getDailyHoroscope, type GetDailyHoroscopeOutput, type GetMeOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { refreshMe, useMe } from "@/lib/me";
import { reminders, useDailyReminder } from "@/lib/reminders";
import { useSession } from "@/lib/supabase-auth";
import { space, useThemeColors } from "@/lib/theme";
import { metaOf, statusOf } from "@/lib/witch";

type Service = GetMeOutput["services"][number];

export default function Today() {
  const { session, loading } = useSession();
  if (loading) return <View className="flex-1 bg-background" />;
  if (!session) return <Redirect href="/giris" />;
  return <TodayContent />;
}

function nineTomorrow(daysAhead: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  date.setHours(9, 0, 0, 0);
  return date;
}

function TodayContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { me, failed } = useMe();
  const remind = useDailyReminder();
  const [horoscope, setHoroscope] = useState<GetDailyHoroscopeOutput | null>(null);
  const [horoscopeFailed, setHoroscopeFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const sign = me?.sign ?? null;

  const loadHoroscope = useCallback(async () => {
    setHoroscopeFailed(false);
    try {
      setHoroscope(await getDailyHoroscope());
    } catch {
      setHoroscopeFailed(true);
    }
  }, []);

  useEffect(() => {
    if (sign) void loadHoroscope();
  }, [sign, loadHoroscope]);

  // What is free changes after every reading, so refresh quietly whenever this screen comes back.
  useFocusEffect(
    useCallback(() => {
      void refreshMe();
    }, []),
  );

  // Tomorrow's notification carries tomorrow's advice; later days get a plain reminder until the app is opened again.
  reminders.useSchedule(
    remind && horoscope
      ? [
          ...(horoscope.tomorrow
            ? [{ id: "yarin", kind: "burc" as const, title: `${horoscope.sign} burcu: bugünkü yorumunuz`, body: horoscope.tomorrow.advice, at: nineTomorrow(1) }]
            : []),
          {
            id: "gunluk",
            kind: "burc" as const,
            title: `${horoscope.sign} burcu: günlük yorumunuz hazır`,
            body: "Bugünün yorumu ve tavsiyesi sizi bekliyor.",
            at: { daily: { hour: 9, minute: 0 }, from: nineTomorrow(horoscope.tomorrow ? 2 : 1) },
          },
        ]
      : [],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshMe(), sign ? loadHoroscope() : Promise.resolve()]);
    setRefreshing(false);
  };

  const open = (kind: string) => router.push({ pathname: "/fal/[kind]", params: { kind } });
  const fal = me?.services.filter((s) => !s.chart) ?? [];
  const charts = me?.services.filter((s) => s.chart) ?? [];
  const mainCharts = charts.filter((s) => s.kind === "yildiz_haritasi" || s.kind === "dogum_haritasi");
  const subCharts = charts.filter((s) => !mainCharts.includes(s));

  return (
    <>
      <HeaderActions
        actions={[
          { icon: "clock", label: "Geçmiş yorumlarım", onPress: () => router.push("/gecmis") },
          { icon: "person.circle", label: "Profilim", onPress: () => router.push("/profil") },
        ]}
      />
      <NotificationPrimer
        when={remind && horoscope !== null}
        symbol="bell"
        title="Günlük burç yorumunuz her sabah gelsin"
        body="Her sabah 09.00'da burcunuzun günlük yorumunu ve tavsiyesini bildirim olarak gönderelim."
      />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.pause }}
      >
        <View>
          <Image
            source={require("../assets/welcome.jpg")}
            style={{ width: "100%", aspectRatio: 1.5, maxHeight: 340 }}
            contentFit="cover"
            accessibilityLabel="Kahve fincanı, tarot kartları ve hilal"
          />
          <LinearGradient colors={[c.background, `${c.background}00`]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 40 }} />
          <LinearGradient colors={[`${c.background}00`, c.background]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 72 }} />
        </View>

        <View style={[readable, { paddingHorizontal: space.margin }]}>
          <Text accessibilityRole="header" className="text-center font-display text-[34px] leading-[42px] tracking-[5px] text-foreground">
            HOŞGELDİNİZ
          </Text>
          {me?.profile.firstName ? <Text className="mt-inline text-center text-muted-foreground">{`${me.profile.firstName} ${me.profile.lastName ?? ""}`.trim()}</Text> : null}

          <View className="mt-group gap-item">
            {failed && !me ? (
              <Failed message="Bilgileriniz yüklenemedi." onRetry={() => void refreshMe()} />
            ) : me && !sign ? (
              <View className="gap-item">
                <Text className="text-muted-foreground">Günlük burç yorumunuz için doğum tarihinizi tamamlayın.</Text>
                <Button variant="tinted" onPress={() => router.push("/profil")}>
                  Bilgilerimi tamamla
                </Button>
              </View>
            ) : horoscopeFailed ? (
              <Failed message="Günlük burç yorumunuz yüklenemedi." onRetry={() => void loadHoroscope()} />
            ) : horoscope ? (
              <>
                <Heading>{`${horoscope.sign} burcu, bugün`}</Heading>
                <Text className="leading-[24px]">{horoscope.today.summary}</Text>
                <View className="mt-inline gap-inline rounded-card bg-accent p-inset">
                  <Text className="text-[13px] font-semibold text-accent-foreground">Günün tavsiyesi</Text>
                  <Text className="leading-[24px] text-accent-foreground">{horoscope.today.advice}</Text>
                </View>
              </>
            ) : (
              <>
                <View className="h-[24px] w-[55%] rounded-full bg-muted" />
                <Lines count={5} />
              </>
            )}
          </View>

          <Heading className="mt-pause text-center tracking-[2px]">BUGÜN SİZE NE SUNALIM</Heading>

          {me ? (
            <>
              <View className="mt-inset flex-row flex-wrap gap-item">
                {fal.map((s) => (
                  <Tile key={s.kind} service={s} onPress={() => open(s.kind)} />
                ))}
              </View>

              <View className="mt-inset gap-item rounded-card bg-card p-inset">
                <Text className="font-semibold tracking-[1px]">FAL KOTALARINIZ</Text>
                {fal.map((s) => (
                  <View key={`quota-${s.kind}`} className="flex-row items-center justify-between gap-item">
                    <Text>{metaOf(s.kind).title}</Text>
                    <Text className={s.freeLeft === 0 ? "text-[13px] font-semibold text-muted-foreground" : "text-[13px] font-semibold text-primary"}>
                      {quotaLabel(s)}
                    </Text>
                  </View>
                ))}
                <Text className="text-[12px] text-muted-foreground">Ücretsiz haklar tek seferliktir. PRO hakları aylık; rüya ve dert hakları günlük yenilenir.</Text>
              </View>

              <Heading className="mt-group">Haritalar</Heading>
              <View className="mt-item">
                <Group>
                  {mainCharts.map((s, i) => (
                    <ChartRow key={s.kind} service={s} last={i === mainCharts.length - 1} onPress={() => open(s.kind)} />
                  ))}
                </Group>
              </View>
              <Text className="mb-stack mt-inset text-[13px] text-muted-foreground">Doğum haritası alt haritaları</Text>
              <Group>
                {subCharts.map((s, i) => (
                  <ChartRow key={s.kind} service={s} last={i === subCharts.length - 1} onPress={() => open(s.kind)} />
                ))}
              </Group>

              <View className="mt-group gap-item">
                <Heading>Benimle birebir görüşün</Heading>
                <Text className="text-muted-foreground">Falınıza ya da haritanıza canlı bakmam için seans talep edin.</Text>
                <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push("/seans")}>
                  Canlı seans talep et
                </Button>
              </View>
            </>
          ) : failed ? null : (
            <View className="mt-inset flex-row flex-wrap gap-item">
              {Array.from({ length: 6 }, (_, i) => (
                <View key={i} className="min-h-[116px] rounded-card bg-muted" style={{ flexBasis: "45%", flexGrow: 1 }} />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </>
  );
}

function quotaLabel(service: Service): string {
  const limits: Record<string, { free: number; pro: number }> = {
    tarot: { free: 1, pro: 3 },
    katina: { free: 1, pro: 3 },
    iskambil: { free: 0, pro: 3 },
    kahve: { free: 0, pro: 10 },
    ruya: { free: 5, pro: 1 },
    dert: { free: 0, pro: 1 },
  };
  const limit = limits[service.kind];
  if (!limit) return service.planName;
  if (service.freeLeft === 0) return service.tier === "pro" ? "Bu dönemki hak doldu" : "Ücretsiz hak doldu";
  if (service.freeLeft !== null) {
    const total = service.tier === "pro" ? limit.pro : limit.free;
    const period = service.kind === "ruya" || service.kind === "dert"
      ? (service.tier === "pro" ? "günlük" : "ücretsiz")
      : (service.tier === "pro" ? "aylık" : "ücretsiz");
    return `${service.freeLeft}/${total} ${period} hak`;
  }
  return service.locked ? `${service.planName} gerekli` : "Sınırsız";
}

function Tile({ service, onPress }: { service: Service; onPress: () => void }) {
  const c = useThemeColors();
  const meta = metaOf(service.kind);
  const status = statusOf(service);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${meta.title}${status ? `, ${status}` : ""}`}
      onPress={onPress}
      className="min-h-[116px] justify-between rounded-card bg-card p-inset active:bg-secondary"
      style={{ flexBasis: "45%", flexGrow: 1 }}
    >
      <Glyph name={meta.symbol} size={28} />
      <View className="gap-inline">
        <Text className="font-display text-[20px] leading-[26px]">{meta.title}</Text>
        {status ? (
          <View className="flex-row items-center gap-inline">
            {service.locked ? <Glyph name="lock.fill" size={13} color={c.mutedForeground} /> : null}
            <Text className={service.locked ? "text-[13px] text-muted-foreground" : "text-[13px] font-semibold text-primary"}>{status}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function ChartRow({ service, last, onPress }: { service: Service; last: boolean; onPress: () => void }) {
  const c = useThemeColors();
  const meta = metaOf(service.kind);
  const status = statusOf(service);
  return (
    <Row
      symbol={meta.symbol}
      title={meta.title}
      detail={meta.line}
      last={last}
      onPress={onPress}
      trailing={
        service.locked ? (
          <Glyph name="lock.fill" size={15} color={c.mutedForeground} />
        ) : status ? (
          <Text className="text-[13px] font-semibold text-primary">{status}</Text>
        ) : undefined
      }
    />
  );
}
