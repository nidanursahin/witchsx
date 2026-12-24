import { Image } from "expo-image";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { Failed, Field, Heading, Lines } from "@/components/witch/Parts";
import {
  adminAnswerSession,
  adminDecidePayment,
  adminGetPaymentSettings,
  adminListPayments,
  adminListSessions,
  adminSavePaymentSettings,
  ApiError,
  type AdminListPaymentsOutput,
  type AdminListSessionsOutput,
} from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useMe } from "@/lib/me";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Tab = "odemeler" | "seanslar" | "hesap";
type Payment = AdminListPaymentsOutput["payments"][number];
type Session = AdminListSessionsOutput["sessions"][number];
type Item = { type: "payment"; payment: Payment } | { type: "session"; session: Session };

const TABS: { value: Tab; label: string }[] = [
  { value: "odemeler", label: "Ödemeler" },
  { value: "seanslar", label: "Seanslar" },
  { value: "hesap", label: "Havale hesabı" },
];
const PAYMENT_STATUS: Record<string, string> = { bekliyor: "Onay bekliyor", onaylandi: "Onaylandı", iptal: "Reddedildi" };
const SESSION_STATUS = [
  { value: "bekliyor", label: "Bekliyor" },
  { value: "onaylandi", label: "Onaylandı" },
  { value: "tamamlandi", label: "Tamamlandı" },
  { value: "iptal", label: "İptal" },
] as const;
type SessionStatus = (typeof SESSION_STATUS)[number]["value"];

const day = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

