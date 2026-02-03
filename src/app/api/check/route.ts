/**
 * API Route: /api/check
 * Story C1: SSL Certificate Check Endpoint
 *
 * Integrates A1 (URL normalizer), A2 (SSRF guard), A3 (TLS fetcher), A4 (Cert evaluator)
 */

import { NextRequest, NextResponse } from 'next/server'
import { normalizeUrl } from '@/lib/url-normalizer'
import { checkSsrf } from '@/lib/ssrf-guard'
import { fetchCertificate } from '@/lib/tls-fetcher'
import { evaluateCertificate } from '@/lib/cert-evaluator'

export const runtime = 'nodejs'

interface CheckRequest {
  url: string
  allowPrivate?: boolean  // Allow private/internal IP addresses
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CheckRequest

    if (!body.url) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_INPUT', message: 'URL is required' } },
        { status: 400 }
      )
    }

    // Step 1: Normalize URL (A1)
    const normalizeResult = normalizeUrl(body.url)
    if (!normalizeResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: normalizeResult.error.code,
            message: normalizeResult.error.message,
          },
        },
        { status: 400 }
      )
    }

    const { hostname, port } = normalizeResult.data
    const allowPrivate = body.allowPrivate ?? false

    // Step 2: SSRF Check (A2)
    const ssrfResult = await checkSsrf(hostname, port, { allowPrivate })
    if (!ssrfResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: ssrfResult.error.code,
            message: ssrfResult.error.message,
            blockedIp: ssrfResult.error.blockedIp,
          },
        },
        { status: 403 }
      )
    }

    const resolvedIp = ssrfResult.data.resolvedIp

    // Step 3: Fetch Certificate (A3)
    const tlsResult = await fetchCertificate(hostname, port, resolvedIp)
    if (!tlsResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: tlsResult.error.code,
            message: tlsResult.error.message,
          },
        },
        { status: 502 }
      )
    }

    const { certificate, connection } = tlsResult.data

    // Step 4: Evaluate Certificate (A4)
    const evaluation = evaluateCertificate(certificate, hostname)

    // Build response
    return NextResponse.json({
      success: true,
      data: {
        hostname,
        port,
        resolvedIp,
        grade: evaluation.grade,
        daysLeft: evaluation.daysLeft,
        isValid: evaluation.isValid,
        validFrom: certificate.validFrom.toISOString(),
        validTo: certificate.validTo.toISOString(),
        issuer: certificate.issuer,
        subject: certificate.subject,
        sanCount: certificate.subjectAltNames.length,
        sans: certificate.subjectAltNames,
        serialNumber: certificate.serialNumber,
        fingerprint: certificate.fingerprintSha256,
        reasons: evaluation.reasons,
        connection: {
          protocol: connection.protocol,
          cipher: connection.cipher,
          connectTime: connection.connectTime,
        },
        checkedAt: evaluation.checkedAt,
      },
    })
  } catch (error) {
    console.error('Check API error:', error)
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred',
        },
      },
      { status: 500 }
    )
  }
}
