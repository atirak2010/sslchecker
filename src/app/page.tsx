'use client'

import { useState } from 'react'

// Types
type Grade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'
type ReasonType = 'pass' | 'warn' | 'fail'

interface Reason {
  type: ReasonType
  message: string
}

interface CheckResult {
  hostname: string
  port: number
  resolvedIp: string
  grade: Grade
  daysLeft: number
  isValid: boolean
  validFrom: string
  validTo: string
  issuer: { CN?: string; O?: string }
  subject: { CN?: string; O?: string }
  sanCount: number
  sans: string[]
  serialNumber: string
  fingerprint: string
  reasons: Reason[]
  connection: {
    protocol: string
    cipher: string
    connectTime: number
  }
  checkedAt: string
}

interface ApiError {
  code: string
  message: string
  blockedIp?: string
}

// Grade Badge Component
function GradeBadge({ grade }: { grade: Grade }) {
  const colors: Record<Grade, string> = {
    'A+': 'bg-green-500 text-white',
    A: 'bg-green-500 text-white',
    B: 'bg-yellow-500 text-black',
    C: 'bg-orange-500 text-white',
    D: 'bg-red-500 text-white',
    F: 'bg-red-700 text-white',
  }

  return (
    <div
      className={`inline-flex items-center justify-center w-16 h-16 rounded-xl text-2xl font-bold ${colors[grade]}`}
    >
      {grade}
    </div>
  )
}

// Reason Icon
function ReasonIcon({ type }: { type: ReasonType }) {
  if (type === 'pass') return <span className="text-green-400">✓</span>
  if (type === 'warn') return <span className="text-yellow-400">⚠</span>
  return <span className="text-red-400">✗</span>
}

// Format date
function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export default function Home() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<CheckResult | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [showSans, setShowSans] = useState(false)
  const [allowPrivate, setAllowPrivate] = useState(false)

  const handleCheck = async () => {
    if (!url.trim()) return

    setLoading(true)
    setResult(null)
    setError(null)

    try {
      const response = await fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), allowPrivate }),
      })

      const data = await response.json()

      if (data.success) {
        setResult(data.data)
      } else {
        setError(data.error)
      }
    } catch (err) {
      setError({ code: 'NETWORK_ERROR', message: 'Failed to connect to server' })
    } finally {
      setLoading(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !loading) {
      handleCheck()
    }
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-gray-100 p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <h1 className="text-3xl font-bold text-center mb-2">SSL Certificate Checker</h1>
        <p className="text-gray-400 text-center mb-8">
          Check SSL/TLS certificate status and security grade
        </p>

        {/* Input Section */}
        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Enter domain or IP (e.g., google.com, 192.168.1.1)"
            disabled={loading}
            className="flex-1 px-4 py-3 bg-[#171717] border border-[#262626] rounded-lg
                       text-white placeholder-gray-500 focus:outline-none focus:border-blue-500
                       disabled:opacity-50"
          />
          <button
            onClick={handleCheck}
            disabled={loading || !url.trim()}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600
                       rounded-lg font-medium transition-colors disabled:cursor-not-allowed"
          >
            {loading ? 'Checking...' : 'Check'}
          </button>
        </div>

        {/* Private IP Toggle */}
        <label className="flex items-center gap-2 mb-6 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={allowPrivate}
            onChange={(e) => setAllowPrivate(e.target.checked)}
            className="w-4 h-4 rounded border-gray-600 bg-[#171717] text-blue-600
                       focus:ring-blue-500 focus:ring-offset-0"
          />
          <span className="text-gray-400 text-sm">
            Allow private/internal IPs (10.x, 192.168.x, 172.16-31.x)
          </span>
        </label>

        {/* Loading State */}
        {loading && (
          <div className="bg-[#171717] border border-[#262626] rounded-xl p-8 text-center">
            <div className="inline-block w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-gray-400">Checking certificate...</p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="bg-red-900/20 border border-red-800 rounded-xl p-6">
            <h3 className="text-red-400 font-semibold mb-2">Error: {error.code}</h3>
            <p className="text-gray-300">{error.message}</p>
            {error.blockedIp && (
              <p className="text-gray-500 text-sm mt-2">Blocked IP: {error.blockedIp}</p>
            )}
            <button
              onClick={handleCheck}
              className="mt-4 px-4 py-2 bg-red-800 hover:bg-red-700 rounded-lg text-sm"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Result Card */}
        {result && (
          <div className="bg-[#171717] border border-[#262626] rounded-xl overflow-hidden">
            {/* Header with Grade */}
            <div className="p-6 border-b border-[#262626] flex items-center gap-4">
              <GradeBadge grade={result.grade} />
              <div>
                <h2 className="text-xl font-semibold">{result.hostname}</h2>
                <p className="text-gray-400 text-sm">
                  {result.resolvedIp}:{result.port} • {result.connection.protocol}
                </p>
              </div>
            </div>

            {/* Days Left */}
            <div className="p-6 border-b border-[#262626] text-center">
              <div
                className={`text-5xl font-bold mb-1 ${
                  result.daysLeft <= 0
                    ? 'text-red-500'
                    : result.daysLeft <= 30
                      ? 'text-yellow-500'
                      : 'text-green-500'
                }`}
              >
                {result.daysLeft <= 0 ? 'EXPIRED' : `${result.daysLeft} days`}
              </div>
              <p className="text-gray-400">
                {result.daysLeft <= 0 ? 'Certificate has expired' : 'until expiration'}
              </p>
            </div>

            {/* Certificate Details */}
            <div className="p-6 border-b border-[#262626] space-y-3">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">Valid From</span>
                  <p className="text-gray-200">{formatDate(result.validFrom)}</p>
                </div>
                <div>
                  <span className="text-gray-500">Valid To</span>
                  <p className="text-gray-200">{formatDate(result.validTo)}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#262626]">
                <span className="text-gray-500 text-sm">Issuer</span>
                <p className="text-gray-200">
                  {result.issuer.O || result.issuer.CN || 'Unknown'}
                </p>
              </div>

              <div>
                <span className="text-gray-500 text-sm">Subject</span>
                <p className="text-gray-200">{result.subject.CN || 'Unknown'}</p>
              </div>

              <div>
                <button
                  onClick={() => setShowSans(!showSans)}
                  className="text-gray-500 text-sm hover:text-gray-300"
                >
                  SANs: {result.sanCount} domains {showSans ? '▲' : '▼'}
                </button>
                {showSans && (
                  <div className="mt-2 text-sm text-gray-400 bg-[#0a0a0a] rounded p-3 max-h-32 overflow-auto">
                    {result.sans.map((san, i) => (
                      <div key={i}>{san}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Reasons */}
            <div className="p-6">
              <h3 className="text-gray-400 text-sm mb-3">Status</h3>
              <div className="space-y-2">
                {result.reasons.map((reason, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <ReasonIcon type={reason.type} />
                    <span
                      className={
                        reason.type === 'fail'
                          ? 'text-red-400'
                          : reason.type === 'warn'
                            ? 'text-yellow-400'
                            : 'text-gray-300'
                      }
                    >
                      {reason.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3 bg-[#0a0a0a] text-xs text-gray-500 flex justify-between">
              <span>Checked: {new Date(result.checkedAt).toLocaleString()}</span>
              <span>{result.connection.connectTime}ms</span>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
