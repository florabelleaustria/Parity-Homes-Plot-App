import { useSurveyStore } from '@/store/useSurveyStore'
import { LandingPage } from '@/pages/LandingPage'
import { HomePage } from '@/pages/HomePage'
import { SurveyPage } from '@/pages/SurveyPage'
import { CompletionPage } from '@/pages/CompletionPage'

export default function App() {
  const { page } = useSurveyStore()
  if (page === 'landing') return <LandingPage />
  if (page === 'dashboard') return <HomePage />
  if (page === 'complete') return <CompletionPage />
  return <SurveyPage />
}
