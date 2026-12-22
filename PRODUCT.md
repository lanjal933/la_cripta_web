# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Two audiences in equal measure (confirmed):
- **Players of the La Cripta Discord server** (Spanish-speaking, mostly Argentina, UTC-3). They arrive from a Discord link — often on a phone — to create a character with the guided wizard, check its status, and, once a DM approves it, read the shared world (map, factions, cities, lore). DMs use the panel to approve characters and close expeditions with rewards.
- **Newcomers who are not in the server yet.** The site has to make them understand what La Cripta is and want to join the Discord.

## Product Purpose
La Cripta is a D&D 5e (2014) community run as a **West Marches**: one persistent world shared by many tables, one-shots and expeditions, where what each group does changes places, factions and resources for everyone. The site is the community portal of Cripta20 (Discord bot + web + future VTT, one source of truth). Success: a newcomer joins the Discord; a player gets from "no character" to "approved and reading the world" without friction.

## Positioning
Not a single campaign site and not a generic VTT: a living, shared world whose state is changed by expeditions run from Discord, with characters, economy and rewards validated by a backend so nobody can cheat.

## Operating Context
- Expeditions are published and joined **in Discord** (bot buttons, Apollo-style); the web no longer has a public board.
- World pages (map, factions, cities, lore, games, market, guide) unlock only for accounts with an **approved Cripta character**; without one, the site offers character creation and the "VTT (próximamente)" teaser.
- Login is Discord OAuth. Currency is **blines**. Each character has a short ID ("DNI Cripta", e.g. `CR-7K3P9Q`).
- Static HTML pages with Tailwind CDN and `css/styles.css`; content lives under `content/` and `pages/`.

## Capabilities and Constraints
- Character creation wizard (race, class, background, languages, equipment) → saved draft → review by a DM.
- "Mis personajes", "Panel ADMIN" (approvals, roles).
- World gating is client-side on a static host: it hides navigation and page content, but the files remain publicly reachable (accepted for now).
- Undecided: VTT scope and launch date.

## Brand Commitments
- Name **La Cripta** and its logo. No star icons. Typography: Sora (headings), Instrument Serif italic (accent words), Inter (interface), Atkinson Hyperlegible (long reading). Rounded corners, pill buttons.
- **Violet** as the brand color (confirmed).
- **Dark and light modes**, both on neutral backgrounds (dark is a near-black); dark is the default (owner request, Dec 2026).
- Existing illustrations in `images/` keep being used (confirmed): home backgrounds (`inicio_pc.png`, `inicio_responsivo.png`), section covers, battlemaps, portraits.
- Voice: Rioplatense Spanish ("vos"), direct, a bit ominous.

## Evidence on Hand
- Real illustrations in `images/`; real world content in `content/` (cities, guides, adventures, minigames) and `pages/`.
- Community size counter on the home page.
- No testimonials, press or player quotes exist — do not fabricate them.

## Product Principles
1. The world is shared and persistent: show that actions have consequences.
2. Discord is home: every path ends in the server or comes from it.
3. Earn access: the deep world is a reward for an approved character, but newcomers still understand what they are missing.
4. Trust over spectacle: rules, economy and rewards are verifiable, not decorative.

## Accessibility & Inclusion
- Must work well on phones (arrivals from Discord links).
- Long lore must stay comfortable to read: no decorative faces for body text, sufficient contrast.
- Soft violet glows, gradients and a frosted navigation bar are part of the look (owner request, Dec 2026). Emoji icons stay unwanted.
