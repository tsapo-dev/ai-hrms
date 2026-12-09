const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

export type IntegrationStatus = 'connected' | 'not_configured' | 'unavailable'

export interface HealthResponse {
  status: 'ok'
  service: string
  supabase: IntegrationStatus
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`)
  if (!response.ok) {
    throw new Error(`Backend health request failed (${response.status})`)
  }
  return response.json() as Promise<HealthResponse>
}
