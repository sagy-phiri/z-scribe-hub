import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Section, Text,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

const SITE_NAME = 'Z-Scribe Study Hub'

interface Props {
  functionName?: string
  errorMessage?: string
  triggeredAt?: string
  userId?: string
}

const AiCreditsAlertEmail = ({ functionName, errorMessage, triggeredAt, userId }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>AI provider chain exhausted — Lovable AI credits out</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={h1}>⚠️ AI Credits Exhausted</Heading>
        <Text style={text}>
          All configured AI providers failed and the Lovable AI fallback returned
          "credits exhausted". Students are temporarily blocked from this feature
          until credits are topped up or another provider key is added.
        </Text>
        <Section style={box}>
          <Text style={label}>Edge function</Text>
          <Text style={value}>{functionName || 'unknown'}</Text>
          <Text style={label}>Error</Text>
          <Text style={value}>{errorMessage || 'AI credits exhausted'}</Text>
          <Text style={label}>Triggered at</Text>
          <Text style={value}>{triggeredAt || new Date().toISOString()}</Text>
          {userId && (<><Text style={label}>User ID</Text><Text style={value}>{userId}</Text></>)}
        </Section>
        <Text style={text}>
          Action: top up Lovable AI credits, or verify your GROQ / Gemini / OpenRouter
          / Mistral / DeepSeek / Qwen / Together / Fireworks / Cerebras / NVIDIA /
          Cohere / HuggingFace keys in Project Secrets.
        </Text>
        <Text style={footer}>— {SITE_NAME}</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: AiCreditsAlertEmail,
  subject: '⚠️ Z-Scribe: AI credits exhausted — action required',
  displayName: 'AI credits exhausted alert',
  previewData: {
    functionName: 'ai-chat',
    errorMessage: 'AI credits exhausted',
    triggeredAt: new Date().toISOString(),
    userId: 'abc-123',
  },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '20px 25px', maxWidth: '560px' }
const h1 = { fontSize: '22px', fontWeight: 'bold', color: '#b91c1c', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#374151', lineHeight: '1.6', margin: '0 0 16px' }
const box = { background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '16px', margin: '16px 0' }
const label = { fontSize: '11px', color: '#6b7280', textTransform: 'uppercase' as const, margin: '6px 0 2px', letterSpacing: '0.05em' }
const value = { fontSize: '13px', color: '#111827', margin: '0 0 8px', fontFamily: 'monospace' }
const footer = { fontSize: '12px', color: '#9ca3af', margin: '30px 0 0' }
