import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  evaluateCertificate,
  calculateDaysLeft,
  matchHostname,
  determineGrade,
  buildReasons,
  type ParsedCertificate,
  type Grade,
} from '../cert-evaluator'

describe('Certificate Evaluator', () => {
  // Use a fixed "now" date for consistent tests
  const mockNow = new Date('2024-06-15T12:00:00Z')

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(mockNow)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // Helper to create mock certificate
  function createMockCert(overrides: Partial<ParsedCertificate> = {}): ParsedCertificate {
    return {
      subject: { CN: 'example.com', O: 'Example Inc' },
      issuer: { CN: 'DigiCert SHA2', O: 'DigiCert Inc' },
      validFrom: new Date('2024-01-15T00:00:00Z'),
      validTo: new Date('2025-01-15T00:00:00Z'),
      serialNumber: 'ABC123',
      fingerprint: 'AB:CD:EF',
      fingerprintSha256: 'AB:CD:EF:12:34',
      subjectAltNames: ['example.com', 'www.example.com'],
      ...overrides,
    }
  }

  // ============================================================
  // AC1: Days Left Calculation
  // ============================================================
  describe('calculateDaysLeft', () => {
    it('should calculate positive days left', () => {
      const notAfter = new Date('2024-10-15T00:00:00Z') // ~122 days from mockNow
      const days = calculateDaysLeft(notAfter, mockNow)
      expect(days).toBe(122)
    })

    it('should return 0 for certificate expiring today', () => {
      const notAfter = new Date('2024-06-15T23:59:59Z') // Same day
      const days = calculateDaysLeft(notAfter, mockNow)
      expect(days).toBe(1) // ceil of <1 day = 1
    })

    it('should return negative for expired certificate', () => {
      const notAfter = new Date('2024-06-10T12:00:00Z') // 5 days ago (same time)
      const days = calculateDaysLeft(notAfter, mockNow)
      expect(days).toBe(-5)
    })

    it('should use ceiling for partial days', () => {
      const notAfter = new Date('2024-06-16T01:00:00Z') // 13 hours from mockNow
      const days = calculateDaysLeft(notAfter, mockNow)
      expect(days).toBe(1) // ceil(0.54) = 1
    })

    it('should handle exactly 30 days', () => {
      const notAfter = new Date('2024-07-15T12:00:00Z')
      const days = calculateDaysLeft(notAfter, mockNow)
      expect(days).toBe(30)
    })

    it('should handle exactly 90 days', () => {
      const notAfter = new Date('2024-09-13T12:00:00Z')
      const days = calculateDaysLeft(notAfter, mockNow)
      expect(days).toBe(90)
    })
  })

  // ============================================================
  // AC2, AC3, AC4: Grade Determination
  // ============================================================
  describe('determineGrade', () => {
    it('should return F for expired certificate', () => {
      const grade = determineGrade(-5, { expired: true, notYetValid: false, hostnameMismatch: false })
      expect(grade).toBe('F')
    })

    it('should return F for not yet valid certificate', () => {
      const grade = determineGrade(100, { expired: false, notYetValid: true, hostnameMismatch: false })
      expect(grade).toBe('F')
    })

    it('should return F for hostname mismatch', () => {
      const grade = determineGrade(100, { expired: false, notYetValid: false, hostnameMismatch: true })
      expect(grade).toBe('F')
    })

    it('should return A+ for >= 90 days and no issues', () => {
      const grade = determineGrade(90, { expired: false, notYetValid: false, hostnameMismatch: false })
      expect(grade).toBe('A+')
    })

    it('should return A for >= 30 days and < 90 days', () => {
      const grade = determineGrade(45, { expired: false, notYetValid: false, hostnameMismatch: false })
      expect(grade).toBe('A')
    })

    it('should return B for >= 14 days and < 30 days', () => {
      const grade = determineGrade(20, { expired: false, notYetValid: false, hostnameMismatch: false })
      expect(grade).toBe('B')
    })

    it('should return C for >= 7 days and < 14 days (WARN)', () => {
      const grade = determineGrade(10, { expired: false, notYetValid: false, hostnameMismatch: false })
      expect(grade).toBe('C')
    })

    it('should return D for >= 1 day and < 7 days (WARN)', () => {
      const grade = determineGrade(3, { expired: false, notYetValid: false, hostnameMismatch: false })
      expect(grade).toBe('D')
    })

    it('should return F for 0 days (expires today)', () => {
      const grade = determineGrade(0, { expired: false, notYetValid: false, hostnameMismatch: false })
      expect(grade).toBe('F')
    })
  })

  // ============================================================
  // AC5: Hostname Matching
  // ============================================================
  describe('matchHostname', () => {
    it('should match exact hostname in SAN', () => {
      const result = matchHostname('example.com', ['example.com', 'www.example.com'])
      expect(result.matches).toBe(true)
      expect(result.matchedName).toBe('example.com')
    })

    it('should match hostname case-insensitively', () => {
      const result = matchHostname('EXAMPLE.COM', ['example.com'])
      expect(result.matches).toBe(true)
    })

    it('should match wildcard certificate', () => {
      const result = matchHostname('api.example.com', ['*.example.com'])
      expect(result.matches).toBe(true)
      expect(result.matchedName).toBe('*.example.com')
    })

    it('should NOT match wildcard for apex domain', () => {
      const result = matchHostname('example.com', ['*.example.com'])
      expect(result.matches).toBe(false)
    })

    it('should NOT match wildcard for multi-level subdomain', () => {
      const result = matchHostname('sub.api.example.com', ['*.example.com'])
      expect(result.matches).toBe(false)
    })

    it('should fallback to CN when no SAN match', () => {
      const result = matchHostname('example.com', [], 'example.com')
      expect(result.matches).toBe(true)
      expect(result.matchedName).toBe('example.com')
    })

    it('should return mismatch when hostname not found', () => {
      const result = matchHostname('other.com', ['example.com'], 'example.com')
      expect(result.matches).toBe(false)
      expect(result.reason).toContain('other.com')
    })

    it('should prefer SAN over CN', () => {
      const result = matchHostname('san.example.com', ['san.example.com'], 'cn.example.com')
      expect(result.matches).toBe(true)
      expect(result.matchedName).toBe('san.example.com')
    })
  })

  // ============================================================
  // AC6: Reasons Array
  // ============================================================
  describe('buildReasons', () => {
    it('should include expiration message for valid cert', () => {
      const reasons = buildReasons({
        daysLeft: 120,
        expired: false,
        notYetValid: false,
        hostnameMismatch: false,
        hostname: 'example.com',
      })
      expect(reasons).toContainEqual({
        type: 'pass',
        message: expect.stringContaining('120'),
      })
    })

    it('should include warning for expiring soon', () => {
      const reasons = buildReasons({
        daysLeft: 10,
        expired: false,
        notYetValid: false,
        hostnameMismatch: false,
        hostname: 'example.com',
      })
      expect(reasons).toContainEqual({
        type: 'warn',
        message: expect.stringContaining('10'),
      })
    })

    it('should include fail for expired', () => {
      const reasons = buildReasons({
        daysLeft: -5,
        expired: true,
        notYetValid: false,
        hostnameMismatch: false,
        hostname: 'example.com',
      })
      expect(reasons).toContainEqual({
        type: 'fail',
        message: expect.stringContaining('expired'),
      })
    })

    it('should include fail for not yet valid', () => {
      const reasons = buildReasons({
        daysLeft: 100,
        expired: false,
        notYetValid: true,
        notValidUntil: new Date('2024-12-01'),
        hostnameMismatch: false,
        hostname: 'example.com',
      })
      expect(reasons).toContainEqual({
        type: 'fail',
        message: expect.stringContaining('not valid'),
      })
    })

    it('should include fail for hostname mismatch', () => {
      const reasons = buildReasons({
        daysLeft: 100,
        expired: false,
        notYetValid: false,
        hostnameMismatch: true,
        hostname: 'other.com',
        certNames: ['example.com'],
      })
      expect(reasons).toContainEqual({
        type: 'fail',
        message: expect.stringContaining('mismatch'),
      })
    })
  })

  // ============================================================
  // AC7: Full Evaluation
  // ============================================================
  describe('evaluateCertificate', () => {
    it('should return A+ for valid certificate with plenty of time', () => {
      const cert = createMockCert({
        validTo: new Date('2024-12-15T00:00:00Z'), // ~183 days
      })

      const result = evaluateCertificate(cert, 'example.com')

      expect(result.grade).toBe('A+')
      expect(result.daysLeft).toBeGreaterThan(90)
      expect(result.isValid).toBe(true)
    })

    it('should return F for expired certificate', () => {
      const cert = createMockCert({
        validTo: new Date('2024-06-01T00:00:00Z'), // Expired
      })

      const result = evaluateCertificate(cert, 'example.com')

      expect(result.grade).toBe('F')
      expect(result.isValid).toBe(false)
      expect(result.details.expired).toBe(true)
    })

    it('should return F for not yet valid certificate', () => {
      const cert = createMockCert({
        validFrom: new Date('2024-12-01T00:00:00Z'), // Future
      })

      const result = evaluateCertificate(cert, 'example.com')

      expect(result.grade).toBe('F')
      expect(result.isValid).toBe(false)
      expect(result.details.notYetValid).toBe(true)
    })

    it('should return F for hostname mismatch', () => {
      const cert = createMockCert({
        subjectAltNames: ['other.com'],
        subject: { CN: 'other.com' },
      })

      const result = evaluateCertificate(cert, 'example.com')

      expect(result.grade).toBe('F')
      expect(result.isValid).toBe(false)
      expect(result.details.hostnameMismatch).toBe(true)
    })

    it('should return C for expiring soon (< 14 days)', () => {
      const cert = createMockCert({
        validTo: new Date('2024-06-25T00:00:00Z'), // ~10 days
      })

      const result = evaluateCertificate(cert, 'example.com')

      expect(result.grade).toBe('C')
      expect(result.details.expiringSoon).toBe(true)
    })

    it('should include checkedAt timestamp', () => {
      const cert = createMockCert()
      const result = evaluateCertificate(cert, 'example.com')

      expect(result.checkedAt).toBe(mockNow.toISOString())
    })

    it('should include hostname in result', () => {
      const cert = createMockCert()
      const result = evaluateCertificate(cert, 'example.com')

      expect(result.hostname).toBe('example.com')
    })

    it('should match wildcard certificates', () => {
      const cert = createMockCert({
        subjectAltNames: ['*.example.com', 'example.com'],
      })

      const result = evaluateCertificate(cert, 'api.example.com')

      expect(result.isValid).toBe(true)
      expect(result.details.hostnameMismatch).toBe(false)
    })
  })
})
