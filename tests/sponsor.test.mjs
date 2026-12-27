import test from "node:test";
import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
Object.assign(process.env, { SPONSOR_DB: "data/test-sponsored.json", T3N_ORG_DID: "did:t3n:org", SIGNUPS_MAX: "2" });
const { sponsor, readSponsored } = await import("../lib/sponsor.js");
const F = process.env.SPONSOR_DB, clean = () => rmSync(F, { force: true });
const bank = (o = {}) => { const calls = []; return { calls, open: async () => ({ member: async (g, d) => { calls.push(["member", g, d]); if (o.member) throw o.member; }, fund: async (g, d) => { calls.push(["fund", g, d]); if (o.fund) throw o.fund; } }) }; };

test("pays each DID once, from the organisation", async () => {
  clean(); const b = bank();
  assert.equal(await sponsor("a", b.open), "paid"); assert.equal(await sponsor("a", b.open), "already");
  assert.deepEqual(b.calls, [["member", "did:t3n:org", "a"], ["fund", "did:t3n:org", "a"]]);
});
test("stops at the batch size, even when people arrive together", async () => {
  clean(); const b = bank(), r = await Promise.allSettled(["a", "b", "c", "d"].map((d) => sponsor(d, b.open)));
  assert.deepEqual(r.map((x) => x.status), ["fulfilled", "fulfilled", "rejected", "rejected"]);
  assert.equal(r[2].reason.reason, "insufficient_credit"); assert.equal(b.calls.filter((c) => c[0] === "fund").length, 2);
});
test("a clear refusal frees the place, an unclear failure never pays twice", async () => {
  clean(); await assert.rejects(sponsor("a", bank({ fund: new Error("insufficient balance") }).open)); assert.equal(readSponsored()[0].state, "failed");
  assert.equal(await sponsor("a", bank().open), "paid");
  await assert.rejects(sponsor("b", bank({ fund: new Error("socket closed") }).open)); assert.equal(readSponsored()[1].state, "sending");
  const again = bank(); assert.equal(await sponsor("b", again.open), "already"); assert.equal(again.calls.length, 0);
});
test("an existing member is still funded, a damaged file stops payments", async () => {
  clean(); assert.equal(await sponsor("a", bank({ member: new Error("already a member") }).open), "paid");
  writeFileSync(F, "{broken"); const b = bank(); await assert.rejects(sponsor("b", b.open)); assert.equal(b.calls.length, 0); clean();
});
