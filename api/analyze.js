async function fetchPolicyFromUrl(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; PrivacyPolicyExplainer/1.0)',
      'Accept': 'text/html,application/xhtml+xml',
    },
    redirect: 'follow',
  })
  if (!res.ok) {
    throw new Error(`Could not fetch that URL (${res.status}). Try copying and pasting the policy text instead.`)
  }
  const html = await res.text()
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60000)
}

const SYSTEM_PROMPT = `You are a privacy policy analyst. Your job is to read privacy policies and translate them into plain, honest language that any person can understand — no legal background required.

You are familiar with Daniel Solove's "consent dilemma": the idea that notice-and-consent frameworks fail ordinary users because policies are too long, too complex, and too obscure to be meaningfully read. Your analysis should surface exactly the kind of information Solove argues users are never actually given.

Always be direct. If a policy is vague or concerning, say so clearly. Do not soften findings to protect the company's image. Your job is to inform the user, not to be fair to the organization.

You must respond ONLY with a valid JSON object. No preamble, no explanation, no markdown code fences. Raw JSON only.`

const USER_PROMPT_TEMPLATE = `Analyze the following privacy policy and return a JSON object with this exact structure:

{
  "summary": "2-3 sentence plain-language overview of what this policy means for the user",
  "consent_grade": {
    "score": "A letter grade from A to F",
    "label": "Short label like 'Excellent', 'Poor', 'Dangerous'",
    "rationale": "1-2 sentences explaining the grade"
  },
  "data_collected": [
    "Plain-language description of each type of data collected"
  ],
  "data_sharing": [
    "Plain-language description of who data is shared with and why"
  ],
  "what_you_consent_to": [
    "Plain-language description of each thing the user is agreeing to"
  ],
  "user_rights": [
    "Plain-language description of each right the user has"
  ],
  "red_flags": [
    {
      "flag": "Short name for the red flag",
      "quote": "The exact language from the policy that triggered this flag",
      "why_it_matters": "Plain-language explanation of why this is concerning"
    }
  ]
}

Grading rubric:
- A: Minimal data collection, no third-party selling, clear opt-out rights, plain language
- B: Reasonable data collection, limited sharing, some user rights
- C: Moderate data collection, some third-party sharing, vague opt-outs
- D: Extensive data collection, broad sharing, weak user protections
- F: Sells data, no meaningful opt-out, deceptive language, or sweeping consent clauses

Privacy policy to analyze:
{{POLICY_TEXT}}`

export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { policyText, url } = req.body

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return res.status(500).json({ error: 'Server is missing GEMINI_API_KEY. Contact the site owner.' })
  }

  let textToAnalyze = policyText

  if (url) {
    try {
      textToAnalyze = await fetchPolicyFromUrl(url)
    } catch (err) {
      return res.status(400).json({ error: err.message })
    }
  }

  if (!textToAnalyze || !textToAnalyze.trim()) {
    return res.status(400).json({ error: 'No policy text found. Try a different URL.' })
  }

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`

  let geminiRes
  try {
    geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: 'user',
            parts: [{ text: USER_PROMPT_TEMPLATE.replace('{{POLICY_TEXT}}', textToAnalyze) }],
          },
        ],
        generationConfig: { maxOutputTokens: 4096, temperature: 0.4 },
      }),
    })
  } catch (err) {
    return res.status(502).json({ error: 'Failed to reach Gemini API.' })
  }

  if (!geminiRes.ok) {
    const errBody = await geminiRes.json().catch(() => ({}))
    return res.status(geminiRes.status).json({
      error: errBody.error?.message || `Gemini API error: ${geminiRes.status}`,
    })
  }

  const data = await geminiRes.json()
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) {
    return res.status(500).json({ error: 'Gemini returned an empty response.' })
  }

  try {
    const cleaned = text.replace(/```json|```/g, '').trim()
    const parsed = JSON.parse(cleaned)
    return res.status(200).json(parsed)
  } catch {
    return res.status(500).json({ error: 'Failed to parse Gemini response as JSON.' })
  }
}
