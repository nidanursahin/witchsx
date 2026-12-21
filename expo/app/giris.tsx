import { Image } from "expo-image";
import { Link, Redirect } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, SegmentedControl, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Field } from "@/components/witch/Parts";
import { register } from "@/lib/auth";
import { readable } from "@/lib/layout";
import { signIn, useSession } from "@/lib/supabase-auth";
import { space, useThemeColors } from "@/lib/theme";
import { toClock, toIsoDate } from "@/lib/witch";

type Mode = "kayit" | "giris";

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { session } = useSession();
  const [mode, setMode] = useState<Mode>("kayit");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [place, setPlace] = useState("");
  const [birthDate, setBirthDate] = useState(() => new Date(1995, 0, 15));
  const [knowsTime, setKnowsTime] = useState(true);
  const [birthTime, setBirthTime] = useState(() => new Date(1995, 0, 15, 12, 0));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (session) return <Redirect href="/" />;

  const signingUp = mode === "kayit";
  const errors = {
    firstName: signingUp && !firstName.trim() ? "Adınızı yazın" : undefined,
    lastName: signingUp && !lastName.trim() ? "Soyadınızı yazın" : undefined,
    place: signingUp && place.trim().length < 2 ? "Doğduğunuz şehri yazın" : undefined,
    email: /^\S+@\S+\.\S+$/.test(email.trim()) ? undefined : "Geçerli bir e-posta adresi yazın",
    password: password.length >= 8 ? undefined : "Şifre en az 8 karakter olmalı",
  };
  const invalid = Object.values(errors).some(Boolean) || (signingUp && birthDate.getTime() > Date.now());

  const submit = async () => {
    setTried(true);
    setMessage(null);
    if (invalid) return;
    setBusy(true);
    try {
      if (signingUp) {
        const needsConfirm = await register(email.trim(), password, {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          birth_place: place.trim(),
          birth_date: toIsoDate(birthDate),
          birth_time: knowsTime ? toClock(birthTime) : "",
        });
        if (needsConfirm) setSent(true);
      } else {
        await signIn(email.trim(), password);
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "";
      if (/not confirmed/i.test(text)) setMessage("E-posta adresiniz henüz onaylanmamış. Gelen kutunuzdaki bağlantıya dokunun.");
      else if (/invalid login/i.test(text)) setMessage("E-posta ya da şifre hatalı.");
      else if (/already registered|already been registered/i.test(text)) setMessage("Bu e-posta ile bir hesap var. Giriş yapmayı deneyin.");
      else if (/password/i.test(text)) setMessage("Bu şifre kabul edilmedi. Daha güçlü bir şifre deneyin.");
      else setMessage(signingUp ? "Kayıt tamamlanamadı. Bağlantınızı kontrol edip tekrar deneyin." : "Giriş yapılamadı. Bağlantınızı kontrol edip tekrar deneyin.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingTop: insets.top + space.group, paddingBottom: insets.bottom + space.group, gap: space.group }]}
      >
        <View className="items-center gap-stack">
          <Image source={require("../assets/icon.png")} style={{ width: 72, height: 72, borderRadius: 20 }} contentFit="cover" accessibilityLabel="WİTCH" />
          <Text accessibilityRole="header" className="font-display text-[34px] leading-[42px] tracking-[6px] text-foreground">
            WİTCH
          </Text>
          <Text className="text-center text-muted-foreground">Fal ve astroloji, yalnızca size özel</Text>
        </View>

        {sent ? (
          <View className="gap-inset rounded-card bg-accent p-inset">
            <Text className="font-display text-[22px] leading-[28px] text-accent-foreground">E-postanızı kontrol edin</Text>
            <Text className="text-accent-foreground">
              {email.trim()} adresine bir onay bağlantısı gönderdik. Bağlantıya dokunduktan sonra buradan giriş yapabilirsiniz.
            </Text>
            <Button
              onPress={() => {
                setSent(false);
                setMode("giris");
                setTried(false);
              }}
            >
              Giriş yap
            </Button>
          </View>
        ) : (
          <>
            <SegmentedControl<Mode>
              options={[
                { label: "Kayıt ol", value: "kayit" },
                { label: "Giriş yap", value: "giris" },
              ]}
              value={mode}
              onChange={(next) => {
                setMode(next);
                setTried(false);
                setMessage(null);
              }}
            />

            {signingUp ? (
              <View className="gap-inset">
                <Field label="Ad" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" error={tried ? errors.firstName : undefined} />
                <Field label="Soyad" value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" error={tried ? errors.lastName : undefined} />
                <Field label="Doğum yeri" value={place} onChangeText={setPlace} placeholder="Şehir ya da ilçe" error={tried ? errors.place : undefined} />
                <DateField label="Doğum tarihi (gün, ay, yıl)" value={birthDate} onChange={setBirthDate} />
                {tried && birthDate.getTime() > Date.now() ? <Text className="text-[13px] text-destructive">Doğum tarihi gelecekte olamaz</Text> : null}
                <Toggle label="Doğum saatimi biliyorum" value={knowsTime} onChange={setKnowsTime} />
                {knowsTime ? <DateField label="Doğum saati" value={birthTime} onChange={setBirthTime} mode="time" /> : null}
              </View>
            ) : null}

            <View className="gap-inset">
              <Field label="E-posta" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" error={tried ? errors.email : undefined} />
              <Field
                label="Şifre"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={signingUp ? "new-password" : "current-password"}
                textContentType={signingUp ? "newPassword" : "password"}
                error={tried ? errors.password : undefined}
              />
            </View>

            <View className="gap-item">
              {message ? <Text className="text-destructive">{message}</Text> : null}
              <Button onPress={submit} disabled={busy} className="min-h-[52px]">
                {busy ? "Bir an…" : signingUp ? "Kayıt ol" : "Giriş yap"}
              </Button>
              {busy ? <ActivityIndicator color={c.primary} /> : null}
              {signingUp ? (
                <Text className="text-center text-[13px] text-muted-foreground">
                  Kayıt olarak{" "}
                  <Link href="/gizlilik" className="text-primary">
                    Gizlilik politikasını
                  </Link>{" "}
                  kabul etmiş olursunuz.
                </Text>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
