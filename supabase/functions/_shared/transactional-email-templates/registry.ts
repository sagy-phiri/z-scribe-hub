/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'

export interface TemplateEntry {
  component: React.ComponentType<any>
  subject: string | ((data: Record<string, any>) => string)
  to?: string
  displayName?: string
  previewData?: Record<string, any>
}

import { template as aiCreditsAlert } from './ai-credits-alert.tsx'
import { template as authPinCode } from './auth-pin-code.tsx'

export const TEMPLATES: Record<string, TemplateEntry> = {
  'ai-credits-alert': aiCreditsAlert,
  'auth-pin-code': authPinCode,
}
