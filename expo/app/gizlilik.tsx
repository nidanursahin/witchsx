import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Heading } from "@/components/witch/Parts";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const SECTIONS: [string, string][] = [
  ["Topladığımız bilgiler", "Kayıt olurken verdiğiniz ad, soyad, e-posta adresi, doğum yeri, doğum tarihi ve doğum saati; fal ve harita yorumları için yazdığınız sorular, rüyalar, dertler ve yüklediğiniz fincan fotoğrafları; canlı seans talepleriniz."],
  ["Bilgilerinizi nasıl kullanıyoruz", "Bu bilgiler yalnızca size özel fal, harita ve günlük burç yorumlarını hazırlamak, üyeliğinizi yönetmek ve canlı seans taleplerinize dönüş yapmak için kullanılır. Yorumlar hazırlanırken yazdıklarınız ve fotoğraflarınız bir yapay zekâ hizmetine iletilir."],
  ["Paylaşım", "Bilgileriniz reklam amacıyla üçüncü kişilerle paylaşılmaz ve satılmaz."],
  ["Bildirimler", "İzin verirseniz her sabah günlük burç yorumunuz için bildirim alırsınız. Bildirimleri Profilim ekranından kapatabilirsiniz."],
  ["Hesabınızı silme", "Profilim ekranındaki Hesabımı sil seçeneğiyle hesabınızı, bilgilerinizi ve tüm yorumlarınızı kalıcı olarak silebilirsiniz."],
];

export default function Privacy() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { padding: space.margin, paddingBottom: insets.bottom + space.group, gap: space.group }]}
    >
      {SECTIONS.map(([title, body]) => (
        <Text key={title} className="leading-[24px]">
          <Heading>{`${title}\n`}</Heading>
          {body}
        </Text>
      ))}
    </ScrollView>
  );
}
