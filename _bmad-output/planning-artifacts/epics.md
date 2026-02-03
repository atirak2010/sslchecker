# SSL Certificate Checker - Epics & Stories

> โปรเจค: SSL Certificate Checker
> สร้างเมื่อ: 2026-02-03
> สถานะ: Planning Complete

---

## Epic A: Core SSL Engine

เป้าหมาย: สร้าง engine หลักสำหรับตรวจสอบ SSL certificates

### Story A1: URL Normalize & Validate
- **รายละเอียด**: รับ URL/domain:port จากผู้ใช้ และ normalize ให้เป็นรูปแบบมาตรฐาน
- **Acceptance Criteria**:
  - [ ] รองรับ input หลายรูปแบบ: `example.com`, `https://example.com`, `example.com:8443`
  - [ ] Normalize เป็น `{hostname}:{port}` format
  - [ ] Validate hostname format (no spaces, valid characters)
  - [ ] Default port 443 ถ้าไม่ระบุ
  - [ ] Return structured result: `{ hostname, port, original }`

### Story A2: SSRF Guard
- **รายละเอียด**: ป้องกัน SSRF attacks โดย block private/reserved IP ranges
- **Acceptance Criteria**:
  - [ ] Resolve DNS ก่อน connect
  - [ ] Block private IP ranges (10.x, 172.16-31.x, 192.168.x)
  - [ ] Block reserved ranges (127.x, 169.254.x, 0.0.0.0)
  - [ ] Block IPv6 loopback และ link-local
  - [ ] DNS rebinding protection (resolve once, use that IP)
  - [ ] Reject redirects to internal hosts
  - [ ] Return clear error message เมื่อ blocked

### Story A3: TLS Fetch + Parse Cert
- **รายละเอียด**: สร้าง TLS connection และ extract certificate chain
- **Acceptance Criteria**:
  - [ ] TLS connect with configurable timeout (default 2s)
  - [ ] Extract peer certificate และ full chain
  - [ ] Parse essential fields:
    - Subject CN, Organization
    - Issuer CN, Organization
    - Valid From / Valid To dates
    - SAN (Subject Alternative Names)
    - Key algorithm และ size
    - Signature algorithm
    - Serial number
    - Fingerprints (SHA-256)
  - [ ] Handle connection errors gracefully
  - [ ] Total timeout enforcement (default 3s)

### Story A4: Days Left + Grade + Reasons
- **รายละเอียด**: คำนวณวันที่เหลือก่อน cert หมดอายุ และให้ grade
- **Acceptance Criteria**:
  - [ ] คำนวณ `daysLeft` จาก `validTo - now`
  - [ ] Grading logic:
    - ✅ **OK**: > 30 days, valid cert
    - ⚠️ **WARN**: 7-30 days หรือ minor issues
    - ❌ **FAIL**: < 7 days, expired, หรือ critical issues
  - [ ] Generate reasons array สำหรับแต่ละ issue ที่พบ
  - [ ] Return structured result: `{ grade, daysLeft, reasons[], details }`

---

## Epic B: Trust Signals

เป้าหมาย: ตรวจสอบ trust indicators และ security signals เพิ่มเติม

### Story B1: Hostname Match (SAN/CN)
- **รายละเอียด**: ตรวจสอบว่า hostname ตรงกับ certificate
- **Acceptance Criteria**:
  - [ ] Check SAN (Subject Alternative Names) ก่อน
  - [ ] Fallback to CN ถ้าไม่มี SAN
  - [ ] รองรับ wildcard matching (`*.example.com`)
  - [ ] Detailed mismatch reason: แสดง requested hostname vs cert names
  - [ ] Return: `{ matched: boolean, checkedAgainst: string[], reason?: string }`

### Story B2: Weak Crypto Checks
- **รายละเอียด**: ตรวจสอบ cryptographic strength
- **Acceptance Criteria**:
  - [ ] Signature algorithm checks:
    - ❌ FAIL: MD5, SHA1
    - ⚠️ WARN: SHA256 with RSA < 2048
    - ✅ OK: SHA256/SHA384/SHA512 with RSA >= 2048 หรือ ECDSA
  - [ ] Key size checks:
    - RSA: < 2048 = WARN, >= 2048 = OK
    - ECDSA: < 256 = WARN, >= 256 = OK
  - [ ] Return list of crypto issues พร้อม severity

