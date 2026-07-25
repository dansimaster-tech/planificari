import Header from './components/Header'
import TimelineBoard from './components/TimelineBoard'
import ErrorBoundary from './components/ErrorBoundary'
import OnboardingGuide from './components/OnboardingGuide'

function App() {
  return (
    <ErrorBoundary>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-white">
        <Header />
        <div className="min-h-0 flex-1 overflow-hidden">
          <TimelineBoard />
        </div>
      </div>
      <OnboardingGuide />
    </ErrorBoundary>
  )
}

export default App
