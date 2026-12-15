# TaskRebuild Security Architecture

## Scope

TaskRebuild currently uses a single public GitHub repository:
`mukeshv-tech/Taskrebulid`.

The initial security automation runs on GitHub-hosted Actions runners. It does
not require a separately managed server.

## Existing controls

- Dependabot is enabled for dependency alerts and/or update workflows.
- CodeQL analysis is configured in `.github/workflows/codeql.yml`.
- CI workflows test and build the extension, web companion, and backend.

The SBOM workflow complements these controls; it does not replace them.

## Phase 0 and Phase 1

The initial implementation adds:

1. A documented SBOM policy in `security/policies/sbom-policy.yml`.
2. SPDX JSON and CycloneDX JSON generation using Anchore Syft through the
   Anchore SBOM GitHub Action.
3. Basic structural validation of both generated JSON documents.
4. GitHub Actions artifact storage with a 30-day retention period.
5. Read-only repository permissions and checkout with persisted credentials
   disabled.

The scan starts at the repository root to discover supported dependency
metadata in the extension, web companion, and Python backend.

## Workflow triggers

- Pushes to `main`.
- Pull requests targeting `main`.
- A weekly scheduled scan.
- Manual execution through GitHub Actions.

The workflow uses `pull_request`, not `pull_request_target`, and does not
request write permissions. This keeps untrusted pull-request code away from
privileged workflow contexts.

## Evidence and limitations

A generated SBOM records supported components identified from repository
contents. It is not, by itself:

- A vulnerability assessment.
- A guarantee that every dependency or runtime component was discovered.
- An inventory of a deployed container image.
- A cryptographic signature or build-provenance attestation.

Vulnerability monitoring remains with the existing Dependabot configuration
until the independent scanning phase is implemented.

Generated SBOMs are stored as workflow artifacts rather than committed to the
source tree. The current workflow does not automatically attach SBOMs to
GitHub Releases.

## Next planned controls

- Independent vulnerability analysis and policy evaluation.
- License policy checks.
- SBOM signing and artifact attestations.
- Build provenance and release verification.
- Security reporting and remediation tracking.

These controls are not active until their workflows are implemented and tested.
