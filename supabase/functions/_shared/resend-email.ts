// Substitui o `sendLovableEmail` do pacote `@lovable.dev/email-js` (exclusivo
// da plataforma Lovable) por uma chamada direta à API do Resend. Mantém o
// mesmo formato de erro (status + retryAfterSeconds) que process-email-queue
// já espera para detectar rate limit (429) e re-agendar.

export interface ResendEmailPayload {
  to: string
  from: string
  subject: string
  html?: string
  text?: string
  label?: string
  idempotency_key?: string
}

export class EmailAPIError extends Error {
  status: number
  retryAfterSeconds: number | null

  constructor(message: string, status: number, retryAfterSeconds: number | null) {
    super(message)
    this.name = 'EmailAPIError'
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
  }
}

export async function sendResendEmail(payload: ResendEmailPayload, apiKey: string): Promise<{ id: string }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }
  if (payload.idempotency_key) {
    headers['Idempotency-Key'] = payload.idempotency_key
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      from: payload.from,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      tags: payload.label ? [{ name: 'label', value: payload.label.slice(0, 256) }] : undefined,
    }),
  })

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '')
    let retryAfterSeconds: number | null = null
    if (res.status === 429) {
      const header = res.headers.get('Retry-After')
      retryAfterSeconds = header ? parseInt(header, 10) : 60
    }
    throw new EmailAPIError(
      `Resend API error (${res.status}): ${bodyText.slice(0, 500)}`,
      res.status,
      retryAfterSeconds,
    )
  }

  return res.json()
}
