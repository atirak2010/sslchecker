import { describe, it, expect } from 'vitest'
import { normalizeUrl, NormalizeErrorCode } from '../url-normalizer'

describe('normalizeUrl', () => {
  // AC1: Accept Multiple Input Formats
  describe('AC1: Accept Multiple Input Formats', () => {
    it('should accept full URL: https://example.com', () => {
      const result = normalizeUrl('https://example.com')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
        expect(result.data.port).toBe(443)
      }
    })

    it('should accept domain only: example.com', () => {
      const result = normalizeUrl('example.com')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
        expect(result.data.port).toBe(443)
      }
    })

    it('should accept domain with port: example.com:8443', () => {
      const result = normalizeUrl('example.com:8443')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
        expect(result.data.port).toBe(8443)
      }
    })

    it('should accept URL with port: https://example.com:8443', () => {
      const result = normalizeUrl('https://example.com:8443')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
        expect(result.data.port).toBe(8443)
      }
    })

    it('should accept URL with path and ignore path: https://example.com/path/to/page', () => {
      const result = normalizeUrl('https://example.com/path/to/page')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
        expect(result.data.port).toBe(443)
      }
    })
  })

  // AC2: Default Port Handling
  describe('AC2: Default Port Handling', () => {
    it('should default to port 443 when not specified', () => {
      const result = normalizeUrl('example.com')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.port).toBe(443)
      }
    })

    it('should preserve explicit port when provided', () => {
      const result = normalizeUrl('example.com:9443')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.port).toBe(9443)
      }
    })
  })

  // AC3: Output Structure
  describe('AC3: Output Structure', () => {
    it('should return correct structure with all fields', () => {
      const result = normalizeUrl('https://example.com:8443')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toHaveProperty('hostname')
        expect(result.data).toHaveProperty('port')
        expect(result.data).toHaveProperty('original')
        expect(result.data).toHaveProperty('normalizedUrl')
        expect(result.data.hostname).toBe('example.com')
        expect(result.data.port).toBe(8443)
        expect(result.data.original).toBe('https://example.com:8443')
        expect(result.data.normalizedUrl).toBe('example.com:8443')
      }
    })
  })

  // AC4: Rejection Cases
  describe('AC4: Rejection Cases', () => {
    it('should reject empty input', () => {
      const result = normalizeUrl('')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('EMPTY_INPUT' as NormalizeErrorCode)
      }
    })

    it('should reject whitespace-only input', () => {
      const result = normalizeUrl('   ')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('EMPTY_INPUT' as NormalizeErrorCode)
      }
    })

    it('should reject invalid hostname with spaces', () => {
      const result = normalizeUrl('example .com')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('INVALID_HOSTNAME' as NormalizeErrorCode)
      }
    })

    it('should reject unsupported scheme http://', () => {
      const result = normalizeUrl('http://example.com')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('UNSUPPORTED_SCHEME' as NormalizeErrorCode)
      }
    })

    it('should reject unsupported scheme ftp://', () => {
      const result = normalizeUrl('ftp://example.com')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('UNSUPPORTED_SCHEME' as NormalizeErrorCode)
      }
    })

    it('should reject malformed URL with invalid port in URL', () => {
      const result = normalizeUrl('https://example.com:abc')
      expect(result.success).toBe(false)
      if (!result.success) {
        // URL class treats invalid port as malformed URL
        expect(result.error.code).toBe('MALFORMED_URL' as NormalizeErrorCode)
      }
    })

    it('should reject invalid port in domain:port format', () => {
      const result = normalizeUrl('example.com:abc')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('INVALID_PORT' as NormalizeErrorCode)
      }
    })
  })

  // Edge Cases
  describe('Edge Cases', () => {
    it('should handle uppercase hostname and convert to lowercase', () => {
      const result = normalizeUrl('EXAMPLE.COM')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
      }
    })

    it('should handle trailing slash', () => {
      const result = normalizeUrl('https://example.com/')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
      }
    })

    it('should trim whitespace from input', () => {
      const result = normalizeUrl('  example.com  ')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('example.com')
      }
    })

    it('should handle subdomain', () => {
      const result = normalizeUrl('api.example.com')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('api.example.com')
      }
    })

    it('should handle deep subdomain', () => {
      const result = normalizeUrl('api.v2.example.com:8443')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('api.v2.example.com')
        expect(result.data.port).toBe(8443)
      }
    })

    it('should reject hostname starting with hyphen', () => {
      const result = normalizeUrl('-example.com')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('INVALID_HOSTNAME' as NormalizeErrorCode)
      }
    })

    it('should reject hostname ending with hyphen', () => {
      const result = normalizeUrl('example-.com')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('INVALID_HOSTNAME' as NormalizeErrorCode)
      }
    })
  })

  // Port Boundary Tests (M3 fix)
  describe('Port Boundary Tests', () => {
    it('should accept port 1 (minimum valid)', () => {
      const result = normalizeUrl('example.com:1')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.port).toBe(1)
      }
    })

    it('should accept port 65535 (maximum valid)', () => {
      const result = normalizeUrl('example.com:65535')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.port).toBe(65535)
      }
    })

    it('should reject port 0 (below minimum)', () => {
      const result = normalizeUrl('example.com:0')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('INVALID_PORT' as NormalizeErrorCode)
      }
    })

    it('should reject port 65536 (above maximum)', () => {
      const result = normalizeUrl('example.com:65536')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('INVALID_PORT' as NormalizeErrorCode)
      }
    })

    it('should reject negative port', () => {
      const result = normalizeUrl('example.com:-1')
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('INVALID_PORT' as NormalizeErrorCode)
      }
    })
  })

  // IPv4 Address Tests (M4 fix)
  describe('IPv4 Address Tests', () => {
    it('should accept IPv4 address', () => {
      const result = normalizeUrl('192.168.1.1')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('192.168.1.1')
        expect(result.data.port).toBe(443)
      }
    })

    it('should accept IPv4 address with port', () => {
      const result = normalizeUrl('8.8.8.8:8443')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('8.8.8.8')
        expect(result.data.port).toBe(8443)
      }
    })

    it('should accept IPv4 in URL format', () => {
      const result = normalizeUrl('https://10.0.0.1:443')
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.hostname).toBe('10.0.0.1')
        expect(result.data.port).toBe(443)
      }
    })
  })
})
