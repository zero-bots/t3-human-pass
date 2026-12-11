// Custodial T3N identity for wallets that cannot sign in themselves: one secp256k1 key per wallet, derived from a
// server secret, so the same wallet always gets the same did:t3n and nothing per user is stored.
import { createHmac } from "node:crypto";
import { getAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

export function userKey(seed, wallet) {
  if (!seed || seed.length < 32) throw new Error("T3N_USER_SEED missing or too short");
  for (let i = 0; ; i++) {
    const k = BigInt("0x" + createHmac("sha256", seed).update(`zerobots-t3n-user:${getAddress(wallet)}:${i}`).digest("hex"));
    if (k > 0n && k < N) return "0x" + k.toString(16).padStart(64, "0");
  }
}

export const userAddress = (seed, wallet) => privateKeyToAccount(userKey(seed, wallet)).address;
