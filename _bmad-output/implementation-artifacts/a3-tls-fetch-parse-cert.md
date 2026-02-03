# Story A.3: TLS Fetch & Parse Certificate

**Status**: done

---

## Story

**As a** SSL Certificate Checker backend,
**I want** to connect to a server via TLS and extract certificate details,
**So that** I can provide certificate information for evaluation and display.

---

## Acceptance Criteria

### AC1: TLS Connection
- [x] Connect to hostname:port using TLS
- [x] Use resolved IP from SSRF guard (prevent DNS rebinding)
- [x] Set reasonable timeout (10 seconds default)
- [x] Handle connection errors gracefully

### AC2: Certificate Extraction
- [x] Extract peer certificate from TLS socket
- [x] Support both direct connections and SNI (Server Name Indication)
- [x] Handle self-signed certificates (don't reject, just report)

### AC3: Parse Certificate Fields
- [x] Parse subject (CN, O, C, etc.)
- [x] Parse issuer (CN, O, C, etc.)
- [x] Parse validity dates (notBefore, notAfter)
- [x] Parse serial number
- [x] Parse fingerprint (SHA-256)
- [x] Parse Subject Alternative Names (SANs)

### AC4: Output Schema
- [x] Return structured `ParsedCertificate` object
- [x] Include raw certificate data option
- [x] Include connection metadata (IP used, protocol version)

### AC5: Error Handling
- [x] Handle connection timeout
- [x] Handle TLS handshake failure
- [x] Handle certificate parsing errors
- [x] Return structured errors with codes

### AC6: Unit Tests
- [x] Test successful certificate fetch (mock TLS)
- [x] Test connection timeout handling
- [x] Test TLS handshake failure
- [x] Test certificate parsing

---

## Tasks / Subtasks

- [x] **Task 1: Create TLS Fetcher Module** (AC: 1, 2)
  - [x] Create `src/lib/tls-fetcher.ts`
  - [x] Implement `fetchCertificate(hostname, port, resolvedIp): TlsResult`
  - [x] Use Node.js `tls` module for connection
  - [x] Implement SNI support

- [x] **Task 2: Implement Certificate Parsing** (AC: 3, 4)
  - [x] Create `parseCertificate(cert: TLSCertificate): ParsedCertificate`
  - [x] Extract subject fields
  - [x] Extract issuer fields
  - [x] Extract validity dates
  - [x] Extract SANs from extensions

- [x] **Task 3: Error Handling** (AC: 5)
  - [x] Define error types (TIMEOUT, HANDSHAKE_FAILED, PARSE_ERROR)
  - [x] Implement timeout logic
  - [x] Handle all error cases

- [x] **Task 4: Write Unit Tests** (AC: 6)
  - [x] Create `src/lib/__tests__/tls-fetcher.test.ts`
  - [x] Mock TLS connections
  - [x] Test all error scenarios

---

## Dev Notes

### Architecture Patterns

**Tech Stack:**
- Node.js `tls` module
- File location: `src/lib/tls-fetcher.ts`
- Test location: `src/lib/__tests__/tls-fetcher.test.ts`

### Type Definitions

```typescript
export interface ParsedCertificate {
  subject: {
    CN?: string
    O?: string
    OU?: string
    C?: string
    ST?: string
    L?: string
  }
  issuer: {
    CN?: string
    O?: string
    OU?: string
    C?: string
  }
  validFrom: Date
  validTo: Date
  serialNumber: string
  fingerprint: string
  fingerprintSha256: string
  subjectAltNames: string[]
  raw?: string  // PEM format
}

export interface TlsConnectionInfo {
  resolvedIp: string
  protocol: string
  cipher: string
  connectTime: number
}

export type TlsFetchError =
  | { code: 'TIMEOUT'; message: string }
  | { code: 'HANDSHAKE_FAILED'; message: string }
  | { code: 'CONNECTION_REFUSED'; message: string }
  | { code: 'PARSE_ERROR'; message: string }

export type TlsResult =
  | { success: true; data: { certificate: ParsedCertificate; connection: TlsConnectionInfo } }
  | { success: false; error: TlsFetchError }
```

### Implementation Approach

```typescript
import * as tls from 'tls'

export async function fetchCertificate(
  hostname: string,
  port: number,
  resolvedIp: string,
  timeout: number = 10000
): Promise<TlsResult> {
  return new Promise((resolve) => {
    const socket = tls.connect({
      host: resolvedIp,
      port,
      servername: hostname,  // SNI
      rejectUnauthorized: false,  // Accept self-signed
      timeout,
    })

    socket.on('secureConnect', () => {
      const cert = socket.getPeerCertificate(true)
      socket.destroy()
      resolve({ success: true, data: parseCertificate(cert) })
    })

    socket.on('error', (err) => {
      resolve({ success: false, error: { code: 'HANDSHAKE_FAILED', message: err.message } })
    })

    socket.on('timeout', () => {
      socket.destroy()
      resolve({ success: false, error: { code: 'TIMEOUT', message: 'Connection timed out' } })
    })
  })
}
```

### Certificate Parsing

Node.js `getPeerCertificate()` returns:
```typescript
{
  subject: { CN: 'example.com', O: 'Example Inc', ... },
  issuer: { CN: 'DigiCert', O: 'DigiCert Inc', ... },
  valid_from: 'Jan 15 00:00:00 2024 GMT',
  valid_to: 'Jan 15 23:59:59 2025 GMT',
  serialNumber: 'ABC123...',
  fingerprint: 'AB:CD:EF:...',
  fingerprint256: 'AB:CD:EF:...',
  subjectaltname: 'DNS:example.com, DNS:www.example.com',
  ...
}
```

### SAN Parsing

```typescript
function parseSANs(subjectaltname?: string): string[] {
  if (!subjectaltname) return []
  return subjectaltname
    .split(', ')
    .filter(s => s.startsWith('DNS:'))
    .map(s => s.replace('DNS:', ''))
}
```

---

## References

- [Dependency: A2 SSRF Guard provides resolved IP]
- [Used by: A4 Certificate Evaluator]
- [Node.js TLS Module](https://nodejs.org/api/tls.html)

---

## Dev Agent Record

### Agent Model Used
Claude Opus 4.5 (claude-opus-4-5-20251101)

### Completion Notes
- ✅ Implemented TLS Fetcher module with Node.js `tls` module
- ✅ SNI support for virtual hosts (servername option)
- ✅ Self-signed certificate support (rejectUnauthorized: false)
- ✅ Certificate parsing: subject, issuer, validity dates, serial, fingerprints, SANs
- ✅ Connection metadata: resolved IP, protocol, cipher, connect time
- ✅ Error handling: TIMEOUT, HANDSHAKE_FAILED, CONNECTION_REFUSED, PARSE_ERROR
- ✅ Result pattern consistent with A1, A2 (`{ success: true/false }`)
- ✅ All 15 unit tests passing with mocked TLS
- ✅ Ready for integration with A4 (Certificate Evaluator)

### Files Created/Modified
- [x] `src/lib/tls-fetcher.ts` - Main module with fetchCertificate function
- [x] `src/lib/__tests__/tls-fetcher.test.ts` - 15 unit tests covering all ACs

### Change Log
- 2026-02-03: Initial implementation of TLS Fetcher (Story A3)
