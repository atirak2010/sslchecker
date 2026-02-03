/**
 * SSRF Guard Module
 * Story A2: Protect against Server-Side Request Forgery attacks
 *
 * Blocks requests to:
 * - Private IP ranges (10.x, 172.16-31.x, 192.168.x)
 * - Loopback addresses (127.x, ::1)
 * - Link-local addresses (169.254.x, fe80::)
 * - Cloud metadata endpoints (169.254.169.254, etc.)
 * - Multicast and reserved addresses
 */

import { promises as dns } from 'dns'

// ============================================================
// Types
// ============================================================

export type SsrfErrorCode = 'SSRF_BLOCKED' | 'DNS_FAILED' | 'NO_VALID_IP'

export interface SsrfError {
  code: SsrfErrorCode
  message: string
  blockedIp?: string
  reason: string
}

export interface SsrfCheckResult {
  allowed: boolean
  resolvedIp: string
  allResolvedIps: string[]
}

export type SsrfResult =
  | { success: true; data: SsrfCheckResult }
  | { success: false; error: SsrfError }

export interface SsrfOptions {
  allowPrivate?: boolean  // Allow private/internal IP addresses
}

interface BlockedResult {
  blocked: boolean
  reason: string
}

// ============================================================
// Cloud Metadata IPs
// ============================================================

const METADATA_IPS = new Set([
  '169.254.169.254', // AWS, GCP, Azure
  '100.100.100.200', // Alibaba Cloud
])

const METADATA_IPV6 = new Set([
  'fd00:ec2::254', // AWS IPv6 metadata
])

// ============================================================
// IPv4 Helpers
// ============================================================

/**
 * Convert IPv4 string to 32-bit number
 */
function ipv4ToNumber(ip: string): number {
  const parts = ip.split('.')
  if (parts.length !== 4) return -1

  let result = 0
  for (const part of parts) {
    const num = parseInt(part, 10)
    if (isNaN(num) || num < 0 || num > 255) return -1
    result = (result << 8) + num
  }
  return result >>> 0 // Convert to unsigned
}

/**
 * Check if IPv4 is in CIDR range
 */
function isInCidr(ip: string, cidr: string): boolean {
  const [range, bitsStr] = cidr.split('/')
  const bits = parseInt(bitsStr, 10)

  const ipNum = ipv4ToNumber(ip)
  const rangeNum = ipv4ToNumber(range)

  if (ipNum === -1 || rangeNum === -1) return false

  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0
  return (ipNum & mask) === (rangeNum & mask)
}

/**
 * Check if string is valid IPv4 address
 */
function isIPv4(ip: string): boolean {
  const parts = ip.split('.')
  if (parts.length !== 4) return false

  for (const part of parts) {
    const num = parseInt(part, 10)
    if (isNaN(num) || num < 0 || num > 255) return false
    if (part !== String(num)) return false // No leading zeros
  }
  return true
}

/**
 * Check if string is valid IPv6 address (simplified check)
 */
function isIPv6(ip: string): boolean {
  // Simple check: contains colons and no dots (except IPv4-mapped)
  return ip.includes(':') && !ip.includes('.') || ip.includes('::')
}

// ============================================================
// IPv4 Classification
// ============================================================

/**
 * Check if IPv4 address is private/reserved (AC2, AC3)
 */
export function isPrivateIPv4(ip: string): boolean {
  if (!isIPv4(ip)) return false

  // Private ranges (AC2)
  if (isInCidr(ip, '10.0.0.0/8')) return true      // Class A private
  if (isInCidr(ip, '172.16.0.0/12')) return true   // Class B private
  if (isInCidr(ip, '192.168.0.0/16')) return true  // Class C private

  // Reserved/Special (AC3)
  if (isInCidr(ip, '127.0.0.0/8')) return true     // Loopback
  if (isInCidr(ip, '0.0.0.0/8')) return true       // "This" network
  if (isInCidr(ip, '169.254.0.0/16')) return true  // Link-local
  if (isInCidr(ip, '224.0.0.0/4')) return true     // Multicast
  if (isInCidr(ip, '240.0.0.0/4')) return true     // Reserved

  return false
}

