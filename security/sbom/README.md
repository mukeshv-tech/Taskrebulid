# TaskRebuild SBOM Generation (`security/sbom/`)

SBOMs are generated automatically by `.github/workflows/sbom.yml` using **Anchore Syft** (`anchore/sbom-action@v0`) in **CycloneDX JSON** format for:
- `render-backend/` (Python / `requirements.txt`)
- `taskrebuild/extension/` (Node.js / `package.json`)
- `web/` (Node.js / `package.json`)

Artifacts are retained for 90 days per build and linked to the exact `github.sha` and `github.run_id`.
