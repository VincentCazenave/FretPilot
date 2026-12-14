<p align="center">
  <img src="docs/fretpilot-logo.png" alt="FretPilot" width="120">
</p>

<h1 align="center">FretPilot</h1>

<p align="center">
  <b>An AI agent for logistics back-offices: operators ask about their shipments in plain language,<br>
  the agent answers with sourced figures and never acts without a human sign-off.</b>
</p>

<p align="center">
  Angular 22 · NestJS 12 · Claude API (tool use, streaming) · MCP server · Zod · TypeScript strict
</p>

<p align="center">
  <a href="#run-it-in-2-minutes-demo-mode">Run the demo</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#en-français">En français</a>
</p>

![Delay penalty computed and customer email drafted](docs/captures/3-penalite-brouillon.png)

> Proof of concept. Every carrier, customer and contract in it is fictitious demo data.

## The problem

In a freight forwarder's back-office, a simple question such as *"which shipments to Milan are late, and what do
we owe the customer?"* means opening the TMS, filtering, reading the tracking events, finding the contract's
penalty clause, doing the math and writing an email. Ten minutes, several screens, and room for mistakes.

FretPilot puts a chat next to the shipments table. The operator asks the question; the agent calls the business
API, does the math through typed tools, and prepares the email as a **draft that the operator validates**.

## What it demonstrates

| Topic | How |
|---|---|
| AI inside a business app | Angular chat wired to the API, answers streamed over SSE, tool calls shown live |
| Claude tool use | Hand-written agent loop in NestJS, 5 typed tools (Zod schemas), inputs validated before execution, step limit |
| No guessing | The system prompt forbids made-up figures: every number comes from a tool result, every shipment is cited by id |
| Human in the loop | All tools are read-only except one, which only creates an **email draft** waiting for the operator |
| MCP | `server/src/mcp.ts` exposes the same tools as an MCP server (read-only annotations) for Claude Desktop or Claude Code |
| Robustness | Typed API errors, refusals, missing credentials, max tool rounds, server-side model fallback |
| Offline demo | `FRETPILOT_MODE=demo`: real tools, scripted answers for 3 typical questions — runs without an API key |

## Architecture

```
web/  Angular 22 (standalone components, signals)
  │   shipments panel + chat panel
  │
  └── POST /api/chat ──── SSE ───►  server/  NestJS 12
                                      ├─ chat/claude-agent.ts      agent loop → Claude API (tool use, streaming)
                                      ├─ chat/demo-agent.ts        scripted answers, same tools (FRETPILOT_MODE=demo)
                                      ├─ tools/logistics-tools.ts  single source of truth for the tools (Zod)
                                      ├─ data/shipments.ts         fictitious shipments, events, contracts
                                      └─ mcp.ts                    MCP stdio server exposing the same tools
```

Tools: `search_shipments`, `get_shipment`, `compute_delay_penalty`, `carrier_kpis`, `prepare_email_draft`.

The tools are defined once and served twice: to the in-app agent and to any MCP client. The agent loop is written
by hand rather than delegated to a framework, so every tool call can be logged, validated and, for anything that
writes, held for a human.

## Run it in 2 minutes (demo mode)

Requirements: Node.js 22+.

```bash
# API, no key needed
cd server
npm install
npm run build
FRETPILOT_MODE=demo npm start        # http://localhost:3000

# Front-end, in a second terminal
cd web
npm install
npx ng serve                         # http://localhost:4200 (proxies /api to :3000)
```

On Windows PowerShell: `$env:FRETPILOT_MODE="demo"; npm start`.

### Live mode (real Claude agent)

```bash
cd server
export ANTHROPIC_API_KEY=...         # or: ant auth login
npm start
```

The key is read from the environment only; nothing is stored in the repository.

### Use the tools from Claude Desktop (MCP)

```json
{
  "mcpServers": {
    "fretpilot": { "command": "node", "args": ["<path>/server/dist/mcp.js"] }
  }
}
```

## Questions to try

The demo data and UI are in French, as the target users are French operators.

- « Quelles expéditions vers Milan sont en retard ? » — *Which shipments to Milan are late?*
- « Pourquoi la FP-48213 est en retard ? Calcule la pénalité et prépare un mail au client. » — *Why is FP-48213
  late? Compute the penalty and draft an email to the customer.*
- « Quel transporteur est le moins ponctuel ce mois-ci ? » — *Which carrier was least punctual this month?*
- « Quelles expéditions sont bloquées en douane, et pourquoi ? » — *Which shipments are held at customs, and why?*
  (live mode)

## Screenshots

| | |
|---|---|
| ![Home](docs/captures/1-accueil.png) | ![Late shipments to Milan](docs/captures/2-retards-milan.png) |
| ![Penalty and draft](docs/captures/3-penalite-brouillon.png) | ![Operator validation](docs/captures/4-validation.png) |

Screenshots taken in demo mode.

---

## En français

**FretPilot** est un POC d'agent IA pour back-office logistique : l'opérateur interroge ses expéditions en langage
naturel depuis une app Angular. L'agent (Claude) ne devine rien : il appelle les outils métier de l'API NestJS
(recherche d'expéditions, détail, calcul de pénalité de retard, KPI transporteurs) et répond avec des chiffres
sourcés. Le seul outil d'écriture crée un **brouillon de mail** que l'opérateur doit valider. Les mêmes outils sont
exposés en **serveur MCP**, utilisables depuis Claude Desktop ou Claude Code.

- Mode démo sans clé : `FRETPILOT_MODE=demo npm start` dans `server/`, puis `npx ng serve` dans `web/`.
- Mode live : `ANTHROPIC_API_KEY` (ou `ant auth login`), puis `npm start`.
- Données 100 % fictives.

---

**Vincent Cazenave** · Freelance Angular / Node.js developer · Generative AI & agents
