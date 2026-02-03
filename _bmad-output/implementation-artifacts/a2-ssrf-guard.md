# Story A.2: SSRF Guard

**Status**: done

---

## Story

**As a** security-conscious SSL Certificate Checker,
**I want** to block requests to internal/private IP addresses,
**So that** malicious users cannot use the service to scan internal networks or access metadata endpoints.

---

## Acceptance Criteria

### AC1: DNS Resolution
- [x] Resolve hostname to IP addresses before connection
- [x] Support both IPv4 and IPv6 resolution
- [x] Handle DNS resolution failures gracefully

### AC2: Block Private IP Ranges (IPv4)
- [x] Block 10.0.0.0/8 (10.x.x.x)
- [x] Block 172.16.0.0/12 (172.16.x.x - 172.31.x.x)
- [x] Block 192.168.0.0/16 (192.168.x.x)

### AC3: Block Reserved/Special IPs (IPv4)
- [x] Block 127.0.0.0/8 (localhost)
- [x] Block 0.0.0.0/8
- [x] Block 169.254.0.0/16 (link-local)
- [x] Block 224.0.0.0/4 (multicast)
- [x] Block 240.0.0.0/4 (reserved)

### AC4: Block IPv6 Special Addresses
- [x] Block ::1 (localhost)
- [x] Block :: (unspecified)
- [x] Block fe80::/10 (link-local)
- [x] Block fc00::/7 (unique local)
- [x] Block ff00::/8 (multicast)

### AC5: Block Cloud Metadata Endpoints
- [x] Block 169.254.169.254 (AWS/GCP/Azure metadata)
- [x] Block 100.100.100.200 (Alibaba Cloud metadata)
- [x] Block fd00:ec2::254 (AWS IPv6 metadata)

### AC6: DNS Rebinding Protection
- [x] Resolve DNS once and cache the result
- [x] Connect only to the resolved IP (not re-resolve)
- [x] Return the resolved IP in the result for transparency

### AC7: No Redirect Following
- [x] Enforce max redirects = 0 (handled at TLS Fetcher layer - A3)
- [x] If redirect detected, return blocked status (handled at TLS Fetcher layer - A3)

### AC8: Error Response
- [x] Return structured error with code `SSRF_BLOCKED`
- [x] Include reason: "Blocked internal address" or specific reason
- [x] Include the blocked IP in the error for debugging

### AC9: Unit Tests
- [x] Test all private IPv4 ranges blocked
- [x] Test localhost blocked (127.x.x.x)
- [x] Test IPv6 localhost blocked (::1)
- [x] Test metadata IPs blocked
- [x] Test public IPs allowed
- [x] Test DNS resolution mocking

---

## Tasks / Subtasks

- [x] **Task 1: Create SSRF Guard Module** (AC: 1, 6)
  - [x] Create `src/lib/ssrf-guard.ts`
  - [x] Implement `checkSsrf(hostname: string, port: number): SsrfResult`
  - [x] Implement DNS resolution with `dns.resolve4` and `dns.resolve6`
  - [x] Cache resolved IPs to prevent rebinding

- [x] **Task 2: Implement IP Classification** (AC: 2, 3, 4, 5)
  - [x] Create `isPrivateIPv4(ip: string): boolean`
  - [x] Create `isPrivateIPv6(ip: string): boolean`
  - [x] Create `isMetadataIP(ip: string): boolean`
  - [x] Create `isBlockedIP(ip: string): { blocked: boolean, reason: string }`

- [x] **Task 3: Implement Guard Logic** (AC: 7, 8)
  - [x] Check all resolved IPs against blocklist
  - [x] Return first valid public IP if any exist
  - [x] Return error if all IPs are blocked
  - [x] Define error types and messages

- [x] **Task 4: Write Unit Tests** (AC: 9)
  - [x] Create `src/lib/__tests__/ssrf-guard.test.ts`
  - [x] Test private IP detection
  - [x] Test public IP allowed
  - [x] Mock DNS resolution for testing

- [x] **Task 5: Integration with URL Normalizer**
  - [x] Accept `NormalizedUrl` as input (hostname + port params)
  - [x] Export for use by A3 (TLS Fetcher)

---

## Dev Notes

### Architecture Patterns

**Tech Stack:**
- Next.js with TypeScript (Node.js runtime for DNS)
- File location: `src/lib/ssrf-guard.ts`
- Test location: `src/lib/__tests__/ssrf-guard.test.ts`

**Design Decisions:**
- Use Node.js `dns` module for resolution
- Return Result pattern consistent with A1
- Pure functions for IP classification
- No external dependencies

### Type Definitions

```typescript
export type SsrfErrorCode = 'SSRF_BLOCKED' | 'DNS_FAILED' | 'NO_VALID_IP'

export interface SsrfError {
  code: SsrfErrorCode
  message: string
  blockedIp?: string
  reason: string
}

export interface SsrfCheckResult {
  allowed: boolean
  resolvedIp: string        // The IP we'll actually connect to
  allResolvedIps: string[]  // All IPs from DNS
}

export type SsrfResult =
  | { success: true; data: SsrfCheckResult }
  | { success: false; error: SsrfError }
```

