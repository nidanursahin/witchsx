// Sign-up with the birth details the account is created with; sign-in and sign-out live in supabase-auth.
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { supabase } from "../integrations/supabase/client";

export interface BirthDetails {
  first_name: string;
  last_name: string;
  birth_place: string;
  birth_date: string;
  birth_time: string;
}

/** Returns true when the member must confirm their email before they can sign in. */
export async function register(email: string, password: string, details: BirthDetails): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { ...details },
      ...(Platform.OS !== "web" ? { emailRedirectTo: Linking.createURL("auth/callback") } : {}),
    },
  });
  if (error) throw error;
  return data.session === null;
}
