# Pathfindr Skunkworks Lane

Mandatory lane context for the **Skunkworks** creative R&D sidebar project (`skunkworks/`).

- **Primary Skills:** Activate `skunkworks-lab` for all isolated R&D prototypes and Blender experiments; pair with `pathfindr-editorial-design` (`@alcrego_` Photon × Pathfindr typography), `social-content-studio` (when exporting vertical social reels/fly-throughs), `leda-sky-dispatches`, or `pathfindr-vintage-relief` (for 3D relief R&D).
- **Sandbox Rule:** Keep all code and experimental assets strictly inside `skunkworks/<experiment>/` (and `output/skunkworks-*/`). Never modify production `/heavens/`, `/prints/`, or `/api/` files until Kyle explicitly approves graduation to Product.
- **Lookdev Standard:** Blender 4.2.3 LTS (`BLENDER_EEVEE_NEXT` on `kylepc` RTX 3070), emissive precision, volumetrics, shallow DoF, `AgX`, Compositor `FOG_GLOW` bloom + subtle chromatic aberration (`0.0055`), and mandatory `--preview-only` visual inspection before full frame renders.
- **Deliverables:** Always test mobile/desktop via Tailscale URLs (`https://kylepc.tail276c7c.ts.net:<port>`) or isolated Vercel Preview URLs. Never show `6/20/91` in demos.
- **Team Memory:** Cold-start by reading `HQ.md` + `lanes/skunkworks/STATE.md` via `team-memory-sync`. Park any cross-lane ideas (e.g., a social hook or product bug discovered mid-experiment) in `INBOX.md` instead of derailing the current thread.
