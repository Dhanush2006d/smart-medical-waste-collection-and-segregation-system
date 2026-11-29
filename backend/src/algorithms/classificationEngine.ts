import { WasteColorCode } from '../models/WasteCategory';

export interface ClassificationSuggestion {
  suggestedCategory: WasteColorCode;
  confidence: number;
  method: 'RULE_BASED' | 'AI_ASSISTED_EXPERIMENTAL';
  isExperimental: boolean;
  requiresHumanVerification: boolean;
  matchedRules: string[];
  segregationInstructions: string;
  handlingRequirements: string;
  uncertaintyNote?: string;
}

interface RuleDefinition {
  category: WasteColorCode;
  keywords: string[];
  exactWasteTypes: string[];
  segregationInstructions: string;
  handlingRequirements: string;
}

/**
 * Regulatory reference: Bio-Medical Waste Management Rules, 2016 (Schedule I), India.
 */
export const BMW_RULES_2016: RuleDefinition[] = [
  {
    category: 'YELLOW',
    exactWasteTypes: [
      'Human Anatomical Waste',
      'Animal Anatomical Waste',
      'Soiled Waste',
      'Expired or Discarded Medicines',
      'Chemical Waste',
      'Chemical Liquid Waste',
      'Discarded Linen / Mattresses / Beddings',
      'Microbiology, Biotechnology and Clinical Laboratory Waste'
    ],
    keywords: [
      'anatomical',
      'tissue',
      'organ',
      'placenta',
      'body part',
      'soiled',
      'cotton',
      'dressing',
      'bandage',
      'gauze',
      'swab',
      'blood',
      'plaster cast',
      'linen',
      'bedding',
      'mattress',
      'medicine',
      'pharmaceutical',
      'cytotoxic',
      'antibiotic',
      'vaccine',
      'culture',
      'petri',
      'microbiology',
      'laboratory',
      'chemical',
      'disinfectant',
      'sputum'
    ],
    segregationInstructions:
      'Place in Yellow colored non-chlorinated plastic bags or containers.',
    handlingRequirements:
      'Must not be mixed with recyclable plastics or sharps. Route for incineration, plasma pyrolysis, or deep burial (where permitted) / autoclaving for lab waste before disposal.'
  },
  {
    category: 'RED',
    exactWasteTypes: [
      'Contaminated Recyclable Plastic Waste',
      'IV Tubing and Bottles',
      'Catheters',
      'Urine Bags',
      'Syringes without Needles',
      'Vacutainers',
      'Plastic Gloves'
    ],
    keywords: [
      'plastic',
      'tubing',
      'iv tube',
      'iv bottle',
      'saline bottle',
      'catheter',
      'urine bag',
      'syringe without needle',
      'barrel',
      'vacutainer',
      'glove',
      'cannula plastic',
      'dialysis',
      'recyclable'
    ],
    segregationInstructions:
      'Place in Red colored non-chlorinated plastic bags or containers.',
    handlingRequirements:
      'Requires autoclaving or microwaving/hydroclaving followed by shredding/mutilation before sending to authorized recyclers. Never send to landfill directly.'
  },
  {
    category: 'WHITE',
    exactWasteTypes: [
      'Waste Sharps Including Metals',
      'Needles',
      'Syringes with Fixed Needles',
      'Scalpels',
      'Blades',
      'Lancets'
    ],
    keywords: [
      'sharp',
      'needle',
      'scalpel',
      'blade',
      'lancet',
      'fixed needle',
      'metal sharp',
      'stitch cutter',
      'trocar',
      'puncture'
    ],
    segregationInstructions:
      'Place in White (Translucent) puncture-proof, leak-proof, tamper-proof containers.',
    handlingRequirements:
      'High puncture hazard. Autoclaving or dry heat sterilization followed by shredding or mutilation or encapsulation in metal container or sanitary landfill.'
  },
  {
    category: 'BLUE',
    exactWasteTypes: [
      'Broken or Discarded Glassware',
      'Medicine Vials and Ampoules',
      'Metallic Body Implants'
    ],
    keywords: [
      'glass',
      'glassware',
      'vial',
      'ampoule',
      'broken glass',
      'slide',
      'microscope slide',
      'implant',
      'metallic implant',
      'prosthesis',
      'orthopedic plate',
      'screw'
    ],
    segregationInstructions:
      'Place in puncture-proof and leak-proof boxes or containers with Blue colored marking.',
    handlingRequirements:
      'Disinfection (sodium hypochlorite or autoclaving/microwaving/hydroclaving) and sent for authorized recycling. Keep separate from cytotoxic vials (which go to Yellow).'
  }
];

