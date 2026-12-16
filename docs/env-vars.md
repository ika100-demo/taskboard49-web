# Environment variables

Configuration is read exclusively from environment variables. Defaults below are the application defaults. The deployed values are set per environment in the system's gitops-app repo (`system.yaml`: a component's `env`, and `replicas`, `resources` under `instances.<env>`).

## Core

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port the server listens on. |
| `NODE_ENV` | `production` (in the image) | Node environment. |

## Task API

| Variable | Default | Description |
|---|---|---|
| `TASK_API_URL` | _(none; required)_ | Base URL of the task API. Server only, never `NEXT_PUBLIC_`: it is never entered by the person nor sent to the browser. Read when each request is made, not at build time. The cluster value is `http://taskboard49-api`, set by the gitops repo. When unset, the page shows "Tasks are unavailable right now. Please try again." |

## Observability

| Variable | Default | Description |
|---|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | _(unset — tracing disabled)_ | OTLP endpoint; when set, `instrumentation.ts` enables OpenTelemetry tracing. |
| `OTEL_SERVICE_NAME` | `taskboard49-web` | Service name reported in traces. |

## Public (browser-exposed)

Variables prefixed `NEXT_PUBLIC_` are inlined into the client bundle at build time. Never put secrets in them.
