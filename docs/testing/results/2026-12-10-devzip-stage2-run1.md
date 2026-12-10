# Test round: 2026-12-10, dev zip stage 2 (watch-log in dev builds)

- **Tester:** me
- **Mod commit / build:** PR 7 CI artifact `prologue-sanguine-replaces-wooden-dev-75b834b….zip` (mod `v1.1.0+art-probe.2`, dev tools `pbz-test-round-page-skill` v1.2.0)
- **Game build:** Steam
- **PBZModLoader version:** 2.2.0 (KintaroModding)
- **Mods Menu version:** 1.5.0 (from the log)
- **Saves used:** Wooden Sanguine save

## Results

Cases D-1 to D-6 were on the round's test page (dev zip download, manual install, watch-log run, follows the game, UEMM install, Send with the log).

| ID | Result | Notes |
| --- | --- | --- |
| D-1 Get the dev zip | pass | dev zip holds `ProjectPBZ/PBZModLoader/watch-log.ps1` and the mod; the `-ci-` zip has no tools |
| D-2 Install by hand | pass | |
| D-3 Run watch-log | pass | `.\watch-log.ps1` refused: "not digitally signed" (internet mark from the downloaded zip, RemoteSigned policy). The `-ExecutionPolicy Bypass` command works. Fix: `Unblock-File` tip (skill 1.2.1) |
| D-4 Follows the game | to confirm | "new log" bar shown at each start; `started (v1.1.0+art-probe.2` and `settings: registered` shown but without mod colours, because the command was typed as `-Mod prologue-sanguine-replaces-wooden.` (trailing dot copied from the step). Fix: skill 1.2.1 trims it and warns when no such mod folder exists; recheck pending |
| D-5 UEMM install | pass | UEMM puts `watch-log.ps1` next to `loader.log` |
| D-6 Send with the log | pass | summary and the log file `feature-stage_2-Dev_zip_with_watch_log-loader.log` (415 lines) both arrived; colours as D-4 |

**Verdict:** PASSED except D-4 colours (cause found, fixed in the dev tools, to recheck)

## Log excerpt

```text
[17:13:07.165] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] started (v1.1.0+art-probe.2, tick=1000ms): swap target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue, look target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue
[17:13:07.165] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings: registered with Mods Menu 1.5.0 (API 5): Enabled=true Look=true DamageScale=0.75 RebornPassiveTest=false
[17:13:07.165] [PBZMOD] ready loaded=1 failed=0
```
