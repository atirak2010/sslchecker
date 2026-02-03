/**
 * Certificate Evaluator Module
 * Story A4: Compute daysLeft, grade, and reasons
 *
 * Evaluates SSL certificates and provides:
 * - Days until expiration
 * - Letter grade (A+ to F)
 * - Human-readable reasons
 */

// ============================================================
// Types
// ============================================================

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
}

export type Grade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'

export interface Reason {
  type: 'pass' | 'warn' | 'fail'
  message: string
}

export interface EvaluationDetails {
  expired: boolean
  notYetValid: boolean
  hostnameMismatch: boolean
  expiringSoon: boolean
}

export interface CertificateEvaluation {
  grade: Grade
  daysLeft: number
  reasons: Reason[]
  isValid: boolean
  hostname: string
  checkedAt: string
  details: EvaluationDetails
}

export interface HostnameMatchResult {
  matches: boolean
  matchedName?: string
  checkedNames: string[]
  reason?: string
}

export interface IssueFlags {
  expired: boolean
  notYetValid: boolean
  hostnameMismatch: boolean
}

export interface ReasonContext {
  daysLeft: number
  expired: boolean
  notYetValid: boolean
  notValidUntil?: Date
  hostnameMismatch: boolean
  hostname: string
  certNames?: string[]
}

// ============================================================
// Constants
// ============================================================

const DAYS_THRESHOLD_A_PLUS = 90
const DAYS_THRESHOLD_A = 30
const DAYS_THRESHOLD_B = 14
const DAYS_THRESHOLD_C = 7
const DAYS_THRESHOLD_WARN = 30

// ============================================================
// Days Left Calculation
// ============================================================

/**
 * Calculate days until certificate expiration
 * Uses ceiling to round up partial days
 *
 * @param notAfter - Certificate expiration date
 * @param now - Current date (optional, defaults to now)
 * @returns Number of days (negative if expired)
 */
export function calculateDaysLeft(notAfter: Date, now: Date = new Date()): number {
  const diffMs = notAfter.getTime() - now.getTime()
  const diffDays = diffMs / (1000 * 60 * 60 * 24) // 86400000 ms per day

  // Use ceiling for positive, floor for negative
  if (diffDays > 0) {
    return Math.ceil(diffDays)
  } else {
    return Math.floor(diffDays)
  }
}

// ============================================================
// Grade Determination
// ============================================================

/**
 * Determine letter grade based on days left and issues
 *
 * @param daysLeft - Days until expiration
 * @param issues - Object with issue flags
 * @returns Letter grade
 */
export function determineGrade(daysLeft: number, issues: IssueFlags): Grade {
  // FAIL conditions
  if (issues.expired || issues.notYetValid || issues.hostnameMismatch) {
    return 'F'
  }

  // Expires today or already expired
  if (daysLeft <= 0) {
    return 'F'
  }

  // Grade based on days left
  if (daysLeft >= DAYS_THRESHOLD_A_PLUS) {
    return 'A+'
  }
  if (daysLeft >= DAYS_THRESHOLD_A) {
    return 'A'
  }
  if (daysLeft >= DAYS_THRESHOLD_B) {
    return 'B'
  }
  if (daysLeft >= DAYS_THRESHOLD_C) {
    return 'C'
  }

  return 'D'
}

// ============================================================
// Hostname Matching
// ============================================================

/**
 * Check if a hostname matches a certificate pattern
 * Supports exact match and single-level wildcard
 */
function matchesDomain(hostname: string, pattern: string): boolean {
  const normalizedHostname = hostname.toLowerCase()
  const normalizedPattern = pattern.toLowerCase()

  // Exact match
  if (normalizedHostname === normalizedPattern) {
    return true
  }

  // Wildcard match: *.example.com matches sub.example.com
  // But NOT example.com (apex) or sub.sub.example.com (multi-level)
  if (normalizedPattern.startsWith('*.')) {
    const suffix = normalizedPattern.slice(1) // .example.com
    const hostParts = normalizedHostname.split('.')

    // Must have exactly one more level than the wildcard domain
    // *.example.com has 2 parts after the *, hostname must have 3
    const patternParts = normalizedPattern.slice(2).split('.') // example.com -> ['example', 'com']

    if (hostParts.length === patternParts.length + 1) {
      const hostSuffix = '.' + hostParts.slice(1).join('.')
      return hostSuffix === suffix
    }
  }

  return false
}

