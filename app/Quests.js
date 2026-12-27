"use client";
import { useEffect, useState } from "react";

// ZeroBots quests, read live. Only campaigns still running there are shown; if the list can't be read, nothing is.
// The visitor's wallet is not sent. The API has no cost field, so the text lives here.
const TEXT = {
  0: "Mint your ZeroBots Human Pass, then come back here. You need a Binance Agent ID and a little BNB for gas.",
  3: "Swap any amount on PancakeSwap. About 0.0005 BNB plus gas.",
  4: "Supply any amount of BNB on Venus. About 0.0005 BNB plus gas.",
};
export default function Quests({ ids, title }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    fetch("https://zerobots.network/api/quests", { signal: AbortSignal.timeout(10000) }).then((r) => r.json())
      .then((j) => setList(j.quests.filter((q) => q.active && ids.includes(q.id)))).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list.length) return null;
  return <section className="card"><h2>{title}</h2><ul className="quests">{list.map((q) =>
    <li key={q.id}><a href={`https://zerobots.network/app?quest=${q.id}`} target="_blank" rel="noopener"><b>{q.name}</b><span className="dim">{TEXT[q.id]}</span></a></li>)}</ul>
    {!ids.includes(0) && <p className="dim small">Quests open on ZeroBots. They are separate from your Yesper pass.</p>}</section>;
}
