import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Failed, Field, Group, Heading, Lines, Row } from "@/components/witch/Parts";
import { deleteAccount, updateProfile } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { clearMe, refreshMe, useMe } from "@/lib/me";
import { askNotificationPermission, useNotificationPermission } from "@/lib/os/notifications";
import { setDailyReminder, useDailyReminder } from "@/lib/reminders";
import { signOut } from "@/lib/supabase-auth";
import { space, useThemeColors } from "@/lib/theme";
import { formatBirthDate, toClock, toIsoDate } from "@/lib/witch";

export default function Profile() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { me, failed } = useMe();
  const remind = useDailyReminder();
  const { state: permission } = useNotificationPermission();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [place, setPlace] = useState("");
  const [birthDate, setBirthDate] = useState(() => new Date(1995, 0, 15));
  const [knowsTime, setKnowsTime] = useState(true);
  const [birthTime, setBirthTime] = useState(() => new Date(1995, 0, 15, 12, 0));
  const [filled, setFilled] = useState(false);
  const [editingBirthDetails, setEditingBirthDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [deleting, setDeleting] = useState<"idle" | "ask" | "busy">("idle");

  useEffect(() => {
    if (!me || filled) return;
    setFilled(true);
    setFirstName(me.profile.firstName ?? "");
    setLastName(me.profile.lastName ?? "");
    setPlace(me.profile.birthPlace ?? "");
    if (me.profile.birthDate) {
      const [y = 1995, m = 1, d = 15] = me.profile.birthDate.split("-").map(Number);
      setBirthDate(new Date(y, m - 1, d));
    }
    setKnowsTime(me.profile.birthTime !== null || !me.profile.complete);
    if (me.profile.birthTime) {
      const [hh = 12, mm = 0] = me.profile.birthTime.split(":").map(Number);
      setBirthTime(new Date(1995, 0, 15, hh, mm));
    }
  }, [me, filled]);

  if (!me) {
    return (
      <View className="flex-1 bg-background p-margin">
        {failed ? <Failed message="Bilgileriniz yüklenemedi." onRetry={() => void refreshMe()} /> : <Lines count={8} />}
      </View>
    );
  }

  const valid = firstName.trim() && lastName.trim() && place.trim().length >= 2 && birthDate.getTime() <= Date.now();

  const save = async () => {
    setNote(null);
    if (!valid) {
      setNote({ text: "Ad, soyad, doğum yeri ve geçerli bir doğum tarihi gerekli.", bad: true });
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthPlace: place.trim(),
        birthDate: toIsoDate(birthDate),
        birthTime: knowsTime ? toClock(birthTime) : null,
      });
      await refreshMe();
      setEditingBirthDetails(false);
      setNote({ text: "Bilgileriniz kaydedildi. Haritanız yeni doğum bilgileriyle hesaplanacak.", bad: false });
    } catch {
      setNote({ text: "Bilgileriniz kaydedilemedi. Tekrar deneyin.", bad: true });
    } finally {
      setSaving(false);
    }
  };

  const toggleReminder = async (next: boolean) => {
    setDailyReminder(next);
    if (next && permission === "undetermined") await askNotificationPermission().catch(() => false);
  };

  const leave = async () => {
    await signOut();
    clearMe();
    router.replace("/giris");
  };

  const remove = async () => {
    setDeleting("busy");
    try {
      await deleteAccount();
      await leave();
    } catch {
      setDeleting("ask");
      setNote({ text: "Hesabınız silinemedi. Tekrar deneyin.", bad: true });
    }
  };

  const reminderDetail =
    Platform.OS === "web"
      ? "Bildirimler telefondaki uygulamada çalışır"
      : permission === "denied"
        ? "Bildirimler telefon ayarlarından kapalı"
        : "Her sabah 09.00'da yorum ve tavsiye";

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.group }]}
      >
        <View className="gap-item">
          <Heading>Kişisel bilgilerim</Heading>
          {me.profile.confirmed && !editingBirthDetails ? (
            <>
              <Group>
                <Row title="Ad soyad" trailing={<Text className="text-muted-foreground">{`${me.profile.firstName ?? ""} ${me.profile.lastName ?? ""}`.trim()}</Text>} />
                <Row title="Doğum yeri" trailing={<Text className="text-muted-foreground">{me.profile.birthPlace ?? ""}</Text>} />
                <Row title="Doğum tarihi" trailing={<Text className="text-muted-foreground">{formatBirthDate(me.profile.birthDate)}</Text>} />
                <Row title="Doğum saati" trailing={<Text className="text-muted-foreground">{me.profile.birthTime ?? "Bilinmiyor"}</Text>} />
                <Row title="Burç" last trailing={<Text className="text-muted-foreground">{me.sign ?? ""}</Text>} />
              </Group>
              <Text className="text-[13px] text-muted-foreground">Doğum tarihi veya saatiniz hatalıysa aşağıdan düzeltebilirsiniz. Değişiklikler yalnızca kendi profilinize uygulanır.</Text>
              <Button variant="tinted" onPress={() => setEditingBirthDetails(true)}>Doğum bilgilerimi düzelt</Button>
            </>
          ) : (
            <View className="gap-inset">
              <Field label="Ad" value={firstName} onChangeText={setFirstName} autoComplete="given-name" />
              <Field label="Soyad" value={lastName} onChangeText={setLastName} autoComplete="family-name" />
              <Field label="Doğum yeri" value={place} onChangeText={setPlace} placeholder="Şehir ya da ilçe" />
              <DateField label="Doğum tarihi (gün, ay, yıl)" value={birthDate} onChange={setBirthDate} />
              <Toggle label="Doğum saatimi biliyorum" value={knowsTime} onChange={setKnowsTime} />
              {knowsTime ? <DateField label="Doğum saati" value={birthTime} onChange={setBirthTime} mode="time" /> : null}
              <Button disabled={saving} onPress={save}>
                {saving ? "Kaydediliyor…" : "Kaydet"}
              </Button>
              {me.profile.confirmed && editingBirthDetails ? (
                <Button variant="ghost" disabled={saving} onPress={() => {
                  setFirstName(me.profile.firstName ?? "");
                  setLastName(me.profile.lastName ?? "");
                  setPlace(me.profile.birthPlace ?? "");
                  if (me.profile.birthDate) {
                    const [y = 1995, m = 1, d = 15] = me.profile.birthDate.split("-").map(Number);
                    setBirthDate(new Date(y, m - 1, d));
                  }
                  setKnowsTime(me.profile.birthTime !== null);
                  if (me.profile.birthTime) {
                    const [hh = 12, mm = 0] = me.profile.birthTime.split(":").map(Number);
                    setBirthTime(new Date(1995, 0, 15, hh, mm));
                  }
                  setEditingBirthDetails(false);
                  setNote(null);
                }}>Vazgeç</Button>
              ) : null}
            </View>
          )}
          {note ? <Text className={note.bad ? "text-destructive" : "text-primary"}>{note.text}</Text> : null}
        </View>

        <View className="gap-item">
          <Heading>Üyeliğim</Heading>
          <Group>
            {me.plans.map((plan, i) => (
              <Row
                key={plan.id}
                title={plan.name}
                detail={plan.active && plan.activeUntil ? `${new Date(plan.activeUntil).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} tarihine kadar` : `Aylık ${plan.priceTl} TL`}
                last={i === me.plans.length - 1}
                onPress={() => router.push("/pro")}
                trailing={<Text className={plan.active ? "font-semibold text-primary" : "text-muted-foreground"}>{plan.active ? "Etkin" : "Üye değil"}</Text>}
              />
            ))}
          </Group>
        </View>

        <View className="gap-item">
          <Heading>Bildirimler</Heading>
          <View className="rounded-card bg-card px-inset py-stack">
            <Toggle label="Günlük burç yorumu" detail={reminderDetail} value={remind} onChange={(next) => void toggleReminder(next)} />
          </View>
        </View>

        {me.isAdmin ? (
          <Group>
            <Row symbol="gearshape" title="Yönetim" detail="Ödemeler, seans talepleri, havale hesabı" last onPress={() => router.push("/yonetim")} />
          </Group>
        ) : null}

        <Group>
          <Row symbol="clock" title="Geçmiş yorumlarım" onPress={() => router.push("/gecmis")} />
          <Row symbol="video" title="Canlı seans taleplerim" onPress={() => router.push("/seans")} />
          <Row symbol="lock" title="Gizlilik politikası" last onPress={() => router.push("/gizlilik")} />
        </Group>

        <View className="gap-item">
          <Button variant="tinted" onPress={() => void leave()}>
            Çıkış yap
          </Button>
          {deleting === "idle" ? (
            <Button variant="ghost" onPress={() => setDeleting("ask")}>
              Hesabımı sil
            </Button>
          ) : (
            <View className="gap-item rounded-card bg-card p-inset">
              <Text>Hesabınız, bilgileriniz ve tüm yorumlarınız kalıcı olarak silinecek. Bu işlem geri alınamaz.</Text>
              <Button className="bg-destructive active:bg-destructive/90" disabled={deleting === "busy"} onPress={() => void remove()}>
                {deleting === "busy" ? "Siliniyor…" : "Evet, kalıcı olarak sil"}
              </Button>
              <Button variant="ghost" disabled={deleting === "busy"} onPress={() => setDeleting("idle")}>
                Vazgeç
              </Button>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