/**
 * Check if hostname matches certificate SANs or CN
 *
 * @param hostname - Hostname to check
 * @param subjectAltNames - Array of SANs from certificate
 * @param commonName - Common Name from certificate subject (optional)
 * @returns Match result with details
 */
export function matchHostname(
  hostname: string,
  subjectAltNames: string[],
  commonName?: string
): HostnameMatchResult {
  const checkedNames = [...subjectAltNames]
  if (commonName && !checkedNames.includes(commonName)) {
    checkedNames.push(commonName)
  }

  // Check SANs first (preferred)
  for (const san of subjectAltNames) {
    if (matchesDomain(hostname, san)) {
      return {
        matches: true,
        matchedName: san,
        checkedNames,
      }
    }
  }

  // Fallback to CN
  if (commonName && matchesDomain(hostname, commonName)) {
    return {
      matches: true,
      matchedName: commonName,
      checkedNames,
    }
  }

  // No match found
  return {
    matches: false,
    checkedNames,
    reason: `Hostname ${hostname} not found in certificate names: ${checkedNames.join(', ')}`,
  }
}

// ============================================================
// Reasons Builder
// ============================================================

/**
 * Build human-readable reasons array
 *
 * @param context - Evaluation context
 * @returns Array of reasons with type and message
 */
export function buildReasons(context: ReasonContext): Reason[] {
  const reasons: Reason[] = []

  // Expiration status
  if (context.expired) {
    const daysAgo = Math.abs(context.daysLeft)
    reasons.push({
      type: 'fail',
      message: `Certificate expired ${daysAgo} day${daysAgo === 1 ? '' : 's'} ago`,
    })
  } else if (context.daysLeft <= DAYS_THRESHOLD_WARN) {
    reasons.push({
      type: 'warn',
      message: `Certificate expires in ${context.daysLeft} day${context.daysLeft === 1 ? '' : 's'}`,
    })
  } else {
    reasons.push({
      type: 'pass',
      message: `Certificate is valid for ${context.daysLeft} more days`,
    })
  }

  // Not yet valid
  if (context.notYetValid && context.notValidUntil) {
    reasons.push({
      type: 'fail',
      message: `Certificate not valid until ${context.notValidUntil.toISOString().split('T')[0]}`,
    })
  }

  // Hostname mismatch
  if (context.hostnameMismatch) {
    const names = context.certNames?.join(', ') || 'unknown'
    reasons.push({
      type: 'fail',
      message: `Hostname mismatch: certificate is for ${names}`,
    })
  } else if (!context.expired && !context.notYetValid) {
    reasons.push({
      type: 'pass',
      message: 'Hostname matches certificate',
    })
  }

  return reasons
}

// ============================================================
// Main Evaluation Function
// ============================================================

/**
 * Evaluate a certificate and return grade, days left, and reasons
 *
 * @param cert - Parsed certificate from TLS fetcher
 * @param hostname - Hostname being checked
 * @returns Complete evaluation result
 */
export function evaluateCertificate(
  cert: ParsedCertificate,
  hostname: string
): CertificateEvaluation {
  const now = new Date()

  // Calculate days left
  const daysLeft = calculateDaysLeft(cert.validTo, now)

  // Check validity
  const expired = cert.validTo < now
  const notYetValid = cert.validFrom > now

  // Check hostname match
  const hostnameMatch = matchHostname(hostname, cert.subjectAltNames, cert.subject.CN)
  const hostnameMismatch = !hostnameMatch.matches

  // Determine grade
  const issues: IssueFlags = { expired, notYetValid, hostnameMismatch }
  const grade = determineGrade(daysLeft, issues)

  // Build reasons
  const reasonContext: ReasonContext = {
    daysLeft,
    expired,
    notYetValid,
    notValidUntil: notYetValid ? cert.validFrom : undefined,
    hostnameMismatch,
    hostname,
    certNames: hostnameMatch.checkedNames,
  }
  const reasons = buildReasons(reasonContext)

  // Determine if expiring soon (warning threshold)
  const expiringSoon = !expired && !notYetValid && daysLeft <= DAYS_THRESHOLD_WARN

  return {
    grade,
    daysLeft,
    reasons,
    isValid: !expired && !notYetValid && !hostnameMismatch,
    hostname,
    checkedAt: now.toISOString(),
    details: {
      expired,
      notYetValid,
      hostnameMismatch,
      expiringSoon,
    },
  }
}
