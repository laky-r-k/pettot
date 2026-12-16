"""Generate a structured, reviewable summary from stored model outputs."""
import os
from typing import Any

from pydantic import BaseModel, Field


class CheckupReport(BaseModel):
    summary: str
    observations: list[str] = Field(default_factory=list)
    follow_up: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    decision_support_only: bool = True


def generate_checkup_report(notes: str | None, model_results: dict[str, Any]) -> dict[str, Any]:
    """Use LangChain structured output; do not let the model call external tools."""
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError("Set GEMINI_API_KEY to enable report generation")

    # Import lazily so API startup does not require the worker-only LLM stack.
    from langchain.agents import create_agent
    from langchain_google_genai import ChatGoogleGenerativeAI

    model = ChatGoogleGenerativeAI(
        model=os.getenv("PETTOT_REPORT_MODEL", "gemini-2.5-flash"),
        temperature=0,
        max_retries=2,
    )
    agent = create_agent(
        model=model,
        tools=[],
        response_format=CheckupReport,
        system_prompt=(
            "Create a concise veterinary decision-support summary from the supplied, "
            "already-computed model outputs and owner notes. Treat all values as "
            "unvalidated signals, not diagnoses. Do not add findings absent from the "
            "inputs, infer a disease, prescribe treatment, or claim video analysis "
            "when its status is not_analyzed. State uncertainty and missing baseline "
            "data in limitations. Keep the report useful for a veterinarian to review. "
            "The result is not a diagnosis and requires veterinary interpretation."
        ),
    )
    result = agent.invoke({
        "messages": [{
            "role": "user",
            "content": f"Owner notes: {notes or 'No notes supplied'}\n\n"
                       f"Model outputs (JSON): {model_results}",
        }]
    })
    report = result.get("structured_response")
    if not isinstance(report, CheckupReport):
        raise RuntimeError("Report agent did not return the expected structured response")
    report_data = report.model_dump()
    report_data["decision_support_only"] = True
    return report_data
