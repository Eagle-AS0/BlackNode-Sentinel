"""BlackNode Sentinel ML-detection service.

Honest status: NO trained model is shipped. This service implements a deterministic,
weighted rule baseline (v2) with word-boundary patterns. The previous implementation
loaded a joblib model that was never used for inference and used substring matching
(`or` matched "color"); both issues are fixed/documented here and in docs/ML_ENGINE.md.
A trained model can replace `classify_threat` behind the same API once a labeled
dataset + evaluation harness exist (see roadmap).
"""
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field
import logging
import os
import re
from typing import Optional

logging.basicConfig(level=os.getenv('LOG_LEVEL', 'info').upper())
logger = logging.getLogger(__name__)

MODEL_VERSION = "rules-2.0.0"
SHARED_SECRET = os.getenv('ML_ENGINE_SHARED_SECRET', '')

app = FastAPI(title="BlackNode Sentinel - Detection Engine (rule baseline)")


class PayloadAnalysis(BaseModel):
    method: Optional[str] = Field(default=None, max_length=20)
    path: Optional[str] = Field(default=None, max_length=2000)
    parameter: Optional[str] = Field(default=None, max_length=200)
    value: Optional[str] = Field(default=None, max_length=5000)
    userAgent: Optional[str] = Field(default=None, max_length=500)


class ClassificationResponse(BaseModel):
    threat_score: float
    attack_type: str
    is_malicious: bool
    confidence: float
    details: dict
    model_version: str


@app.middleware("http")
async def require_shared_secret(request: Request, call_next):
    if SHARED_SECRET and request.url.path not in ("/health",):
        if request.headers.get("x-internal-secret") != SHARED_SECRET:
            raise HTTPException(status_code=401, detail="Unauthorized")
    return await call_next(request)


# Weighted regex patterns: (pattern, weight). Word boundaries avoid substring false positives.
SQL_PATTERNS = [
    (r"'\s*(or|and)\s+'?1'?\s*=\s*'?1", 1.0),
    (r"\bunion\b\s+(all\s+)?\bselect\b", 1.0),
    (r";\s*(drop|alter|truncate|delete\s+from|insert\s+into)\s+", 0.9),
    (r"\b(sleep|benchmark)\s*\(", 0.9),
    (r"information_schema", 0.8),
    (r"\bor\b\s+\d+\s*=\s*\d+", 0.8),
    (r"'\s*--", 0.5),
]
XSS_PATTERNS = [
    (r"<\s*script\b", 1.0),
    (r"on(error|load|click|mouseover)\s*=", 0.9),
    (r"javascript\s*:", 0.8),
    (r"<\s*(svg|iframe|img)\b[^>]*\bon\w+\s*=", 0.9),
    (r"document\s*\.\s*(cookie|write)", 0.7),
    (r"\beval\s*\(", 0.6),
]
CMD_PATTERNS = [
    (r"[;|&`]\s*(cat|ls|id|whoami|wget|curl|bash|sh|nc)\b", 1.0),
    (r"\$\([^)]+\)", 0.8),
    (r"/bin/(ba)?sh\b", 0.8),
    (r"\|\s*(cat|ls|id|whoami)\b", 0.9),
]
PATH_PATTERNS = [
    (r"(\.\./|\.\\)", 0.8),
    (r"%2e%2e(%2f|%5c|/|\\|%zz)", 0.9),
    (r"/etc/(passwd|shadow|hosts)", 1.0),
    (r"/proc/self", 0.8),
]


def _score(text: str, patterns) -> float:
    score = 0.0
    for pat, weight in patterns:
        if re.search(pat, text, re.IGNORECASE):
            score = max(score, weight) if score == 0 else min(1.0, score + weight * 0.25)
    return min(score, 1.0)


def extract_features(payload: PayloadAnalysis) -> dict:
    value = ((payload.value or "") + " " + (payload.path or "")).lower()
    decoded = value.replace("%2e%2e%2f", "../").replace("%2e%2e%5c", "..\\").replace("%2f", "/").replace("%5c", "\\")
    return {
        'sql_score': _score(decoded, SQL_PATTERNS),
        'xss_score': _score(decoded, XSS_PATTERNS),
        'cmd_score': _score(decoded, CMD_PATTERNS),
        'path_score': _score(decoded, PATH_PATTERNS),
        'encoding_score': 0.15 if ('%' in value or '&#' in value) else 0.0,
        'length': len(value),
        'special_chars': sum(1 for c in value if not c.isalnum() and c != ' ') / max(len(value), 1),
    }


def classify_threat(features: dict) -> tuple:
    scores = {
        'sql_injection': features['sql_score'],
        'xss': features['xss_score'],
        'command_injection': features['cmd_score'],
        'path_traversal': features['path_score'],
    }
    attack_type = max(scores, key=scores.get)
    top = scores[attack_type]
    second = sorted(scores.values())[-2] if len(scores) > 1 else 0.0
    threat_score = min(1.0, top * 0.9 + features['encoding_score'] + second * 0.05)
    if top <= 0:
        attack_type = 'suspicious'
        threat_score = features['encoding_score']
    is_malicious = top >= 0.7
    confidence = round(min(0.99, 0.55 + top * 0.44), 4) if is_malicious else round(max(0.5, 1.0 - threat_score), 4)
    return round(threat_score, 4), attack_type, is_malicious, confidence


@app.get("/health")
async def health():
    return {"status": "OK", "service": "Detection Engine", "model_version": MODEL_VERSION, "detector_type": "rule_based_baseline", "trained_model_loaded": False}


@app.post("/api/classify", response_model=ClassificationResponse)
async def classify(payload: PayloadAnalysis):
    try:
        features = extract_features(payload)
        threat_score, attack_type, is_malicious, confidence = classify_threat(features)
        logger.info(f"Payload classified - Type: {attack_type}, Score: {threat_score:.2f}")
        return ClassificationResponse(
            threat_score=threat_score, attack_type=attack_type, is_malicious=is_malicious,
            confidence=confidence, details=features, model_version=MODEL_VERSION,
        )
    except Exception as e:
        logger.error(f"Classification error: {e}")
        raise HTTPException(status_code=500, detail="Classification failed")


@app.get("/api/model/status")
async def model_status():
    return {
        "model_loaded": False,
        "trained_model_loaded": False,
        "detector_type": "rule_based_baseline",
        "model_version": MODEL_VERSION,
        "note": "No trained model is shipped; weighted regex baseline v2 is active. See docs/ML_ENGINE.md.",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
