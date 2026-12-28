# BlackNode Sentinel — Documentation

Start here. The root [README](../README.md) is the project entry point; this index
organizes the engineering documentation.

## Getting started
- [README — quick start, features, agent example](../README.md)
- [DEPLOYMENT.md](DEPLOYMENT.md) — Docker, env vars, `run.sh`/`deploy.sh`, production notes
- [TROUBLESHOOTING.md](TROUBLESHOOTING.md) — common failures and fixes

## Architecture & data
- [ARCHITECTURE.md](ARCHITECTURE.md) — system, agent lifecycle, ingestion, detection, auth, tenancy, deployment, realtime (Mermaid)
- [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) — pointer to the maintained architecture doc
- [DATABASE.md](DATABASE.md) — every collection, field, index, relation, retention, backup guidance
- [assets/](assets/) — banner, architecture/workflow/detection/database diagrams

## Interfaces & integration
- [API.md](API.md) — every HTTP endpoint + Socket.IO events, with examples and errors
- [RASP_AGENT.md](RASP_AGENT.md) — agent install, middleware ordering, modes, limits
- [ML_ENGINE.md](ML_ENGINE.md) — detection service contract and honest model status
- Component READMEs: [backend](../backend/README.md) · [frontend](../frontend/README.md) · [agent](../agent/README.md) · [ml-engine](../ml-engine/README.md) · [demo-app](../demo-app/README.md)

## Security & quality
- [SECURITY_ASSESSMENT.md](SECURITY_ASSESSMENT.md) — findings, fixes, residual risks
- [SECURITY.md](SECURITY.md) — implemented security model summary
- [../SECURITY.md](../SECURITY.md) — vulnerability reporting policy
- [TESTING_STRATEGY.md](TESTING_STRATEGY.md) and [TESTING.md](TESTING.md) — test layers and commands
- [MASTER_PROJECT_AUDIT.md](MASTER_PROJECT_AUDIT.md) — verified findings tracker from the overhaul
- [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md) — priorities, blockers
- [FINAL_ENGINEERING_REPORT.md](FINAL_ENGINEERING_REPORT.md) — what was changed and test evidence
- [DOCUMENTATION_COMPLETION_REPORT.md](DOCUMENTATION_COMPLETION_REPORT.md) — this documentation pass

## Project meta
- [../CONTRIBUTING.md](../CONTRIBUTING.md) · [../CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) · [../LICENSE](../LICENSE) · [../CHANGELOG.md](../CHANGELOG.md)
