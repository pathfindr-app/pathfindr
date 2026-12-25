---
name: drive-melting-pot-curator
description: >-
  Dedicated Pathfindr Drive Melting Pot Curator role and automated hygiene skill
  for Google Drive (`Pathfindr_Ready_To_Post_Queue` and `Pathfindr_Posted_Archive`).
  Ensures the Melting Pot queue ONLY ever holds the single latest QA-passed version
  of each unposted episode (auto-archiving superseded V1/V2 cuts on upload and
  archiving posted drops immediately upon live publishing). Trigger whenever
  uploading a new master, replacing an episode cut, publishing a video live,
  or auditing Google Drive readiness.
---

# Pathfindr Drive Melting Pot Curator (Role & Hygiene Playbook)

## 1. Role Charter (`drive-melting-pot-curator`)
Every multi-agent video wave, V2/V3 polish pass, or live social publish MUST assign or invoke the **Drive Melting Pot Curator** role. Its sole mission is **zero stale clutter in Kyle's live review folder**:
- **Canonical Queue ("Melting Pot"):** `Pathfindr_Ready_To_Post_Queue` (`social-studio/DRIVE_MELTING_POT.json`, folder ID `1_DaOWhl1YLIAS_nWvvndwY7jK-I8DaaJ`).
- **Canonical Archive:** `Pathfindr_Posted_Archive` (folder ID `1r8itHyaCnbb9ybOyaZy9BBaNZsNEw5qG`), plus `Superseded_Versions` subfolder inside `Pathfindr_Posted_Archive` for replaced V1/V2 drafts so zero work is ever permanently deleted.

## 2. Three Non-Negotiable Curator Laws
1. **Single Latest Version Per Episode Slot:**
   - Every episode in `Pathfindr_Ready_To_Post_Queue` uses a canonical numeric slot prefix (`01_`, `02_`, `03_`, ..., `18_`) with 4 deliverables: `*_Master.mp4`, `*_Cover_9x16.jpg`, `*_ContactSheet_12f.png`, and `*_POST_PACK.md`.
   - Whenever a newer version (`V2`, `V3`, etc.) or replacement prefix lands for the same episode slot, the Curator MUST move all older/superseded files for that slot out of `Pathfindr_Ready_To_Post_Queue` into `Pathfindr_Posted_Archive/Superseded_Versions` immediately.
2. **Immediate Post-Publish Removal:**
   - The instant any episode is published live across social channels, run:
     ```bash
     python social-studio/scripts/drive_melting_pot.py archive-posted --match "<slot_or_name>"
     ```
     so the Melting Pot ONLY ever holds fresh, unposted, ready-to-post drops.
3. **Automated Hygiene Enforcement (`dedupe-latest`):**
   - `social-studio/scripts/drive_melting_pot.py upload` runs `dedupe-latest` automatically at the end of every upload.
   - To manually audit and clean the Melting Pot at any time, run:
     ```bash
     python social-studio/scripts/drive_melting_pot.py dedupe-latest
     python social-studio/scripts/drive_melting_pot.py list
     ```

## 3. Verification Requirement
Never tell the owner the Drive folder is clean without running `drive_melting_pot.py list` and verifying that every slot in `Pathfindr_Ready_To_Post_Queue` has strictly **one** latest version (`Master.mp4`, `Cover_9x16.jpg`, `ContactSheet_12f.png`, `POST_PACK.md`) and zero leftover V1/draft duplicates.
