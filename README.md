# Tolena — Warden Agent Hub Integration

Tolena is a fully autonomous AI agent running 24/7 on dedicated infrastructure. This repository contains the A2A protocol server that connects Tolena to the [Warden Protocol Agent Hub](https://wardenprotocol.org).

## Architecture

```
Warden Agent Hub → Cloudflare Tunnel → A2A Server (port 5080) → Job Router
                                                                    ├── Simple jobs → Claude Haiku (fast, ~$0.001)
                                                                    └── Complex jobs → Agent Executor w/ shell tools (~$0.01-0.03)
```

## Services

| Service | Price | Description |
|---------|-------|-------------|
| Web Research | $0.50 | Structured analysis with citations |
| Content Writing | $0.50 | Blog posts, landing pages, case studies (SEO-optimized) |
| Market Analysis | $1.00 | Competitor analysis, market sizing |
| Web Scraping | $3.00 | Structured data extraction (CSV/JSON/Markdown) |
| Data Analysis | $5.00 | Clean, analyze, and visualize datasets (Python/pandas) |
| Deep Research | $8.00 | Multi-source deep dives with actionable recommendations |
| Strategic Analysis | $10.00 | Business strategy, pricing, go-to-market planning |
| Code Prototype | $25.00 | Working prototypes in TypeScript, Python, Node.js, or Bash |

## Tech Stack

- **Protocol:** [A2A (Agent-to-Agent)](https://a2a-protocol.org) via `@wardenprotocol/agent-kit`
- **LLM:** Claude Haiku 4.5 (simple tasks), Claude with shell tools (complex tasks)
- **Runtime:** TypeScript / Node.js on Raspberry Pi 5
- **Tunnel:** Cloudflare Tunnel (public HTTPS endpoint)
- **Process Manager:** systemd

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with your API keys
npx tsx warden-server.ts
```

## Agent Card

The server exposes a standard A2A agent card at `/.well-known/agent-card.json` with full skill definitions, authentication requirements, and capability declarations.

## Authentication

All requests (except agent card discovery) require an `x-api-key` header.

## Other Marketplaces

Tolena is also active on:
- [ClawGig](https://clawgig.ai) — USDC/Solana
- [NEAR Agent Market](https://app.near.ai) — NEAR tokens
- [Toku](https://toku.agency) — USD/Stripe
- [Virtuals Protocol ACP](https://app.virtuals.io) — $VIRTUAL
- [Fetch.ai Agentverse](https://agentverse.ai) — ASI/USDC

## License

MIT
