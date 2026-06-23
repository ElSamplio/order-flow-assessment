# OrderFlow — Take-home Assessment

Backend serverless for order lifecycle management on AWS.

All application code and infrastructure live in [`orderflow-backend/`](orderflow-backend/README.md).

## Quick start

```bash
cd orderflow-backend
cp .env.example .env   # fill credentials + region
npm install
npm run deploy
```

Then follow [orderflow-backend/README.md](orderflow-backend/README.md) for DB init, test users, and E2E verification.

## Stack at a glance

- **IaC:** AWS CDK (TypeScript)
- **Runtime:** Node.js 20 Lambda
- **Data:** PostgreSQL RDS (private)
- **Auth:** Cognito + JWT
- **Async:** SQS + EventBridge

## Repository layout

```
orderflow-backend/
├── bin/              CDK entry point
├── lib/constructs/   Infrastructure modules (network, auth, database, compute)
├── src/handlers/     Lambda handlers (API + workers + cron)
├── src/shared/       DB, auth, repositories, types
├── src/scripts/      schema.sql + init-db Lambda
└── docs/ADR.md       Architecture Decision Record
```
