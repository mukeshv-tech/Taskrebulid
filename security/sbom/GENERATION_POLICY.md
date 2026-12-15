# SBOM Generation Policy

1. **Formats**: CycloneDX JSON (`*.cdx.json`).
2. **Triggers**: Every push to `main`, release tags (`v*`), and pull requests to `main`.
3. **Trust Boundary**: Untrusted `pull_request` workflows generate and validate SBOMs locally as artifacts only; they **never** dispatch to `mukeshv-tech/taskrebulid-security`.
4. **Release Gate**: A release is not security-ready until SBOMs are generated, validated, and scanned for Critical/High vulnerabilities.