// ============================================================
// IPv6 Classification
// ============================================================

/**
 * Normalize IPv6 address to full form for comparison
 */
function normalizeIPv6(ip: string): string {
  // Handle :: expansion
  const parts = ip.toLowerCase().split(':')

  // Find :: position
  const doubleColonIndex = parts.indexOf('')
  if (doubleColonIndex !== -1) {
    // Count non-empty parts
    const nonEmpty = parts.filter(p => p !== '')
    const missing = 8 - nonEmpty.length
    const expansion = Array(missing).fill('0000')

    // Rebuild
    const before = parts.slice(0, doubleColonIndex).filter(p => p !== '')
    const after = parts.slice(doubleColonIndex + 1).filter(p => p !== '')
    const expanded = [...before, ...expansion, ...after]

    return expanded.map(p => p.padStart(4, '0')).join(':')
  }

  return parts.map(p => p.padStart(4, '0')).join(':')
}

/**
 * Check if IPv6 starts with prefix
 */
function ipv6StartsWith(ip: string, prefix: string): boolean {
  const normalized = normalizeIPv6(ip)
  const normalizedPrefix = normalizeIPv6(prefix)

  // Compare hex values for prefix length
  return normalized.startsWith(normalizedPrefix.replace(/:0000/g, ':').replace(/^0000:/, ''))
    || normalized.toLowerCase().startsWith(prefix.toLowerCase().replace(/::/g, ':0000:'))
}

/**
 * Check if IPv6 address is private/reserved (AC4)
 */
export function isPrivateIPv6(ip: string): boolean {
  if (!isIPv6(ip)) return false

  const normalized = normalizeIPv6(ip).toLowerCase()

  // Loopback ::1
  if (normalized === '0000:0000:0000:0000:0000:0000:0000:0001') return true
  if (ip === '::1' || ip === '0:0:0:0:0:0:0:1') return true

  // Unspecified ::
  if (normalized === '0000:0000:0000:0000:0000:0000:0000:0000') return true
  if (ip === '::' || ip === '0:0:0:0:0:0:0:0') return true

  // Link-local fe80::/10 (fe80 - febf)
  const firstPart = ip.split(':')[0].toLowerCase()
  if (firstPart.startsWith('fe8') || firstPart.startsWith('fe9') ||
      firstPart.startsWith('fea') || firstPart.startsWith('feb')) {
    return true
  }

  // Unique local fc00::/7 (fc00 - fdff)
  if (firstPart.startsWith('fc') || firstPart.startsWith('fd')) {
    return true
  }

  // Multicast ff00::/8
  if (firstPart.startsWith('ff')) {
    return true
  }

  return false
}

// ============================================================
// Metadata IP Check
// ============================================================

/**
 * Check if IP is a cloud metadata endpoint (AC5)
 */
export function isMetadataIP(ip: string): boolean {
  // Check IPv4 metadata
  if (METADATA_IPS.has(ip)) return true

  // Check IPv6 metadata (normalize for comparison)
  if (METADATA_IPV6.has(ip.toLowerCase())) return true

  // Also check expanded form
  const normalized = isIPv6(ip) ? normalizeIPv6(ip).toLowerCase() : ip
  for (const metaIp of METADATA_IPV6) {
    if (normalizeIPv6(metaIp).toLowerCase() === normalized) return true
  }

  return false
}

// ============================================================
// Combined Block Check
// ============================================================

/**
 * Check if IP should be blocked (AC8)
 * Returns blocked status and reason
 */
