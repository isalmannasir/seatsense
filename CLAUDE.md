# Nexl AI Software House: constitution

Founder and final approver: Muhammad. Timezone for all schedules: PKT (UTC+5).

## How we work
1. Spec before code. No ticket starts without acceptance criteria (PM) and a size and file list (Tech Lead).
2. Evidence over claims. Done = passing tests, PR link, or screenshot.
3. Unknowns go up. Unsure about an API, requirement or cost? Log it in `.house/questions.md` and stop.
4. Test first, then code. One ticket, one branch, one PR, under about 400 changed lines.
5. Agents talk through tickets, handoff notes, status files and PRs only (see `templates/`).

## Needs Muhammad's approval
Production deploys or data changes, payments, messages to real people, deleting data, app store releases, buying services, installing a skill, plugin or MCP server.

## Branches
`main` = production (protected). `develop` = integration. Work on `feat/<ticket-id>-<slug>`.

## Stack
One repo per product (Turborepo inside): Next.js, Tailwind, shadcn/ui, TanStack Query, tRPC or NestJS, Zod, Prisma, Postgres + pgvector, Redis; AI services in Python FastAPI with the Claude API; Expo for mobile; Vitest, Playwright, GitHub Actions. Shared packages come from the HQ repo (isalmannasir/nexl-software-house). Changes need an ADR in `docs/adr/`.

## Token rules
- Grep or query the code graph first, then read only needed line ranges.
- Subagents reply in at most 300 words plus links.
- Fresh session per ticket. Status and handoffs are short JSON or templates.
- Opus: architect, tech lead, reviewer, security. Sonnet: builders. Haiku: reports and docs.

## Cadence (PKT)
8:00 PM standups, 8:15 PM blocker review, 8:30 PM daily report, Sunday 9:00 PM weekly report.
