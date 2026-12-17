type HourlyDailyReportData = Awaited<
  ReturnType<typeof window.api.hourlySales.getDailyReport>
>

export type ManualFieldKey =
  | 'promotions'
  | 'training'
  | 'staffMeal'
  | 'wasteDoughGrams'
  | 'wasteFrozenDough'
  | 'bufferWe'
  | 'bufferWpl'
  | 'bufferWs'
  | 'bufferJpops'
  | 'transferred'

type ManualInputPart = 'ring' | 'shell'

export type ManualSummaryInputs = Record<ManualFieldKey, Record<ManualInputPart, string>> & {
  bufferJpopsConverted: boolean
}
type StoredSummaryInputs = Awaited<ReturnType<typeof window.api.hourlySales.getSummaryInput>>

export const bufferJpopsConversionFactor = (24 * 7) / 35

const databaseColumnsByField: Partial<Record<ManualFieldKey, Record<ManualInputPart, string>>> = {
  promotions: { ring: 'promotions_ring', shell: 'promotions_shell' },
  training: { ring: 'training_ring', shell: 'training_shell' },
  staffMeal: { ring: 'staff_meal_ring', shell: 'staff_meal_shell' },
  wasteDoughGrams: { ring: 'waste_dough_grams_ring', shell: 'waste_dough_grams_shell' },
  wasteFrozenDough: { ring: 'waste_frozen_dough_ring', shell: 'waste_frozen_dough_shell' },
  bufferWe: { ring: 'buffer_we_ring', shell: 'buffer_we_shell' },
  bufferWpl: { ring: 'buffer_wpl_ring', shell: 'buffer_wpl_shell' },
  bufferWs: { ring: 'buffer_ws_ring', shell: 'buffer_ws_shell' },
  bufferJpops: { ring: 'buffer_jpops_ring', shell: 'buffer_jpops_shell' },
}

function normalizeBufferJpops(values: ManualSummaryInputs): ManualSummaryInputs {
  const enteredValues = [values.bufferJpops.ring, values.bufferJpops.shell]
    .filter((value) => value !== '')
  const total = enteredValues.reduce((sum, value) => sum + Number(value), 0)
  return {
    ...values,
    bufferJpops: {
      ring: '',
      shell: enteredValues.length > 0 ? String(total) : '',
    },
  }
}

export function manualInputsFromDatabase(values: StoredSummaryInputs['values']): ManualSummaryInputs {
  const result = emptyManualSummaryInputs()
  for (const [field, columns] of Object.entries(databaseColumnsByField) as [ManualFieldKey, Record<ManualInputPart, string>][]) {
    for (const [part, column] of Object.entries(columns) as [ManualInputPart, string][]) {
      result[field][part] = values[column as keyof typeof values]?.toString() ?? result[field][part]
    }
  }
  result.bufferJpopsConverted = values.bufferJpopsConverted
  return normalizeBufferJpops(result)
}

export function manualInputsToDatabase(values: ManualSummaryInputs): StoredSummaryInputs['values'] {
  const result: Record<string, number | boolean | null> = {}
  const normalizedValues = normalizeBufferJpops(values)
  for (const [field, columns] of Object.entries(databaseColumnsByField) as [ManualFieldKey, Record<ManualInputPart, string>][]) {
    for (const [part, column] of Object.entries(columns) as [ManualInputPart, string][]) {
      const entered = normalizedValues[field][part]
      result[column] = entered === '' ? null : Number(entered)
    }
  }
  result.bufferJpopsConverted = normalizedValues.bufferJpopsConverted
  return result as unknown as StoredSummaryInputs['values']
}

export const manualFieldLabels: Record<ManualFieldKey, string> = {
  promotions: 'Promotions (donuts)',
  training: 'Training',
  staffMeal: 'Staff meal',
  wasteDoughGrams: 'Waste Dough (Grams)',
  wasteFrozenDough: 'Waste Frozen Dough',
  bufferWe: 'WE',
  bufferWpl: 'WPL',
  bufferWs: 'WS',
  bufferJpops: 'Waste JPops',
  transferred: 'Transferred to other stores',
}

