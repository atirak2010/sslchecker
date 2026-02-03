/**
 * TLS Fetcher Module
 * Story A3: Fetch and parse SSL/TLS certificates
 *
 * Connects to servers via TLS and extracts certificate details
 * for evaluation by the certificate evaluator.
 */

import * as tls from 'tls'

// ============================================================
// Types
// ============================================================

export interface DistinguishedName {
  CN?: string   // Common Name
  O?: string    // Organization
  OU?: string   // Organizational Unit
  C?: string    // Country
  ST?: string   // State/Province
  L?: string    // Locality
}

export interface ParsedCertificate {
  subject: DistinguishedName
  issuer: DistinguishedName
  validFrom: Date
  validTo: Date
  serialNumber: string
  fingerprint: string
  fingerprintSha256: string
  subjectAltNames: string[]
}

export interface TlsConnectionInfo {
  resolvedIp: string
  protocol: string
  cipher: string
  connectTime: number
}

export interface TlsFetchSuccess {
  certificate: ParsedCertificate
  connection: TlsConnectionInfo
}

export type TlsFetchErrorCode =
  | 'TIMEOUT'
  | 'HANDSHAKE_FAILED'
  | 'CONNECTION_REFUSED'
  | 'PARSE_ERROR'

export interface TlsFetchError {
  code: TlsFetchErrorCode
  message: string
}

export type TlsResult =
  | { success: true; data: TlsFetchSuccess }
  | { success: false; error: TlsFetchError }

// ============================================================
// Helper Functions
// ============================================================

/**
 * Parse Subject Alternative Names from certificate
 * Filters to DNS entries only
 */
export function parseSANs(subjectaltname?: string): string[] {
  if (!subjectaltname) return []

  return subjectaltname
    .split(', ')
    .filter((s) => s.startsWith('DNS:'))
    .map((s) => s.replace('DNS:', ''))
}

/**
 * Parse Distinguished Name (subject/issuer) from certificate
 */
export function parseDistinguishedName(
  dn: Record<string, string | undefined> | undefined
): DistinguishedName {
  if (!dn) return {}

  return {
    CN: dn.CN,
    O: dn.O,
    OU: dn.OU,
    C: dn.C,
    ST: dn.ST,
    L: dn.L,
  }
}

/**
 * Parse certificate date string to Date object
 * Format: "Jan 15 00:00:00 2024 GMT"
 */
function parseCertDate(dateStr: string): Date {
  return new Date(dateStr)
}

/**
 * Parse the raw certificate into our ParsedCertificate format
 */
function parseCertificate(cert: tls.PeerCertificate): ParsedCertificate {
  return {
    subject: parseDistinguishedName(cert.subject as unknown as Record<string, string>),
    issuer: parseDistinguishedName(cert.issuer as unknown as Record<string, string>),
    validFrom: parseCertDate(cert.valid_from),
    validTo: parseCertDate(cert.valid_to),
    serialNumber: cert.serialNumber || '',
    fingerprint: cert.fingerprint || '',
    fingerprintSha256: cert.fingerprint256 || '',
    subjectAltNames: parseSANs(cert.subjectaltname),
  }
}

/**
 * Determine error code from socket error
 */
function getErrorCode(err: NodeJS.ErrnoException): TlsFetchErrorCode {
  if (err.code === 'ECONNREFUSED') {
    return 'CONNECTION_REFUSED'
  }
  if (err.code === 'ETIMEDOUT' || err.message.includes('timeout')) {
    return 'TIMEOUT'
  }
  return 'HANDSHAKE_FAILED'
}

// ============================================================
// Main Function
// ============================================================

/**
 * Fetch and parse TLS certificate from a server
 *
 * @param hostname - The hostname for SNI
 * @param port - The port to connect to
 * @param resolvedIp - The resolved IP address to connect to (from SSRF guard)
 * @param timeout - Connection timeout in milliseconds (default: 10000)
 * @returns TlsResult with certificate data or error
 */
export async function fetchCertificate(
  hostname: string,
  port: number,
  resolvedIp: string,
  timeout: number = 10000
): Promise<TlsResult> {
  const startTime = Date.now()

  return new Promise((resolve) => {
    const socket = tls.connect({
      host: resolvedIp,
      port,
      servername: hostname, // SNI - send hostname for virtual hosts
      rejectUnauthorized: false, // Accept self-signed certs
      timeout,
    })

    // Handle successful TLS connection
    socket.on('secureConnect', () => {
      try {
        const cert = socket.getPeerCertificate(true)
        const protocol = socket.getProtocol() || 'unknown'
        const cipher = socket.getCipher()?.name || 'unknown'
        const connectTime = Date.now() - startTime

        socket.destroy()

        const parsedCert = parseCertificate(cert)

        resolve({
          success: true,
          data: {
            certificate: parsedCert,
            connection: {
              resolvedIp,
              protocol,
              cipher,
              connectTime,
            },
          },
        })
      } catch (err) {
        socket.destroy()
        resolve({
          success: false,
          error: {
            code: 'PARSE_ERROR',
            message: `Failed to parse certificate: ${(err as Error).message}`,
          },
        })
      }
    })

    // Handle connection errors
    socket.on('error', (err: NodeJS.ErrnoException) => {
      socket.destroy()
      resolve({
        success: false,
        error: {
          code: getErrorCode(err),
          message: err.message,
        },
      })
    })

    // Handle timeout
    socket.on('timeout', () => {
      socket.destroy()
      resolve({
        success: false,
        error: {
          code: 'TIMEOUT',
          message: `Connection timed out after ${timeout}ms`,
        },
      })
    })
  })
}
