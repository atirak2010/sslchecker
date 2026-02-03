/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  fetchCertificate,
  parseSANs,
  parseDistinguishedName,
  type ParsedCertificate,
} from '../tls-fetcher'
import * as tls from 'tls'
import { EventEmitter } from 'events'

// Mock TLS module
vi.mock('tls', () => ({
  connect: vi.fn(),
}))

describe('TLS Fetcher', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // Helper to create mock socket
  function createMockSocket() {
    const socket = new EventEmitter() as EventEmitter & {
      destroy: ReturnType<typeof vi.fn>
      getPeerCertificate: ReturnType<typeof vi.fn>
      getProtocol: ReturnType<typeof vi.fn>
      getCipher: ReturnType<typeof vi.fn>
    }
    socket.destroy = vi.fn()
    socket.getPeerCertificate = vi.fn()
    socket.getProtocol = vi.fn().mockReturnValue('TLSv1.3')
    socket.getCipher = vi.fn().mockReturnValue({ name: 'TLS_AES_256_GCM_SHA384' })
    return socket
  }

  // Sample certificate data
  const mockCertData = {
    subject: { CN: 'example.com', O: 'Example Inc', C: 'US' },
    issuer: { CN: 'DigiCert SHA2', O: 'DigiCert Inc', C: 'US' },
    valid_from: 'Jan 15 00:00:00 2024 GMT',
    valid_to: 'Jan 15 23:59:59 2025 GMT',
    serialNumber: 'ABC123DEF456',
    fingerprint: 'AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12',
    fingerprint256: 'AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90',
    subjectaltname: 'DNS:example.com, DNS:www.example.com, DNS:api.example.com',
  }

  describe('fetchCertificate', () => {
    it('should successfully fetch and parse certificate', async () => {
      const mockSocket = createMockSocket()
      mockSocket.getPeerCertificate.mockReturnValue(mockCertData)
      ;(tls.connect as ReturnType<typeof vi.fn>).mockReturnValue(mockSocket)

      // Simulate successful connection
      const resultPromise = fetchCertificate('example.com', 443, '93.184.216.34')

      // Emit secureConnect after a tick
      setImmediate(() => mockSocket.emit('secureConnect'))

      const result = await resultPromise

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.certificate.subject.CN).toBe('example.com')
        expect(result.data.certificate.issuer.CN).toBe('DigiCert SHA2')
        expect(result.data.certificate.subjectAltNames).toContain('example.com')
        expect(result.data.certificate.subjectAltNames).toContain('www.example.com')
        expect(result.data.connection.resolvedIp).toBe('93.184.216.34')
      }
    })

    it('should handle connection timeout', async () => {
      const mockSocket = createMockSocket()
      ;(tls.connect as ReturnType<typeof vi.fn>).mockReturnValue(mockSocket)

      const resultPromise = fetchCertificate('slow.example.com', 443, '1.2.3.4', 100)

      setImmediate(() => mockSocket.emit('timeout'))

      const result = await resultPromise

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('TIMEOUT')
      }
      expect(mockSocket.destroy).toHaveBeenCalled()
    })

    it('should handle TLS handshake failure', async () => {
      const mockSocket = createMockSocket()
      ;(tls.connect as ReturnType<typeof vi.fn>).mockReturnValue(mockSocket)

      const resultPromise = fetchCertificate('bad-ssl.example.com', 443, '1.2.3.4')

      setImmediate(() => mockSocket.emit('error', new Error('UNABLE_TO_VERIFY_LEAF_SIGNATURE')))

      const result = await resultPromise

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('HANDSHAKE_FAILED')
        expect(result.error.message).toContain('UNABLE_TO_VERIFY_LEAF_SIGNATURE')
      }
    })

    it('should handle connection refused', async () => {
      const mockSocket = createMockSocket()
      ;(tls.connect as ReturnType<typeof vi.fn>).mockReturnValue(mockSocket)

      const resultPromise = fetchCertificate('closed.example.com', 443, '1.2.3.4')

      setImmediate(() => {
        const err = new Error('connect ECONNREFUSED') as NodeJS.ErrnoException
        err.code = 'ECONNREFUSED'
        mockSocket.emit('error', err)
      })

      const result = await resultPromise

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('CONNECTION_REFUSED')
      }
    })

    it('should use SNI (servername) for TLS connection', async () => {
      const mockSocket = createMockSocket()
      mockSocket.getPeerCertificate.mockReturnValue(mockCertData)
      ;(tls.connect as ReturnType<typeof vi.fn>).mockReturnValue(mockSocket)

      const resultPromise = fetchCertificate('example.com', 443, '93.184.216.34')
      setImmediate(() => mockSocket.emit('secureConnect'))
      await resultPromise

      expect(tls.connect).toHaveBeenCalledWith(
        expect.objectContaining({
          host: '93.184.216.34',
          port: 443,
          servername: 'example.com',
        })
      )
    })

    it('should accept self-signed certificates', async () => {
      const mockSocket = createMockSocket()
      mockSocket.getPeerCertificate.mockReturnValue(mockCertData)
      ;(tls.connect as ReturnType<typeof vi.fn>).mockReturnValue(mockSocket)

      fetchCertificate('self-signed.example.com', 443, '1.2.3.4')

      expect(tls.connect).toHaveBeenCalledWith(
        expect.objectContaining({
          rejectUnauthorized: false,
        })
      )
    })
  })

  describe('parseSANs', () => {
    it('should parse DNS SANs correctly', () => {
      const sans = parseSANs('DNS:example.com, DNS:www.example.com, DNS:api.example.com')
      expect(sans).toEqual(['example.com', 'www.example.com', 'api.example.com'])
    })

    it('should filter out non-DNS SANs', () => {
      const sans = parseSANs('DNS:example.com, IP Address:192.168.1.1, email:admin@example.com')
      expect(sans).toEqual(['example.com'])
    })

    it('should handle empty string', () => {
      const sans = parseSANs('')
      expect(sans).toEqual([])
    })

    it('should handle undefined', () => {
      const sans = parseSANs(undefined)
      expect(sans).toEqual([])
    })

    it('should handle wildcard SANs', () => {
      const sans = parseSANs('DNS:*.example.com, DNS:example.com')
      expect(sans).toEqual(['*.example.com', 'example.com'])
    })
  })

  describe('parseDistinguishedName', () => {
    it('should parse subject/issuer object correctly', () => {
      const dn = parseDistinguishedName({
        CN: 'example.com',
        O: 'Example Inc',
        OU: 'IT Department',
        C: 'US',
        ST: 'California',
        L: 'San Francisco',
      })
      expect(dn.CN).toBe('example.com')
      expect(dn.O).toBe('Example Inc')
      expect(dn.C).toBe('US')
    })

    it('should handle missing fields', () => {
      const dn = parseDistinguishedName({ CN: 'example.com' })
      expect(dn.CN).toBe('example.com')
      expect(dn.O).toBeUndefined()
    })

    it('should handle empty object', () => {
      const dn = parseDistinguishedName({})
      expect(dn.CN).toBeUndefined()
    })
  })

  describe('Certificate Date Parsing', () => {
    it('should parse valid_from date correctly', async () => {
      const mockSocket = createMockSocket()
      mockSocket.getPeerCertificate.mockReturnValue(mockCertData)
      ;(tls.connect as ReturnType<typeof vi.fn>).mockReturnValue(mockSocket)

      const resultPromise = fetchCertificate('example.com', 443, '93.184.216.34')
      setImmediate(() => mockSocket.emit('secureConnect'))

      const result = await resultPromise

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.certificate.validFrom).toBeInstanceOf(Date)
        expect(result.data.certificate.validTo).toBeInstanceOf(Date)
      }
    })
  })
})