### Story B3: Revocation Check (Best-Effort)
- **รายละเอียด**: ตรวจสอบ certificate revocation status
- **Acceptance Criteria**:
  - [ ] Try OCSP first (faster)
  - [ ] Fallback to CRL if OCSP unavailable
  - [ ] Timeout: 2s per check
  - [ ] Status results:
    - ✅ **GOOD**: Not revoked
    - ❌ **REVOKED**: Certificate is revoked
    - ⚠️ **UNKNOWN**: Could not determine (timeout, error)
  - [ ] Never block on revocation check failure
  - [ ] Return: `{ status, method, error?: string }`

---

## Epic C: UI (Dark Modern)

เป้าหมาย: สร้าง UI ที่สวยงามและใช้งานง่าย

### Story C1: Single Check Page
- **รายละเอียด**: หน้า check single URL
- **Acceptance Criteria**:
  - [ ] Dark theme design (Tailwind CSS)
  - [ ] Search input with placeholder และ submit button
  - [ ] Loading state (spinner/skeleton)
  - [ ] Result card แสดง:
    - Grade badge (สี: green/yellow/red)
    - Days left countdown
    - Key cert fields (issuer, valid dates, SAN)
    - Expandable reasons section
  - [ ] Error state with friendly message
  - [ ] Responsive design (mobile-friendly)

### Story C2: Batch Check Page
- **รายละเอียด**: หน้า check หลาย URLs พร้อมกัน
- **Acceptance Criteria**:
  - [ ] Textarea สำหรับ paste list of URLs (one per line)
  - [ ] Progress indicator ระหว่าง batch processing
  - [ ] Results table แสดง:
    - Domain, Grade, Days Left, Issues
  - [ ] Filter: All / Fail / Warn / OK
  - [ ] Sort: by Grade (fail first), Days Left, Domain
  - [ ] Click row to expand details
  - [ ] Batch concurrency limit (10)

### Story C3: Export JSON/CSV
- **รายละเอียด**: Export ผลลัพธ์เป็น file
- **Acceptance Criteria**:
  - [ ] Export button บน batch results
  - [ ] JSON format: full structured data
  - [ ] CSV format: flattened columns
  - [ ] Filename with timestamp: `ssl-check-{date}.{ext}`
  - [ ] Client-side download (no server roundtrip)

---

## Epic D: Hardening & DX

เป้าหมาย: เพิ่มความแข็งแกร่งและ developer experience

### Story D1: Rate Limit + Caching
- **รายละเอียด**: ป้องกัน abuse และ optimize performance
- **Acceptance Criteria**:
  - [ ] Rate limit per IP: 60 req/min single, 10 req/min batch
  - [ ] LRU cache สำหรับ recent results (5 min TTL)
  - [ ] Cache key: normalized hostname:port
  - [ ] Bypass cache option: `?fresh=true`
  - [ ] Return cache status in response headers

### Story D2: Error Taxonomy
- **รายละเอียด**: จัดระบบ error messages
- **Acceptance Criteria**:
  - [ ] Error codes taxonomy:
    - `INVALID_URL`: URL format invalid
    - `SSRF_BLOCKED`: Private IP blocked
    - `CONNECTION_TIMEOUT`: Could not connect
    - `TLS_ERROR`: TLS handshake failed
    - `CERT_PARSE_ERROR`: Certificate parsing failed
  - [ ] User-friendly messages (Thai และ English)
  - [ ] Include troubleshooting hints

### Story D3: Unit Tests
- **รายละเอียด**: Basic unit tests
- **Acceptance Criteria**:
  - [ ] Tests for URL normalizer
  - [ ] Tests for SSRF guard (whitelist/blacklist)
  - [ ] Tests for cert parser (mock certs)
  - [ ] Tests for grading logic
  - [ ] Coverage target: 80% for evaluator + parser

---

## Priority Order

```
A1 → A2 → A3 → A4 → C1 → C2 → C3 → B1 → B2 → D1 → B3 → D2 → D3
```

## Sprint Planning

### Sprint 1: Core End-to-End
**Goal**: Single URL check working end-to-end with dark UI + grading

**Stories**: A1, A2, A3, A4, C1

**Definition of Done**:
- [ ] API returns schema with reasons
- [ ] UI shows grade badge + days left + key fields
- [ ] Timeouts/concurrency enforced
- [ ] Basic tests for evaluator
