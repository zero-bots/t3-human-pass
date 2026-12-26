# The yes or no answer, version 1

A small format any project can use to answer "is there a human behind this account?" without saying who. Yesper is one implementation.

## Question

| Field | Required | Meaning |
|---|---|---|
| `place` | no | the shop, site or group the answer is for |
| `purpose` | no | a short reason the person can read |
| `rules` | no | extra conditions, for example `min_score` |
| `when` | no | how to combine answers: `all`, `any`, `not` |

`verified_human` is always asked, even if the question doesn't name it.

## Answer

| Field | Meaning |
|---|---|
| `ok` | true only if every asked condition holds, or `when` does |
| `answers` | one boolean for each condition |
| `refused` | present when the person's limits blocked the question. `ok` and every answer must then be false |
| `receipt` | optional, see below |

## Rules an implementation must keep

1. Answer with booleans only. Never return the score, a date, a wallet or a name.
2. If something is wrong with the pass, the answer is false. Don't say whether it ran out, was withdrawn or never existed.
3. Offer a few fixed levels for number conditions, and limit how fast one agent can try them.
4. Reject unknown fields. Don't ignore them.
5. If an answer can't be found out, return an error. Never guess true.

## Receipt

A receipt repeats the place, the conditions and the answer, with a random ID, a start time and an end time 10 minutes later. It never contains the person's ID. Whoever checks it must check the signature, the place and the time.

## Visitor code

A code for recognising the same person must be made from a secret inside the pass and the place name. Two places must not be able to match their codes.

## Testing

`vectors.json` holds 1,543 steps with the expected result of each. An implementation agrees with this version if it gives the same results.
