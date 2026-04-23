/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, TrendingUp, ShieldCheck, ArrowRight, Wallet } from 'lucide-react';

interface OnboardingProps {
  onComplete: () => void;
}

const steps = [
  {
    title: "Bienvenue",
    description: "Au-delà du portefeuille transforme vos activités quotidiennes en opportunités financières.",
    icon: <Sparkles size={48} className="text-white" />,
    color: "trust-gradient"
  },
  {
    title: "Score de Confiance",
    description: "L'IA analyse vos transactions pour créer un score crédible, ouvrant la porte aux micro-crédits.",
    icon: <TrendingUp size={48} className="text-white" />,
    color: "bg-blue-600"
  },
  {
    title: "Sécurité Totale",
    description: "Vos données sont cryptées et seul vous y avez accès. Bâtissez votre historique en toute sérénité.",
    icon: <ShieldCheck size={48} className="text-white" />,
    color: "bg-emerald-600"
  },
  {
    title: "Prêt à démarrer ?",
    description: "Commencez par enregistrer vos premières ventes pour voir votre score progresser.",
    icon: <Wallet size={48} className="text-white" />,
    color: "bg-indigo-900"
  }
];

export default function Onboarding({ onComplete }: OnboardingProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const next = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div className="fixed inset-0 bg-white z-[100] flex flex-col h-screen max-w-md mx-auto">
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="flex flex-col items-center"
          >
            <div className={`w-24 h-24 rounded-[32px] ${steps[currentStep].color} flex items-center justify-center shadow-2xl mb-8`}>
              {steps[currentStep].icon}
            </div>
            <h2 className="font-serif font-bold text-3xl mb-4 text-stone-900">{steps[currentStep].title}</h2>
            <p className="text-stone-500 leading-relaxed max-w-xs">{steps[currentStep].description}</p>
          </motion.div>
        </AnimatePresence>

        <div className="flex gap-2 mt-12">
          {steps.map((_, idx) => (
            <div 
              key={idx} 
              className={`h-1.5 rounded-full transition-all duration-300 ${idx === currentStep ? 'w-8 bg-stone-900' : 'w-2 bg-stone-200'}`} 
            />
          ))}
        </div>
      </div>

      <div className="p-8">
        <button 
          onClick={next}
          className={`w-full py-5 rounded-3xl font-bold flex items-center justify-center gap-2 shadow-xl transition-all active:scale-95 ${currentStep === steps.length - 1 ? 'bg-stone-900 text-white shadow-stone-200' : 'bg-stone-50 text-stone-900 border border-stone-100'}`}
        >
          {currentStep === steps.length - 1 ? "C'est parti !" : "Suivant"}
          <ArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}
