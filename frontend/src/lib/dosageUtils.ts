export interface DosageRule {
  amount: number
  unit: string
  weight: number // in kg
}

/**
 * Extracts a dosage rule from medicine notes or explicit fields.
 * Supports patterns like:
 * - Direct fields (dosage_amount, dosage_weight, dosage_unit)
 * - [DOSE: 0.5ml/10kg]
 * - "kada 10kilo 0.5 ml" / "kada 10 kg 0.5ml"
 * - "0.5 ml bawat 10 kg" / "0.5ml per 10kg"
 */
export function parseDosageRule(
  notes?: string | null,
  rawAmount?: number | null,
  rawWeight?: number | null,
  rawUnit?: string | null
): DosageRule | null {
  if (rawAmount && rawAmount > 0 && rawWeight && rawWeight > 0) {
    return {
      amount: rawAmount,
      unit: rawUnit || "ml",
      weight: rawWeight,
    }
  }

  if (!notes) return null

  // Check structured tag: [DOSE: 0.5ml/10kg]
  const tagMatch = notes.match(/\[DOSE:\s*([\d.]+)\s*([a-zA-Z]+)\s*\/\s*([\d.]+)\s*k(?:g|ilo)?s?\]/i)
  if (tagMatch) {
    const amount = parseFloat(tagMatch[1])
    const weight = parseFloat(tagMatch[3])
    if (amount > 0 && weight > 0) {
      return {
        amount,
        unit: tagMatch[2],
        weight,
      }
    }
  }

  // Check: "kada 10kilo 0.5 ml" or "kada 10 kg: 0.5ml"
  const kadaMatch = notes.match(/kada\s*([\d.]+)\s*k(?:g|ilo)?s?[:,\s]+([\d.]+)\s*([a-zA-Z]+)/i)
  if (kadaMatch) {
    const weight = parseFloat(kadaMatch[1])
    const amount = parseFloat(kadaMatch[2])
    if (amount > 0 && weight > 0) {
      return {
        amount,
        unit: kadaMatch[3],
        weight,
      }
    }
  }

  // Check: "0.5 ml bawat 10 kg" or "0.5ml per 10kg"
  const perMatch = notes.match(/([\d.]+)\s*([a-zA-Z]+)\s*(?:per|bawat|kada|\/)\s*([\d.]+)\s*k(?:g|ilo)?s?/i)
  if (perMatch) {
    const amount = parseFloat(perMatch[1])
    const weight = parseFloat(perMatch[3])
    if (amount > 0 && weight > 0) {
      return {
        amount,
        unit: perMatch[2],
        weight,
      }
    }
  }

  return null
}

/**
 * Creates the formatted tag to embed in notes, e.g. [DOSE: 0.5ml/10kg]
 */
export function formatDosageTag(amount: number, unit: string, weight: number): string {
  return `[DOSE: ${amount}${unit}/${weight}kg]`
}

/**
 * Removes any existing [DOSE: ...] tag from notes string so user can edit cleanly.
 */
export function stripDosageTag(notes?: string | null): string {
  if (!notes) return ""
  return notes.replace(/\[DOSE:\s*[\d.]+\s*[a-zA-Z]+\s*\/\s*[\d.]+\s*k(?:g|ilo)?s?\]\s*/gi, "").trim()
}

/**
 * Combines dosage tag with any optional extra notes string.
 */
export function buildNotesWithDosage(
  amount: number | null | undefined,
  unit: string | null | undefined,
  weight: number | null | undefined,
  extraNotes?: string | null
): string {
  const cleanExtra = stripDosageTag(extraNotes)
  if (amount && amount > 0 && weight && weight > 0) {
    const tag = formatDosageTag(amount, unit || "ml", weight)
    return cleanExtra ? `${tag} ${cleanExtra}` : tag
  }
  return cleanExtra
}

/**
 * Computes recommended dosage given an animal weight in kg and a dosage rule.
 */
export function calculateDoseFromWeight(
  animalWeightKg: number,
  rule: DosageRule
): {
  dose: number
  unit: string
  formattedDose: string
  explanation: string
} {
  const raw = (animalWeightKg / rule.weight) * rule.amount
  // round to at most 2 decimal places
  const dose = Math.round(raw * 100) / 100
  return {
    dose,
    unit: rule.unit,
    formattedDose: dose.toString(),
    explanation: `${rule.amount} ${rule.unit} kada ${rule.weight} kg`,
  }
}
