"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useAuth } from "@clerk/nextjs";
import { useMemo, useSyncExternalStore } from "react";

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

let clerkClient: SupabaseClient | null = null;
let clerkGetToken: (() => Promise<string | null>) | null = null;

export function getClerkSupabase(getToken: () => Promise<string | null>): SupabaseClient {
  clerkGetToken = getToken;
  clerkClient ??= createClient(url, anonKey, {
    accessToken: async () => (await clerkGetToken?.()) ?? null,
  });
  return clerkClient;
}

export type IdentityKind = "loading" | "none" | "clerk" | "guest";

export interface Identity {
  kind: IdentityKind;
  /** auth.jwt()->>'sub' as the database sees it. */
  uid: string | null;
  supabase: SupabaseClient;
  /** A bearer token for direct Storage / TUS calls. */
  getAccessToken: () => Promise<string | null>;
}

/**
 * The guest session lives in one module-level store shared by every useIdentity() call.
 * With per-hook state, each new call site started as "loading" (guest client) for one
 * render, and any query that fired during that render went out with the wrong client:
 * Clerk players got "permission denied" for signed URLs and their photos never loaded.
 */
type GuestUid = string | null | undefined; // undefined = not read from storage yet
let guestUid: GuestUid = undefined;
const listeners = new Set<() => void>();
let watching = false;

function setGuestUid(next: GuestUid) {
  if (next === guestUid) return;
  guestUid = next;
  for (const l of listeners) l();
}

function startGuestWatch() {
  if (watching) return;
  watching = true;
  const guest = getGuestSupabase();
  guest.auth.getSession().then(({ data }) => setGuestUid(data.session?.user.id ?? null));
  guest.auth.onAuthStateChange((_e, session) => setGuestUid(session?.user.id ?? null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  startGuestWatch();
  return () => {
    listeners.delete(listener);
  };
}
const getSnapshot = () => guestUid;
const getServerSnapshot = (): GuestUid => undefined;

/**
 * Who is using the app right now, and the Supabase client to use for them.
 * Clerk wins over a leftover guest session.
 */
export function useIdentity(): Identity {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const guestUid = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return useMemo<Identity>(() => {
    if (!isLoaded || guestUid === undefined) {
      return {
        kind: "loading",
        uid: null,
        supabase: getGuestSupabase(),
        getAccessToken: async () => null,
      };
    }
    if (isSignedIn) {
      const supabase = getClerkSupabase(() => getToken());
      return { kind: "clerk", uid: userId ?? null, supabase, getAccessToken: () => getToken() };
    }
    const supabase = getGuestSupabase();
    return {
      kind: guestUid ? "guest" : "none",
      uid: guestUid,
      supabase,
      getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
    };
  }, [isLoaded, isSignedIn, userId, getToken, guestUid]);
}

/** Shorthand when only the client is needed. */
export function useSupabase(): SupabaseClient {
  return useIdentity().supabase;
}
