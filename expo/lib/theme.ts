import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// WİTCH: a soft fortune-teller's table at dusk — lilac ground, plum ink, rose accent, Marcellus lettering, things drift in gently.
// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f3ecfb",
    foreground: "#2e1a47",
    card: "#fcf9ff",
    cardForeground: "#2e1a47",
    primary: "#7647b0",
    primaryForeground: "#ffffff",
    secondary: "#e8dcf6",
    secondaryForeground: "#2e1a47",
    muted: "#e9e0f4",
    mutedForeground: "#66557d",
    accent: "#f6c9dd",
    accentForeground: "#5a1f3d",
    destructive: "#c81e4a",
    destructiveForeground: "#ffffff",
    border: "#dfd3ee",
    input: "#eadff6",
  },
  dark: {
    background: "#1a1126",
    foreground: "#f4ecff",
    card: "#261a36",
    cardForeground: "#f4ecff",
    primary: "#c7a2f0",
    primaryForeground: "#24123a",
    secondary: "#33244a",
    secondaryForeground: "#f4ecff",
    muted: "#33244a",
    mutedForeground: "#b5a3cf",
    accent: "#5c3150",
    accentForeground: "#fbddeb",
    destructive: "#ff6b8e",
    destructiveForeground: "#2a0a14",
    border: "#3c2b55",
    input: "#33244a",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
