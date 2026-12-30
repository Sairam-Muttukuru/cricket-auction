-- Cricket Auction Arena — Initial D1 (SQLite) Schema
-- Migration: 0001_initial_schema.sql
-- Monetary unit: whole Indian Rupees (INTEGER). Example: ₹20 L = 2000000, ₹100 Cr = 1000000000.

PRAGMA foreign_keys = ON;

-- 1. Accounts & profiles
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  platform_role TEXT NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  preferences_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Refresh token sessions (hashed tokens only — never store raw tokens)
CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

-- 2. Private auction rooms & membership
CREATE TABLE IF NOT EXISTS auction_rooms (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  host_user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'lobby'
    CHECK (status IN ('lobby', 'live', 'paused', 'completed', 'cancelled')),
  config_json TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  lineup_deadline_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_auction_rooms_host ON auction_rooms(host_user_id);
CREATE INDEX IF NOT EXISTS idx_auction_rooms_status ON auction_rooms(status);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  short_code TEXT NOT NULL,
  logo_url TEXT,
  initial_purse INTEGER NOT NULL CHECK (initial_purse >= 0),
  spent_amount INTEGER NOT NULL DEFAULT 0 CHECK (spent_amount >= 0 AND spent_amount <= initial_purse),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (room_id, owner_user_id),
  UNIQUE (room_id, short_code)
);

CREATE INDEX IF NOT EXISTS idx_teams_room ON teams(room_id);
CREATE INDEX IF NOT EXISTS idx_teams_owner ON teams(owner_user_id);

CREATE TABLE IF NOT EXISTS room_members (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_role TEXT NOT NULL DEFAULT 'owner' CHECK (room_role IN ('host', 'auctioneer', 'owner')),
  team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  ready_status INTEGER NOT NULL DEFAULT 0 CHECK (ready_status IN (0, 1)),
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id);
CREATE INDEX IF NOT EXISTS idx_room_members_room ON room_members(room_id);

-- 3. Player catalogue & room player pool
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  primary_role TEXT NOT NULL
    CHECK (primary_role IN ('batter', 'wicketkeeper', 'all_rounder', 'pace_bowler', 'spin_bowler')),
  batting_style TEXT CHECK (batting_style IN ('right_hand', 'left_hand')),
  bowling_style TEXT,
  base_price INTEGER NOT NULL CHECK (base_price > 0),
  image_ref TEXT,
  stats_json TEXT NOT NULL DEFAULT '{}',
  stats_source TEXT,
  stats_updated_at TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_players_role ON players(primary_role);
CREATE INDEX IF NOT EXISTS idx_players_country ON players(country);
CREATE INDEX IF NOT EXISTS idx_players_name ON players(name);

CREATE TABLE IF NOT EXISTS auction_players (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id),
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'nominated', 'sold', 'unsold', 'withdrawn')),
  custom_base_price INTEGER CHECK (custom_base_price IS NULL OR custom_base_price > 0),
  queue_order INTEGER,
  pool_group TEXT,
  withdrawn_reason TEXT,
  UNIQUE (room_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_auction_players_room_status ON auction_players(room_id, status);

-- 4. Lots, append-only bids, and team allocations
CREATE TABLE IF NOT EXISTS auction_lots (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id),
  lot_number INTEGER NOT NULL,
  round_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'nominated', 'open', 'sold', 'unsold', 'withdrawn', 'closed')),
  opening_price INTEGER NOT NULL CHECK (opening_price > 0),
  current_bid INTEGER CHECK (current_bid IS NULL OR current_bid > 0),
  highest_team_id TEXT REFERENCES teams(id),
  deadline_at TEXT,
  paused_remaining_ms INTEGER,
  sold_price INTEGER CHECK (sold_price IS NULL OR sold_price > 0),
  withdrawn_reason TEXT,
  opened_at TEXT,
  closed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (room_id, lot_number)
);

CREATE INDEX IF NOT EXISTS idx_auction_lots_room_status ON auction_lots(room_id, status);
CREATE INDEX IF NOT EXISTS idx_auction_lots_player ON auction_lots(room_id, player_id);

CREATE TABLE IF NOT EXISTS bids (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  lot_id TEXT NOT NULL REFERENCES auction_lots(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL CHECK (status IN ('accepted', 'rejected')),
  rejection_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_bids_lot ON bids(lot_id, created_at);
CREATE INDEX IF NOT EXISTS idx_bids_room ON bids(room_id, created_at);

-- Unique (room_id, player_id) enforces BR-07: a player can be sold only once per auction.
-- Unique lot_id ensures idempotent sale processing (retry cannot insert twice).
CREATE TABLE IF NOT EXISTS team_players (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id),
  player_id TEXT NOT NULL REFERENCES players(id),
  lot_id TEXT NOT NULL UNIQUE REFERENCES auction_lots(id),
  purchase_price INTEGER NOT NULL CHECK (purchase_price > 0),
  acquired_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (room_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_team_players_team ON team_players(team_id);
CREATE INDEX IF NOT EXISTS idx_team_players_room ON team_players(room_id);

-- 5. Lineups: Playing XI & Substitutes
CREATE TABLE IF NOT EXISTS team_lineups (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  captain_player_id TEXT REFERENCES players(id),
  vice_captain_player_id TEXT REFERENCES players(id),
  submitted_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (room_id, team_id)
);

CREATE TABLE IF NOT EXISTS playing_xi (
  id TEXT PRIMARY KEY,
  lineup_id TEXT NOT NULL REFERENCES team_lineups(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id),
  batting_order INTEGER NOT NULL CHECK (batting_order BETWEEN 1 AND 11),
  role_assignment TEXT,
  UNIQUE (lineup_id, player_id),
  UNIQUE (lineup_id, batting_order)
);

CREATE TABLE IF NOT EXISTS substitutes (
  id TEXT PRIMARY KEY,
  lineup_id TEXT NOT NULL REFERENCES team_lineups(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id),
  substitute_order INTEGER NOT NULL CHECK (substitute_order BETWEEN 1 AND 8),
  UNIQUE (lineup_id, player_id),
  UNIQUE (lineup_id, substitute_order)
);

-- 6. Event history, notifications, and audit logs
CREATE TABLE IF NOT EXISTS auction_events (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_auction_events_room_time ON auction_events(room_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id TEXT REFERENCES auction_rooms(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, read_at, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  room_id TEXT REFERENCES auction_rooms(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_room_time ON audit_logs(room_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_time ON audit_logs(actor_id, created_at);
