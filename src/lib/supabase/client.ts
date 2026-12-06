"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useAuth } from "@clerk/nextjs";
import { useMemo } from "react";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * Players arrive one of two ways, and each needs its own Supabase client:
 *
 * - Clerk-signed-in players: the client sends the Clerk session token
 *   (Clerk's native Supabase integration). With `accessToken` set,
 *   supabase.auth.* is disabled, so this client can't serve guests.
 * - Guests: a normal client using Supabase anonymous sign-in
 *   (supabase.auth.signInAnonymously()), persisted in localStorage,
 *   which gives "once per device".
 *
 * RLS sees auth.jwt()->>'sub' in both cases.
 */

let guestClient: SupabaseClient | null = null;

export function getGuestSupabase(): SupabaseClient {
  guestClient ??= createClient(url, anonKey, {
    auth: { persistSession: true, storageKey: "scav-guest-auth" },
  });
  return guestClient;
}

export function createClerkSupabase(
  getToken: () => Promise<string | null>,
): SupabaseClient {
  return createClient(url, anonKey, {
    accessToken: async () => (await getToken()) ?? null,
  });
}

/** The right client for whoever is using the app right now. */
export function useSupabase(): SupabaseClient {
  const { isSignedIn, getToken } = useAuth();
  return useMemo(
    () => (isSignedIn ? createClerkSupabase(() => getToken()) : getGuestSupabase()),
    [isSignedIn, getToken],
  );
}
