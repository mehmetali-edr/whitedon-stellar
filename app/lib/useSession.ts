"use client";
// The signed-in wallet (Sign in with Stellar) and its roles, shared by every component.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { NO_ROLES, hasAnyRole, type Roles } from "./siws";
import { signMessageInWallet, signOnly, useStellarWallet } from "./useStellarWallet";

type S = { address: string | null; roles: Roles; loaded: boolean };
let state: S = { address: null, roles: NO_ROLES, loaded: false };
const subs = new Set<() => void>();
const set = (s: S) => {
  state = s;
  subs.forEach((f) => f());
};
let inflight: Promise<void> | null = null;
export function refreshSession() {
  inflight ??= fetch("/api/auth", { cache: "no-store" })
    .then((r) => r.json())
    .then((j) => set({ address: j.address ?? null, roles: { ...NO_ROLES, ...(j.roles ?? {}) }, loaded: true }))
    .catch(() => set({ ...state, loaded: true }))
    .finally(() => (inflight = null));
  return inflight;
}

async function authPost(body: Record<string, unknown>) {
  const j = await fetch("/api/auth", { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
  if (j.error) throw new Error(j.error);
  return j;
}

/** Sign in with any key pair (the role sandbox signs locally with its own test keys). */
export async function signInWith(address: string, sign: (message: string) => Promise<string>) {
  const c = await authPost({ action: "challenge", address });
  const v = await authPost({ action: "verify", message: c.message, signature: await sign(c.message) });
  set({ address: v.address, roles: { ...NO_ROLES, ...(v.roles ?? {}) }, loaded: true });
  return v.roles as Roles;
}

export function useSession() {
  const s = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
    () => state
  );
  const { address: wallet } = useStellarWallet();
  useEffect(() => {
    if (!state.loaded) refreshSession();
  }, []);

  const signIn = useCallback(async () => {
    if (!wallet) throw new Error("Connect a wallet first.");
    const c = await authPost({ action: "challenge", address: wallet });
    // 1) SEP-53 message signing (Freighter and most wallets); 2) a challenge transaction that is never submitted.
    const signature = await signMessageInWallet(c.message);
    const v = signature
      ? await authPost({ action: "verify", message: c.message, signature })
      : await authPost({ action: "verify", signedXdr: await signOnly(c.challengeXdr) });
    set({ address: v.address, roles: { ...NO_ROLES, ...(v.roles ?? {}) }, loaded: true });
    return v.roles as Roles;
  }, [wallet]);

  const signOut = useCallback(async () => {
    await fetch("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) });
    set({ address: null, roles: NO_ROLES, loaded: true });
  }, []);

  // A session only counts while the same wallet is connected.
  const active = !!s.address && s.address === wallet;
  return { ...s, wallet, active, roles: active ? s.roles : NO_ROLES, anyRole: active && hasAnyRole(s.roles), signIn, signOut, refresh: refreshSession };
}
