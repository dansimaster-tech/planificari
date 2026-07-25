import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * Catches uncaught render/lifecycle errors anywhere below it in the tree and
 * shows a recoverable fallback instead of a blank white screen. Data in
 * localStorage is untouched, so "Reincarca" is safe and usually enough.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Eroare neasteptata in aplicatie:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-white p-6 text-center">
          <AlertTriangle size={40} className="text-red-700" />
          <h1 className="text-lg font-bold text-black">A aparut o eroare neasteptata.</h1>
          <p className="max-w-md text-sm text-gray-700">
            Datele salvate anterior nu au fost afectate. Puteti incerca sa reincarcati pagina;
            daca problema persista, exportati un backup din meniul „Salveaza” dupa reincarcare si
            raportati situatia.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-indigo-800"
          >
            <RotateCcw size={16} />
            Reincarca pagina
          </button>
        </div>
      )
    }

    return this.props.children
  }
}
