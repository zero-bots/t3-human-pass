// Two strangers find out, at the same moment, that both are human. Neither learns anything if one isn't.
import { connect } from "../../packages/js/src/index.js";
const p = await connect({ sandbox: true });
for (const [a, b] of [["ada", "ada"], ["ada", "bo"]]) console.log(a, "and", b, await p.call("POST", "/v1/mutual", { a, b, place: "chat.example" }));
