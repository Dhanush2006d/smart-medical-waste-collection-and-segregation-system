from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional
import numpy as np

app = FastAPI(
    title="BioTrackRx Optional AI & Statistical Intelligence Service",
    description="Software-only experimental classification, moving-average + linear-regression forecasting, and anomaly scoring service.",
    version="1.0.0",
)

RULES = {
    "YELLOW": [
        "anatomical", "tissue", "organ", "soiled", "cotton", "bandage", "gauze",
        "blood", "medicine", "pharmaceutical", "cytotoxic", "culture", "lab", "linen"
    ],
    "RED": [
        "plastic", "tubing", "iv", "catheter", "urine bag", "syringe without needle",
        "vacutainer", "glove", "saline bottle", "recyclable"
    ],
    "WHITE": [
        "sharp", "needle", "scalpel", "blade", "lancet", "fixed needle", "trocar"
    ],
    "BLUE": [
        "glass", "vial", "ampoule", "slide", "implant", "prosthesis", "metallic"
    ],
}


class ClassifyRequest(BaseModel):
    waste_type: str = ""
    description: str = ""
    image_filename: Optional[str] = None


class SeriesPoint(BaseModel):
    date: str
    actualKg: float


class ForecastRequest(BaseModel):
    series: List[SeriesPoint]
    horizon_days: int = 7


@app.get("/health")
def health():
    return {"status": "ok", "service": "biotrackrx-ai-service", "mode": "experimental-software-only"}


@app.post("/classify")
def classify_waste(req: ClassifyRequest):
    text = f"{req.waste_type} {req.description} {req.image_filename or ''}".lower()
    scores = {}
    matched = {}
    for cat, kws in RULES.items():
        hits = [kw for kw in kws if kw in text]
        scores[cat] = len(hits)
        matched[cat] = hits

    if "cytotoxic" in text:
        return {
            "suggestedCategory": "YELLOW",
            "confidence": 0.92,
            "method": "AI_ASSISTED_EXPERIMENTAL",
            "isExperimental": True,
            "requiresHumanVerification": True,
            "matchedRules": ["Cytotoxic override -> YELLOW (BMW Rules 2016)"],
            "segregationInstructions": "Place in Yellow non-chlorinated bag.",
            "handlingRequirements": "Incineration / Plasma Pyrolysis. Human verification required.",
            "uncertaintyNote": "Experimental AI classifier output. Trained staff must verify."
        }

    best_cat = max(scores, key=lambda k: scores[k])
    best_score = scores[best_cat]
    if best_score == 0:
        return {
            "suggestedCategory": "YELLOW",
            "confidence": 0.35,
            "method": "AI_ASSISTED_EXPERIMENTAL",
            "isExperimental": True,
            "requiresHumanVerification": True,
            "matchedRules": ["No keyword match; conservative fallback"],
            "segregationInstructions": "Verify manually per BMW Rules 2016 Schedule I.",
            "handlingRequirements": "Trained human confirmation required before bagging.",
            "uncertaintyNote": "Low confidence experimental estimate."
        }

    conf = min(0.93, 0.62 + best_score * 0.08)
    return {
        "suggestedCategory": best_cat,
        "confidence": round(conf, 2),
        "method": "AI_ASSISTED_EXPERIMENTAL",
        "isExperimental": True,
        "requiresHumanVerification": True,
        "matchedRules": [f"Python AI keyword match: {k}" for k in matched[best_cat]],
        "segregationInstructions": f"Segregate into {best_cat} container per BMW Rules 2016.",
        "handlingRequirements": "Human verification mandatory prior to collection.",
        "uncertaintyNote": "Experimental classifier estimate; not a substitute for trained verification."
    }


@app.post("/forecast")
def forecast(req: ForecastRequest):
    values = np.array([p.actualKg for p in req.series], dtype=float)
    if len(values) == 0:
        return {"predictedKg": [0.0] * req.horizon_days, "slope": 0.0}
    x = np.arange(len(values))
    slope, intercept = np.polyfit(x, values, 1) if len(values) > 1 else (0.0, float(values[0]))
    moving_avg = float(np.mean(values[-min(7, len(values)):]))
    preds = []
    for k in range(1, req.horizon_days + 1):
        reg = intercept + slope * (len(values) - 1 + k)
        preds.append(round(max(0.0, 0.5 * reg + 0.5 * moving_avg), 2))
    return {"predictedKg": preds, "slope": round(float(slope), 3), "movingAverageKg": round(moving_avg, 2)}
