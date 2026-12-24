import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { Failed, Heading } from "@/components/witch/Parts";
import { useMe } from "@/lib/me";
import { supabase } from "@/integrations/supabase/client";
import { space, useThemeColors } from "@/lib/theme";

type Notice = {
  id: string;
  title: string;
  message: string;
  created_at: string;
  read_at: string | null;
  related_id: string | null;
};

function useNotificationFeed() {
  const { me } = useMe();
  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const admin = me?.isAdmin === true;
  const table = admin ? "admin_notifications" : "user_notifications";
  const ownerColumn = admin ? "admin_user_id" : "user_id";

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!alive) return;
      if (error || !data.user) {
        setFailed(true);
        setLoading(false);
        return;
      }
      setUserId(data.user.id);
    });
    return () => { alive = false; };
  }, []);

  const load = useCallback(async () => {
    if (!userId || !me) return;
    setFailed(false);
    try {
      const { data, error } = await (supabase.from(table as never) as any)
        .select("id,title,message,created_at,read_at,related_id")
        .eq(ownerColumn, userId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      setItems((data ?? []) as Notice[]);
      setLoading(false);
    } catch {
      setFailed(true);
      setLoading(false);
    }
  }, [userId, me, table, ownerColumn]);

  useEffect(() => {
    if (!userId || !me) return;
    void load();
    const channel = supabase
      .channel(`witch-notifications-${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table,
        filter: `${ownerColumn}=eq.${userId}`,
      }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId, me, table, ownerColumn, load]);

  const markRead = useCallback(async (id: string) => {
    if (!userId) return;
    const readAt = new Date().toISOString();
    setItems((current) => current.map((item) => item.id === id ? { ...item, read_at: readAt } : item));
    const { error } = await (supabase.from(table as never) as any)
      .update({ read_at: readAt })
      .eq("id", id)
      .eq(ownerColumn, userId);
    if (error) void load();
  }, [userId, table, ownerColumn, load]);

  return { items, loading, failed, load, markRead, unread: items.filter((item) => !item.read_at).length, admin };
}

export function NotificationBell() {
  const router = useRouter();
  const feed = useNotificationFeed();
  if (feed.loading && feed.items.length === 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={feed.unread ? `Bildirimler, ${feed.unread} okunmamış` : "Bildirimler"}
      onPress={() => router.push("/bildirimler")}
      hitSlop={10}
      style={{ minWidth: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: 8 }}
    >
      <Text style={{ fontSize: 23 }}>♧</Text>
      {feed.unread > 0 ? (
        <View style={{ position: "absolute", top: 1, right: 0, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: "#C04444", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
          <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "700" }}>{feed.unread > 99 ? "99+" : feed.unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const router = useRouter();
  const c = useThemeColors();
  const feed = useNotificationFeed();

  const openNotice = async (item: Notice) => {
    if (!item.read_at) await feed.markRead(item.id);
    if (feed.admin) router.push("/yonetim");
    else if (item.related_id) router.push("/seans");
    else router.push("/pro");
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ padding: space.margin, paddingBottom: space.pause, gap: space.item }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Heading>Bildirimler</Heading>
        <Pressable accessibilityRole="button" onPress={() => void feed.load()}>
          <Text className="text-primary">Yenile</Text>
        </Pressable>
      </View>
      {feed.loading ? <ActivityIndicator color={c.primary} /> : null}
      {feed.failed ? <Failed message="Bildirimler yüklenemedi." onRetry={() => void feed.load()} /> : null}
      {!feed.loading && !feed.failed && feed.items.length === 0 ? (
        <Text className="text-muted-foreground">Henüz bildiriminiz yok.</Text>
      ) : null}
      {feed.items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => void openNotice(item)}
          style={{ padding: space.item, borderRadius: 16, backgroundColor: c.card, borderWidth: item.read_at ? 0 : 1, borderColor: c.primary, gap: 6 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text className="font-semibold">{item.title}</Text>
            {!item.read_at ? <Text className="text-primary">Yeni</Text> : null}
          </View>
          <Text>{item.message}</Text>
          <Text className="text-[12px] text-muted-foreground">
            {new Date(item.created_at).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