function PaymentCard({ payment, onDone }: { payment: Payment; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = payment.status === "bekliyor";

  const decide = async (approve: boolean) => {
    setBusy(true);
    setProblem(null);
    try {
      await adminDecidePayment({ id: payment.id, approve });
      success();
      onDone();
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 409 ? "Bu talep daha önce sonuçlandırılmış." : "İşlem tamamlanamadı. Tekrar deneyin.");
      if (error instanceof ApiError && error.status === 409) onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-item rounded-card bg-card p-inset">
      <View className="flex-row items-start justify-between gap-stack">
        <View className="flex-1">
          <Text className="font-semibold">{payment.memberName}</Text>
          <Text className="text-muted-foreground">{`${payment.planName} · ${payment.priceTl} TL`}</Text>
          <Text className="text-[13px] text-muted-foreground">{day(payment.createdAt)}</Text>
        </View>
        <Text className={cn("text-[13px]", payment.status === "onaylandi" ? "font-semibold text-primary" : "text-muted-foreground")}>
          {PAYMENT_STATUS[payment.status] ?? "Diğer"}
        </Text>
      </View>
      {waiting ? (
        <>
          {payment.receiptUrl ? (
            <Image
              source={{ uri: payment.receiptUrl }}
              contentFit="contain"
              accessibilityLabel={`${payment.memberName} dekontu`}
              style={{ width: "100%", height: 320, borderRadius: 12 }}
            />
          ) : (
            <Text className="text-muted-foreground">Dekont fotoğrafı açılamadı.</Text>
          )}
          {problem ? <Text className="text-destructive">{problem}</Text> : null}
          {rejecting ? (
            <View className="gap-stack">
              <Text>Bu ödeme talebi reddedilsin mi? Üyelik başlatılmaz.</Text>
              <Button className="bg-destructive active:bg-destructive/90" disabled={busy} onPress={() => void decide(false)}>
                {busy ? "Reddediliyor…" : "Evet, reddet"}
              </Button>
              <Button variant="ghost" disabled={busy} onPress={() => setRejecting(false)}>
                Vazgeç
              </Button>
            </View>
          ) : (
            <View className="gap-stack">
              <Button disabled={busy} onPress={() => void decide(true)}>
                {busy ? "Onaylanıyor…" : "Onayla ve üyeliği başlat"}
              </Button>
              <Button variant="ghost" disabled={busy} onPress={() => setRejecting(true)}>
                Reddet
              </Button>
            </View>
          )}
        </>
      ) : null}
    </View>
  );
}

function SessionCard({ session, onSaved }: { session: Session; onSaved: (next: Session) => void }) {
  const known = SESSION_STATUS.some((s) => s.value === session.status);
  const [status, setStatus] = useState<SessionStatus>(known ? (session.status as SessionStatus) : "bekliyor");
  const [reply, setReply] = useState(session.ownerReply ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const saved = await adminAnswerSession({ id: session.id, status, reply: reply.trim() });
      success();
      onSaved({ ...session, status: saved.status, ownerReply: saved.ownerReply });
      setNote({ text: "Yanıtınız üyeye iletildi.", bad: false });
    } catch {
      setNote({ text: "Yanıt kaydedilemedi. Yazdıklarınız duruyor; tekrar deneyin.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-item rounded-card bg-card p-inset">
      <View>
        <Text className="font-semibold">{session.memberName}</Text>
        <Text className="text-muted-foreground">{`${session.topic} · ${session.preferredTime ?? "Zaman belirtilmedi"}`}</Text>
        <Text className="text-[13px] text-muted-foreground">{day(session.createdAt)}</Text>
      </View>
      {session.note ? <Text>{session.note}</Text> : null}
      <View className="flex-row flex-wrap gap-stack" accessibilityRole="radiogroup">
        {SESSION_STATUS.map((s) => {
          const selected = s.value === status;
          return (
            <Pressable
              key={s.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setStatus(s.value)}
              className={cn("min-h-[44px] min-w-[44px] justify-center rounded-full px-inset active:opacity-80", selected ? "bg-primary" : "bg-secondary")}
            >
              <Text className={selected ? "font-semibold text-primary-foreground" : "text-secondary-foreground"}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View className="gap-inline">
        <Text className="text-[15px] text-muted-foreground">Üyeye yanıtınız (saat ve görüşme bilgisi; canlı seans ücreti 800 TL)</Text>
        <Input
          accessibilityLabel={`${session.memberName} için yanıt`}
          value={reply}
          onChangeText={setReply}
          multiline
          maxLength={1000}
          textAlignVertical="top"
          className="min-h-[88px]"
        />
      </View>
      {note ? <Text className={note.bad ? "text-destructive" : "text-primary"}>{note.text}</Text> : null}
      <Button variant="tinted" disabled={busy} onPress={() => void save()}>
        {busy ? "Kaydediliyor…" : "Yanıtı kaydet"}
      </Button>
    </View>
  );
}

function AccountForm() {
  const [loaded, setLoaded] = useState<"loading" | "ready" | "failed">("loading");
  const [holder, setHolder] = useState("");
  const [iban, setIban] = useState("");
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoaded("loading");
    try {
      const { settings } = await adminGetPaymentSettings();
      if (settings) {
        setHolder(settings.accountHolder);
        setIban(settings.iban);
        setActive(settings.active);
      }
      setLoaded("ready");
    } catch {
      setLoaded("failed");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setNote(null);
    const clean = iban.replace(/\s+/g, "").toUpperCase();
    if (holder.trim().length < 2) {
      setNote({ text: "Hesap sahibinin adını yazın.", bad: true });
      return;
    }
    if (!/^TR\d{24}$/.test(clean)) {
      setNote({ text: "IBAN, TR ile başlayan 26 karakter olmalı.", bad: true });
      return;
    }
    setBusy(true);
    try {
      const saved = await adminSavePaymentSettings({ accountHolder: holder.trim(), iban: clean, active });
      success();
      setIban(saved.iban);
      setNote({ text: "Havale bilgileri kaydedildi. Üyeler üyelik ekranında bu hesabı görür.", bad: false });
    } catch {
      setNote({ text: "Havale bilgileri kaydedilemedi. Tekrar deneyin.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  if (loaded === "loading") return <Lines count={5} />;
  if (loaded === "failed") return <Failed message="Havale bilgileri yüklenemedi." onRetry={() => void load()} />;
  return (
    <View className="gap-inset">
      <Text className="text-muted-foreground">Üyeler PRO üyelik için ödemeyi bu hesaba gönderir.</Text>
      <Field label="Hesap sahibi" value={holder} onChangeText={setHolder} autoComplete="name" />
      <Field label="IBAN" value={iban} onChangeText={setIban} placeholder="TR00 0000 0000 0000 0000 0000 00" autoCapitalize="characters" autoCorrect={false} />
      <View className="rounded-card bg-card px-inset py-stack">
        <Toggle label="Havale ile ödeme açık" detail="Kapalıyken üyeler hesap bilgilerini göremez" value={active} onChange={setActive} />
      </View>
      {note ? <Text className={note.bad ? "text-destructive" : "text-primary"}>{note.text}</Text> : null}
      <Button disabled={busy} onPress={() => void save()}>
        {busy ? "Kaydediliyor…" : "Kaydet"}
      </Button>
    </View>
  );
}

export default function Management() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { me } = useMe();
  const [tab, setTab] = useState<Tab>("odemeler");
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [p, s] = await Promise.all([adminListPayments(), adminListSessions()]);
      setPayments(p.payments);
      setSessions(s.sessions);
    } catch {
      setFailed(true);
    }
  }, []);

  const allowed = me?.isAdmin === true;
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  const items: Item[] =
    !allowed || failed
      ? []
      : tab === "odemeler"
        ? (payments ?? []).map((payment) => ({ type: "payment", payment }))
        : tab === "seanslar"
          ? (sessions ?? []).map((session) => ({ type: "session", session }))
          : [];
  const loading = tab === "odemeler" ? payments === null : tab === "seanslar" ? sessions === null : false;
  const waitingCount = (payments ?? []).filter((p) => p.status === "bekliyor").length;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        data={items}
        keyExtractor={(item) => (item.type === "payment" ? item.payment.id : item.session.id)}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.item }]}
        ListHeaderComponent={
          !me ? (
            <Lines count={6} />
          ) : !allowed ? (
            <Text className="text-muted-foreground">Bu ekran yalnızca yönetici hesabına açıktır.</Text>
          ) : (
            <View className="gap-inset">
              <SegmentedControl options={TABS} value={tab} onChange={setTab} />
              {tab === "hesap" ? (
                <AccountForm />
              ) : failed ? (
                <Failed message="Talepler yüklenemedi." onRetry={() => void load()} />
              ) : loading ? (
                <Lines count={6} />
              ) : tab === "odemeler" ? (
                <Heading>{waitingCount > 0 ? `${waitingCount} ödeme onay bekliyor` : "Onay bekleyen ödeme yok"}</Heading>
              ) : (
                <Heading>Canlı seans talepleri</Heading>
              )}
            </View>
          )
        }
        ListEmptyComponent={
          allowed && !failed && !loading && tab !== "hesap" ? (
            <Text className="text-muted-foreground">
              {tab === "odemeler" ? "Üyelerin gönderdiği havale dekontları burada görünür." : "Üyelerin canlı seans talepleri burada görünür."}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) =>
          item.type === "payment" ? (
            <PaymentCard payment={item.payment} onDone={() => void load()} />
          ) : (
            <SessionCard
              session={item.session}
              onSaved={(next) => setSessions((now) => (now ?? []).map((s) => (s.id === next.id ? next : s)))}
            />
          )
        }
      />
    </KeyboardAvoidingView>
  );
}