### IP Range Reference

**IPv4 Private Ranges:**
| Range | CIDR | Description |
|-------|------|-------------|
| 10.0.0.0 - 10.255.255.255 | 10.0.0.0/8 | Class A private |
| 172.16.0.0 - 172.31.255.255 | 172.16.0.0/12 | Class B private |
| 192.168.0.0 - 192.168.255.255 | 192.168.0.0/16 | Class C private |
| 127.0.0.0 - 127.255.255.255 | 127.0.0.0/8 | Loopback |
| 169.254.0.0 - 169.254.255.255 | 169.254.0.0/16 | Link-local |
| 0.0.0.0 - 0.255.255.255 | 0.0.0.0/8 | "This" network |

**IPv6 Special Ranges:**
| Address/Range | Description |
|---------------|-------------|
| ::1 | Loopback |
| :: | Unspecified |
| fe80::/10 | Link-local |
| fc00::/7 | Unique local (ULA) |
| ff00::/8 | Multicast |

### Implementation Approach

```typescript
import { promises as dns } from 'dns'

export async function checkSsrf(
  hostname: string,
  port: number
): Promise<SsrfResult> {
  // 1. Resolve DNS
  const ipv4 = await dns.resolve4(hostname).catch(() => [])
  const ipv6 = await dns.resolve6(hostname).catch(() => [])
  const allIps = [...ipv4, ...ipv6]

  // 2. Check each IP
  for (const ip of allIps) {
    const check = isBlockedIP(ip)
    if (!check.blocked) {
      return { success: true, data: { allowed: true, resolvedIp: ip, allResolvedIps: allIps } }
    }
  }

  // 3. All IPs blocked
  return { success: false, error: { code: 'SSRF_BLOCKED', ... } }
}
```

### IPv4 Range Checking

```typescript
function ipToNumber(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet), 0) >>> 0
}

function isInRange(ip: string, cidr: string): boolean {
  const [range, bits] = cidr.split('/')
  const mask = ~((1 << (32 - parseInt(bits))) - 1) >>> 0
  return (ipToNumber(ip) & mask) === (ipToNumber(range) & mask)
}
```

### Edge Cases to Handle

| Input | Expected Result |
|-------|-----------------|
| `google.com` → `142.250.x.x` | ✅ Allowed |
| `localhost` → `127.0.0.1` | ❌ Blocked (loopback) |
| `internal.corp` → `10.0.0.5` | ❌ Blocked (private) |
| `metadata` → `169.254.169.254` | ❌ Blocked (metadata) |
| `ipv6.google.com` → `2607:f8b0::` | ✅ Allowed |
| `::1` | ❌ Blocked (IPv6 loopback) |

### Project Structure

```
src/
├── lib/
│   ├── url-normalizer.ts     ← From A1
│   ├── ssrf-guard.ts         ← CREATE THIS
│   ├── __tests__/
│   │   ├── url-normalizer.test.ts
│   │   └── ssrf-guard.test.ts  ← CREATE THIS
```

### Testing with Mocked DNS

```typescript
import { vi } from 'vitest'
import * as dns from 'dns'

vi.mock('dns', () => ({
  promises: {
    resolve4: vi.fn(),
    resolve6: vi.fn(),
  }
}))

// In test:
(dns.promises.resolve4 as Mock).mockResolvedValue(['10.0.0.1'])
```

---

## References

- [Source: epics.md#Story-A2]
- [Dependency: A1 URL Normalizer provides normalized hostname]
- [Used by: A3 TLS Fetcher will use resolved IP]
- [OWASP SSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)

---

## Dev Agent Record

### Agent Model Used
Claude Opus 4.5 (claude-opus-4-5-20251101)

### Completion Notes
- ✅ Implemented SSRF Guard module with comprehensive IP blocking
- ✅ DNS resolution with both IPv4 and IPv6 support
- ✅ Private IP ranges blocked (10.x, 172.16-31.x, 192.168.x)
- ✅ Reserved IPs blocked (127.x, 0.x, 169.254.x, multicast, reserved)
- ✅ IPv6 special addresses blocked (::1, ::, fe80::, fc00::, ff00::)
- ✅ Cloud metadata endpoints blocked (AWS, GCP, Azure, Alibaba)
- ✅ Result pattern for error handling (`{ success: true/false }`)
- ✅ Returns first allowed IP and all resolved IPs for transparency
- ✅ All 32 unit tests passing with mocked DNS
- ✅ Fixed Vitest DNS mocking by using `@vitest-environment node` directive
- ✅ Ready for integration with A3 (TLS Fetcher)

### Files Created/Modified
- [x] `src/lib/ssrf-guard.ts` - Main module with checkSsrf function
- [x] `src/lib/__tests__/ssrf-guard.test.ts` - 32 unit tests covering all ACs

### Change Log
- 2026-02-03: Initial implementation of SSRF Guard (Story A2)
