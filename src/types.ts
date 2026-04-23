/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Tontine {
  id: string;
  userId: string;
  name: string;
  contributionAmount: number;
  frequency: 'hebdomadaire' | 'mensuelle';
  membersCount: number;
  status: 'active' | 'terminee';
  nextPaymentDate: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  businessName?: string;
  businessCategory?: string;
  businessLocation?: string;
  businessDescription?: string;
  trustScore: number;
  trustLevel: 'bas' | 'moyen' | 'bon' | 'excellent';
  createdAt: string;
  hasCompletedOnboarding?: boolean;
}

export type TransactionCategory = 'vente' | 'achat' | 'transport' | 'loyer' | 'autre';

export interface Transaction {
  id: string;
  date: string;
  amount: number;
  type: 'entree' | 'sortie';
  description: string;
  category: TransactionCategory;
  isOfficial?: boolean; // Mobile money or informal
}

export interface TrustScore {
  score: number; // 0 to 1000
  history: number[];
  level: 'bas' | 'moyen' | 'bon' | 'excellent';
  insights: string[];
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string;
}
