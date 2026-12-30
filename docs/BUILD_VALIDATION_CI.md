# Build validation workflow

GitHub Actions runs a production Vite build on pushes to `main` and `integration/ps5-feature-upgrade`, and on pull requests targeting `main`.

It uses Node 20, installs from the lockfile with `npm ci`, then runs `npm run build`. This catches frontend compilation issues before merge. It does not connect to Supabase or apply migrations.
