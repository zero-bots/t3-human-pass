"""The question as a CrewAI tool. pip install crewai; npx human-pass sandbox"""
import os

from crewai.tools import tool

from human_pass import HumanPass

client = HumanPass(os.environ.get("HUMAN_PASS_URL", "http://127.0.0.1:8787"))


@tool("Ask human")
def ask_human(user: str, place: str = "") -> str:
    """Ask if a real human stands behind an account. Answers yes or no, never who it is."""
    return "yes" if client.ask(user, place=place) else "no"


# Give it to an agent: Agent(role="Shop assistant", goal="...", backstory="...", tools=[ask_human])
