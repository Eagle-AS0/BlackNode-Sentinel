# Detection (ML) Engine — rule baseline v2

FastAPI service (port **8000**) that classifies payloads for the backend when `ENABLE_ML_DETECTION=true`.

> **Honest status:** there is **no trained model** in this repo. `/health` and `/api/model/status` report `trained_model_loaded: false`, `detector_type: rule_based_baseline`, `model_version: rules-2.0.0`. What runs is a deterministic weighted-regex classifier (word boundaries, per-class weights) — a defensible baseline and benchmark for a future trained model. See [`../docs/ML_ENGINE.md`](../docs/ML_ENGINE.md).

## Run
```bash
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
# or: docker compose --profile ml up --build ml-engine
```

## API
- `GET /health` → `{status, service, model_version, detector_type, trained_model_loaded}`
- `GET /api/model/status` → baseline metadata + note
- `POST /api/classify` `{method,path,parameter,value,userAgent}` →
  `{threat_score, attack_type, is_malicious, confidence, details{sql_score,xss_score,cmd_score,path_score,encoding_score,length,special_chars}, model_version}`

`attack_type ∈ sql_injection|xss|command_injection|path_traversal|suspicious` (backend enum subset).

**Service auth:** set `ML_ENGINE_SHARED_SECRET` (same value on backend + engine) — all routes except `/health` then require header `X-Internal-Secret`. The backend sends it automatically when configured. Without it the service is open (local dev only).

## Tests
```bash
python -m unittest discover -s tests   # classification incl. benign false-positive cases
```

Backend integration: `ML_ENGINE_URL`, `ENABLE_ML_DETECTION=true`. The backend degrades gracefully when this service is down — rule-based detection continues.
