import { analyzeItemVisibleAttributes } from '../services/ai/geminiService.js';

/**
 * Gemini Intake Agent:
 * Enriches a saved Item with visible attributes extracted by Gemini.
 * Never touches privateEvidence and never fails the item creation flow.
 */
export async function runIntakeAgent(itemDoc, uploadedFile = null) {
  try {
    const analysis = await analyzeItemVisibleAttributes({
      title: itemDoc.title,
      description: itemDoc.description,
      category: itemDoc.category,
      imagePath: uploadedFile?.path || null,
      mimeType: uploadedFile?.mimetype || null,
    });

    itemDoc.aiAnalysis = {
      ...analysis,
      analyzedAt: new Date(),
    };
    itemDoc.analysisStatus = 'completed';
    itemDoc.analysisError = null;
    await itemDoc.save();
  } catch (error) {
    itemDoc.analysisStatus = 'failed';
    itemDoc.analysisError = error?.message || 'AI analysis failed';
    await itemDoc.save();
  }

  return itemDoc;
}
