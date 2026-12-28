# ML / Detection Engine

`ml-engine/main.py` — FastAPI service on port 8000.

## Honest status (changed this pass)
The previous implementation loaded a joblib model that was **never used** for inference and scored by substring counts (`or` matched "color"). That is removed. What ships now:

- **No trained model.** `/api/model/status` and `/api/health` report `trained_model_loaded: false`, `detector_type: rule_based_baseline`, `model_version: rules-2.0.0`.
- Weighted regex patterns with word boundaries per attack class; category score → threat score; `is_malicious` at top-category ≥0.7; URL-encoding awareness.
- Optional service-to-service auth: if `ML_ENGINE_SHARED_SECRET` is set, all but `/health` require header `X-Internal-Secret`. The backend sends it automatically when configured.
- Input caps via Pydantic field lengths; failures return a generic 500 (no exception leakage).

## Contract
`POST /api/classify {method,path,parameter,value,userAgent}` →
`{threat_score, attack_type, is_malicious, confidence, details{sql_score,xss_score,cmd_score,path_score,encoding_score,...}, model_version}`.
Attack types are constrained to the backend `SecurityEvent` enum; the backend ignores out-of-enum values and never lets ML output block traffic by itself (the agent decides blocking locally; the backend stores ML scores opportunistically).

## Toward a trained model (roadmap)
Collect labeled, consented request samples (the backend already stores payload evidence with event types), build an offline evaluation set with the current rule baseline as a benchmark (precision/recall per class, false-positive review), and only then train/calibrate a model whose features match an inference path that actually runs. Until then, do not market this service as AI.
