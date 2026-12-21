import { SymbolView } from "expo-symbols";
import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { materialSymbol, symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** A symbol that also draws on Android and web when the table has no twin for it. */
export function Glyph({ name, size = 22, color }: { name: SFSymbol; size?: number; color?: string }) {
  const c = useThemeColors();
  const props = symbolProps(name, materialSymbol(name) ? {} : { android: "auto_awesome" });
  return <SymbolView {...props} size={size} tintColor={color ?? c.primary} />;
}

export function Heading({ children, className }: { children: string; className?: string }) {
  return (
    <Text accessibilityRole="header" className={cn("font-display text-[22px] leading-[28px] text-foreground", className)}>
      {children}
    </Text>
  );
}

/** Placeholder lines in the shape of a paragraph, shown while a reading is on its way. */
export function Lines({ count = 4 }: { count?: number }) {
  return (
    <View className="gap-item" accessibilityLabel="Yükleniyor">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} className="h-[14px] rounded-full bg-muted" style={{ width: i === count - 1 ? "60%" : "100%" }} />
      ))}
    </View>
  );
}

export function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="items-start gap-item">
      <Text className="text-muted-foreground">{message}</Text>
      <Button variant="tinted" onPress={onRetry}>
        Tekrar dene
      </Button>
    </View>
  );
}

export function Field({ label, error, ...props }: { label: string; error?: string | undefined } & React.ComponentProps<typeof Input>) {
  return (
    <View className="gap-inline">
      <Text className="text-[15px] text-muted-foreground">{label}</Text>
      <Input accessibilityLabel={label} {...props} />
      {error ? <Text className="text-[13px] text-destructive">{error}</Text> : null}
    </View>
  );
}

/** One row of an inset list: a symbol, a name, and what is at its end. */
export function Row({
  symbol,
  title,
  detail,
  trailing,
  onPress,
  last,
  destructive,
}: {
  symbol?: SFSymbol;
  title: string;
  detail?: string | undefined;
  trailing?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  destructive?: boolean;
}) {
  const c = useThemeColors();
  const body = (
    <View className="min-h-[52px] flex-row items-center gap-item pl-inset">
      {symbol ? <Glyph name={symbol} color={destructive ? c.destructive : c.primary} /> : null}
      <View className={cn("min-h-[52px] flex-1 flex-row items-center gap-stack py-stack pr-inset", !last && "border-b-hairline border-border")}>
        <View className="flex-1">
          <Text className={destructive ? "text-destructive" : undefined}>{title}</Text>
          {detail ? <Text className="text-[13px] text-muted-foreground">{detail}</Text> : null}
        </View>
        {trailing}
        {onPress && !destructive ? <Glyph name="chevron.right" size={16} color={c.mutedForeground} /> : null}
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} className="active:bg-secondary">
      {body}
    </Pressable>
  );
}

export function Group({ children }: { children: ReactNode }) {
  return <View className="overflow-hidden rounded-card bg-card">{children}</View>;
}
