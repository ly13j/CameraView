
import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';
import { CameraParams, CalculationResults } from '../types';

interface Props {
  params: CameraParams;
  results: CalculationResults;
}

const AIInsights: React.FC<Props> = ({ params, results }) => {
  const [insight, setInsight] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const fetchInsight = async () => {
    setLoading(true);
    try {
      // Create a new GoogleGenAI instance right before making an API call as per guidelines
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const prompt = `
        Analyze this camera setup:
        - Resolution: ${params.resWidth}x${params.resHeight}
        - Pixel Size: ${params.pixelSize}um
        - Focal Length: ${params.focalLength}mm
        - Aperture: f/${params.aperture}
        - Focus Distance: ${params.focusDistance}mm
        - Computed HFOV: ${results.hfov.toFixed(2)} degrees
        - Total DOF: ${results.totalDof}mm
        
        Provide a professional "Photographer's Perspective" analysis. 
        Discuss:
        1. Typical use case (Portrait, Landscape, Macro, etc.)
        2. Optical concerns (e.g., if pixel size is too small for the aperture - diffraction)
        3. Recommendation for improvement.
        Keep it concise (3-4 bullet points).
      `;

      // Use gemini-3-pro-preview for complex STEM-related reasoning tasks
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: prompt,
      });

      // Correctly access the .text property from GenerateContentResponse
      setInsight(response.text || 'Unable to generate insights at this time.');
    } catch (error) {
      console.error('Error fetching AI insights:', error);
      setInsight('AI service is currently unavailable.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
        fetchInsight();
    }, 1000);
    return () => clearTimeout(timeout);
  }, [params]);

  return (
    <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-6 rounded-xl shadow-lg text-white mt-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold flex items-center gap-2">
          <i className="fas fa-robot"></i>
          Gemini Optical Analysis
        </h3>
        {loading && <i className="fas fa-circle-notch animate-spin"></i>}
      </div>
      
      {loading ? (
        <div className="animate-pulse space-y-2">
          <div className="h-4 bg-white/20 rounded w-3/4"></div>
          <div className="h-4 bg-white/20 rounded w-5/6"></div>
          <div className="h-4 bg-white/20 rounded w-1/2"></div>
        </div>
      ) : (
        <div className="prose prose-invert max-w-none">
          <p className="whitespace-pre-line text-indigo-50 leading-relaxed italic">
            {insight}
          </p>
        </div>
      )}
    </div>
  );
};

export default AIInsights;
