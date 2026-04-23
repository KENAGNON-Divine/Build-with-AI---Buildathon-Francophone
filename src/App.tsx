/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, ReactNode, ChangeEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Wallet, 
  TrendingUp, 
  History, 
  PlusCircle, 
  User, 
  ChevronRight, 
  ArrowUpRight, 
  ArrowDownLeft,
  Sparkles,
  Trophy,
  Target,
  LogOut,
  ShieldCheck,
  Building2,
  RefreshCcw,
  Mic,
  Camera,
  QrCode,
  Users,
  Share2,
  Calendar,
  CreditCard
} from 'lucide-react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  doc, 
  setDoc, 
  getDoc,
  orderBy,
  serverTimestamp
} from 'firebase/firestore';
import { Transaction, TrustScore, SavingsGoal, UserProfile, Tontine } from './types';
import { 
  analyzeTrustScore, 
  getSavingsAdvice, 
  processVoiceTransaction, 
  processImageTransaction 
} from './services/aiService';
import { auth, loginWithGoogle, logout, db, handleFirestoreError } from './lib/firebase';
import Onboarding from './components/Onboarding';

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'history' | 'insights' | 'profile' | 'tontine'>('home');
  const [isTrustCardOpen, setIsTrustCardOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessingAI, setIsProcessingAI] = useState(false);

  // --- AI Multimodal Handlers ---
  const handleVoiceEntry = () => {
    if (!('webkitSpeechRecognition' in window)) {
      alert("La reconnaissance vocale n'est pas supportée sur ce navigateur.");
      return;
    }
    const recognition = new (window as any).webkitSpeechRecognition();
    recognition.lang = 'fr-FR';
    recognition.onstart = () => setIsRecording(true);
    recognition.onend = () => setIsRecording(false);
    recognition.onresult = async (event: any) => {
      const text = event.results[0][0].transcript;
      setIsProcessingAI(true);
      const details = await processVoiceTransaction(text);
      if (details.amount) {
        setNewTransaction(prev => ({
          ...prev,
          amount: details.amount,
          description: details.description || text,
          type: details.type || 'entree',
          category: details.category as any || 'vente'
        }));
      }
      setIsProcessingAI(false);
    };
    recognition.start();
  };

  const handleImageEntry = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setIsProcessingAI(true);
      const details = await processImageTransaction(reader.result as string);
      if (details.amount) {
        setNewTransaction(prev => ({
          ...prev,
          amount: details.amount,
          description: details.description || "Scan Image",
          type: details.type || 'entree',
          category: details.category as any || 'achat'
        }));
      }
      setIsProcessingAI(false);
    };
    reader.readAsDataURL(file);
  };
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [trustScore, setTrustScore] = useState<TrustScore | null>(null);
  const [savingsAdvice, setSavingsAdvice] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBusinessModalOpen, setIsBusinessModalOpen] = useState(false);
  const [businessData, setBusinessData] = useState({
    name: '',
    category: '',
    location: '',
    description: ''
  });
  const [newTransaction, setNewTransaction] = useState<Partial<Transaction>>({
    type: 'entree',
    category: 'vente',
    amount: 0,
    description: '',
  });

  const [tontines, setTontines] = useState<Tontine[]>([]);
  const [isTontineModalOpen, setIsTontineModalOpen] = useState(false);
  const [newTontine, setNewTontine] = useState<Partial<Tontine>>({
    name: '',
    contributionAmount: 0,
    frequency: 'hebdomadaire',
    membersCount: 2,
  });

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Fetch or create profile
        const profileDoc = doc(db, 'users', u.uid);
        const snap = await getDoc(profileDoc).catch(e => handleFirestoreError(e, 'get', `users/${u.uid}`));
        
        if (!snap.exists()) {
          const newProfile: UserProfile = {
            uid: u.uid,
            displayName: u.displayName || 'Utilisateur',
            email: u.email || '',
            photoURL: u.photoURL || '',
            trustScore: 450,
            trustLevel: 'bas',
            createdAt: new Date().toISOString(),
            hasCompletedOnboarding: false,
          };
          await setDoc(profileDoc, newProfile).catch(e => handleFirestoreError(e, 'create', `users/${u.uid}`));
          setProfile(newProfile);
          setShowOnboarding(true);
        } else {
          const profileData = snap.data() as UserProfile;
          setProfile(profileData);
          setBusinessData({
            name: profileData.businessName || '',
            category: profileData.businessCategory || '',
            location: profileData.businessLocation || '',
            description: profileData.businessDescription || ''
          });
          if (profileData.hasCompletedOnboarding === false) {
            setShowOnboarding(true);
          }
        }
      }
      setIsAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  // Transactions Listener
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc')
    );
    
    const unsubscribe = onSnapshot(q, (snap) => {
      const txs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(txs);
    }, (e) => handleFirestoreError(e, 'list', 'transactions'));

    return unsubscribe;
  }, [user]);

  // Tontines Listener
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'tontines'),
      where('userId', '==', user.uid),
      orderBy('name', 'asc')
    );
    
    const unsubscribe = onSnapshot(q, (snap) => {
      const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tontine));
      setTontines(items);
    }, (e) => handleFirestoreError(e, 'list', 'tontines'));

    return unsubscribe;
  }, [user]);

  // AI Analysis
  useEffect(() => {
    if (transactions.length === 0) return;
    async function loadAIInsights() {
      setIsLoading(true);
      const score = await analyzeTrustScore(transactions);
      const advice = await getSavingsAdvice(transactions);
      setTrustScore(score);
      setSavingsAdvice(advice);
      setIsLoading(false);
    }
    loadAIInsights();
  }, [transactions]);

  const handleCompleteOnboarding = async () => {
    if (!user) return;
    const profileDoc = doc(db, 'users', user.uid);
    await setDoc(profileDoc, { hasCompletedOnboarding: true }, { merge: true }).catch(e => handleFirestoreError(e, 'update', `users/${user.uid}`));
    setProfile(p => p ? { ...p, hasCompletedOnboarding: true } : null);
    setShowOnboarding(false);
  };

  const handleUpdateBusiness = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const profileDoc = doc(db, 'users', user.uid);
      const updates = {
        businessName: businessData.name,
        businessCategory: businessData.category,
        businessLocation: businessData.location,
        businessDescription: businessData.description
      };
      await setDoc(profileDoc, updates, { merge: true });
      setProfile(p => p ? { ...p, ...updates } : null);
      setIsBusinessModalOpen(false);
    } catch (e) {
      handleFirestoreError(e, 'update', `users/${user.uid}`);
    } finally {
      setIsLoading(false);
    }
  };

  const balance = useMemo(() => {
    return transactions.reduce((acc, t) => t.type === 'entree' ? acc + t.amount : acc - t.amount, 0);
  }, [transactions]);

  const handleAddTransaction = async () => {
    if (!user || !newTransaction.amount || !newTransaction.description) return;
    setIsLoading(true);
    try {
      const t = {
        userId: user.uid,
        date: new Date().toISOString().split('T')[0],
        amount: Number(newTransaction.amount),
        type: newTransaction.type as 'entree' | 'sortie',
        description: newTransaction.description,
        category: newTransaction.category as any,
      };
      await addDoc(collection(db, 'transactions'), t);
      setIsAddModalOpen(false);
      setNewTransaction({ type: 'entree', category: 'vente', amount: 0, description: '' });
    } catch (e) {
      handleFirestoreError(e, 'create', 'transactions');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTontine = async () => {
    if (!user || !newTontine.name || !newTontine.contributionAmount) return;
    setIsLoading(true);
    try {
      const t = {
        userId: user.uid,
        name: newTontine.name,
        contributionAmount: Number(newTontine.contributionAmount),
        frequency: newTontine.frequency as any,
        membersCount: Number(newTontine.membersCount),
        status: 'active' as const,
        nextPaymentDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Mock: 1 week from now
      };
      await addDoc(collection(db, 'tontines'), t);
      setIsTontineModalOpen(false);
      setNewTontine({ name: '', contributionAmount: 0, frequency: 'hebdomadaire', membersCount: 2 });
    } catch (e) {
      handleFirestoreError(e, 'create', 'tontines');
    } finally {
      setIsLoading(false);
    }
  };

  if (isAuthLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-stone-50">
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity }} className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen flex flex-col bg-stone-50 p-8 items-center justify-center text-center">
        <div className="w-20 h-20 rounded-3xl trust-gradient flex items-center justify-center text-white shadow-2xl mb-8">
          <Sparkles size={40} />
        </div>
        <h1 className="font-serif font-bold text-3xl mb-4">Au-delà du portefeuille</h1>
        <p className="text-stone-500 mb-12 max-w-xs">Le crédit par la confiance pour les entrepreneurs de demain.</p>
        <button 
          onClick={loginWithGoogle}
          className="w-full max-w-sm py-4 bg-white text-stone-900 rounded-2xl font-bold flex items-center justify-center gap-3 shadow-md border border-stone-100 hover:bg-stone-50 transition-colors"
        >
          <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5" />
          Continuer avec Google
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen max-w-md mx-auto bg-stone-50 overflow-hidden shadow-2xl relative">
      {/* Onboarding Overlay */}
      <AnimatePresence>
        {showOnboarding && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="z-[100]"
          >
            <Onboarding onComplete={handleCompleteOnboarding} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Transaction Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddModalOpen(false)}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-sm z-[60]"
            />
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute bottom-0 left-0 right-0 bg-white rounded-t-[40px] p-8 pb-12 z-[70] shadow-2xl"
            >
              <div className="w-12 h-1.5 bg-stone-100 rounded-full mx-auto mb-8" />
              
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-serif font-bold text-2xl text-stone-800">Ajouter une opération</h3>
                <div className="flex gap-2">
                  <button 
                    onClick={handleVoiceEntry}
                    className={`p-3 rounded-2xl transition-all ${isRecording ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-stone-50 text-stone-600 border border-stone-100'}`}
                    title="Saisie Vocale"
                  >
                    <Mic size={20} />
                  </button>
                  <label className="p-3 bg-stone-50 text-stone-600 rounded-2xl border border-stone-100 cursor-pointer hover:bg-stone-100 transition-all">
                    <Camera size={20} />
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImageEntry} />
                  </label>
                </div>
              </div>

              {isProcessingAI && (
                <div className="flex items-center gap-3 p-4 bg-indigo-50 text-indigo-700 rounded-2xl mb-6 text-sm">
                  <RefreshCcw size={16} className="animate-spin" />
                  L'IA analyse votre saisie...
                </div>
              )}
              
              <div className="space-y-6">
                <div className="flex p-1 bg-stone-50 rounded-2xl">
                  <button 
                    onClick={() => setNewTransaction(p => ({...p, type: 'entree'}))}
                    className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${newTransaction.type === 'entree' ? 'bg-white shadow-sm text-emerald-600' : 'text-stone-400'}`}
                  >
                    Entrée
                  </button>
                  <button 
                    onClick={() => setNewTransaction(p => ({...p, type: 'sortie'}))}
                    className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${newTransaction.type === 'sortie' ? 'bg-white shadow-sm text-rose-600' : 'text-stone-400'}`}
                  >
                    Sortie
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-2">Description</label>
                  <input 
                    type="text" 
                    placeholder="Ex: Vente de tissus"
                    className="w-full bg-stone-50 border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-blue-100 transition-all font-medium text-sm"
                    value={newTransaction.description}
                    onChange={e => setNewTransaction(p => ({...p, description: e.target.value}))}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-2">Montant (FCFA)</label>
                  <input 
                    type="number" 
                    placeholder="0"
                    className="w-full bg-stone-50 border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-blue-100 transition-all font-mono font-bold text-lg"
                    value={newTransaction.amount || ''}
                    onChange={e => setNewTransaction(p => ({...p, amount: Number(e.target.value)}))}
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {['vente', 'achat', 'transport', 'loyer', 'autre'].map(cat => (
                    <button
                      key={cat}
                      onClick={() => setNewTransaction(p => ({...p, category: cat as any}))}
                      className={`py-3 rounded-xl border font-bold text-[10px] uppercase tracking-wider transition-all ${newTransaction.category === cat ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-100' : 'bg-white border-stone-100 text-stone-400'}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <button 
                  onClick={handleAddTransaction}
                  disabled={isLoading}
                  className="w-full py-5 bg-stone-900 text-white rounded-3xl font-bold text-sm shadow-xl shadow-stone-200 mt-4 active:scale-95 transition-transform flex items-center justify-center gap-2"
                >
                  {isLoading && <RefreshCcw size={16} className="animate-spin" />}
                  Confirmer
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="p-6 pb-2">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-full trust-gradient flex items-center justify-center text-white shadow-lg">
              <Sparkles size={20} />
            </div>
            <div>
              <h1 className="font-serif font-bold text-xl leading-none">Au-delà</h1>
              <p className="text-[10px] uppercase tracking-widest text-stone-400 font-bold">Portefeuille</p>
            </div>
          </div>
          <button 
            onClick={() => setActiveTab('profile')}
            className={`w-10 h-10 rounded-full overflow-hidden border flex items-center justify-center shadow-sm transition-colors ${activeTab === 'profile' ? 'border-blue-600' : 'border-stone-100'}`}
          >
            {user.photoURL ? <img src={user.photoURL} alt="Profile" /> : <User size={20} className="text-stone-600" />}
          </button>
        </div>
      </header>

      {/* Trust Card Modal */}
      <AnimatePresence>
        {isTrustCardOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] bg-stone-900/90 backdrop-blur-md flex items-center justify-center p-8"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="w-full bg-white rounded-[40px] overflow-hidden shadow-2xl flex flex-col relative"
            >
              <button 
                onClick={() => setIsTrustCardOpen(false)}
                className="absolute top-6 right-6 w-10 h-10 bg-stone-100 rounded-full flex items-center justify-center text-stone-500 z-10"
              >
                <PlusCircle className="rotate-45" size={24} />
              </button>

              <div className="trust-gradient p-12 text-white text-center">
                <div className="w-20 h-20 bg-white/20 backdrop-blur-xl rounded-2xl mx-auto mb-6 flex items-center justify-center">
                  <Trophy size={48} />
                </div>
                <h4 className="font-serif font-bold text-2xl mb-2">Certificat de Confiance</h4>
                <p className="opacity-80 text-sm">Vérifié par Au-delà du Portefeuille</p>
              </div>

              <div className="p-8 text-center bg-white flex-1">
                <div className="mb-6">
                  <span className="text-stone-400 text-[10px] uppercase tracking-widest font-bold">Identité Entrepreneur</span>
                  <p className="font-serif font-bold text-xl text-stone-900 mt-1">{profile?.displayName}</p>
                </div>

                <div className="flex justify-center gap-12 mb-8">
                  <div>
                    <span className="text-stone-400 text-[10px] uppercase block mb-1">Score</span>
                    <p className="text-3xl font-bold text-indigo-600">{profile?.trustScore || 450}</p>
                  </div>
                  <div>
                    <span className="text-stone-400 text-[10px] uppercase block mb-1">Niveau</span>
                    <p className="text-3xl font-bold text-emerald-600 uppercase italic">{profile?.trustLevel}</p>
                  </div>
                </div>

                <div className="bg-stone-50 p-6 rounded-3xl inline-block border border-stone-100 mb-8">
                  <QrCode size={100} className="text-stone-900" />
                </div>
                
                <button className="w-full py-4 bg-stone-900 text-white rounded-2xl font-bold flex items-center justify-center gap-3 shadow-xl hover:shadow-2xl transition-all">
                  <Share2 size={20} />
                  Partager le Certificat
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Business Info Modal */}
      <AnimatePresence>
        {isBusinessModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBusinessModalOpen(false)}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-sm z-[115]"
            />
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute bottom-0 left-0 right-0 bg-white rounded-t-[40px] p-8 pb-12 z-[120] shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="w-12 h-1.5 bg-stone-100 rounded-full mx-auto mb-8" />
              
              <h3 className="font-serif font-bold text-2xl text-stone-800 mb-8">Votre Activité</h3>

              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Nom du Commerce</label>
                  <input 
                    type="text" 
                    value={businessData.name}
                    onChange={(e) => setBusinessData(p => ({...p, name: e.target.value}))}
                    placeholder="Ex: Boutique de Mode"
                    className="w-full p-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Catégorie</label>
                  <select 
                    value={businessData.category}
                    onChange={(e) => setBusinessData(p => ({...p, category: e.target.value}))}
                    className="w-full p-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                  >
                    <option value="">Sélectionner une catégorie</option>
                    <option value="Commerce">Commerce</option>
                    <option value="Artisanat">Artisanat</option>
                    <option value="Services">Services</option>
                    <option value="Agriculture">Agriculture</option>
                    <option value="Autre">Autre</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Localisation</label>
                  <input 
                    type="text" 
                    value={businessData.location}
                    onChange={(e) => setBusinessData(p => ({...p, location: e.target.value}))}
                    placeholder="Ex: Marché Dantokpa, Cotonou"
                    className="w-full p-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Description</label>
                  <textarea 
                    rows={3}
                    value={businessData.description}
                    onChange={(e) => setBusinessData(p => ({...p, description: e.target.value}))}
                    placeholder="Décrivez brièvement votre activité..."
                    className="w-full p-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all resize-none"
                  />
                </div>

                <button 
                  onClick={handleUpdateBusiness}
                  disabled={isLoading || !businessData.name}
                  className="w-full py-5 trust-gradient text-white rounded-3xl font-bold shadow-xl active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                >
                  {isLoading ? <RefreshCcw size={20} className="animate-spin" /> : "Enregistrer l'Activité"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Create Tontine Modal */}
      <AnimatePresence>
        {isTontineModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsTontineModalOpen(false)}
              className="absolute inset-0 bg-stone-900/60 backdrop-blur-sm z-[115]"
            />
            <motion.div 
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute bottom-0 left-0 right-0 bg-white rounded-t-[40px] p-8 pb-12 z-[120] shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="w-12 h-1.5 bg-stone-100 rounded-full mx-auto mb-8" />
              
              <h3 className="font-serif font-bold text-2xl text-stone-800 mb-8">Créer un Cercle</h3>

              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Nom du Cercle</label>
                  <input 
                    type="text" 
                    value={newTontine.name}
                    onChange={(e) => setNewTontine(p => ({...p, name: e.target.value}))}
                    placeholder="Ex: Tontine des Femmes de Dantokpa"
                    className="w-full p-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Montant Cotisation</label>
                    <input 
                      type="number" 
                      value={newTontine.contributionAmount || ''}
                      onChange={(e) => setNewTontine(p => ({...p, contributionAmount: Number(e.target.value)}))}
                      placeholder="FCFA"
                      className="w-full p-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Membres</label>
                    <input 
                      type="number" 
                      value={newTontine.membersCount || ''}
                      onChange={(e) => setNewTontine(p => ({...p, membersCount: Number(e.target.value)}))}
                      placeholder="Nombre"
                      className="w-full p-4 bg-stone-50 border border-stone-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] uppercase font-bold text-stone-400 ml-1">Fréquence</label>
                  <div className="flex p-1 bg-stone-50 rounded-2xl">
                    <button 
                      onClick={() => setNewTontine(p => ({...p, frequency: 'hebdomadaire'}))}
                      className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${newTontine.frequency === 'hebdomadaire' ? 'bg-white shadow-sm text-indigo-600' : 'text-stone-400'}`}
                    >
                      Hebdo
                    </button>
                    <button 
                      onClick={() => setNewTontine(p => ({...p, frequency: 'mensuelle'}))}
                      className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${newTontine.frequency === 'mensuelle' ? 'bg-white shadow-sm text-indigo-600' : 'text-stone-400'}`}
                    >
                      Mensuel
                    </button>
                  </div>
                </div>

                <button 
                  onClick={handleCreateTontine}
                  disabled={isLoading || !newTontine.name || !newTontine.contributionAmount}
                  className="w-full py-5 bg-stone-900 text-white rounded-3xl font-bold shadow-xl active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                >
                  {isLoading ? <RefreshCcw size={20} className="animate-spin" /> : "Lancer le Cercle"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto px-6 pb-24 relative">
        <AnimatePresence mode="wait">
          {activeTab === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              {/* Profile Welcome */}
              <div className="mb-2">
                <p className="text-stone-400 text-sm">Bonjour,</p>
                <h2 className="font-serif font-bold text-2xl">{profile?.displayName || 'Partenaire'} 👋</h2>
              </div>

              {/* Balance Card */}
              <div className="trust-gradient p-6 rounded-3xl text-white shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                  <Wallet size={120} strokeWidth={1} />
                </div>
                <p className="text-xs font-bold uppercase tracking-wider opacity-80 mb-1">Disponible</p>
                <h2 className="text-4xl font-bold font-serif mb-4">
                  {balance.toLocaleString('fr-FR')} <span className="text-lg opacity-80">FCFA</span>
                </h2>
                <div className="flex gap-4">
                   <div className="flex-1 bg-white/20 backdrop-blur-sm p-3 rounded-2xl flex items-center gap-2">
                      <ArrowDownLeft size={14} className="text-emerald-300" />
                      <p className="font-bold text-sm">Active</p>
                   </div>
                   <div className="flex-1 bg-white/20 backdrop-blur-sm p-3 rounded-2xl text-center">
                      <p className="text-[10px] uppercase font-bold opacity-80">Sync</p>
                   </div>
                </div>
              </div>

              {/* Trust Score Section */}
              <section>
                <div className="flex justify-between items-end mb-4">
                  <h3 className="font-serif font-bold text-lg">Votre Crédibilité AI</h3>
                  <button className="text-xs text-blue-600 font-bold flex items-center gap-1">
                    Analyser <RefreshCcw size={14} />
                  </button>
                </div>
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100">
                  {isLoading && transactions.length > 0 ? (
                    <div className="h-32 flex flex-col items-center justify-center gap-2 text-stone-400">
                      <motion.div 
                        animate={{ rotate: 360 }}
                        transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                        className="w-8 h-8 border-4 border-blue-100 border-t-blue-600 rounded-full"
                      />
                      <p className="text-[10px] uppercase font-bold tracking-widest">Calcul en cours...</p>
                    </div>
                  ) : transactions.length === 0 ? (
                    <div className="py-8 text-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-stone-50 mx-auto flex items-center justify-center text-stone-300">
                        <History size={24} />
                      </div>
                      <p className="text-xs text-stone-500 max-w-[200px] mx-auto">
                        Ajoutez au moins 3 transactions pour que l'IA calcule votre premier score de confiance.
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center gap-6">
                      <div className="relative w-32 h-32 flex items-center justify-center">
                         <svg className="w-full h-full transform -rotate-90">
                           <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="8" fill="transparent" className="text-stone-50" />
                           <motion.circle
                             cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="8" fill="transparent"
                             strokeDasharray={364.4}
                             initial={{ strokeDashoffset: 364.4 }}
                             animate={{ strokeDashoffset: 364.4 - (364.4 * (trustScore?.score || 450)) / 1000 }}
                             transition={{ duration: 1.5, ease: "easeOut" }}
                             className="text-emerald-500"
                           />
                         </svg>
                         <div className="absolute inset-0 flex flex-col items-center justify-center">
                           <span className="text-2xl font-bold font-serif">{trustScore?.score || 450}</span>
                           <span className="text-[8px] uppercase tracking-widest font-bold text-stone-400">Points</span>
                         </div>
                      </div>
                      <div className="flex-1">
                        <div className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase mb-2">
                          Niveau: {trustScore?.level || 'bas'}
                        </div>
                        <p className="text-xs text-stone-500 leading-relaxed mb-4">
                          {trustScore?.insights[0] || "Continuez vos activités pour augmenter votre score."}
                        </p>
                        <button 
                          onClick={() => setIsTrustCardOpen(true)}
                          className="w-full py-2 bg-stone-900 text-white rounded-xl text-[10px] font-bold flex items-center justify-center gap-2"
                        >
                          Ma Carte de Confiance <Share2 size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <h3 className="font-serif font-bold text-2xl mb-6">Mon Activité</h3>
              {transactions.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center text-stone-300">
                   <p className="font-bold text-sm">Aucune transaction</p>
                </div>
              ) : (
                transactions.map((t, idx) => (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    key={t.id} 
                    className="flex items-center justify-between p-4 bg-white rounded-2xl shadow-sm border border-stone-50"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${t.type === 'entree' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                        {t.type === 'entree' ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                      </div>
                      <div>
                        <p className="font-bold text-sm">{t.description}</p>
                        <p className="text-[10px] text-stone-400 uppercase font-medium">{t.category} • {t.date}</p>
                      </div>
                    </div>
                    <p className={`font-bold text-sm ${t.type === 'entree' ? 'text-emerald-600' : 'text-stone-900'}`}>
                      {t.type === 'entree' ? '+' : '-'}{t.amount.toLocaleString('fr-FR')} 
                    </p>
                  </motion.div>
                ))
              )}
              <button 
                onClick={() => setIsAddModalOpen(true)}
                className="w-full py-4 rounded-2xl border-2 border-dashed border-stone-100 text-stone-400 font-bold text-sm hover:border-stone-200 transition-colors flex items-center justify-center gap-2"
              >
                <PlusCircle size={18} /> Nouvelle opération
              </button>
            </motion.div>
          )}

          {activeTab === 'insights' && (
            <motion.div
              key="insights"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="bg-indigo-950 p-8 rounded-3xl text-white shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-10">
                  <Trophy size={140} strokeWidth={1} />
                </div>
                <h3 className="font-serif font-bold text-2xl mb-2">Conseils Expert AI</h3>
                <p className="text-sm opacity-80 leading-relaxed mb-6 italic">
                  "{savingsAdvice || "Ajoutez des transactions pour obtenir des conseils."}"
                </p>
                <div className="flex gap-2">
                  <div className="px-3 py-1 bg-white/10 rounded-full text-[10px] font-bold uppercase">Optimisation</div>
                  <div className="px-3 py-1 bg-white/10 rounded-full text-[10px] font-bold uppercase">Épargne</div>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="font-serif font-bold text-lg">Indicateurs de Score</h4>
                {trustScore?.insights.map((insight, idx) => (
                  <div key={idx} className="flex gap-4 items-start p-4 bg-white rounded-2xl border border-stone-100 shadow-sm">
                    <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                      <Sparkles size={16} />
                    </div>
                    <p className="text-xs text-stone-600 leading-relaxed font-medium">
                      {insight}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'tontine' && (
            <motion.div
              key="tontine"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-center mb-2">
                 <h2 className="font-serif font-bold text-2xl">Tontines Numériques</h2>
                 <button 
                    onClick={() => setIsTontineModalOpen(true)}
                    className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center"
                  >
                    <PlusCircle size={24} />
                 </button>
              </div>

              <div className="bg-indigo-900 p-8 rounded-[40px] text-white shadow-xl relative overflow-hidden">
                <div className="absolute -right-12 -top-12 w-48 h-48 bg-white/10 rounded-full blur-3xl" />
                <Users className="mb-6 opacity-60" size={32} />
                <h3 className="text-xl font-bold mb-2">Gérez vos cercles d'épargne</h3>
                <p className="text-sm text-indigo-100 mb-6 opacity-80">La force du groupe au service de votre croissance individuelle.</p>
                <div className="flex gap-4">
                  <div className="flex-1 bg-white/20 p-4 rounded-3xl">
                    <p className="text-[10px] uppercase font-bold opacity-60 mb-1">Total Cotisé</p>
                    <p className="text-xl font-bold">
                      {tontines.reduce((acc, t) => acc + t.contributionAmount, 0).toLocaleString()} <span className="text-xs">FCFA</span>
                    </p>
                  </div>
                  <div className="flex-1 bg-white/20 p-4 rounded-3xl">
                    <p className="text-[10px] uppercase font-bold opacity-60 mb-1">Cercles</p>
                    <p className="text-xl font-bold">{tontines.length} Actifs</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="font-serif font-bold text-lg">Vos Groupes Actifs</h4>
                
                {tontines.length === 0 ? (
                  <div className="py-12 text-center bg-white rounded-3xl border border-stone-100 border-dashed">
                    <p className="text-stone-400 text-sm">Vous n'avez pas encore de cercle d'épargne.</p>
                  </div>
                ) : (
                  tontines.map((t) => (
                    <div key={t.id} className="bg-white p-5 rounded-3xl border border-stone-100 flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-stone-50 flex items-center justify-center text-stone-400">
                        <Users size={20} />
                      </div>
                      <div className="flex-1">
                        <h5 className="font-bold text-stone-900 text-sm">{t.name}</h5>
                        <p className="text-[10px] text-stone-400 font-bold uppercase">{t.frequency === 'hebdomadaire' ? 'Hebdo' : 'Mensuel'} • {t.membersCount} membres</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-stone-900 text-sm">{t.contributionAmount.toLocaleString()} <span className="text-[10px]">CFA</span></p>
                        <p className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-full inline-block mt-1">
                          {new Date(t.nextPaymentDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-6"
            >
              <div className="flex flex-col items-center py-8">
                <div className="w-24 h-24 rounded-full border-4 border-white shadow-xl overflow-hidden mb-4">
                   <img src={user.photoURL || ''} alt="User" />
                </div>
                <h3 className="font-serif font-bold text-2xl">{profile?.displayName}</h3>
                <p className="text-stone-400 text-sm">{profile?.email}</p>
                <div className="mt-4 px-4 py-1.5 rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck size={12} /> Compte Partenaire Vérifié
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="bg-white p-4 rounded-2xl border border-stone-100 text-center">
                    <Building2 size={20} className="mx-auto mb-2 text-stone-400" />
                    <p className="text-[10px] uppercase font-bold text-stone-400 mb-1">Activité</p>
                    <p className="font-bold text-sm truncate">{profile?.businessName || 'Non défini'}</p>
                 </div>
                 <div className="bg-white p-4 rounded-2xl border border-stone-100 text-center">
                    <Sparkles size={20} className="mx-auto mb-2 text-stone-400" />
                    <p className="text-[10px] uppercase font-bold text-stone-400 mb-1">Trust Score</p>
                    <p className="font-bold text-sm">{profile?.trustScore}</p>
                 </div>
              </div>

               {profile?.businessName && (
                 <div className="bg-white p-6 rounded-3xl border border-stone-100 space-y-4 shadow-sm">
                   <div className="flex justify-between items-start">
                     <h4 className="font-bold text-stone-900">Détails de l'Activité</h4>
                     <span className="px-2 py-0.5 bg-blue-50 text-blue-600 text-[10px] font-bold rounded-full uppercase">
                       {profile?.businessCategory || 'Commerce'}
                     </span>
                   </div>
                   <div className="space-y-3">
                     <div className="flex items-center gap-3 text-stone-500">
                       <Target size={16} />
                       <p className="text-xs">{profile?.businessLocation || 'Lieu non défini'}</p>
                     </div>
                     <p className="text-xs text-stone-500 leading-relaxed italic">
                       "{profile?.businessDescription || 'Aucune description fournie.'}"
                     </p>
                   </div>
                 </div>
               )}

              <div className="bg-white rounded-3xl border border-stone-100 overflow-hidden shadow-sm">
                 <button 
                  onClick={() => setIsBusinessModalOpen(true)}
                  className="w-full p-5 flex items-center justify-between border-b border-stone-50 hover:bg-stone-50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                     <Building2 size={18} className="text-stone-400" />
                     <span className="font-bold text-sm">Modifier mon activité</span>
                  </div>
                  <ChevronRight size={18} className="text-stone-300" />
                </button>
                <button className="w-full p-5 flex items-center justify-between border-b border-stone-50 hover:bg-stone-50 transition-colors">
                    <div className="flex items-center gap-4">
                       <User size={18} className="text-stone-400" />
                       <span className="font-bold text-sm">Paramètres du compte</span>
                    </div>
                    <ChevronRight size={18} className="text-stone-300" />
                 </button>
                 <button 
                  onClick={logout}
                  className="w-full p-5 flex items-center justify-between text-rose-600 hover:bg-rose-50 transition-colors"
                 >
                    <div className="flex items-center gap-4">
                       <LogOut size={18} />
                       <span className="font-bold text-sm">Déconnexion</span>
                    </div>
                 </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Action Button */}
      {activeTab !== 'profile' && activeTab !== 'tontine' && (
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setIsAddModalOpen(true)}
          className="absolute bottom-24 right-6 w-14 h-14 rounded-2xl bg-stone-900 text-white shadow-2xl flex items-center justify-center z-40"
        >
          <PlusCircle size={28} />
        </motion.button>
      )}

      {/* Navigation Bar */}
      <nav className="absolute bottom-6 left-6 right-6 h-16 bg-white/95 backdrop-blur-lg rounded-full flex items-center justify-around px-4 shadow-2xl border border-white/20 z-50">
        <NavButton 
          active={activeTab === 'home'} 
          onClick={() => setActiveTab('home')} 
          icon={<Wallet size={20} />} 
          label="Home" 
        />
        <NavButton 
          active={activeTab === 'history'} 
          onClick={() => setActiveTab('history')} 
          icon={<History size={20} />} 
          label="Tx" 
        />
        <NavButton 
          active={activeTab === 'tontine'} 
          onClick={() => setActiveTab('tontine')} 
          icon={<Users size={20} />} 
          label="Group" 
        />
        <NavButton 
          active={activeTab === 'profile'} 
          onClick={() => setActiveTab('profile')} 
          icon={<User size={20} />} 
          label="Moi" 
        />
      </nav>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-col items-center gap-1 transition-all duration-300 ${active ? 'text-blue-600 scale-110' : 'text-stone-400'}`}
    >
      <div className={`p-1.5 rounded-xl transition-colors ${active ? 'bg-blue-50' : ''}`}>
        {icon}
      </div>
      <span className={`text-[8px] font-bold uppercase tracking-tighter ${active ? 'opacity-100' : 'opacity-0'}`}>
        {label}
      </span>
    </button>
  );
}

