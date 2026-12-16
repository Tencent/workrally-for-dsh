# Security Policy

## Supported Versions

Only the latest `0.3.x` line receives security fixes.

| Version | Supported |
| ------- | --------- |
| 0.3.x   | ✅        |
| < 0.3   | ❌        |

## Reporting a Vulnerability

If you discover a security vulnerability in `dsh-workrally`, **please do not
open a public GitHub issue**. Instead, use GitHub's
[private vulnerability reporting](https://github.com/Tencent/workrally-for-dsh/security/advisories/new)
feature, or email the maintainers.

Please include:

1. A description of the vulnerability and its potential impact.
2. Steps to reproduce, ideally with a minimal proof-of-concept.
3. Affected versions and any suggested remediation.

We aim to acknowledge valid reports within 5 business days and to ship a fix
or mitigation within 30 days, depending on severity.

## Scope

In scope:

- Code in `src/`, `scripts/`, and bundled skills under `skills/` and `assets/`.
- The npm artifact `dsh-workrally`.

Out of scope:

- The WorkRally cloud service itself (`workrally.qq.com`) — report via
  WorkRally's own channels.
- Third-party components listed in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
