BEGIN;
CREATE TABLE organizations (id text PRIMARY KEY);
CREATE TABLE users (id text PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id), username text NOT NULL, display_name text NOT NULL, active boolean NOT NULL DEFAULT true, UNIQUE(organization_id,username), UNIQUE(organization_id,id));
CREATE TABLE user_roles (user_id text NOT NULL REFERENCES users(id), role text NOT NULL CHECK(role IN ('System Admin','IT Lead','IT Operator','Auditor')), PRIMARY KEY(user_id,role));
CREATE TABLE user_sessions (token_sha256 text PRIMARY KEY CHECK(token_sha256 ~ '^[0-9a-f]{64}$'), user_id text NOT NULL REFERENCES users(id), expires_at timestamptz NOT NULL, revoked_at timestamptz);
CREATE TABLE devices (id text PRIMARY KEY, organization_id text NOT NULL REFERENCES organizations(id), group_id text, pc_name text NOT NULL, ip inet NOT NULL, last_seen_at timestamptz, UNIQUE(organization_id,id));
CREATE TABLE metric_samples (device_id text NOT NULL REFERENCES devices(id), sample_id text NOT NULL, sampled_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now(), cpu_pct double precision CHECK(cpu_pct BETWEEN 0 AND 100), ram_pct double precision CHECK(ram_pct BETWEEN 0 AND 100), disk_pct double precision CHECK(disk_pct BETWEEN 0 AND 100), app_health text NOT NULL CHECK(app_health IN ('healthy','unhealthy','unknown')), PRIMARY KEY(device_id,sample_id));
CREATE INDEX metrics_latest_idx ON metric_samples(device_id,sampled_at DESC,sample_id DESC);
COMMIT;
