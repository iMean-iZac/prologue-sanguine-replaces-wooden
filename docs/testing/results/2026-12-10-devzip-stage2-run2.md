# Test round: 2026-12-10, dev zip stage 2 (watch-log in dev builds), run 2

- **Tester:** me
- **Mod commit / build:** PR 8 CI dev zip (6d1a848, dev tools `pbz-test-round-page-skill` v1.2.1)
- **Game build:** Steam
- **PBZModLoader version:** 2.2.0 (KintaroModding)
- **Saves used:** Wooden Sanguine save

## Results

Recheck of D-4 from [run 1](2026-12-10-devzip-stage2-run1.md), after `Unblock-File .\watch-log.ps1`.

| ID | Result | Notes |
| --- | --- | --- |
| D-4 `-Mod prologue-sanguine-replaces-wooden` | pass | started line on dark blue, `settings: registered` on dark magenta |
| D-4 `-Mod prologue-sanguine-replaces-wooden.` (trailing dot) | pass | dot ignored, same colours |
| D-4 wrong mod name | pass | yellow "No folder named ..." warning listing the mod folders |

**Verdict:** PASSED
