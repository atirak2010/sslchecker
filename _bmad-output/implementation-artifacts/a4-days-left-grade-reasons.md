# Story A.4: Days Left, Grade & Reasons

**Status**: done

---

## Story

**As a** user checking SSL certificates,
**I want** to see how many days until expiration, a letter grade, and clear reasons,
**So that** I can quickly understand the certificate's health and take action if needed.

---

## Acceptance Criteria

### AC1: Days Left Calculation
- [x] Calculate `daysLeft = ceil((notAfter - now) / 86400000)` (milliseconds)
- [x] Return negative number if already expired
- [x] Return correct value for certificates expiring today (0 or 1)
- [x] Handle timezone correctly (use UTC)

### AC2: Grade FAIL Conditions
- [x] FAIL (F) if certificate is expired (`notAfter < now`)
- [x] FAIL (F) if certificate is not yet valid (`notBefore > now`)
- [x] FAIL (F) if TLS handshake failed (connection error)
- [x] FAIL (F) if hostname mismatch

### AC3: Grade WARN Condition
- [x] WARN (C) if `daysLeft < 30` (expiring soon)
- [x] Configurable threshold (default 30 days)

### AC4: Grade PASS Conditions
- [x] PASS (A+) if `daysLeft >= 90` and all checks pass
- [x] PASS (A) if `daysLeft >= 30` and all checks pass

### AC5: Hostname Matching
- [x] Check Subject Alternative Names (SAN) first (preferred)
- [x] Fallback to Common Name (CN) if no SAN
- [x] Support wildcard matching (`*.example.com` matches `api.example.com`)
- [x] Case-insensitive comparison
- [x] Return mismatch as FAIL with clear reason

### AC6: Reasons Array
- [x] Include human-readable messages for each condition
- [x] Examples:
  - `"Expires in 12 days"` (warning)
  - `"Expired 5 days ago"` (fail)
  - `"Not valid until 2024-03-15"` (fail)
  - `"Hostname mismatch: expected example.com, got other.com"` (fail)
  - `"Certificate is valid"` (pass)
  - `"Expires in 120 days"` (pass)

### AC7: Output Schema
- [x] Return structured result:
  ```typescript
  interface CertificateEvaluation {
    grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'
    daysLeft: number
    reasons: string[]
    isValid: boolean
    hostname: string
    checkedAt: string  // ISO timestamp
  }
  ```

### AC8: Unit Tests
- [x] Test daysLeft calculation (positive, zero, negative)
- [x] Test all grade conditions
- [x] Test hostname matching (exact, wildcard, mismatch)
- [x] Test reasons array content
- [x] Test edge cases (leap year, timezone)

---

## Tasks / Subtasks

- [x] **Task 1: Create Certificate Evaluator Module** (AC: 1, 7)
  - [x] Create `src/lib/cert-evaluator.ts`
  - [x] Implement `evaluateCertificate(cert: ParsedCertificate, hostname: string): CertificateEvaluation`
  - [x] Implement `calculateDaysLeft(notAfter: Date): number`

- [x] **Task 2: Implement Grade Logic** (AC: 2, 3, 4)
  - [x] Create `determineGrade(daysLeft: number, issues: Issue[]): Grade`
  - [x] Define grade thresholds as constants
  - [x] Handle all FAIL conditions
  - [x] Handle WARN conditions

- [x] **Task 3: Implement Hostname Matching** (AC: 5)
  - [x] Create `matchHostname(hostname: string, cert: ParsedCertificate): HostnameMatch`
  - [x] Extract SANs from certificate
  - [x] Extract CN from certificate subject
  - [x] Implement wildcard matching logic
  - [x] Return match result with details

- [x] **Task 4: Implement Reasons Builder** (AC: 6)
  - [x] Create `buildReasons(evaluation: EvaluationContext): string[]`
  - [x] Format expiration messages
  - [x] Format validity messages
  - [x] Format hostname messages
  - [x] Order reasons by severity

