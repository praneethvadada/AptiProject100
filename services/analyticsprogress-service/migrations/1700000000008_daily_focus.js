/* R-08: the skills the day's warm-up leans to are fixed with the day, so the list does not change once the warm-up is done. */
exports.up = (pgm) => { pgm.sql('ALTER TABLE daily_plans ADD COLUMN warmup_focus text[];'); };
exports.down = (pgm) => { pgm.sql('ALTER TABLE daily_plans DROP COLUMN IF EXISTS warmup_focus;'); };
