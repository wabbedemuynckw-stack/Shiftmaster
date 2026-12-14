const { Pool } = require("pg");
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes("localhost") ? false : { rejectUnauthorized: false }
});
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS guild_settings (
      guild_id TEXT PRIMARY KEY,
      panel_channel_id TEXT,
      panel_message_id TEXT,
      log_channel_id TEXT,
      max_pauses INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS shifts (
      id BIGSERIAL PRIMARY KEY,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ended_at TIMESTAMPTZ,
      pause_started_at TIMESTAMPTZ,
      pause_seconds BIGINT NOT NULL DEFAULT 0,
      pauses_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS shifts_active_idx ON shifts(guild_id, user_id) WHERE ended_at IS NULL;
    CREATE INDEX IF NOT EXISTS shifts_leaderboard_idx ON shifts(guild_id, user_id, ended_at);
  `);
}
async function setting(guildId) {
  const r = await pool.query("SELECT * FROM guild_settings WHERE guild_id=$1", [guildId]);
  if (r.rowCount) return r.rows[0];
  const made = await pool.query("INSERT INTO guild_settings(guild_id) VALUES($1) RETURNING *", [guildId]);
  return made.rows[0];
}
module.exports = { pool, initDb, setting };
