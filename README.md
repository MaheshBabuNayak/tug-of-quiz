# Tug of Quiz

A real-time multiplayer tug-of-war quiz starter built with React, TypeScript, Express, Socket.IO and DynamoDB (AWS) with a persistent local JSON store for development.

## Requirements
- Node.js 20+
- npm 10+
- Optional AWS account and AWS CLI for DynamoDB deployment

## Quick start (local)
1. Copy `server/.env.example` to `server/.env`.
2. Copy `client/.env.example` to `client/.env`.
3. Install and run:
   ```bash
   npm install
   npm run install:all
   npm run dev
   ```
4. Open `http://localhost:5173`.
5. Admin: `http://localhost:5173/admin`
   - Default local credentials are configured in `server/.env.example`. Change them before sharing/deploying.
6. Create a game, upload questions or use the sample CSV in `sample-questions.csv`, then open the join URL on player phones.

The local store persists to `server/data/db.json`. It is intended for development/small demos, not multi-instance production.

## AWS DynamoDB mode
Set `STORAGE_DRIVER=dynamodb`, `AWS_REGION`, and `DYNAMODB_TABLE` in `server/.env`. Create a DynamoDB table with partition key `pk` (String) and sort key `sk` (String). The app stores game records, player records and question records in that table. Use an IAM role with least-privilege `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, and `BatchWriteItem` permissions for the table.

For a single-table deployment, enable on-demand billing initially. Configure AWS credentials through an instance/task role in production; avoid hardcoding access keys. Socket.IO requires a persistent server process (for example, a small EC2 instance or App Runner service with WebSocket support). For multi-instance deployments, add a Socket.IO Redis adapter and shared connection/session strategy before scaling horizontally.

## Environment
See `server/.env.example` and `client/.env.example`.

## Game rules implemented
- Exactly two teams; team capacity configurable from 1 to 5.
- Players join by game code and choose a team.
- Question order is shuffled independently per player.
- Correct answers score one point; incorrect answers score zero.
- Duplicate answers are rejected.
- Correct answers are never sent in player question payloads.
- Team scores and progress are computed on the server.
- Rope position is admin-only and derived from score difference.
- Game ends when all joined players finish all questions.
- Tie-break: higher score, then lower sum of player answering durations; otherwise draw.
- Player reconnects with a session token saved in browser local storage.

## Notes before production
This is a complete runnable MVP foundation, but production hardening is still required before public deployment: HTTPS, rate limiting/WAF, secure secret management, monitoring/backups, load testing, privacy policy, and a multi-instance Socket.IO adapter if horizontally scaled. The local JSON driver is single-process only. Do not expose the admin password or JWT secret in frontend environment variables.