export function emptyManualSummaryInputs(): ManualSummaryInputs {
  return {
    promotions: { ring: '', shell: '' },
    training: { ring: '', shell: '' },
    staffMeal: { ring: '', shell: '' },
    wasteDoughGrams: { ring: '', shell: '' },
    wasteFrozenDough: { ring: '', shell: '' },
    bufferWe: { ring: '0', shell: '0' },
    bufferWpl: { ring: '0', shell: '0' },
    bufferWs: { ring: '0', shell: '0' },
    bufferJpops: { ring: '', shell: '' },
    bufferJpopsConverted: false,
    transferred: { ring: '', shell: '' },
  }
}

export function readManualSummaryInputs(storageKey: string, reports: HourlyDailyReportData[] = []): {
  values: ManualSummaryInputs
  error: string
} {
  try {
    const stored = window.localStorage.getItem(storageKey)
    if (stored) {
      const parsed: unknown = JSON.parse(stored)
      if (!parsed || typeof parsed !== 'object') {
        return { values: emptyManualSummaryInputs(), error: 'Saved manual inputs are invalid and could not be loaded.' }
      }

      const parsedValues = parsed as Record<string, unknown>
      const defaults = emptyManualSummaryInputs()
      const values = { ...defaults }
      for (const key of Object.keys(manualFieldLabels) as ManualFieldKey[]) {
        const row = parsedValues[key]
        if (!row || typeof row !== 'object') continue
        const record = row as Record<string, unknown>
        values[key] = {
          ring: typeof record.ring === 'string' ? record.ring : '',
          shell: typeof record.shell === 'string' ? record.shell : '',
        }
      }
      values.bufferJpopsConverted = parsedValues.bufferJpopsConverted === true

      return { values: normalizeBufferJpops(values), error: '' }
    }

    if (reports.length === 0) return { values: emptyManualSummaryInputs(), error: '' }

    const dailyInputs = reports.map((report) => readManualSummaryInputs(
      `hourly-sales-summary:${report.locationName}:${report.businessDate}`,
    ))
    const values = emptyManualSummaryInputs()
    for (const key of Object.keys(manualFieldLabels) as ManualFieldKey[]) {
      if (key === 'bufferJpops') {
        const enteredValues = dailyInputs
          .map(({ values: dailyValues }) => dailyValues.bufferJpops)
          .filter(({ ring, shell }) => ring !== '' || shell !== '')
        const convertedTotal = dailyInputs.reduce((total, { values: dailyValues }) => {
          const entered = Number(dailyValues.bufferJpops.ring || 0) +
            Number(dailyValues.bufferJpops.shell || 0)
          return total + (dailyValues.bufferJpopsConverted
            ? entered
            : Math.round(entered * bufferJpopsConversionFactor))
        }, 0)
        values.bufferJpops = {
          ring: '',
          shell: enteredValues.length > 0 ? String(convertedTotal) : '',
        }
        values.bufferJpopsConverted = enteredValues.length > 0
        continue
      }

      for (const part of ['ring', 'shell'] as const) {
        const enteredValues = dailyInputs
          .map(({ values: dailyValues }) => dailyValues[key][part])
          .filter((value) => value !== '')
          .map(Number)
        values[key][part] = enteredValues.length > 0
          ? String(enteredValues.reduce((total, value) => total + value, 0))
          : ''
      }
    }
    return {
      values: normalizeBufferJpops(values),
      error: dailyInputs.find(({ error }) => error)?.error ?? '',
    }
  } catch {
    return {
      values: emptyManualSummaryInputs(),
      error: 'Unable to load saved manual inputs from this device.',
    }
  }
}
