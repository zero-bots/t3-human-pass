"""Ask if a real human is behind an account. Hear yes or no.

    from human_pass import HumanPass
    r = HumanPass("http://127.0.0.1:8787").ask("ada", place="shop.example", min_score=70)
    if r.ok: ...

Talks to a sandbox server (`npx human-pass sandbox`). Standard library only.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request
from dataclasses import dataclass, field


class HumanPassError(Exception):
    def __init__(self, code: str, message: str, fix: str = ""):
        super().__init__(message)
        self.code, self.fix = code, fix


@dataclass
class Answer:
    ok: bool
    answers: dict[str, bool]
    refused: str | None = None
    visitor: str | None = None
    receipt: str | None = field(default=None, repr=False)

    def __bool__(self) -> bool:
        return self.ok


class HumanPass:
    def __init__(self, url: str, key: str | None = None, timeout: float = 10):
        self.url, self.timeout, self.key = url.rstrip("/"), timeout, key
        if not key:
            self.key = self.call("POST", "/v1/keys", {})["key"]

    def call(self, method: str, path: str, body: dict | None = None) -> dict:
        headers = {"content-type": "application/json"}
        if self.key:
            headers["authorization"] = f"Bearer {self.key}"
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(self.url + path, data, headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            try:
                err = json.load(e)["error"]
            except (ValueError, KeyError):
                raise HumanPassError("server_error", f"HTTP {e.code}") from None
            raise HumanPassError(err["code"], err["message"], err.get("fix", "")) from None

    def ask(self, user: str, *, place: str = "", purpose: str = "", nonce: str = "", visitor: bool = False, when=None, **rules) -> Answer:
        """Rules: min_score (50, 70 or 90), has_pass, min_days_left, min_age_days, source, wallet_year."""
        body = {"user": user, "place": place, "purpose": purpose, "nonce": nonce, "visitor": visitor, "rules": rules}
        if when is not None:
            body["when"] = when
        return Answer(**self.call("POST", "/v1/ask", body))
