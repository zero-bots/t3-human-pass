"""The question as a LangChain tool. pip install langchain-core; npx human-pass sandbox"""
import os

from langchain_core.tools import tool

from human_pass import HumanPass

client = HumanPass(os.environ.get("HUMAN_PASS_URL", "http://127.0.0.1:8787"))


@tool
def ask_human(user: str, place: str = "", purpose: str = "") -> str:
    """Ask if a real human stands behind an account. Answers yes or no, never who it is."""
    r = client.ask(user, place=place, purpose=purpose)
    return "yes" if r else f"no ({r.refused})" if r.refused else "no"


if __name__ == "__main__":
    print(ask_human.invoke({"user": "ada", "place": "shop.example"}))