export const classifyByRules = (
  wasteType: string,
  description = ''
): ClassificationSuggestion => {
  const combined = `${wasteType} ${description}`.toLowerCase().trim();

  // Check exact waste type match first
  for (const rule of BMW_RULES_2016) {
    const exactMatch = rule.exactWasteTypes.find(
      (t) => t.toLowerCase() === wasteType.toLowerCase().trim()
    );
    if (exactMatch) {
      return {
        suggestedCategory: rule.category,
        confidence: 0.98,
        method: 'RULE_BASED',
        isExperimental: false,
        requiresHumanVerification: true,
        matchedRules: [`Schedule I Exact Match: ${exactMatch}`],
        segregationInstructions: rule.segregationInstructions,
        handlingRequirements: rule.handlingRequirements
      };
    }
  }

  // Score keyword matches across all 4 rules
  const scores = BMW_RULES_2016.map((rule) => {
    const matched = rule.keywords.filter((kw) => combined.includes(kw));
    return { rule, matched, score: matched.length };
  }).sort((a, b) => b.score - a.score);

  const top = scores[0];
  const second = scores[1];

  // Special safety override: cytotoxic vials belong to YELLOW per BMW Rules 2016
  if (combined.includes('cytotoxic')) {
    const yellowRule = BMW_RULES_2016.find((r) => r.category === 'YELLOW')!;
    return {
      suggestedCategory: 'YELLOW',
      confidence: 0.92,
      method: 'RULE_BASED',
      isExperimental: false,
      requiresHumanVerification: true,
      matchedRules: ['BMW 2016 Cytotoxic Override -> YELLOW'],
      segregationInstructions: yellowRule.segregationInstructions,
      handlingRequirements: yellowRule.handlingRequirements
    };
  }

  if (top.score === 0) {
    const yellowRule = BMW_RULES_2016[0];
    return {
      suggestedCategory: 'YELLOW',
      confidence: 0.35,
      method: 'RULE_BASED',
      isExperimental: false,
      requiresHumanVerification: true,
      matchedRules: ['No direct keyword matched; conservative fallback suggestion'],
      segregationInstructions: yellowRule.segregationInstructions,
      handlingRequirements: yellowRule.handlingRequirements,
      uncertaintyNote:
        'Low confidence: No BMW Schedule I keyword matched the description. Trained staff must manually verify before segregation.'
    };
  }

  const ambiguous = second && second.score > 0 && top.score - second.score <= 1;
  const confidence = ambiguous
    ? Math.min(0.68, 0.5 + top.score * 0.05)
    : Math.min(0.94, 0.65 + top.score * 0.08);

  return {
    suggestedCategory: top.rule.category,
    confidence: Number(confidence.toFixed(2)),
    method: 'RULE_BASED',
    isExperimental: false,
    requiresHumanVerification: true,
    matchedRules: top.matched.map((k) => `Keyword: "${k}"`),
    segregationInstructions: top.rule.segregationInstructions,
    handlingRequirements: top.rule.handlingRequirements,
    uncertaintyNote: ambiguous
      ? `Description matched keywords for both ${top.rule.category} and ${second.rule.category}. Human verification is mandatory.`
      : undefined
  };
};

/**
 * Experimental heuristic classifier when Python FastAPI AI service is offline.
 * Explicitly labeled experimental and never authorizes disposal without human confirmation.
 */
export const classifyExperimentalFallback = (
  wasteType: string,
  description = '',
  imageFileName = ''
): ClassificationSuggestion => {
  const hint = `${wasteType} ${description} ${imageFileName}`.trim();
  const base = classifyByRules(hint, description);
  return {
    ...base,
    method: 'AI_ASSISTED_EXPERIMENTAL',
    isExperimental: true,
    requiresHumanVerification: true,
    uncertaintyNote:
      base.uncertaintyNote ||
      'Experimental software-only classification estimate. Trained biomedical waste staff must verify before segregation.'
  };
};
