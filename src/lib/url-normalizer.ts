/**
 * URL Normalizer Module
 * Story A1: Normalize and validate input URL/domain:port
 */

export type NormalizeErrorCode =
  | 'EMPTY_INPUT'
  | 'INVALID_HOSTNAME'
  | 'UNSUPPORTED_SCHEME'
  | 'INVALID_PORT'
  | 'MALFORMED_URL'

export interface NormalizedUrl {
  hostname: string
  port: number
  original: string
  normalizedUrl: string
}

export interface NormalizeError {
  code: NormalizeErrorCode
  message: string
  input: string
}

export type NormalizeResult =
  | { success: true; data: NormalizedUrl }
  | { success: false; error: NormalizeError }

// Hostname validation constants (RFC 1123)
const MAX_HOSTNAME_LENGTH = 253
const MAX_LABEL_LENGTH = 63

/**
 * Validates a single hostname label (part between dots)
 * - Alphanumeric and hyphens only
 * - Cannot start or end with hyphen
 * - Length 1-63 characters
 *
 * Note: Uses explicit checks instead of lookbehind regex for browser compatibility
 */
function isValidLabel(label: string): boolean {
  if (!label || label.length > MAX_LABEL_LENGTH) {
    return false
  }

  // Cannot start or end with hyphen
  if (label.startsWith('-') || label.endsWith('-')) {
    return false
  }

  // Must contain only alphanumeric and hyphens
  return /^[a-z0-9-]+$/i.test(label)
}

/**
 * Validates a hostname according to RFC 1123
 */
function isValidHostname(hostname: string): boolean {
  if (!hostname || hostname.length > MAX_HOSTNAME_LENGTH) {
    return false
  }

  // Check for spaces or invalid characters
  if (/\s/.test(hostname)) {
    return false
  }

  const labels = hostname.split('.')

  // Each label must be valid
  for (const label of labels) {
    if (!isValidLabel(label)) {
      return false
    }
  }

  return true
}

/**
 * Validates port number
 */
function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535
}

/**
 * Creates an error result
 */
function createError(
  code: NormalizeErrorCode,
  message: string,
  input: string
): NormalizeResult {
  return {
    success: false,
    error: { code, message, input },
  }
}

/**
 * Creates a success result
 */
function createSuccess(
  hostname: string,
  port: number,
  original: string
): NormalizeResult {
  return {
    success: true,
    data: {
      hostname,
      port,
      original,
      normalizedUrl: `${hostname}:${port}`,
    },
  }
}

/**
 * Normalizes a URL or domain input to a standard format.
 *
 * @param input - The URL or domain to normalize (e.g., "example.com", "https://example.com:8443")
 * @returns A result object containing either the normalized URL data or an error
 *
 * @example
 * ```typescript
 * const result = normalizeUrl('https://example.com:8443/path')
 * if (result.success) {
 *   console.log(result.data.hostname) // "example.com"
 *   console.log(result.data.port)     // 8443
 * }
 * ```
 */
export function normalizeUrl(input: string): NormalizeResult {
  // Trim whitespace
  const trimmed = input.trim()

  // Check for empty input
  if (!trimmed) {
    return createError(
      'EMPTY_INPUT',
      'Input cannot be empty',
      input
    )
  }

  let hostname: string
  let port: number = 443 // Default port

  // Check if input has a scheme
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)

  if (hasScheme) {
    // Extract scheme and validate
    const schemeMatch = trimmed.match(/^([a-z][a-z0-9+.-]*):\/\//i)
    const scheme = schemeMatch?.[1]?.toLowerCase()

    if (scheme && scheme !== 'https') {
      return createError(
        'UNSUPPORTED_SCHEME',
        `Unsupported scheme "${scheme}". Only "https" is allowed`,
        input
      )
    }

    // Parse as URL
    try {
      const url = new URL(trimmed)
      hostname = url.hostname.toLowerCase()

      // Extract port
      if (url.port) {
        const parsedPort = parseInt(url.port, 10)
        if (isNaN(parsedPort) || !isValidPort(parsedPort)) {
          return createError(
            'INVALID_PORT',
            `Invalid port number`,
            input
          )
        }
        port = parsedPort
      }
    } catch {
      return createError(
        'MALFORMED_URL',
        'Failed to parse URL',
        input
      )
    }
  } else {
    // No scheme - parse as domain:port
    const parts = trimmed.split(':')

    if (parts.length > 2) {
      return createError(
        'MALFORMED_URL',
        'Invalid domain:port format',
        input
      )
    }

    hostname = parts[0].toLowerCase()

    if (parts.length === 2) {
      const portStr = parts[1]
      const parsedPort = parseInt(portStr, 10)

      if (isNaN(parsedPort) || !isValidPort(parsedPort)) {
        return createError(
          'INVALID_PORT',
          `Invalid port number "${portStr}"`,
          input
        )
      }
      port = parsedPort
    }
  }

  // Validate hostname
  if (!isValidHostname(hostname)) {
    return createError(
      'INVALID_HOSTNAME',
      `Invalid hostname "${hostname}"`,
      input
    )
  }

  return createSuccess(hostname, port, input)
}