- [x] **Task 5: Write Unit Tests** (AC: 8)
  - [x] Create `src/lib/__tests__/cert-evaluator.test.ts`
  - [x] Test daysLeft calculation
  - [x] Test grade determination
  - [x] Test hostname matching
  - [x] Test reasons formatting

- [x] **Task 6: Integration Types**
  - [x] Define `ParsedCertificate` interface (input from A3)
  - [x] Export evaluation types for use by API/UI

---

## Dev Notes

### Architecture Patterns

**Tech Stack:**
- Next.js with TypeScript
- File location: `src/lib/cert-evaluator.ts`
- Test location: `src/lib/__tests__/cert-evaluator.test.ts`

**Design Decisions:**
- Pure functions for all calculations
- No external dependencies
- Configurable thresholds via constants
- Result pattern consistent with A1, A2

### Type Definitions

```typescript
// Input from A3 TLS Fetcher
export interface ParsedCertificate {
  subject: {
    CN?: string
    O?: string
    C?: string
  }
  issuer: {
    CN?: string
    O?: string
    C?: string
  }
  validFrom: Date   // notBefore
  validTo: Date     // notAfter
  serialNumber: string
  fingerprint: string
  subjectAltNames: string[]  // DNS names from SAN extension
}

// Grade type
export type Grade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'

// Evaluation result
export interface CertificateEvaluation {
  grade: Grade
  daysLeft: number
  reasons: string[]
  isValid: boolean
  hostname: string
  checkedAt: string
  details: {
    expired: boolean
    notYetValid: boolean
    hostnameMismatch: boolean
    expiringSoon: boolean
  }
}

// Hostname match result
export interface HostnameMatchResult {
  matches: boolean
  matchedName?: string  // Which SAN or CN matched
  checkedNames: string[]  // All names checked
  reason?: string  // Mismatch explanation
}
```

### Grade Thresholds

| Grade | Condition |
|-------|-----------|
| A+ | Valid, `daysLeft >= 90`, hostname matches |
| A | Valid, `daysLeft >= 30`, hostname matches |
| B | Valid, `daysLeft >= 14`, hostname matches |
| C | Valid, `daysLeft >= 7`, hostname matches (WARN) |
| D | Valid, `daysLeft >= 1`, hostname matches (WARN) |
| F | Expired, not yet valid, or hostname mismatch (FAIL) |

### Days Left Calculation

```typescript
export function calculateDaysLeft(notAfter: Date, now: Date = new Date()): number {
  const diffMs = notAfter.getTime() - now.getTime()
  const diffDays = diffMs / (1000 * 60 * 60 * 24)  // 86400000 ms
  return Math.ceil(diffDays)
}
```

### Hostname Matching Logic

```typescript
export function matchHostname(
  hostname: string,
  subjectAltNames: string[],
  commonName?: string
): HostnameMatchResult {
  const normalizedHostname = hostname.toLowerCase()

  // 1. Check SANs first (preferred)
  for (const san of subjectAltNames) {
    if (matchesDomain(normalizedHostname, san.toLowerCase())) {
      return { matches: true, matchedName: san, checkedNames: subjectAltNames }
    }
  }

  // 2. Fallback to CN if no SANs or no match
  if (commonName && matchesDomain(normalizedHostname, commonName.toLowerCase())) {
    return { matches: true, matchedName: commonName, checkedNames: [commonName] }
  }

  return {
    matches: false,
    checkedNames: [...subjectAltNames, commonName].filter(Boolean),
    reason: `Hostname ${hostname} not found in certificate`
  }
}

function matchesDomain(hostname: string, pattern: string): boolean {
  // Exact match
  if (hostname === pattern) return true

  // Wildcard match: *.example.com matches sub.example.com
  if (pattern.startsWith('*.')) {
    const suffix = pattern.slice(1)  // .example.com
    const hostParts = hostname.split('.')
    if (hostParts.length >= 2) {
      const hostSuffix = '.' + hostParts.slice(1).join('.')
      return hostSuffix === suffix
    }
  }

  return false
}
```

