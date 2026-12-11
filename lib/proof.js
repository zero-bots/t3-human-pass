// The message a user signs with their wallet to link it to their T3N DID. Binds wallet, DID, site and time.
import { verifyMessage, getAddress } from "viem";

export const proofMessage = (address, did, at) =>
  `ZeroBots Human Pass on Terminal 3\nWallet: ${getAddress(address)}\nT3N DID: ${did}\nTime: ${at}\nThis signature only links the wallet to the DID. It costs nothing and moves no funds.`;

export async function verifyProof({ address, did, at, signature }, now = Date.now()) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address || "") || !/^did:t3n:[0-9a-f]{40}$/.test(did || "")) return false;
  if (!Number.isFinite(at) || Math.abs(now - at) > 10 * 60e3) return false; // 10-minute window
  return verifyMessage({ address, message: proofMessage(address, did, at), signature }).catch(() => false);
}
