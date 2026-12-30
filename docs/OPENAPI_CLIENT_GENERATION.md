# OpenAPI Client Generation

This repository now generates a publishable TypeScript API client package:

- Package: `@kaonis/woly-client`
- Source location: `packages/woly-client`
- Generated from:
  - `apps/cnc` OpenAPI spec
  - `apps/node-agent` OpenAPI spec

## Local Generation

From repository root:

```bash
# Export only specs
npm run openapi:export

# Full generation (export + codegen)
npm run client:generate

# Full package build (generation + tsc)
npm run client:build

# Verify external-consumer types and client runtime behavior
npm run client:consumer-typecheck
```

The build regenerates the specs and sources, clears `dist`, and compiles the package.
[openapi-typescript](https://openapi-ts.dev/) generates the schema and operation
types. The package's compatibility layer generates the existing service classes
and retains the per-API `OpenAPI` configuration, `CancelablePromise`, and
`ApiError` behavior.

## Publishing

Manual workflow:

```bash
gh workflow run publish-client.yml --ref master -f dry-run=true
```

Or locally:

```bash
npm run client:publish
```

The local publish script runs `client:consumer-typecheck` first, which rebuilds
the package and verifies the consumer compile and runtime fixtures before publish.

## Mobile App Consumption

The mobile app (`kaonis/woly`) can consume the generated package directly:

```bash
npm install @kaonis/woly-client
```

Then import generated clients:

```ts
import { CncApi, NodeAgentApi } from '@kaonis/woly-client';
```
