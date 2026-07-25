import { useState } from 'react'
import { Building2, Upload, GitBranch, Sparkles, ArrowRight, ArrowLeft, X } from 'lucide-react'
import { usePlannerStore } from '../store/usePlannerStore'

const STEPS = [
  {
    icon: Sparkles,
    title: 'Bun venit in EduPlanner!',
    body: 'Acest ghid scurt arata in patru pasi cum sa creati planificarea calendaristica pentru toate clasele dvs. Dureaza mai putin de un minut.',
  },
  {
    icon: Building2,
    title: '1. Completati datele scolii',
    body: 'Din butonul "Setari" (dreapta sus), introduceti numele scolii, disciplina, anul scolar si datele de inceput/incheiere ale cursurilor, plus vacantele. Aceste date sunt folosite pentru a calcula automat saptamanile si datele din planificare.',
  },
  {
    icon: Upload,
    title: '2. Importati curriculumul',
    body: 'Din butonul "Importa", incarcati un fisier CSV/JSON cu lectiile sau lipiti-le direct ca text. Puteti edita fiecare rand inainte de a confirma importul.',
  },
  {
    icon: GitBranch,
    title: '3. Distribuiti si ajustati',
    body: 'Apasati "Distribuie" pentru a imparti automat curriculumul la toate clasele, in functie de orele/saptamana ale fiecareia. Apoi comutati intre clase (stanga sus) si ajustati manual acolo unde e nevoie: adaugati saptamani speciale sau vacante, editati ori mutati lectii individuale.',
  },
]

export default function OnboardingGuide() {
  const hasCompletedOnboarding = usePlannerStore((s) => s.hasCompletedOnboarding)
  const completeOnboarding = usePlannerStore((s) => s.completeOnboarding)
  const [step, setStep] = useState(0)

  if (hasCompletedOnboarding) return null

  const isLast = step === STEPS.length - 1
  const current = STEPS[step]
  const Icon = current.icon

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-lg border-4 border-black bg-white shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
        <div className="flex items-center justify-between border-b-4 border-black px-6 py-4">
          <div className="flex items-center gap-2">
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={`h-2 w-2 rounded-full ${i === step ? 'bg-indigo-700' : 'bg-gray-300'}`}
              />
            ))}
          </div>
          <button
            onClick={completeOnboarding}
            aria-label="Inchide ghidul"
            title="Sari peste ghid"
            className="rounded p-1 text-black hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col items-center gap-4 px-8 py-8 text-center">
          <Icon size={40} className="text-indigo-700" />
          <h2 className="text-lg font-bold text-black">{current.title}</h2>
          <p className="text-sm text-gray-700">{current.body}</p>
        </div>

        <div className="flex items-center justify-between border-t-4 border-black px-6 py-4">
          <button
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className="inline-flex items-center gap-2 rounded border-2 border-black px-3 py-2 text-sm font-bold text-black disabled:opacity-30"
          >
            <ArrowLeft size={16} />
            Inapoi
          </button>
          {isLast ? (
            <button
              onClick={completeOnboarding}
              className="inline-flex items-center gap-2 rounded bg-indigo-700 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-800"
            >
              Am inteles, sa incepem
            </button>
          ) : (
            <button
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="inline-flex items-center gap-2 rounded bg-indigo-700 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-800"
            >
              Urmator
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
