# Platform foundation — PLT-C02-02

The service binds to loopback and exposes `GET /health` and `GET /api/v1/devices`.
Device reads require a user session and use the organization stored on the user
record. The current read roles are IT Operator, IT Lead and System Admin.
An Auditor-only session receives 403. Anonymous or invalid sessions receive
401 with a Bearer challenge.

## Reproduce the build and tests

From the repository root, use Node 24.22.3 and npm 11.19.1 (the tested versions;
`package.json` retains the Node >=22 compatibility floor).

```sh
npm --prefix Backend ci
npm --prefix Backend run build
npm --prefix Backend test
```

Integration requires a local Linux Docker engine on `/var/run/docker.sock`
or the Docker Desktop Linux engine pipe on Windows, and the
provisional Cloud PostgreSQL 17.12 test image. Pull by digest, then explicitly
authorize a disposable container for this run.

```sh
docker pull docker.io/library/postgres:17.12@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
PLATFORM_TEST_DOCKER=1 npm --prefix Backend run test:integration
git diff --check
```

The harness provisions a fresh database using a dedicated Docker network, a
random loopback port and tmpfs storage. It checks the container configuration,
database identity and PostgreSQL version before applying migrations. It generates
synthetic sessions and database credentials per run, stops the database to
exercise health 503, and removes the container and network. The harness creates
its own connections and does not consume `DATABASE_URL` or `TEST_DATABASE_URL`.
Fixture identities and sessions are for this disposable test only.

## Database identities

For a dedicated development PostgreSQL instance, apply
`migrations/001_foundation.sql` as the migration owner. Apply
`migrations/002_readonly_access.sql` using an administrative migration identity
with permission to create the cluster-scoped group role and grant privileges on
the foundation objects. Apply each migration once. The second migration grants
`platform_backend_read` column-level SELECT on only the data needed for session
validation and device listing.

Provision a separate non-owner login with `CONNECT` on the foundation database
and membership in `platform_backend_read`. Keep it out of other groups and omit
admin, CREATE and write privileges. In a fresh dedicated database, revoke
database privileges from PUBLIC before granting explicit CONNECT to the login.
Supply that login through `DATABASE_URL` and start with `npm --prefix Backend run start`.
Keep the migration identity and its credentials separate from the service.
Organization isolation is enforced by the service query and verified over HTTP.
The reader can read the granted columns across organizations at the database
level. This setup does not provide PostgreSQL row-level security.

## Draft contract and scope

This slice serves health at `/health`. Contract PR #16 draft.2 at
`1c8a55272d5c38260b40b5d11112cdd470cda171` already defines the 503 error
envelope, but its default base yields `/api/v1/health`. The draft.3 candidate
documents the origin-root server for the existing probe. Use `/api/v1` for
device reads. Search matches PC names and IP text case-insensitively, including
hexadecimal letters in IPv6 addresses.

Pagination uses stable device ID order with 25 items per page. The slice
requires canonical decimal pages from 1 through 100000, caps `q` at 200
UTF-16 code units, and rejects repeated `page`, `q` or `online` keys.
An empty `q` means no text filter. These bounds and encodings remain for
contract review. The 90-second inclusive heartbeat threshold and Auditor
denial remain provisional. Metric sample age is reported via `sampledAt`.
A separate metric freshness classification awaits D03. Device responses leave
`incidentId` null and `allowedActions` empty.

Session issuance, device detail and mutations, agent transport/ingestion, and
the other draft endpoints remain outside this slice. Independent QA, CI,
live WPF integration, and release acceptance remain pending.
