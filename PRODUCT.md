# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two consumer-facing user types plus an operator role:
- Individuals who need mandatory Brazilian occupational-safety (NR) certification courses for work.
- Companies (B2B) that buy training vouchers in bulk and manage which employees use them.
- Platform admin who manages the course catalog and payment-gateway configuration.

## Product Purpose

Sell and deliver online safety-training (NR — Normas Regulamentadoras) courses with certification: catalog browsing, purchase/voucher activation, an in-browser classroom with progress tracking, certificate issuance, and public certificate validation.

## Positioning

A white-label training/certification platform: the same core product (catalog, voucher/purchase flow, classroom, certificates, B2B dashboard, admin panel) is licensed to multiple companies under different consumer-facing brands, rather than building one product per client. This deployment is the "riscØ" / "RiscoZero" client brand.

## Operating Context

Brazilian workplace-safety (NR) training context. Individual learners buy or redeem a voucher and complete a course in a classroom flow with screen-time logging. B2B companies purchase vouchers in bulk and manage students/vouchers from a dashboard. On completion, a certificate is issued and can be checked for authenticity by a third party (employer, auditor) via a public validator page. Payment is via Mercado Pago (primary) or PagBank (alternative).

## Capabilities and Constraints

- Frontend: React + Vite + Tailwind + shadcn/ui components.
- Backend (out of scope for this rebrand pass): Node + Fastify + Prisma + SQLite.
- JWT auth (login/register), dynamic course catalog via API, simulated purchase/voucher activation, B2B dashboard for students/vouchers, classroom screen-time tracking, simulated certificate issuance, admin panel with protected routes and payment-gateway credential settings.

## Brand Commitments

This deployment is the **riscØ** / **RiscoZero** client brand — tagline "Aprendizado e Segurança". This repo hosts multiple client brands as separate git branches on the same codebase (see sibling brand "SafeTrain"); each branch/instance gets its own identity but never its own fork of the product.

Brand assets on hand for this instance (user-provided, 2026-08-28):
- `icone.jpeg` — a circular segmented gauge/warning-light ring crossed by a diagonal slash, glowing orange on a near-black background. Used as the compact mark/favicon source.
- `logo.jpeg` — the same icon above the wordmark "riscØ" (bold white condensed type, stylized slashed zero) with tagline "APRENDIZADO E SEGURANÇA" beneath. Palette: near-black/charcoal background, vivid orange/amber glow as the dominant accent, white text.

Confirmed with user: replace "SafeTrain" with "riscØ" / "RiscoZero" everywhere visible on the frontend (nav, page titles/meta, certificate UI, admin panel, footer). Backend-generated content (certificate PDF template, transactional emails, seed data such as `admin@safetrain.com`) is explicitly out of scope for this pass.

## Evidence on Hand

- [icone.jpeg](icone.jpeg), [logo.jpeg](logo.jpeg) — the new brand identity to apply, provided directly by the user.
- No other RiscoZero-specific marketing copy, testimonials, or legal/company text was provided; none should be invented.

## Product Principles

1. Same underlying training/certification product across every client brand — only identity (name, logo, palette) changes per instance, never function or flow.
2. Compliance-oriented safety training demands institutional trust: a clean, legible dark theme carrying a commanding brand accent, not a playful one.
3. Colors and marks always trace back to the client's provided brand images; never invent a client's palette from scratch.
4. This rebrand touches only what end users see on the frontend; backend/legal/certificate content is a separate, explicitly-scoped decision.
