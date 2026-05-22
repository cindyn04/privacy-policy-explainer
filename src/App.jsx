import { useState } from 'react'
import { analyzePolicy } from './api.js'
import { EXAMPLES } from './examples.js'

const GRADE_COLORS = {
  A: '#22c55e',
  B: '#84cc16',
  C: '#eab308',
  D: '#f97316',
  F: '#ef4444',
}

const CATEGORY_CONFIG = {
  data_collected: { label: 'Data Collected', color: '#3b82f6', icon: '🗂' },
  data_sharing: { label: 'Data Sharing', color: '#f97316', icon: '🔗' },
  what_you_consent_to: { label: "What You're Consenting To", color: '#8b5cf6', icon: '✍️' },
  user_rights: { label: 'Your Rights', color: '#22c55e', icon: '🛡' },
}

function ConsentGrade({ grade }) {
  const color = GRADE_COLORS[grade.score] || '#6b7280'
  return (
    <div className="grade-card" style={{ borderColor: color }}>
      <div className="grade-score" style={{ color }}>{grade.score}</div>
      <div className="grade-label" style={{ color }}>{grade.label}</div>
      <p className="grade-rationale">{grade.rationale}</p>
    </div>
  )
}

function CategoryCard({ categoryKey, items }) {
  const config = CATEGORY_CONFIG[categoryKey]
  if (!items || items.length === 0) return null
  return (
    <div className="category-card" style={{ '--accent': config.color }}>
      <h3 className="category-title">
        <span className="category-icon">{config.icon}</span>
        {config.label}
      </h3>
      <ul className="category-list">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

function RedFlags({ flags }) {
  if (!flags || flags.length === 0) return null
  return (
    <div className="category-card red-flags-card" style={{ '--accent': '#ef4444' }}>
      <h3 className="category-title">
        <span className="category-icon">🚩</span>
        Red Flags
      </h3>
      <div className="red-flags-list">
        {flags.map((flag, i) => (
          <div key={i} className="red-flag-item">
            <div className="red-flag-name">{flag.flag}</div>
            {flag.quote && (
              <blockquote className="red-flag-quote">"{flag.quote}"</blockquote>
            )}
            <p className="red-flag-why">{flag.why_it_matters}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function Results({ data, onCopy, copied }) {
  return (
    <div className="results">
      <div className="results-header">
        <h2>Analysis Results</h2>
        <button className="copy-btn" onClick={onCopy}>
          {copied ? '✓ Copied!' : 'Copy Results'}
        </button>
      </div>

      <div className="summary-card">
        <p>{data.summary}</p>
      </div>

      {data.consent_grade && <ConsentGrade grade={data.consent_grade} />}

      <div className="categories-grid">
        {Object.keys(CATEGORY_CONFIG).map((key) => (
          <CategoryCard key={key} categoryKey={key} items={data[key]} />
        ))}
      </div>

      <RedFlags flags={data.red_flags} />
    </div>
  )
}

function isValidUrl(str) {
  try {
    const u = new URL(str)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export default function App() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [results, setResults] = useState(null)
  const [copied, setCopied] = useState(false)

  const loadExample = (example) => {
    setUrl(example.url)
    setResults(null)
    setError(null)
  }

  const handleAnalyze = async () => {
    if (!url.trim()) {
      setError('Please enter a URL to a privacy policy.')
      return
    }
    if (!isValidUrl(url.trim())) {
      setError('Please enter a valid URL starting with https://')
      return
    }
    setLoading(true)
    setError(null)
    setResults(null)
    try {
      const data = await analyzePolicy({ url: url.trim() })
      setResults(data)
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleCopy = async () => {
    if (!results) return
    const text = formatResultsAsText(results)
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="app">
      <header className="header">
        <h1>Privacy Policy Explainer</h1>
        <p className="tagline">
          Paste a link to any company's privacy policy and get a plain-language breakdown — what they collect, who they share it with, and what you're actually agreeing to.
        </p>
        <p className="subtagline">
          Grounded in Daniel Solove's "consent dilemma": policies are deliberately unreadable. This tool makes them readable.
        </p>
      </header>

      <main className="main">
        <div className="input-section">
          <div className="input-header">
            <label htmlFor="policy-url">Privacy Policy URL</label>
            <div className="examples-bar">
              <span>Try an example:</span>
              {EXAMPLES.map((ex) => (
                <button key={ex.name} className="example-btn" onClick={() => loadExample(ex)}>
                  {ex.name}
                </button>
              ))}
            </div>
          </div>
          <input
            id="policy-url"
            type="url"
            className="url-input"
            placeholder="https://example.com/privacy-policy"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
          />
          <div className="input-footer">
            <span className="char-count" />
            <button
              className="analyze-btn"
              onClick={handleAnalyze}
              disabled={loading}
            >
              {loading ? 'Analyzing…' : 'Analyze Policy'}
            </button>
          </div>
        </div>

        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        {loading && (
          <div className="loading-state">
            <div className="spinner" />
            <p>Reading the fine print so you don't have to…</p>
          </div>
        )}

        {results && <Results data={results} onCopy={handleCopy} copied={copied} />}
      </main>

      <footer className="footer">
        <p>Powered by Gemini · Built to surface what notice-and-consent frameworks hide</p>
      </footer>
    </div>
  )
}

function formatResultsAsText(data) {
  const lines = []
  if (data.summary) lines.push(`SUMMARY\n${data.summary}\n`)
  if (data.consent_grade) {
    lines.push(`CONSENT GRADE: ${data.consent_grade.score} — ${data.consent_grade.label}`)
    lines.push(`${data.consent_grade.rationale}\n`)
  }
  const sections = [
    ['DATA COLLECTED', data.data_collected],
    ['DATA SHARING', data.data_sharing],
    ["WHAT YOU'RE CONSENTING TO", data.what_you_consent_to],
    ['YOUR RIGHTS', data.user_rights],
  ]
  for (const [title, items] of sections) {
    if (items?.length) {
      lines.push(title)
      items.forEach((item) => lines.push(`• ${item}`))
      lines.push('')
    }
  }
  if (data.red_flags?.length) {
    lines.push('RED FLAGS')
    data.red_flags.forEach((flag) => {
      lines.push(`🚩 ${flag.flag}`)
      if (flag.quote) lines.push(`   "${flag.quote}"`)
      lines.push(`   ${flag.why_it_matters}`)
    })
  }
  return lines.join('\n')
}
