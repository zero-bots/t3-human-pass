import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import solc from "solc";
import { createVM } from "@ethereumjs/vm";
import { createCustomCommon, Mainnet, Hardfork } from "@ethereumjs/common";
import { createAddressFromString, hexToBytes, bytesToHex, createAccount } from "@ethereumjs/util";
import { createBlock } from "@ethereumjs/block";
import { encodeDeployData, encodeFunctionData, decodeErrorResult, decodeFunctionResult } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const out = JSON.parse(solc.compile(JSON.stringify({ language: "Solidity", sources: { "g.sol": { content: readFileSync(new URL("../HumanGate.sol", import.meta.url), "utf8") } }, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } } })));
assert.deepEqual((out.errors || []).filter((e) => e.severity === "error").map((e) => e.formattedMessage), []);
const { HumanGate: Gate, HumanTipJar: Jar } = out.contracts["g.sol"];
const OWNER = "0x" + "a1".repeat(20), ANN = "0x" + "b2".repeat(20), BOB = "0x" + "c3".repeat(20), signer = privateKeyToAccount(generatePrivateKey()), other = privateKeyToAccount(generatePrivateKey());

async function world(id = 56) {
  const vm = await createVM({ common: createCustomCommon({ chainId: id }, Mainnet, { hardfork: Hardfork.Cancun }) }); let time = 1_800_000_000n;
  for (const a of [OWNER, ANN, BOB]) await vm.stateManager.putAccount(createAddressFromString(a), createAccount({ balance: 10n ** 20n }));
  const block = () => createBlock({ header: { timestamp: time, gasLimit: 30_000_000n } }, { common: vm.common });
  const send = async (from, to, data, value = 0n) => vm.evm.runCall({ caller: createAddressFromString(from), origin: createAddressFromString(from), to: to && createAddressFromString(to), data: hexToBytes(data), value, gasLimit: 10_000_000n, block: block() });
  const deploy = async (c, args, value) => { const r = await send(OWNER, null, encodeDeployData({ abi: c.abi, bytecode: "0x" + c.evm.bytecode.object, args }), value); assert.equal(r.execResult.exceptionError, undefined); return r.createdAddress.toString(); };
  const call = async (from, c, to, functionName, args = []) => {
    const r = await send(from, to, encodeFunctionData({ abi: c.abi, functionName, args })), ret = bytesToHex(r.execResult.returnValue);
    if (!r.execResult.exceptionError) return { ok: ret === "0x" ? true : decodeFunctionResult({ abi: c.abi, functionName, data: ret }) };
    try { return { fail: decodeErrorResult({ abi: Gate.abi, data: ret }).errorName }; } catch { return { fail: "revert" }; }
  };
  const gate = await deploy(Gate, [signer.address]), jar = await deploy(Jar, [gate, 1000n], 10_000n), chainId = Number(vm.common.chainId());
  const answer = async (x = {}, by = signer, where = gate) => {
    const message = { place: jar, sender: ANN, visitor: "0x" + "77".repeat(32), level: 70, expires: time + 600n, nonce: "0x" + "01".repeat(32), ...x };
    const sig = await by.signTypedData({ domain: { name: "HumanGate", version: "1", chainId, verifyingContract: where }, primaryType: "Answer", message, types: { Answer: [["address", "place"], ["address", "sender"], ["bytes32", "visitor"], ["uint16", "level"], ["uint64", "expires"], ["bytes32", "nonce"]].map(([type, name]) => ({ type, name })) } });
    return [message, sig];
  };
  return { chainId, gate, jar, call, answer, pass: (s) => { time += BigInt(s); }, day: () => time / 86400n };
}

test("a signed answer works once, for one wallet, in one place", async () => {
  const w = await world(), a = await w.answer(), claim = (from, args) => w.call(from, Jar, w.jar, "claim", args);
  assert.equal((await claim(BOB, a)).fail, "WrongPlace"); assert.equal((await claim(ANN, a)).ok, true); assert.equal((await claim(ANN, a)).fail, "AlreadyUsed");
  assert.equal((await claim(ANN, await w.answer({ nonce: "0x" + "02".repeat(32) }))).fail, "Error", "same human twice");
  assert.equal((await claim(ANN, await w.answer({ nonce: "0x" + "04".repeat(32) }, other))).fail, "BadSignature"); assert.equal((await claim(ANN, await w.answer({ nonce: "0x" + "05".repeat(32) }, signer, w.jar))).fail, "BadSignature");
  const [m, s] = await w.answer({ visitor: "0x" + "88".repeat(32), nonce: "0x" + "06".repeat(32) }); assert.equal((await claim(ANN, [{ ...m, level: 90 }, s])).fail, "BadSignature"); assert.equal((await claim(ANN, [m, s.slice(0, -2)])).fail, "BadSignature");
  w.pass(601); assert.equal((await claim(ANN, [m, s])).fail, "Expired");
});

test("a new signer waits 48 hours, the owner can stop the gate, a day is anchored once", async () => {
  const w = await world(), g = (from, f, args) => w.call(from, Gate, w.gate, f, args);
  assert.equal((await g(BOB, "announceSigner", [other.address])).fail, "NotOwner"); await g(OWNER, "announceSigner", [other.address]); assert.equal((await g(BOB, "changeSigner")).fail, "TooEarly");
  w.pass(48 * 3600); assert.equal((await g(BOB, "changeSigner")).ok, true); assert.equal((await w.call(ANN, Jar, w.jar, "claim", await w.answer({}, other))).ok, true);
  await g(OWNER, "setStopped", [true]); assert.equal((await w.call(ANN, Jar, w.jar, "claim", await w.answer({ nonce: "0x" + "03".repeat(32) }, other))).fail, "GateStopped");
  const root = "0x" + "09".repeat(32); assert.equal((await g(OWNER, "anchorLog", [w.day(), root])).ok, true); assert.equal((await g(OWNER, "anchorLog", [w.day(), root])).fail, "revert"); assert.equal((await g(OWNER, "anchorLog", [w.day() + 1n, root])).fail, "revert");
});

test("the same contract runs with opBNB's and Base's chain numbers, and an answer can't move between them", async () => {
  const op = await world(204), base = await world(8453), claim = (w, a) => w.call(ANN, Jar, w.jar, "claim", a), a = await op.answer();
  assert.equal(op.chainId, 204); assert.equal((await claim(base, a)).fail, "BadSignature"); assert.equal((await claim(op, a)).ok, true); assert.equal((await claim(base, await base.answer())).ok, true);
});
