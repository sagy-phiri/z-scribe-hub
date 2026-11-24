import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Preview, Text,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

interface Props {
  code: string
  expiresMinutes: number
}

const AuthPinCodeEmail = ({ code, expiresMinutes }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your Z-Scribe sign-in code</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={heading}>Your sign-in code</Heading>
        <Text style={copy}>Enter this code to finish signing in to Z-Scribe Study Hub.</Text>
        <Text style={codeStyle}>{code}</Text>
        <Text style={copy}>This code expires in {expiresMinutes} minutes and can only be used once.</Text>
        <Text style={footer}>If you did not request this code, you can ignore this email.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: AuthPinCodeEmail,
  subject: 'Your Z-Scribe sign-in code',
  displayName: 'Account PIN sign-in code',
  previewData: { code: '047219', expiresMinutes: 10 },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: "'Inter', Arial, sans-serif" }
const container = { padding: '24px', maxWidth: '560px' }
const heading = { color: '#18122b', fontSize: '22px', margin: '0 0 16px' }
const copy = { color: '#4b5563', fontSize: '14px', lineHeight: '1.6' }
const codeStyle = {
  backgroundColor: '#f4f1ff',
  borderRadius: '12px',
  color: '#5b3fd1',
  fontFamily: 'monospace',
  fontSize: '32px',
  fontWeight: 'bold' as const,
  letterSpacing: '0.25em',
  padding: '16px',
  textAlign: 'center' as const,
}
const footer = { color: '#6b7280', fontSize: '12px', marginTop: '24px' }
