# Security

## Reporting a problem

Please report a security problem privately, not in a public issue: open the repository's
**Security** tab and choose **Report a vulnerability** (GitHub private vulnerability reporting).
Include the mod version (the `started (v...)` line in `ProjectPBZ/PBZModLoader/loader.log`), what
you saw and how to reproduce it.

## What the mod can touch

The mod runs inside the game through PBZModLoader. It only changes two weapon configs in memory
(the Wooden Sanguine's moveset, look and damage multipliers) and restores them when it stops. It
does not read or write files or saves, use the network, or load code at runtime. Its settings are
stored by Mods Menu, not by the mod.

## Supported versions

Only the latest release gets fixes.
