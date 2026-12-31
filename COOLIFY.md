# Portfolio Studio on Coolify

The production application uses a separate, private PostgreSQL 18 resource in the same Coolify environment. Local development defaults to the file store. The deployment intentionally refuses to initialise an empty database from missing production files.

## Connect and migrate

1. Keep the existing application, the named `portfolio-data` volume at `/data`, and the public domain. Save a copy of the original volume before a planned migration. Use the Docker Compose build pack, branch `master`, file `/docker-compose.yml`.
2. Create a private PostgreSQL 18 resource on the same server, with initial database `portfolio` and no published port. Keep database administrator credentials separate. Add the contents of `database/init.sql` to its initialization scripts before first startup. Supply the application's generated `SERVICE_PASSWORD_64_STUDIODB` secret as the database's runtime-only variable `STUDIO_DB_PASSWORD`. Start PostgreSQL. The script creates a login that owns only the studio schema. Initialization scripts run on the first database startup only.
3. For the application, enable the destination's predefined network under Advanced. Set `STUDIO_DB_HOST` to the host from the database's internal URL, without scheme, credentials, port or path. Keep both generated passwords runtime-only. The original Studio login comes from the migrated password hash. Changing the bootstrap environment variable does not change the account. Do not share production credentials with previews.
4. Assign the application domain to the portfolio service, for example `https://portfolio.example.com:3000`, and set `PUBLIC_ORIGIN=https://portfolio.example.com`. Keep port 3000 internal. See the tunnel exception below.
5. Pause editing during the first deployment. In one transaction, the app reads the old live and draft content, revision, password hash and every processed upload. It checks each record before committing. `/data/studio/.private/postgres-id` then binds the installation to that database. The previous files stay in place and are never overwritten by the SQL backend.
6. Check Runtime Logs for the migration result. Confirm the homepage and both public photos match their pre-migration checksums. Confirm `/admin/` opens the login screen and `/api/state` requires authentication. The app checks PostgreSQL at `/healthz`.

## Cloudflare Tunnel with local HTTP ingress

When a trusted Cloudflare Tunnel delivers all requests to the same host’s HTTP proxy, set `TRUST_CLOUDFLARE_TUNNEL=true` and turn off the proxy’s HTTP redirect for this application. Keep the public origin and browser URL on HTTPS. The app reads Cloudflare’s original scheme from CF-Visitor, redirects HTTP page requests and rejects writes without HTTPS. Keep direct access to the origin restricted. For a normal HTTPS proxy, keep the setting false and enable HTTPS redirects in Coolify.

## Switching to the permanent domain

Point the new domain to the same server. In the **same application**, replace the service domain with `https://yourdomain.com:3000` and set `PUBLIC_ORIGIN` to `https://yourdomain.com`. Redeploy using the existing volume, verify HTTPS and sign back in at `/admin/`. Test the public homepage and a draft before retiring the temporary address. The portfolio uses relative links, so editing the source or moving uploads is unnecessary. If you want the temporary hostname to forward visitors, configure a redirect at the proxy.

## Persistence and recovery

- PostgreSQL stores published content, drafts, the Studio password hash and all uploaded WebP files. The bundled default landscape stays in the application image. Sessions stay in memory. Use one application instance.
- Use the database's Backups tab to schedule private, encrypted off-server backups of `portfolio`. Test restoration on an isolated resource. Preserve the application volume, original photos and Coolify secrets separately. The file copy is frozen at migration time. It is not a current backup.
- For a restore, pause edits, stop the application, recreate the studio role if necessary and restore the database with the same schema ownership and installation ID. Check the connection variables and logs before serving traffic. Never delete a volume or remove the installation marker to fix a connection error.
- For immediate rollback before any new edits, deploy the previous file-backed release with its original volume. After new edits, restore or recover PostgreSQL instead of reverting to stale data. A new empty production volume requires a deliberate initial import from an existing Studio file store or a restored database.
- Run `npm ci` and `npm test` locally. For the migration suite use an isolated disposable PostgreSQL 18 database called `portfolio_migration_test`. Provision the role with `database/init.sql`, supply PGHOST, PGPORT, PGDATABASE, PGUSER and PGPASSWORD, then run `TEST_MIGRATION=1 npm test`. Never run the suite on a live database.
