# ZeroDB Vercel Integration

> Add vector search and AI memory to any Vercel project in one click.

## What it does

The ZeroDB Vercel Integration:

1. Provisions a ZeroDB project automatically when you add the integration
2. Injects `ZERODB_API_KEY`, `ZERODB_URL`, and `ZERODB_PROJECT_ID` as environment variables into your Vercel project
3. Works across all environments: Production, Preview, and Development

Your Next.js (or any other Vercel-hosted app) can immediately use ZeroDB for:
- **Semantic search** — vector similarity search over your data
- **AI memory** — persistent memory for LLM agents
- **File storage** — S3-compatible object storage with metadata

## Install

### From Vercel Marketplace

> **Coming soon** — the integration is pending Vercel marketplace review.
> [Join the waitlist](https://ainative.studio) to be notified.

### Manual Setup

If you want to connect ZeroDB to a Vercel project manually:

```bash
# 1. Get your ZeroDB API key
# Sign up at https://ainative.studio and create an API key

# 2. Add environment variables to your Vercel project
vercel env add ZERODB_API_KEY production
vercel env add ZERODB_URL production
vercel env add ZERODB_PROJECT_ID production
```

## Usage in your Vercel app

Once the integration is installed, your environment variables are set automatically.

```ts
// lib/zerodb.ts
const ZERODB_URL = process.env.ZERODB_URL!;
const ZERODB_API_KEY = process.env.ZERODB_API_KEY!;
const ZERODB_PROJECT_ID = process.env.ZERODB_PROJECT_ID!;

// Semantic search
// Vector routes are project-scoped. The flat /api/v1/public/vectors/search
// path does not exist (404 against a 404 control), so the project id is
// required — it is injected alongside the other two vars by the integration.
export async function search(queryEmbedding: number[], topK = 5) {
  const url = `${ZERODB_URL}/api/v1/public/zerodb/${ZERODB_PROJECT_ID}/database/vectors/search`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ZERODB_API_KEY}`,
    },
    body: JSON.stringify({ query_vector: queryEmbedding, top_k: topK }),
  });
  return res.json();
}

// Store a memory
export async function remember(content: string, agentId: string) {
  const res = await fetch(`${ZERODB_URL}/api/v1/public/memory/v2/remember`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ZERODB_API_KEY}`,
    },
    body: JSON.stringify({ content, agent_id: agentId }),
  });
  return res.json();
}
```

## Environment Variables Injected

| Variable | Description |
|----------|-------------|
| `ZERODB_API_KEY` | Your project API key (encrypted) |
| `ZERODB_URL` | ZeroDB API base URL |
| `ZERODB_PROJECT_ID` | Your ZeroDB project identifier |

## For Migrating from Supabase pgvector

If you're migrating from Supabase, use our drop-in adapter:

```bash
npm install @ainative/zerodb-supabase-adapter
```

```ts
import { createZeroDBClient } from '@ainative/zerodb-supabase-adapter'

// Replace createClient() with this — same API
const supabase = createZeroDBClient({ apiKey: process.env.ZERODB_API_KEY! })

// All your existing match_documents calls work unchanged
const { data } = await supabase.rpc('match_documents', { query_embedding, match_count: 5 })
```

## Architecture

```
User clicks "Add ZeroDB" on Vercel
  → Vercel redirects to /api/integration/install?code=...
  → Integration exchanges code for Vercel OAuth token
  → ZeroDB project provisioned via AINative API
  → ZERODB_API_KEY + ZERODB_URL injected as Vercel env vars
  → User redirected back to Vercel dashboard
```

## Development

```bash
npm install
npm run dev       # localhost:3000
npm test          # run test suite
npm run build     # production build
```

## License

MIT — [AINative Studio](https://ainative.studio)
