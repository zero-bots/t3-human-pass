// The message a normal wallet signs to prove control. Binds wallet, site and time; costs nothing, moves no funds.
import { verifyMessage, getAddress } from "viem";

export const proofMessage = (address, at) =>
  `Yesper, a ZeroBots pass on Terminal 3\nWallet: ${getAddress(address)}\nTime: ${at}\nThis signature only proves I control this wallet. It costs nothing and moves no funds.`;

export async function verifyProof({ address, at, signature }, now = Date.now()) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address || "") || typeof signature !== "string") return false;
  if (!Number.isFinite(at) || Math.abs(now - at) > 10 * 60e3) return false; // 10-minute window
  return verifyMessage({ address, message: proofMessage(address, at), signature }).catch(() => false);
}
