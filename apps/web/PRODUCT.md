# PRODUCT — Claude Atlas (web)

## Purpose
A local tool for one person to see, understand, search and tidy everything installed for Claude Code on their machine — skills, commands, agents, hooks, MCP servers, plugins (and the components inside them). Confirmed by the owner (17/12/2026): *"quản lý những gì đã cài, tác dụng, rồi nên xài cái gì lúc nào"* — "Notion + Raycast + Resource Manager", and *"quản lý những gì ĐÃ CÀI, không phải đi tìm thêm thứ để cài"*.

## Users and scene
- One owner, an artist-engineer developer in Vietnam, Vietnamese-first (writes Vietnamese, often casual), at a Mac laptop/desktop during working hours, usually in a lit room, jumping in between coding sessions to find "which installed skill fits this job" or to clean up.
- Secondary user: Claude itself (via CLI/skill), not this web surface.

## Jobs
1. Find the right installed capability by need, in Vietnamese (⌘K) — the most frequent job.
2. Understand one item: what it does, when to use / not use, how to invoke, which plugin it belongs to, usage, files.
3. See the whole inventory and what Claude actually sees (most skills show name-only in Claude's listing — "invisible").
4. Tidy: duplicates, never used, shadowed, broken, risky — proposals only (actions arrive in milestone 4).

## Mechanism / position
Reads the real machine read-only: plugin registry + official `claude plugin` CLI, transcripts (metadata only) for real usage and Claude's real skill listing, local EmbeddingGemma for meaning-search across Vietnamese↔English. Local only (127.0.0.1), no API key.

## Mode
Operate (task tool). Desktop web first (1280–1600 wide); must not break at 1024.

## Constraints and commitments
- Light theme (owner, 17/12). No violet/lavender (rejected as AI-default).
- Vietnamese UI copy; item names/invocations stay as-is (mono only for invocations, paths, data).
- Must surface: taste and UI skills findable; invisibility made obvious; every item one click from detail.
- Data truth: never invent counts/claims; labels say "ước tính" where estimated.

## Platform
web

## Stack
React 19 + Vite + Tailwind v4, served by the local Hono server.
