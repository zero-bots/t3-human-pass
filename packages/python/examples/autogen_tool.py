"""The question as an AutoGen tool. pip install autogen-core; npx human-pass sandbox"""
import asyncio
import os

from autogen_core import CancellationToken
from autogen_core.tools import FunctionTool

from human_pass import HumanPass

client = HumanPass(os.environ.get("HUMAN_PASS_URL", "http://127.0.0.1:8787"))


async def ask_human(user: str, place: str = "") -> str:
    r = await asyncio.to_thread(client.ask, user, place=place)
    return "yes" if r else "no"


tool = FunctionTool(ask_human, description="Ask if a real human stands behind an account. Answers yes or no.")

if __name__ == "__main__":
    print(asyncio.run(tool.run_json({"user": "ada"}, CancellationToken())))