### Reasons Message Templates

| Condition | Message Template |
|-----------|------------------|
| Expired | `"Certificate expired {n} days ago"` |
| Expiring soon | `"Certificate expires in {n} days"` |
| Not yet valid | `"Certificate not valid until {date}"` |
| Hostname mismatch | `"Hostname mismatch: certificate is for {names}"` |
| Valid | `"Certificate is valid for {n} more days"` |

### Edge Cases to Handle

| Scenario | Expected Behavior |
|----------|-------------------|
| Expires today | `daysLeft = 0` or `1`, Grade = D/F |
| Expires in 1 hour | `daysLeft = 1` (ceil) |
| Expired 1 hour ago | `daysLeft = 0` or `-1`, Grade = F |
| Wildcard cert `*.example.com` for `api.example.com` | Match ✓ |
| Wildcard cert `*.example.com` for `example.com` | No match (wildcard doesn't match apex) |
| Wildcard cert `*.example.com` for `sub.api.example.com` | No match (single level only) |
| No SAN, only CN | Use CN for matching |
| Empty SAN and no CN | Fail hostname check |

### Project Structure

```
src/
├── lib/
│   ├── url-normalizer.ts     ← A1
│   ├── ssrf-guard.ts         ← A2
│   ├── tls-fetcher.ts        ← A3 (provides ParsedCertificate)
│   ├── cert-evaluator.ts     ← CREATE THIS
│   ├── __tests__/
│   │   ├── url-normalizer.test.ts
│   │   ├── ssrf-guard.test.ts
│   │   └── cert-evaluator.test.ts  ← CREATE THIS
```

### Integration with A3

A3 (TLS Fetcher) will provide the `ParsedCertificate` object:

```typescript
// Usage example
import { fetchCertificate } from './tls-fetcher'
import { evaluateCertificate } from './cert-evaluator'

const certResult = await fetchCertificate(hostname, port, resolvedIp)
if (certResult.success) {
  const evaluation = evaluateCertificate(certResult.data, hostname)
  // evaluation.grade, evaluation.daysLeft, evaluation.reasons
}
```

---

## References

- [Source: epics.md#Story-A4]
- [Dependency: A3 TLS Fetcher provides ParsedCertificate]
- [Used by: C1 Single Check Page displays evaluation]
- [RFC 6125: Hostname Verification](https://tools.ietf.org/html/rfc6125)
- [RFC 5280: X.509 Certificate Profile](https://tools.ietf.org/html/rfc5280)

---

## Dev Agent Record

### Agent Model Used
Claude Opus 4.5 (claude-opus-4-5-20251101)

### Completion Notes
- ✅ Implemented Certificate Evaluator module
- ✅ Days left calculation with ceiling for positive, floor for negative
- ✅ Grade determination: A+ (≥90), A (≥30), B (≥14), C (≥7), D (≥1), F (expired/invalid)
- ✅ Hostname matching: SAN preferred, CN fallback, wildcard support
- ✅ Wildcard rules: single level only, no apex match
- ✅ Reasons array with pass/warn/fail types and human-readable messages
- ✅ Full evaluation output: grade, daysLeft, reasons, isValid, hostname, checkedAt, details
- ✅ Result pattern consistent with A1, A2, A3
- ✅ All 36 unit tests passing with mocked dates
- ✅ Ready for integration with C1 (Single Check Page)

### Files Created/Modified
- [x] `src/lib/cert-evaluator.ts` - Main module with evaluateCertificate function
- [x] `src/lib/__tests__/cert-evaluator.test.ts` - 36 unit tests covering all ACs

### Change Log
- 2026-02-03: Initial implementation of Certificate Evaluator (Story A4)
