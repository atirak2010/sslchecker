/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'
import {
  isPrivateIPv4,
  isPrivateIPv6,
  isMetadataIP,
  isBlockedIP,
  checkSsrf,
} from '../ssrf-guard'

// Mock DNS module with proper structure
vi.mock('dns', async (importOriginal) => {
  const actual = await importOriginal<typeof import('dns')>()
  return {
    ...actual,
    promises: {
      ...actual.promises,
      resolve4: vi.fn(),
      resolve6: vi.fn(),
    },
  }
})

import { promises as dns } from 'dns'

describe('SSRF Guard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // AC2: Block Private IP Ranges (IPv4)
  describe('isPrivateIPv4', () => {
    describe('AC2: Block Private Ranges', () => {
      it('should block 10.0.0.0/8 range', () => {
        expect(isPrivateIPv4('10.0.0.1')).toBe(true)
        expect(isPrivateIPv4('10.255.255.255')).toBe(true)
        expect(isPrivateIPv4('10.100.50.25')).toBe(true)
      })

      it('should block 172.16.0.0/12 range', () => {
        expect(isPrivateIPv4('172.16.0.1')).toBe(true)
        expect(isPrivateIPv4('172.31.255.255')).toBe(true)
        expect(isPrivateIPv4('172.20.10.5')).toBe(true)
      })

      it('should NOT block 172.32.x.x (outside /12 range)', () => {
        expect(isPrivateIPv4('172.32.0.1')).toBe(false)
        expect(isPrivateIPv4('172.15.255.255')).toBe(false)
      })

      it('should block 192.168.0.0/16 range', () => {
        expect(isPrivateIPv4('192.168.0.1')).toBe(true)
        expect(isPrivateIPv4('192.168.255.255')).toBe(true)
        expect(isPrivateIPv4('192.168.1.100')).toBe(true)
      })
    })

    describe('AC3: Block Reserved/Special IPs', () => {
      it('should block 127.0.0.0/8 (localhost)', () => {
        expect(isPrivateIPv4('127.0.0.1')).toBe(true)
        expect(isPrivateIPv4('127.255.255.255')).toBe(true)
        expect(isPrivateIPv4('127.0.0.2')).toBe(true)
      })

      it('should block 0.0.0.0/8', () => {
        expect(isPrivateIPv4('0.0.0.0')).toBe(true)
        expect(isPrivateIPv4('0.255.255.255')).toBe(true)
      })

      it('should block 169.254.0.0/16 (link-local)', () => {
        expect(isPrivateIPv4('169.254.0.1')).toBe(true)
        expect(isPrivateIPv4('169.254.255.255')).toBe(true)
        expect(isPrivateIPv4('169.254.169.254')).toBe(true)
      })

      it('should block 224.0.0.0/4 (multicast)', () => {
        expect(isPrivateIPv4('224.0.0.1')).toBe(true)
        expect(isPrivateIPv4('239.255.255.255')).toBe(true)
      })

      it('should block 240.0.0.0/4 (reserved)', () => {
        expect(isPrivateIPv4('240.0.0.1')).toBe(true)
        expect(isPrivateIPv4('255.255.255.255')).toBe(true)
      })
    })

    describe('Allow Public IPs', () => {
      it('should allow public IPs', () => {
        expect(isPrivateIPv4('8.8.8.8')).toBe(false) // Google DNS
        expect(isPrivateIPv4('1.1.1.1')).toBe(false) // Cloudflare
        expect(isPrivateIPv4('142.250.185.14')).toBe(false) // Google
        expect(isPrivateIPv4('104.16.132.229')).toBe(false) // Cloudflare
      })
    })
  })

  // AC4: Block IPv6 Special Addresses
  describe('isPrivateIPv6', () => {
    it('should block ::1 (localhost)', () => {
      expect(isPrivateIPv6('::1')).toBe(true)
      expect(isPrivateIPv6('0:0:0:0:0:0:0:1')).toBe(true)
    })

    it('should block :: (unspecified)', () => {
      expect(isPrivateIPv6('::')).toBe(true)
      expect(isPrivateIPv6('0:0:0:0:0:0:0:0')).toBe(true)
    })

    it('should block fe80::/10 (link-local)', () => {
      expect(isPrivateIPv6('fe80::1')).toBe(true)
      expect(isPrivateIPv6('fe80:0:0:0:0:0:0:1')).toBe(true)
      expect(isPrivateIPv6('febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff')).toBe(true)
    })

    it('should block fc00::/7 (unique local)', () => {
      expect(isPrivateIPv6('fc00::1')).toBe(true)
      expect(isPrivateIPv6('fd00::1')).toBe(true)
      expect(isPrivateIPv6('fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff')).toBe(true)
    })

    it('should block ff00::/8 (multicast)', () => {
      expect(isPrivateIPv6('ff00::1')).toBe(true)
      expect(isPrivateIPv6('ff02::1')).toBe(true)
    })

    it('should allow public IPv6', () => {
      expect(isPrivateIPv6('2607:f8b0:4004:800::200e')).toBe(false) // Google
      expect(isPrivateIPv6('2606:4700:4700::1111')).toBe(false) // Cloudflare
    })
  })

  // AC5: Block Cloud Metadata Endpoints
  describe('isMetadataIP', () => {
    it('should block AWS/GCP/Azure metadata IP', () => {
      expect(isMetadataIP('169.254.169.254')).toBe(true)
    })

    it('should block Alibaba Cloud metadata IP', () => {
      expect(isMetadataIP('100.100.100.200')).toBe(true)
    })

    it('should block AWS IPv6 metadata', () => {
      expect(isMetadataIP('fd00:ec2::254')).toBe(true)
    })

    it('should not block regular IPs', () => {
      expect(isMetadataIP('8.8.8.8')).toBe(false)
      expect(isMetadataIP('169.254.0.1')).toBe(false) // Link-local but not metadata
    })
  })

  // AC8: isBlockedIP combines all checks
  describe('isBlockedIP', () => {
    it('should return blocked with reason for private IP', () => {
      const result = isBlockedIP('10.0.0.1')
      expect(result.blocked).toBe(true)
      expect(result.reason).toContain('private')
    })

    it('should return blocked with reason for localhost', () => {
      const result = isBlockedIP('127.0.0.1')
      expect(result.blocked).toBe(true)
      expect(result.reason).toContain('loopback')
    })

    it('should return blocked with reason for metadata IP', () => {
      const result = isBlockedIP('169.254.169.254')
      expect(result.blocked).toBe(true)
      expect(result.reason).toContain('metadata')
    })

    it('should return allowed for public IP', () => {
      const result = isBlockedIP('8.8.8.8')
      expect(result.blocked).toBe(false)
      expect(result.reason).toBe('')
    })
  })

  // AC1, AC6: DNS Resolution and checkSsrf
  describe('checkSsrf', () => {
    it('should allow public IP resolution', async () => {
      (dns.resolve4 as Mock).mockResolvedValue(['142.250.185.14'])
      ;(dns.resolve6 as Mock).mockResolvedValue([])

      const result = await checkSsrf('google.com', 443)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.allowed).toBe(true)
        expect(result.data.resolvedIp).toBe('142.250.185.14')
      }
    })

    it('should block private IP resolution', async () => {
      (dns.resolve4 as Mock).mockResolvedValue(['10.0.0.1'])
      ;(dns.resolve6 as Mock).mockResolvedValue([])

      const result = await checkSsrf('internal.corp', 443)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('SSRF_BLOCKED')
        expect(result.error.blockedIp).toBe('10.0.0.1')
      }
    })

    it('should block localhost resolution', async () => {
      (dns.resolve4 as Mock).mockResolvedValue(['127.0.0.1'])
      ;(dns.resolve6 as Mock).mockResolvedValue([])

      const result = await checkSsrf('localhost', 443)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('SSRF_BLOCKED')
      }
    })

    it('should handle DNS failure gracefully', async () => {
      (dns.resolve4 as Mock).mockRejectedValue(new Error('ENOTFOUND'))
      ;(dns.resolve6 as Mock).mockRejectedValue(new Error('ENOTFOUND'))

      const result = await checkSsrf('nonexistent.invalid', 443)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('DNS_FAILED')
      }
    })

    it('should prefer IPv4 if available and allowed', async () => {
      (dns.resolve4 as Mock).mockResolvedValue(['142.250.185.14'])
      ;(dns.resolve6 as Mock).mockResolvedValue(['2607:f8b0:4004:800::200e'])

      const result = await checkSsrf('google.com', 443)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.resolvedIp).toBe('142.250.185.14')
        expect(result.data.allResolvedIps).toContain('142.250.185.14')
        expect(result.data.allResolvedIps).toContain('2607:f8b0:4004:800::200e')
      }
    })

    it('should use IPv6 if IPv4 is blocked', async () => {
      (dns.resolve4 as Mock).mockResolvedValue(['10.0.0.1'])
      ;(dns.resolve6 as Mock).mockResolvedValue(['2607:f8b0:4004:800::200e'])

      const result = await checkSsrf('mixed.example.com', 443)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.resolvedIp).toBe('2607:f8b0:4004:800::200e')
      }
    })

    it('should block if all resolved IPs are blocked', async () => {
      (dns.resolve4 as Mock).mockResolvedValue(['10.0.0.1', '192.168.1.1'])
      ;(dns.resolve6 as Mock).mockResolvedValue(['::1'])

      const result = await checkSsrf('all-internal.corp', 443)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('SSRF_BLOCKED')
      }
    })

    it('should return all resolved IPs for transparency', async () => {
      (dns.resolve4 as Mock).mockResolvedValue(['142.250.185.14', '142.250.185.15'])
      ;(dns.resolve6 as Mock).mockResolvedValue(['2607:f8b0:4004:800::200e'])

      const result = await checkSsrf('google.com', 443)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.allResolvedIps.length).toBe(3)
      }
    })

    it('should accept direct IPv4 address without DNS resolution', async () => {
      // DNS should NOT be called when IP is provided directly
      const result = await checkSsrf('8.8.8.8', 443)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.resolvedIp).toBe('8.8.8.8')
        expect(result.data.allResolvedIps).toEqual(['8.8.8.8'])
      }
      // Verify DNS was not called
      expect(dns.resolve4).not.toHaveBeenCalled()
      expect(dns.resolve6).not.toHaveBeenCalled()
    })

    it('should block private IPv4 address when provided directly', async () => {
      const result = await checkSsrf('10.0.0.1', 443)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('SSRF_BLOCKED')
        expect(result.error.blockedIp).toBe('10.0.0.1')
      }
    })

    it('should block localhost IPv4 when provided directly', async () => {
      const result = await checkSsrf('127.0.0.1', 443)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.code).toBe('SSRF_BLOCKED')
      }
    })

    it('should accept public IPv4 address directly', async () => {
      const result = await checkSsrf('142.250.185.14', 443)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.resolvedIp).toBe('142.250.185.14')
      }
    })

    it('should allow private IP when allowPrivate option is true', async () => {
      const result = await checkSsrf('10.0.0.1', 443, { allowPrivate: true })

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.resolvedIp).toBe('10.0.0.1')
      }
    })

    it('should allow localhost when allowPrivate option is true', async () => {
      const result = await checkSsrf('127.0.0.1', 443, { allowPrivate: true })

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.resolvedIp).toBe('127.0.0.1')
      }
    })

    it('should allow 192.168.x.x when allowPrivate option is true', async () => {
      const result = await checkSsrf('192.168.1.100', 443, { allowPrivate: true })

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.resolvedIp).toBe('192.168.1.100')
      }
    })
  })
})