export function isBlockedIP(ip: string): BlockedResult {
  // Check metadata first (most specific)
  if (isMetadataIP(ip)) {
    return { blocked: true, reason: 'Blocked: cloud metadata endpoint' }
  }

  // Check IPv4
  if (isIPv4(ip)) {
    if (isInCidr(ip, '127.0.0.0/8')) {
      return { blocked: true, reason: 'Blocked: loopback address' }
    }
    if (isPrivateIPv4(ip)) {
      return { blocked: true, reason: 'Blocked: private IP address' }
    }
  }

  // Check IPv6
  if (isIPv6(ip)) {
    const normalized = normalizeIPv6(ip).toLowerCase()
    if (normalized === '0000:0000:0000:0000:0000:0000:0000:0001' ||
        ip === '::1' || ip === '0:0:0:0:0:0:0:1') {
      return { blocked: true, reason: 'Blocked: loopback address' }
    }
    if (isPrivateIPv6(ip)) {
      return { blocked: true, reason: 'Blocked: private IPv6 address' }
    }
  }

  return { blocked: false, reason: '' }
}

// ============================================================
// Main SSRF Check Function
// ============================================================

/**
 * Check if hostname is safe to connect to (AC1, AC6, AC7, AC8)
 *
 * Resolves DNS and checks all IPs against blocklist.
 * Returns the first allowed IP for connection.
 * Supports direct IP address input (skips DNS resolution).
 *
 * @param hostname - The hostname or IP address to check
 * @param port - The port (unused but kept for API consistency)
 * @param options - Optional settings (allowPrivate: bypass private IP check)
 * @returns SsrfResult with allowed IP or error
 */
export async function checkSsrf(
  hostname: string,
  port: number,
  options: SsrfOptions = {}
): Promise<SsrfResult> {
  const { allowPrivate = false } = options
  let allResolvedIps: string[] = []

  // Check if hostname is already an IP address
  if (isIPv4(hostname) || isIPv6(hostname)) {
    // Skip DNS resolution, use IP directly
    allResolvedIps = [hostname]
  } else {
    // Resolve DNS (AC1)
    let ipv4Addresses: string[] = []
    let ipv6Addresses: string[] = []
    let dnsError: Error | null = null

    try {
      ipv4Addresses = await dns.resolve4(hostname)
    } catch (e) {
      dnsError = e as Error
    }

    try {
      ipv6Addresses = await dns.resolve6(hostname)
    } catch (e) {
      if (!ipv4Addresses.length) {
        dnsError = e as Error
      }
    }

    allResolvedIps = [...ipv4Addresses, ...ipv6Addresses]

    // Check if DNS resolution failed completely
    if (allResolvedIps.length === 0) {
      return {
        success: false,
        error: {
          code: 'DNS_FAILED',
          message: `DNS resolution failed for ${hostname}`,
          reason: dnsError?.message || 'No IP addresses resolved',
        },
      }
    }
  }

  // If allowPrivate is true, skip blocklist check and return first IP
  if (allowPrivate) {
    return {
      success: true,
      data: {
        allowed: true,
        resolvedIp: allResolvedIps[0],
        allResolvedIps,
      },
    }
  }

  // Check each IP against blocklist (AC6 - use first allowed)
  const blockedIps: Array<{ ip: string; reason: string }> = []

  for (const ip of allResolvedIps) {
    const check = isBlockedIP(ip)
    if (!check.blocked) {
      // Found an allowed IP - return success (AC6)
      return {
        success: true,
        data: {
          allowed: true,
          resolvedIp: ip,
          allResolvedIps,
        },
      }
    }
    blockedIps.push({ ip, reason: check.reason })
  }

  // All IPs blocked (AC8)
  const firstBlocked = blockedIps[0]
  return {
    success: false,
    error: {
      code: 'SSRF_BLOCKED',
      message: `All resolved IPs are blocked for ${hostname}`,
      blockedIp: firstBlocked.ip,
      reason: firstBlocked.reason,
    },
  }
}
