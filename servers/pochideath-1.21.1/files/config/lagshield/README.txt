LagShield Configuration Folder
================================

lag_features.toml
  All module on/off toggles, fan curve, thresholds, etc.
  Edit this to control which LagShield features are active.

mob_spawns.json
  Per-mob spawn control. Generated automatically on first server start.
  Every EntityType registered in the game gets an entry.
  You can edit any value — changes take effect after /lagshield reload
  or a server restart.

  Fields per mob:
    enabled        — false = this mob never spawns naturally
    spawn_weight   — relative spawn weight (100 = vanilla default)
                     0 = never, 50 = half as often, 200 = double
    mob_cap        — max of this mob type per chunk
    group_size_min — minimum herd/pack size
    group_size_max — maximum herd/pack size (-1 = vanilla default)
    notes          — ignored by the mod, for your own comments

  Manual additions:
    Add any entry with a valid registry ID (e.g. "mymod:dragon")
    even if it wasn't detected during the initial scan.
