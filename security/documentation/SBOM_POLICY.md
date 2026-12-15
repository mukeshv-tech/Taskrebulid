# TaskRebuild SBOM Policy

## Purpose

Maintain a repeatable inventory of software components detected in the
TaskRebuild source repository.

## Generation

The GitHub Actions workflow at `.github/workflows/sbom.yml` generates:

- SPDX JSON: `taskrebulid.spdx.json`
- CycloneDX JSON: `taskrebulid.cdx.json`

Syft scans the repository root recursively. This is intended to discover
supported dependency metadata across the extension, web companion, and
backend.

## Schedule

SBOM generation runs on pushes to `main`, pull requests targeting `main`,
weekly, and on manual dispatch.

## Validation

The workflow verifies that each output exists, is non-empty, parses as JSON,
and contains a populated package/component collection.

Passing this validation confirms basic document structure only. It does not
certify completeness, license compliance, or vulnerability-free dependencies.

## Storage and retention

SBOMs are uploaded as GitHub Actions artifacts and retained for 30 days.
They are not committed to the application source tree and are not automatically
published as release assets in this initial phase.

Because this is a public repository, treat workflow artifacts and logs as
publicly accessible information. Never put credentials, tokens, private
configuration values, or customer data into generated reports.

## Ownership

Dependabot remains responsible for the repository's configured dependency
alerts and update pull requests. The SBOM workflow provides component
inventory evidence and is not a replacement for Dependabot.

## Change management

Changes to the SBOM workflow or this policy should be reviewed like other
security-sensitive changes. When new package ecosystems or deployable
artifacts are introduced, update the policy and verify that the SBOM covers
them.
