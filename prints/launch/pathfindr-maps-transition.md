# Pathfindr Maps — homepage and social transition draft

Prepared September 9, 2026. User subsequently authorized account renames; results below. No posts published or ads launched.

## Brand and routes
Primary identity: Pathfindr Maps. Photography and the game are distinct sections under Pathfindr.
- `/`: maps-led homepage with The Hawaiʻi Series, photography, game and creator bio.
- `/prints`: shop index; future geographic series belong here.
- `/prints/hawaii`: The Hawaiʻi Series, eight island designs with personal atlas and standalone choices. Existing `/prints/islands` remains compatible.
- `/photography`: original underwater portfolio; awaiting selected images, captions, credit and bio.
- `/game`: existing game, preserved at migration time from current production.

The running draft is http://127.0.0.1:4191. Its /game link redirects to the current live game; it is not yet a migrated game route. Print links use the existing local studio. Source files are under prints/site-draft, excluded from the current production release whitelist.

## Exact draft social copy
Display name: Pathfindr Maps
Short bio: Maps of places worth keeping. Explore the Hawaiʻi Series. Make your memories a personal atlas.
Expanded bio: Personal atlases and island maps, starting with the Hawaiʻi Series. Underwater photography and a game for people who love to explore.
Handle preference: @PathfindrMaps, subject to availability. Do not claim availability until checked.
Website: https://www.pathfindr.world — switch only when the new homepage is live.

Pinned introduction, publish after launch:
“Pathfindr is growing. Alongside the game, we’re making maps of the places that mean something to you. First up: the Hawaiʻi Series, with personal atlases and standalone island maps. Start with Maui, add your places, and make it yours. The game is staying, too.”

## Account inventory and reconciliation
- X: prior setup task “Sign up for social channels” recorded successful rename to @PathfindrGame. This is historical evidence, not a fresh authenticated check.
- Instagram and TikTok: account creation was requested in that task; exact current handles and access remain unverified. Do not invent profile links.
- Facebook/Instagram advertising: existing Meta campaign is paused. Preserve existing advertising account and performance history.
- Existing game config still links X /Pathfindr and Instagram /pathfindr, which conflict with the recorded X rename. Reconcile actual accounts before updating links.
- No Discord: user explicitly cancelled that direction.

## Maui local ad draft — NOT LAUNCHED
One focused ad rather than restarting the eight-island campaign.
Primary text: “The beach you always return to. Your favorite dinner spot. The place you call home. Make a personal atlas of Maui with the places and memories that matter to you.”
Headline: Your Maui. Your personal atlas.
Description: Choose your colors. Add your places. Keep your island close.
Destination: /prints/builder?island=maui&product=atlas&utm_source=meta&utm_medium=paid_social&utm_campaign=maui_local_launch&utm_content=personal_atlas
Creative: latest Maui personal atlas, plus a close crop showing clearly identified example memories. Never present invented customer testimonials as real.
Audience hypothesis: people in Maui, with copy about home and familiar places; test separately from visitors/off-island gift buyers. Platform location targeting is not proof of residence.
Proposed spending for review: $30 lifetime over five days, with the existing campaign remaining paused. No budget has been applied.
Measure: unique outbound clicks, actual visits, personalization completion, paid orders; exclude internal QA traffic. Do not relaunch until checkout and receipt flow work publicly.

## Release sequence
1. Complete owner map polish; retain reviews and exact production artwork by order UUID.
2. Stage from freshly verified current production, preserving the game and every required print function.
3. Deploy checkout correction, included digital downloads and Maui-only gate in a protected release; verify live quote and unpaid checkout creation/expiry without real spending.
4. Check Stripe webhook delivery and receipt/download with a controlled test environment. Receipt email delivery and Prodigi asset-processing completion remain distinct checks.
5. Enable Maui ordering only after prerequisites are satisfied; no change in this draft enables payments.
6. For homepage migration, copy the current production game entry to /game/index.html with root asset resolution, preserving deep links/auth callbacks and game state. Test auth, shared-route links, game assets and /prints APIs before promotion. Do not use the dirty local game checkout as the production baseline.
7. Replace photography/bio placeholders and finalize content before homepage publication.
8. Review account renames and the ad draft, then publish only the approved actions.

## Verified account updates — September 9
- Facebook Page 1356765257511815 already named Pathfindr Maps (Meta API verified).
- X display name changed to Pathfindr Maps and handle changed to @PathfindrMaps; settings navigation verified the saved handle.
- Instagram display name changed to Pathfindr Maps and username to @pathfindrmaps; Accounts Center verified both saved values.
- TikTok nickname changed to Pathfindr Maps and verified after refreshing the profile. Username stays @pathfindrgame: TikTok explicitly disallows another change until October 4, 2026. No workaround or automatic rename scheduled.
- Bios, profile images, posts, advertising and unrelated personal fields were not changed. Homepage draft links point at the verified accounts.

## Local validation
Homepage inspected at desktop and 390px phone width. Map assets loaded and all five primary routes returned expected 200/302 responses. /game remains a preview redirect to the existing live game. 38 commerce/funding/mail tests passed with the new live-Maui gate. No production deployment or payment activation this turn.

## Simplified homepage revision
Replaced the long homepage with “A world full of memories,” the owner-provided Maui/travel/adventure/cultural interests/nine years of professional underwater photography introduction, and a three-card stack. Cards switch by hover tabs, click, previous/next, keyboard or touch swipe; inactive panels are inert and hidden from assistive technology. A real screenshot was captured from the live Pathfindr visualizer in Oyama, Japan (September 9), saved as prints/site-draft/game-visualizer.png. Photography remains an explicit placeholder until original imagery is provided. Desktop layout, phone-width layout, loaded images, card click/keyboard cycling, and inactive-panel attributes checked. Local preview only.
