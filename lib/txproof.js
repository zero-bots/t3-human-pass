// Proof of wallet control for Binance Agentic Wallet users (no personal_sign): the user sends BNB to their OWN
// address with an amount the server picked (code gwei). A pasted old tx or someone else's tx cannot match.
// The challenge is a stateless HMAC token, so no store is needed.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { getAddress } from "viem";

const TTL = 30 * 60e3; // the user has 30 minutes to send the transfer
const mac = (secret, s) => createHmac("sha256", secret).update(s).digest("hex");

export function challenge(wallet, secret, now = Date.now()) {
  const w = getAddress(wallet), code = randomInt(100000, 1000000), body = `${w}.${code}.${now}`;
  return { wallet: w, code, valueWei: BigInt(code) * 10n ** 9n, token: `${body}.${mac(secret, body)}` };
}

export function readToken(token, secret, now = Date.now()) {
  const [w, code, at, sig] = String(token || "").split(".");
  const body = `${w}.${code}.${at}`, want = mac(secret, body);
  if (!sig || sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  if (!(now - Number(at) <= TTL)) return null;
  return { wallet: w, code: Number(code), at: Number(at), valueWei: BigInt(code) * 10n ** 9n };
}

// tx: viem transaction, blockTime: seconds. True only for a self-transfer of the exact amount, sent after the challenge.
export function txMatches(c, tx, blockTime) {
  if (!tx?.to || getAddress(tx.from) !== c.wallet || getAddress(tx.to) !== c.wallet) return false;
  return tx.value === c.valueWei && blockTime * 1000 >= c.at - 60e3; // 1 min clock slack
}
