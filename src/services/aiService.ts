/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type } from "@google/genai";
import { Transaction, TrustScore } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function analyzeTrustScore(transactions: Transaction[]): Promise<TrustScore> {
  const prompt = `Analyze these informal financial transactions for a trader/informal worker.
    Transactions: ${JSON.stringify(transactions)}
    
    Tasks:
    1. Calculate a "Trust Score" (0-1000) based on transaction frequency, consistency, volume, and business type.
    2. Provide 3-4 specific financial insights in French.
    3. Determine the credit level.
    
    Return the response as JSON.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER },
            level: { type: Type.STRING, enum: ['bas', 'moyen', 'bon', 'excellent'] },
            insights: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["score", "level", "insights"],
        },
      },
    });

    const result = JSON.parse(response.text || "{}");
    return {
      score: result.score || 500,
      level: result.level || 'moyen',
      insights: result.insights || ["Commencez à enregistrer vos transactions pour voir vos insights."],
      history: [450, 480, result.score || 500], // Mock history for demo
    };
  } catch (error) {
    console.error("AI Analysis Error:", error);
    return {
      score: 500,
      level: 'moyen',
      insights: ["Impossible de contacter l'IA pour le moment. Réessayez plus tard."],
      history: [500],
    };
  }
}

export async function getSavingsAdvice(transactions: Transaction[]): Promise<string> {
  const prompt = `Sur la base de ces transactions : ${JSON.stringify(transactions)}, proposez un plan d'épargne automatisé très simple en une phrase pour ce commerçant. Répondez exclusivement en français.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "Épargnez une petite portion de vos ventes quotidiennes pour construire votre avenir.";
  } catch (error) {
    return "Erreur lors de la génération des conseils.";
  }
}
