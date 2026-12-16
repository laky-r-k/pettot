"""Generate a structured, reviewable summary from stored model outputs."""
import os
from typing import Any

from pydantic import BaseModel, Field


class CheckupReport(BaseModel):
    summary: str
    observations: list[str] = Field(default_factory=list)
    follow_up: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    media_issues: list[str] = Field(default_factory=list)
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
        model=os.getenv("PETTOT_REPORT_MODEL", "gemini-3.5-flash-lite"),
        max_retries=2,
    )
    agent = create_agent(
        model=model,
        tools=[],
        response_format=CheckupReport,
        system_prompt=(
            "Summarize only the supplied owner notes and already-computed model outputs "
            "for a veterinarian to review. Do not infer causes, add findings, diagnose, "
            "prescribe, or recommend monitoring intervals or treatment. Do not expose "
            "internal status strings, JSON field names, or model class names in prose. "
            "Translate available model signals into concise, attributed observations. "
            "Mention missing images and unanalysed video plainly when relevant. The "
            "outputs are unvalidated decision-support signals, not a diagnosis."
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
    media_issues = []
    labels = {
        "face": "Face image",
        "incision": "Current incision image",
        "walking_video": "Walking video",
    }
    for media_type, label in labels.items():
        result = model_results.get(media_type, {})
        if result.get("status") == "media_not_found":
            media_issues.append(f"{label} not found; its analysis was skipped.")
        if result.get("status") == "baseline_media_not_found":
            media_issues.append("Baseline incision image not found; incision comparison was skipped.")
    report_data["media_issues"] = media_issues
    summary_parts = ["Daily checkup report is ready for veterinarian review."]

    face = model_results.get("face", {})
    face_output = face.get("result", {})
    if face.get("status") == "media_not_found":
        summary_parts.append("Face image was not found, so face analysis was skipped.")
    elif face.get("status") == "completed":
        face_signal = face_output.get("triage_color") or face_output.get("triage_status")
        if face_signal:
            summary_parts.append(f"Face analysis returned a {face_signal} review signal.")

    incision = model_results.get("incision", {})
    incision_output = incision.get("result", {})
    if incision.get("status") == "media_not_found":
        summary_parts.append("Current incision image was not found, so incision analysis was skipped.")
    elif incision.get("status") == "baseline_media_not_found":
        summary_parts.append("Incision comparison was skipped because the baseline image was not found.")
    elif incision.get("status") == "baseline_only":
        summary_parts.append("Incision comparison was unavailable because no earlier baseline image exists.")
    elif incision.get("status") == "completed":
        incision_signal = incision_output.get("triage_color") or incision_output.get("triage_label")
        if incision_signal:
            summary_parts.append(f"Incision comparison returned a {incision_signal} review signal.")

    video = model_results.get("walking_video", {})
    if video.get("status") == "media_not_found":
        summary_parts.append("Walking video was not found.")
    elif video.get("status") == "not_analyzed":
        summary_parts.append("Walking video was not analyzed.")

    report_data["summary"] = " ".join(summary_parts)
    # Follow-up text is deliberately fixed to avoid model-generated care advice.
    report_data["follow_up"] = ["Have a veterinarian review these observations and model outputs."]
    report_data["decision_support_only"] = True
    return report_data
