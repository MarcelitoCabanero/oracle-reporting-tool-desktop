import {
  useEffect,
  useRef,
  useState,
} from 'react'

import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  RefreshCw,
  Save,
  Trash2,
  PenLine,
} from 'lucide-react'

import {
  useAuth,
} from '../auth/useAuth'

import HourlyDailyReport, {
  HourlyProductionSummary,
} from './HourlyDailyReport'
import HourlySummaryReports from './HourlySummaryReports'

import './HourlySalesPage.css'

type EntryKind = 'produce' | 'waste' | 'transfers'

interface EntryDraft {
  id: string
  time: string
  shellQty: string
  ringQty: string
  jpopsQty: string
  remarks: string
}

type EntryField = keyof Omit<EntryDraft, 'id'>

type HourlyRecordData = Awaited<
  ReturnType<typeof window.api.hourlySales.getRecords>
>[number]

const entryFieldOrder: EntryField[] = [
  'time',
  'ringQty',
  'shellQty',
  'jpopsQty',
  'remarks',
]

const timeSlots = Array.from({ length: 24 }, (_, hour) => {
  function formatHour(value: number) {
    const normalized = value % 24
    const period = normalized === 12 ? 'NN' : normalized < 12 ? 'AM' : 'PM'
    const displayHour = normalized % 12 || 12

    return `${String(displayHour).padStart(2, '0')}:00 ${period}`
  }

  return `${formatHour(hour)} – ${formatHour(hour + 1)}`
})

function normalizeTimeSlot(time: string) {
  return time.trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ')
}

const timeSlotOrder = new Map(
  timeSlots.map((time, index) => [normalizeTimeSlot(time), index]),
)

function getRecordTimeOrder(time: string) {
  const normalizedTime = normalizeTimeSlot(time)
  if (normalizedTime === 'retarding') return -1
  return timeSlotOrder.get(normalizedTime) ?? timeSlots.length
}

function todayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const hourlySalesDateRangeStorageKey = 'hourly-sales-selected-date-range'

function readSavedHourlyDateRange() {
  try {
    const saved = window.localStorage.getItem(hourlySalesDateRangeStorageKey)
    if (!saved) return null
    const parsed = JSON.parse(saved) as { startDate?: unknown; endDate?: unknown }
    if (
      typeof parsed.startDate !== 'string' ||
      typeof parsed.endDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(parsed.startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(parsed.endDate) ||
      parsed.startDate > parsed.endDate
    ) return null
    return { startDate: parsed.startDate, endDate: parsed.endDate }
  } catch {
    return null
  }
}

function getDatesInRange(startDate: string, endDate: string): string[] {
  const dates: string[] = []
  const current = new Date(`${startDate}T00:00:00.000Z`)
  const end = new Date(`${endDate}T00:00:00.000Z`)

  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10))
    current.setUTCDate(current.getUTCDate() + 1)
  }

  return dates
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function monthLabel(date: Date) {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

function displayDate(dateValue: string) {
  const [year, month, day] = dateValue.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(year === new Date().getFullYear() ? {} : { year: 'numeric' }),
  })
}

function calendarDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = new Date(first)
  start.setDate(1 - first.getDay())
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(start)
    day.setDate(start.getDate() + index)
    return day
  })
}

function createDraft(): EntryDraft {
  return {
    id: crypto.randomUUID(),
    time: '',
    shellQty: '',
    ringQty: '',
    jpopsQty: '',
    remarks: '',
  }
}

function createRecordDraft(record: HourlyRecordData): EntryDraft {
  return {
    id: `${record.kind}-${record.id}`,
    time: record.time,
    shellQty: String(record.shellQty),
    ringQty: String(record.ringQty),
    jpopsQty: String(record.jpopsQty),
    remarks: record.remarks,
  }
}

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'The request could not be completed. Check the database connection and try again.'
}

function HourlySalesLoading({ message }: { message: string }) {
  return (
    <div className="hourly-sales-loading-overlay" role="status" aria-live="polite">
      <div className="hourly-sales-loading-card">
        <div className="spinner-border text-primary" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  )
}

function HourlyEntryForm({
  businessDate,
  onSaved,
  selectedRecord,
  onSelectionCleared,
  entryKind,
  onKindChange,
}: {
  businessDate: string
  onSaved: () => void
  selectedRecord: HourlyRecordData | null
  onSelectionCleared: () => void
  entryKind: EntryKind
  onKindChange: (kind: EntryKind) => void
}) {
  const { user } = useAuth()
  const [produceRows, setProduceRows] = useState<EntryDraft[]>(() => [createDraft()])
  const [wasteRows, setWasteRows] = useState<EntryDraft[]>(() => [createDraft()])
  const [transferRows, setTransferRows] = useState<EntryDraft[]>(() => [createDraft()])
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [selectedRecordDraft, setSelectedRecordDraft] = useState<{
    record: HourlyRecordData
    draft: EntryDraft
  } | null>(null)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState<'success' | 'error'>('success')
  const fieldRefs = useRef(new Map<string, HTMLInputElement | HTMLSelectElement>())
  const saveButtonRef = useRef<HTMLButtonElement>(null)

  const kind = selectedRecord?.kind ?? entryKind
  const entryRows = kind === 'produce' ? produceRows : kind === 'waste' ? wasteRows : transferRows
  const setEntryRows = kind === 'produce' ? setProduceRows : kind === 'waste' ? setWasteRows : setTransferRows
  const activeRecordDraft = selectedRecord
    ? selectedRecordDraft?.record === selectedRecord
      ? selectedRecordDraft.draft
      : createRecordDraft(selectedRecord)
    : null
  const rows = activeRecordDraft ? [activeRecordDraft] : entryRows
  const remarksOptions = kind === 'produce'
    ? ['Produced Donuts', 'Received Donuts']
    : kind === 'waste' ? ['Proofing', 'Frying', 'Topping'] : ['Transfer']
  const timeOptions = kind === 'produce'
    ? ['Retarding', ...timeSlots]
    : timeSlots
  const displayedTimeOptions = activeRecordDraft?.time && !timeOptions.includes(activeRecordDraft.time)
    ? [activeRecordDraft.time, ...timeOptions]
    : timeOptions
  const displayedRemarksOptions = activeRecordDraft?.remarks && !remarksOptions.includes(activeRecordDraft.remarks)
    ? [activeRecordDraft.remarks, ...remarksOptions]
    : remarksOptions
  const shellQuantity = rows.reduce((total, row) => total + Number(row.shellQty || 0), 0)
  const ringQuantity = rows.reduce((total, row) => total + Number(row.ringQty || 0), 0)
  const jpopsQuantity = rows.reduce((total, row) => total + Number(row.jpopsQty || 0), 0)

  function updateRow(id: string, field: EntryField, value: string) {
    if (selectedRecord) {
      setSelectedRecordDraft((current) => {
        const draft = current?.record === selectedRecord
          ? current.draft
          : createRecordDraft(selectedRecord)
        return {
          record: selectedRecord,
          draft: draft.id === id ? { ...draft, [field]: value } : draft,
        }
      })
    } else {
      setEntryRows((currentRows) => currentRows.map((row) =>
        row.id === id ? { ...row, [field]: value } : row,
      ))
    }
    if (messageType === 'error') setMessage('')
  }

  function focusNextField(rowId: string, field: EntryField) {
    const fieldIndex = entryFieldOrder.indexOf(field)
    const nextField = entryFieldOrder[fieldIndex + 1]

    if (nextField) {
      fieldRefs.current.get(`${rowId}:${nextField}`)?.focus()
      return
    }

    saveButtonRef.current?.focus()
  }

  function convertJpopsQuantity(id: string, value: string) {
    const enteredQuantity = Number(value)
    if (!Number.isFinite(enteredQuantity) || enteredQuantity < 0) {
      return
    }

    const conversionFactor = kind === 'produce' ? (56 * 7) / 35 : (24 * 7) / 35
    updateRow(id, 'jpopsQty', String(Math.round(enteredQuantity * conversionFactor)))
  }

  function changeKind(nextKind: EntryKind) {
    onSelectionCleared()
    setSelectedRecordDraft(null)
    onKindChange(nextKind)
    setMessage('')
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')

    if (!businessDate) {
      setMessageType('error')
      setMessage('Choose a transaction date before saving.')
      return
    }

    for (const [index, row] of rows.entries()) {
      const requiredField = entryFieldOrder.find((field) =>
        ['time', 'remarks'].includes(field) && !row[field].trim(),
      )

      if (requiredField) {
        setMessageType('error')
        setMessage(`Entry ${index + 1} is missing ${requiredField === 'time' ? 'a time duration' : 'remarks'}.`)
        fieldRefs.current.get(`${row.id}:${requiredField}`)?.focus()
        return
      }

      const quantityFields = ['shellQty', 'ringQty', 'jpopsQty'] as const
      const invalidField = quantityFields.find((field) =>
        row[field] !== '' &&
        (!Number.isSafeInteger(Number(row[field])) || Number(row[field]) < 0),
      )

      if (invalidField) {
        setMessageType('error')
        setMessage(`Entry ${index + 1} quantities must be non-negative whole numbers.`)
        fieldRefs.current.get(`${row.id}:${invalidField}`)?.focus()
        return
      }

      const isReceivedDonuts = kind === 'produce' && row.remarks === 'Received Donuts'
      const hasEnteredQuantity = quantityFields.some((field) => row[field] !== '')
      const hasPositiveQuantity = quantityFields.some((field) => Number(row[field] || 0) > 0)

      if (isReceivedDonuts ? !hasEnteredQuantity : !hasPositiveQuantity) {
        setMessageType('error')
        setMessage(isReceivedDonuts
          ? `Entry ${index + 1} needs at least one quantity field filled for received donuts.`
          : `Entry ${index + 1} needs at least one quantity greater than zero.`)
        fieldRefs.current.get(`${row.id}:shellQty`)?.focus()
        return
      }
    }

    const seenTimeCategories = new Set<string>()
    for (const [index, row] of rows.entries()) {
      const normalizedTime = row.time.trim().toUpperCase()
      if (normalizedTime === 'RETARDING') continue
      const timeCategory = `${normalizedTime}\0${row.remarks.trim().toUpperCase()}`

      if (seenTimeCategories.has(timeCategory)) {
        setMessageType('error')
        setMessage(`Entry ${index + 1} repeats the ${row.time} time duration with the same category. Each category can only be entered once per duration.`)
        fieldRefs.current.get(`${row.id}:time`)?.focus()
        return
      }
      seenTimeCategories.add(timeCategory)
    }

    setSaving(true)

    try {
      const result = selectedRecord
        ? await window.api.hourlySales.updateRecord({
          id: selectedRecord.id,
          kind: selectedRecord.kind,
          entryDate: selectedRecord.entryDate,
          time: rows[0].time,
          shellQty: Number(rows[0].shellQty || 0),
          ringQty: Number(rows[0].ringQty || 0),
          jpopsQty: Number(rows[0].jpopsQty || 0),
          remarks: rows[0].remarks,
          locationName: user?.locationName ?? '',
        })
        : await window.api.hourlySales.createEntries({
          kind,
          businessDate,
          locationName: user?.locationName ?? '',
          rows: rows.map((row) => ({
            time: row.time,
            entryDate: businessDate,
            shellQty: row.shellQty === '' ? null : Number(row.shellQty),
            ringQty: row.ringQty === '' ? null : Number(row.ringQty),
            jpopsQty: row.jpopsQty === '' ? null : Number(row.jpopsQty),
            remarks: row.remarks,
          })),
        })

      setMessageType(result.syncStatus === 'synced' ? 'success' : 'error')
      setMessage(result.message)
      if (selectedRecord) {
        onKindChange(selectedRecord.kind)
        setSelectedRecordDraft(null)
        onSelectionCleared()
      } else {
        setEntryRows([createDraft()])
      }
      onSaved()
    } catch (error) {
      setMessageType('error')
      setMessage(getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  async function deleteSelectedRecord() {
    if (!selectedRecord || !user?.locationName) return

    const kindLabel = selectedRecord.kind === 'produce'
      ? 'produce'
      : selectedRecord.kind === 'waste' ? 'waste' : 'transfer'
    const confirmed = window.confirm(
      `Delete this ${kindLabel} record for ${selectedRecord.entryDate} at ${selectedRecord.time}? This cannot be undone.`,
    )
    if (!confirmed) return

    setDeleting(true)
    setMessage('')
    try {
      const result = await window.api.hourlySales.deleteRecord({
        id: selectedRecord.id,
        kind: selectedRecord.kind,
        locationName: user.locationName,
      })
      setMessageType(result.syncStatus === 'synced' ? 'success' : 'error')
      setMessage(result.message)
      onKindChange(selectedRecord.kind)
      setSelectedRecordDraft(null)
      onSelectionCleared()
      onSaved()
    } catch (error) {
      setMessageType('error')
      setMessage(getErrorMessage(error))
    } finally {
      setDeleting(false)
    }
  }
  return (
    <section className="hourly-sales-panel hourly-entry-panel" aria-label="Hourly production, waste, and transfers entry">
        <div className="hourly-sales-toolbar">
          <div className="hourly-sales-tabs" role="tablist" aria-label="Entry type">
            <button
              type="button"
              role="tab"
              aria-selected={kind === 'produce'}
              className={kind === 'produce' ? 'active' : ''}
              onClick={() => changeKind('produce')}
            >
              Produce
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === 'waste'}
              className={kind === 'waste' ? 'active' : ''}
              onClick={() => changeKind('waste')}
            >
              Waste
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === 'transfers'}
              className={kind === 'transfers' ? 'active' : ''}
              onClick={() => changeKind('transfers')}
            >
              Transfers
            </button>
          </div>

        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="hourly-sales-summary">
            <div>
              <span>{kind === 'produce' ? 'Produce entries' : kind === 'waste' ? 'Waste entries' : 'Transfer entries'}</span>
              <strong>{rows.length}</strong>
            </div>
            <div>
              <span>Ring qty</span>
              <strong>{ringQuantity.toLocaleString()}</strong>
            </div>
            <div>
              <span>Shell qty</span>
              <strong>{shellQuantity.toLocaleString()}</strong>
            </div>
            <div>
              <span>JPops qty</span>
              <strong>{jpopsQuantity.toLocaleString()}</strong>
            </div>
            <div className="hourly-sales-kind-label">
              <Clock3 size={17} aria-hidden="true" />
              <span>{kind === 'produce' ? 'Production log' : kind === 'waste' ? 'Waste log' : 'Stock transfer'}</span>
            </div>
          </div>

          <div className="hourly-entry-card-list">
            {rows.map((row, index) => (
              <section className="hourly-entry-card" key={row.id} aria-label={`Entry ${index + 1}`}>
                <header className="hourly-entry-card-heading">
                  <strong>Entry {index + 1}</strong>
                  {selectedRecord && (
                    <button
                      className="hourly-sales-icon-button hourly-entry-delete-icon"
                      type="button"
                      onClick={() => void deleteSelectedRecord()}
                      disabled={saving || deleting || !user?.locationName}
                      aria-label="Delete selected record"
                      title={deleting ? 'Deleting record...' : 'Delete selected record'}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                </header>

                <div className="hourly-entry-fields">
                  <div className="hourly-entry-field">
                    <label htmlFor={`${row.id}-time`}>{kind === 'produce' ? 'Time mixing' : kind === 'waste' ? 'Time waste' : 'Transfer time'}</label>
                    <select
                      id={`${row.id}-time`}
                      aria-label={`Entry ${index + 1} time`}
                      value={row.time}
                      ref={(element) => {
                        if (element) fieldRefs.current.set(`${row.id}:time`, element)
                        else fieldRefs.current.delete(`${row.id}:time`)
                      }}
                      onChange={(event) => {
                        updateRow(row.id, 'time', event.target.value)
                        if (event.target.value) focusNextField(row.id, 'time')
                      }}
                    >
                      <option value="">Select hour</option>
                      {displayedTimeOptions.map((timeOption) => {
                        const selectedElsewhere = rows.some((otherRow) =>
                          otherRow.id !== row.id &&
                          timeOption.toUpperCase() !== 'RETARDING' &&
                          otherRow.time.trim().toUpperCase() === timeOption.toUpperCase(),
                        )

                        return (
                          <option key={timeOption} value={timeOption} disabled={selectedElsewhere}>
                            {timeOption}
                          </option>
                        )
                      })}
                    </select>
                  </div>

                  <div className="hourly-entry-field hourly-entry-fixed-date">
                    <span>Entry date</span>
                    <div>
                      <CalendarDays size={15} aria-hidden="true" />
                      <strong>{businessDate || 'Select a transaction date'}</strong>
                    </div>
                  </div>

                  <div className="hourly-entry-quantity-group">
                    {([
                      ['ringQty', 'Ring'],
                      ['shellQty', 'Shell'],
                      ['jpopsQty', 'JPops'],
                    ] as const).map(([field, label]) => {
                      const quantityInput = (
                        <input
                          id={`${row.id}-${field}`}
                          aria-label={`Entry ${index + 1} ${field.replace('Qty', '')} quantity`}
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={row[field]}
                          ref={(element) => {
                            if (element) fieldRefs.current.set(`${row.id}:${field}`, element)
                            else fieldRefs.current.delete(`${row.id}:${field}`)
                          }}
                          onChange={(event) => updateRow(row.id, field, event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              focusNextField(row.id, field)
                            }
                          }}
                          placeholder="0"
                        />
                      )

                      return (
                        <div
                          className={`hourly-entry-field hourly-entry-quantity${field === 'jpopsQty' ? ' hourly-entry-jpops-quantity' : ''}`}
                          key={field}
                        >
                          <label htmlFor={`${row.id}-${field}`}>{label}</label>
                          {field === 'jpopsQty' ? (
                            <div className="hourly-entry-jpops-control">
                              {quantityInput}
                              <button
                                className="hourly-entry-convert"
                                type="button"
                                onClick={() => convertJpopsQuantity(row.id, row.jpopsQty)}
                                disabled={!row.jpopsQty || !Number.isFinite(Number(row.jpopsQty)) || Number(row.jpopsQty) < 0}
                                aria-label={`Convert entry ${index + 1} JPops`}
                                title="Convert JPops"
                              >
                                Convert
                              </button>
                            </div>
                          ) : quantityInput}
                        </div>
                      )
                    })}
                  </div>

                  <div className="hourly-entry-field hourly-entry-remarks">
                    <label htmlFor={`${row.id}-remarks`}>Remarks</label>
                    <select
                      id={`${row.id}-remarks`}
                      aria-label={`Entry ${index + 1} remarks`}
                      value={row.remarks}
                      ref={(element) => {
                        if (element) fieldRefs.current.set(`${row.id}:remarks`, element)
                        else fieldRefs.current.delete(`${row.id}:remarks`)
                      }}
                      onChange={(event) => {
                        updateRow(row.id, 'remarks', event.target.value)
                        if (event.target.value) focusNextField(row.id, 'remarks')
                      }}
                    >
                      <option value="">Select remark</option>
                      {displayedRemarksOptions.map((remark) => <option key={remark} value={remark}>{remark}</option>)}
                    </select>
                  </div>
                </div>
              </section>
            ))}
          </div>

          <div className="hourly-sales-actions">
            <button
              ref={saveButtonRef}
              className="hourly-sales-save"
              type="submit"
              disabled={saving || deleting || !user?.locationName}
            >
              <Save size={16} aria-hidden="true" />
              {saving
                ? selectedRecord ? 'Updating...' : 'Saving entries...'
                : selectedRecord ? 'Update' : `Save ${kind === 'produce' ? 'produce' : kind === 'waste' ? 'waste' : 'transfers'}`}
            </button>
            {selectedRecord && (
              <>
                <button
                  className="hourly-record-action-cancel"
                  type="button"
                  onClick={() => {
                    setSelectedRecordDraft(null)
                    onSelectionCleared()
                    setMessage('')
                  }}
                  disabled={saving || deleting}
                >
                  Cancel
                </button>
              </>
            )}
          </div>

          {message && (
            <div className={`hourly-sales-message ${messageType}`} role="status">
              {message}
            </div>
          )}
        </form>
    </section>
  )
}

interface HourlyRecordDraft {
  id: number
  kind: EntryKind
  entryDate: string
  time: string
  shellQty: string
  ringQty: string
  jpopsQty: string
  remarks: string
}

function HourlyRecords({
  startDate,
  endDate,
  locationName,
  refreshCount,
  selectable = false,
  selectedRecord = null,
  onSelectRecord,
}: {
  startDate: string
  endDate: string
  locationName: string | undefined
  refreshCount: number
  selectable?: boolean
  selectedRecord?: HourlyRecordData | null
  onSelectRecord?: (record: HourlyRecordData) => void
}) {
  const [records, setRecords] = useState<HourlyRecordData[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState<'success' | 'error'>('success')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<HourlyRecordDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)
  const [kindFilter, setKindFilter] = useState<'all' | EntryKind>('all')

  useEffect(() => {
    let active = true

    async function loadRecords() {
      setEditingId(null)
      setDraft(null)
      if (!locationName) {
        setRecords([])
        setLoading(false)
        setLoadError('Your account does not have a location assigned.')
        return
      }
      if (!startDate || !endDate || startDate > endDate) {
        setRecords([])
        setLoading(false)
        setLoadError('Choose a valid date range.')
        return
      }

      setLoading(true)
      setLoadError('')
      try {
        const result = await window.api.hourlySales.getRecords({
          startDate,
          endDate,
          locationName,
        })
        if (active) setRecords(result)
      } catch (error) {
        if (active) {
          setRecords([])
          setLoadError(getErrorMessage(error))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadRecords()
    return () => {
      active = false
    }
  }, [endDate, locationName, refreshCount, reloadCount, startDate])

  function beginEditing(record: HourlyRecordData) {
    setEditingId(`${record.kind}-${record.id}`)
    setDraft({
      ...record,
      shellQty: String(record.shellQty),
      ringQty: String(record.ringQty),
      jpopsQty: String(record.jpopsQty),
    })
    setMessage('')
  }

  function updateDraft(field: keyof Omit<HourlyRecordDraft, 'id' | 'kind'>, value: string) {
    setDraft((current) => current ? { ...current, [field]: value } : current)
    if (messageType === 'error') setMessage('')
  }

  function cancelEditing() {
    setEditingId(null)
    setDraft(null)
    setMessage('')
  }

  async function saveRecord() {
    if (!draft || !locationName) return

    const quantityFields = ['shellQty', 'ringQty', 'jpopsQty'] as const
    const invalidQuantity = quantityFields.find((field) =>
      draft[field] === '' ||
      !Number.isSafeInteger(Number(draft[field])) ||
      Number(draft[field]) < 0,
    )
    if (invalidQuantity) {
      setMessageType('error')
      setMessage('Quantities must be non-negative whole numbers.')
      return
    }

    const isReceivedDonuts = draft.kind === 'produce' && draft.remarks === 'Received Donuts'
    if (!isReceivedDonuts && quantityFields.every((field) => Number(draft[field]) === 0)) {
      setMessageType('error')
      setMessage('The record must have at least one quantity greater than zero.')
      return
    }

    setSaving(true)
    setMessageType('success')
    setMessage('')
    try {
      const result = await window.api.hourlySales.updateRecord({
        id: draft.id,
        kind: draft.kind,
        entryDate: draft.entryDate,
        time: draft.time,
        shellQty: Number(draft.shellQty),
        ringQty: Number(draft.ringQty),
        jpopsQty: Number(draft.jpopsQty),
        remarks: draft.remarks,
        locationName,
      })
      setMessageType(result.syncStatus === 'synced' ? 'success' : 'error')
      setMessage(result.message)
      setEditingId(null)
      setDraft(null)
      setReloadCount((count) => count + 1)
    } catch (error) {
      setMessageType('error')
      setMessage(getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  async function deleteRecord(record: HourlyRecordData) {
    if (!locationName) return

    const key = `${record.kind}-${record.id}`
    const kindLabel = record.kind === 'produce'
      ? 'produce'
      : record.kind === 'waste' ? 'waste' : 'transfer'
    const confirmed = window.confirm(
      `Delete this ${kindLabel} record for ${record.entryDate} at ${record.time}? This cannot be undone.`,
    )
    if (!confirmed) return

    setDeletingId(key)
    setMessage('')
    try {
      const result = await window.api.hourlySales.deleteRecord({
        id: record.id,
        kind: record.kind,
        locationName,
      })
      setRecords((current) => current.filter((item) => item.id !== record.id || item.kind !== record.kind))
      setMessageType(result.syncStatus === 'synced' ? 'success' : 'error')
      setMessage(result.message)
      setReloadCount((count) => count + 1)
    } catch (error) {
      setMessageType('error')
      setMessage(getErrorMessage(error))
    } finally {
      setDeletingId(null)
    }
  }

  const filteredRecords = records
    .filter((record) => kindFilter === 'all' || record.kind === kindFilter)
    .sort((first, second) =>
      second.entryDate.localeCompare(first.entryDate) ||
      getRecordTimeOrder(first.time) - getRecordTimeOrder(second.time),
    )
  const recordTotals = filteredRecords.reduce((totals, record) => ({
    shell: totals.shell + record.shellQty,
    ring: totals.ring + record.ringQty,
    jpops: totals.jpops + record.jpopsQty,
  }), { shell: 0, ring: 0, jpops: 0 })
  const tableColSpan = selectable ? 7 : 8

  return (
    <section className="hourly-sales-panel hourly-records-panel" aria-label="Produce and waste records">
      <header className="hourly-records-heading">
        <div>
          <h2>Hourly Transaction Records</h2>
          <p>
            {startDate} to {endDate}
            {selectable && ' · Select a row to edit in the entry card.'}
          </p>
        </div>
        <div className="hourly-records-controls">
          <label htmlFor="hourly-record-kind-filter">Show</label>
          <select
            id="hourly-record-kind-filter"
            aria-label="Filter records by type"
            value={kindFilter}
            onChange={(event) => setKindFilter(event.target.value as 'all' | EntryKind)}
          >
            <option value="all">All types</option>
            <option value="produce">Produce</option>
            <option value="waste">Waste</option>
            <option value="transfers">Transfers</option>
          </select>
          <span>{filteredRecords.length.toLocaleString()} {filteredRecords.length === 1 ? 'record' : 'records'}</span>
        </div>
      </header>

      {loading && <HourlySalesLoading message="Loading hourly transaction records..." />}
      {loadError && <div className="hourly-sales-message error" role="alert">{loadError}</div>}
      {!loading && !loadError && (
        <div>
          <div className="hourly-sales-table-wrap">
            <table className={`hourly-sales-table hourly-records-table${selectable ? ' hourly-records-table-selectable' : ''}`}>
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Entry date</th>
                  <th scope="col">Time</th>
                  <th scope="col">Shell qty</th>
                  <th scope="col">Ring qty</th>
                  <th scope="col">JPops qty</th>
                  <th scope="col">Remarks</th>
                  {!selectable && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((record) => {
                  const key = `${record.kind}-${record.id}`
                  const isEditing = editingId === key && draft !== null
                  const rowDraft = isEditing ? draft : null
                  const isSelected = selectedRecord?.id === record.id && selectedRecord.kind === record.kind
                  const timeOptions = record.kind === 'produce'
                    ? ['Retarding', ...timeSlots]
                    : timeSlots
                  const remarksOptions = record.kind === 'produce'
                    ? ['Produced Donuts', 'Received Donuts']
                    : record.kind === 'waste' ? ['Proofing', 'Frying', 'Topping'] : ['Transfer']

                  return (
                    <tr
                      key={key}
                      className={[
                        isEditing ? 'hourly-records-editing' : '',
                        selectable ? 'hourly-records-selectable-row' : '',
                        isSelected ? 'hourly-records-selected-row' : '',
                      ].filter(Boolean).join(' ') || undefined}
                      onClick={selectable ? () => onSelectRecord?.(record) : undefined}
                      onKeyDown={selectable ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onSelectRecord?.(record)
                        }
                      } : undefined}
                      tabIndex={selectable ? 0 : undefined}
                      aria-selected={selectable ? isSelected : undefined}
                      aria-label={selectable
                        ? `Select ${record.kind} record ${record.id} for ${record.entryDate} at ${record.time}`
                        : undefined}
                    >
                      <td>
                        <span className={`hourly-record-kind ${record.kind}`}>
                          {record.kind === 'produce' ? 'Produce' : record.kind === 'waste' ? 'Waste' : 'Transfers'}
                        </span>
                      </td>
                      <td>
                        {rowDraft
                          ? <input aria-label="Record entry date" type="date" value={rowDraft.entryDate} onChange={(event) => updateDraft('entryDate', event.target.value)} required />
                          : record.entryDate}
                      </td>
                      <td>
                        {rowDraft
                          ? (
                            <select aria-label="Record time" value={rowDraft.time} onChange={(event) => updateDraft('time', event.target.value)} required>
                              <option value="">Select time</option>
                              {!timeOptions.includes(rowDraft.time) && <option value={rowDraft.time}>{rowDraft.time}</option>}
                              {timeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                            </select>
                          )
                          : record.time}
                      </td>
                      {(['shellQty', 'ringQty', 'jpopsQty'] as const).map((field) => (
                        <td key={field}>
                          {rowDraft
                            ? <input aria-label={`${field} for record`} type="number" min="0" step="1" value={rowDraft[field]} onChange={(event) => updateDraft(field, event.target.value)} required />
                            : record[field].toLocaleString()}
                        </td>
                      ))}
                      <td>
                        {rowDraft
                          ? (
                            <select aria-label="Record remarks" value={rowDraft.remarks} onChange={(event) => updateDraft('remarks', event.target.value)} required>
                              <option value="">Select remarks</option>
                              {!remarksOptions.includes(rowDraft.remarks) && <option value={rowDraft.remarks}>{rowDraft.remarks}</option>}
                              {remarksOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                            </select>
                          )
                          : record.remarks}
                      </td>
                      {!selectable && (
                        <td className="hourly-record-actions">
                          {rowDraft
                            ? (
                              <>
                                <button className="hourly-record-action-save" type="button" onClick={() => void saveRecord()} disabled={saving} aria-label="Save record changes" title="Save changes">
                                  <Save size={15} aria-hidden="true" />
                                </button>
                                <button className="hourly-record-action-cancel" type="button" disabled={saving} onClick={cancelEditing} aria-label="Cancel editing" title="Cancel">
                                  Cancel
                                </button>
                              </>
                            )
                            : (
                              <>
                                <button className="hourly-record-action-edit" type="button" onClick={() => beginEditing(record)} disabled={editingId !== null || deletingId !== null} aria-label={`Edit ${record.kind} record ${record.id}`} title="Edit record">
                                  <PenLine size={15} aria-hidden="true" />
                                  Edit
                                </button>
                                <button
                                  className="hourly-sales-icon-button"
                                  type="button"
                                  onClick={() => void deleteRecord(record)}
                                  disabled={editingId !== null || deletingId !== null}
                                  aria-label={`Delete ${record.kind} record ${record.id}`}
                                  title={deletingId === key ? 'Deleting record...' : 'Delete record'}
                                >
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              </>
                            )}
                        </td>
                      )}
                    </tr>
                  )
                })}
                {filteredRecords.length === 0 && (
                  <tr><td className="hourly-sales-empty" colSpan={tableColSpan}>
                    {records.length === 0
                      ? 'No hourly transaction records in this date range.'
                      : `No ${kindFilter === 'produce' ? 'Produce' : kindFilter === 'waste' ? 'Waste' : 'Transfers'} records in this date range.`}
                  </td></tr>
                )}
              </tbody>
              <tfoot>
                <tr className="hourly-records-total">
                  <th scope="row" colSpan={3}>Total</th>
                  <td>{recordTotals.shell.toLocaleString()}</td>
                  <td>{recordTotals.ring.toLocaleString()}</td>
                  <td>{recordTotals.jpops.toLocaleString()}</td>
                  <td colSpan={selectable ? 1 : 2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
          {message && <div className={`hourly-sales-message ${messageType}`} role={messageType === 'error' ? 'alert' : 'status'}>{message}</div>}
        </div>
      )}
    </section>
  )
}

type HourlyDailyReportData = Awaited<
  ReturnType<typeof window.api.hourlySales.getDailyReport>
>

function HourlySalesPage() {
  const { user } = useAuth()
  const [view, setView] = useState<'daily' | 'summary' | 'summary-reports' | 'records' | 'transactions'>('daily')
  const [entryKind, setEntryKind] = useState<EntryKind>('produce')
  const [selectedRecord, setSelectedRecord] = useState<HourlyRecordData | null>(null)
  const [startDate, setStartDate] = useState(todayString)
  const [endDate, setEndDate] = useState(todayString)
  const [loadedStartDate, setLoadedStartDate] = useState(() => readSavedHourlyDateRange()?.startDate ?? '')
  const [loadedEndDate, setLoadedEndDate] = useState(() => readSavedHourlyDateRange()?.endDate ?? '')
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [datePickerMode, setDatePickerMode] = useState<'range' | 'single'>('range')
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date()
    return new Date(today.getFullYear(), today.getMonth(), 1)
  })
  const [rangeAnchor, setRangeAnchor] = useState<string | null>(null)
  const [transactionDate, setTransactionDate] = useState(todayString)
  const [reports, setReports] = useState<HourlyDailyReportData[]>([])
  const [reportLoading, setReportLoading] = useState(false)
  const [reportLoadError, setReportLoadError] = useState('')
  const [refreshCount, setRefreshCount] = useState(0)
  const locationName = user?.locationName
  const reportEndDate = loadedEndDate
  const invalidDateRange = !loadedStartDate || !reportEndDate || loadedStartDate > reportEndDate
  const reportError = !locationName
    ? 'Your account does not have a location assigned.'
    : !loadedStartDate || !reportEndDate
      ? ''
      : loadedStartDate > reportEndDate
      ? 'The start date must be on or before the end date.'
      : reportLoadError
  const reportIsLoading = Boolean(
    (view === 'daily' || view === 'summary' || view === 'summary-reports') &&
    locationName &&
    !invalidDateRange &&
    reportLoading,
  )
  useEffect(() => {
    if (!loadedStartDate || !loadedEndDate) return
    try {
      window.localStorage.setItem(
        hourlySalesDateRangeStorageKey,
        JSON.stringify({ startDate: loadedStartDate, endDate: loadedEndDate }),
      )
    } catch {
      // Keep the current selection for this session if local storage is unavailable.
    }
  }, [loadedEndDate, loadedStartDate])
  useEffect(() => {
    let active = true

    if (
      view === 'transactions' ||
      view === 'records' ||
      !locationName ||
      !loadedStartDate ||
      !reportEndDate ||
      loadedStartDate > reportEndDate
    ) {
      return () => {
        active = false
      }
    }

    const selectedLocationName = locationName

    async function loadReports() {
      setReportLoading(true)
      setReportLoadError('')
      setReports([])

      try {
        const dates = getDatesInRange(loadedStartDate, reportEndDate)
        const batchSize = 7

        for (let index = 0; index < dates.length; index += batchSize) {
          const batchReports = await Promise.all(
            dates.slice(index, index + batchSize).map((businessDate) =>
              window.api.hourlySales.getDailyReport({
                businessDate,
                locationName: selectedLocationName,
              }),
            ),
          )

          if (!active) return
          setReports((currentReports) => [...currentReports, ...batchReports])
        }
      } catch (error) {
        if (active) {
          setReports([])
          setReportLoadError(getErrorMessage(error))
        }
      } finally {
        if (active) setReportLoading(false)
      }
    }

    void loadReports()

    return () => {
      active = false
    }
  }, [locationName, refreshCount, reportEndDate, loadedStartDate, view])

  function handleEntrySaved() {
    setRefreshCount((count) => count + 1)
  }

  function changeView(nextView: typeof view) {
    if (nextView !== 'transactions') setSelectedRecord(null)
    setView(nextView)
  }

  function selectTransactionRecord(record: HourlyRecordData) {
    setEntryKind(record.kind)
    setSelectedRecord({ ...record })
  }

  function openDatePicker() {
    setDatePickerMode('range')
    if (loadedStartDate && loadedEndDate) {
      setStartDate(loadedStartDate)
      setEndDate(loadedEndDate)
    }
    const start = new Date(`${loadedStartDate || todayString()}T00:00:00`)
    setCalendarMonth(new Date(start.getFullYear(), start.getMonth(), 1))
    setRangeAnchor(null)
    setDatePickerOpen(true)
  }

  function openTransactionDatePicker() {
    setStartDate(transactionDate)
    setEndDate(transactionDate)
    const selectedDate = new Date(`${transactionDate}T00:00:00`)
    setCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1))
    setRangeAnchor(null)
    setDatePickerMode('single')
    setDatePickerOpen(true)
  }

  function chooseCalendarDate(date: Date) {
    const key = dateKey(date)
    if (datePickerMode === 'single') {
      setStartDate(key)
      setEndDate(key)
      setRangeAnchor(null)
      return
    }
    if (!rangeAnchor) {
      setStartDate(key)
      setEndDate('')
      setRangeAnchor(key)
      return
    }
    setStartDate(key < rangeAnchor ? key : rangeAnchor)
    setEndDate(key < rangeAnchor ? rangeAnchor : key)
    setRangeAnchor(null)
  }

  function loadSelectedDates() {
    if (datePickerMode === 'single') {
      if (!startDate) return
      setTransactionDate(startDate)
      setSelectedRecord(null)
      setDatePickerOpen(false)
      return
    }
    const end = endDate || startDate
    if (!startDate || !end || startDate > end) return
    setLoadedStartDate(startDate)
    setLoadedEndDate(end)
    setDatePickerOpen(false)
    setRefreshCount((count) => count + 1)
  }

  function setTodaySelection() {
    const today = todayString()
    setStartDate(today)
    setEndDate(today)
    setRangeAnchor(null)
    const now = new Date()
    setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1))
  }

  return (
    <main className="hourly-sales-page">

      <div className="hourly-sales-navigation-row">
        <div className="hourly-sales-view-tabs" role="tablist" aria-label="Hourly sales view">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'daily'}
            className={view === 'daily' ? 'active' : ''}
            onClick={() => changeView('daily')}
          >
            <ClipboardList size={16} aria-hidden="true" />
            Hourly details
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'summary'}
            className={view === 'summary' ? 'active' : ''}
            onClick={() => changeView('summary')}
          >
            <BarChart3 size={16} aria-hidden="true" />
            Donut summary
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'summary-reports'}
            className={view === 'summary-reports' ? 'active' : ''}
            onClick={() => changeView('summary-reports')}
          >
            <BarChart3 size={16} aria-hidden="true" />
            Summary reports
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'records'}
            className={view === 'records' ? 'active' : ''}
            onClick={() => changeView('records')}
          >
            <ClipboardList size={16} aria-hidden="true" />
            Records
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'transactions'}
            className={view === 'transactions' ? 'active' : ''}
            onClick={() => changeView('transactions')}
          >
            <PenLine size={16} aria-hidden="true" />
            Entry
          </button>
        </div>

        <div className="hourly-sales-report-controls">
          {view === 'transactions' ? (
            <>
              <div className="hourly-sales-date-actions">
                <div className="hourly-sales-selected-date">
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>{displayDate(transactionDate)}</span>
                </div>
                <button
                  className="hourly-sales-select-date"
                  type="button"
                  onClick={openTransactionDatePicker}
                  aria-expanded={datePickerOpen && datePickerMode === 'single'}
                  aria-controls="hourly-sales-date-picker"
                >
                  <CalendarDays size={16} aria-hidden="true" />
                  Select Date
                </button>
              </div>
              <button
                className="hourly-sales-refresh"
                type="button"
                onClick={() => setRefreshCount((count) => count + 1)}
                aria-label="Refresh transactions"
                title="Refresh transactions"
              >
                <RefreshCw size={16} aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="hourly-sales-date-actions">
              <div className="hourly-sales-selected-date">
                <CalendarDays size={16} aria-hidden="true" />
                <span>{loadedStartDate ? (loadedStartDate === loadedEndDate ? displayDate(loadedStartDate) : `${displayDate(loadedStartDate)} – ${displayDate(loadedEndDate)}`) : 'No date loaded'}</span>
              </div>
              <button
                className="hourly-sales-select-date"
                type="button"
                onClick={openDatePicker}
                aria-expanded={datePickerOpen}
                aria-controls="hourly-sales-date-picker"
              >
                <CalendarDays size={16} aria-hidden="true" />
                Select Date
              </button>
              <button
                className="hourly-sales-refresh hourly-sales-refresh-icon"
                type="button"
                onClick={() => setRefreshCount((count) => count + 1)}
                disabled={reportLoading && view !== 'records'}
                aria-label={`Refresh ${view === 'records' ? 'records' : view === 'summary' ? 'donut summary' : view === 'summary-reports' ? 'summary reports' : 'hourly details'}`}
                title={`Refresh ${view === 'records' ? 'records' : view === 'summary' ? 'donut summary' : view === 'summary-reports' ? 'summary reports' : 'hourly details'}`}
              >
                <RefreshCw size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {datePickerOpen && (
        <section className="hourly-date-picker" id="hourly-sales-date-picker" aria-label="Select report dates">
          <div className="hourly-date-picker-heading">
            <div>
              <span className="hourly-date-picker-eyebrow">{datePickerMode === 'single' ? 'ENTRY DATE' : 'REPORT PERIOD'}</span>
              <h2>{datePickerMode === 'single' ? 'Select an entry date' : 'Select Date'}</h2>
              {datePickerMode === 'single' && <p>Choose one day, then click Load.</p>}
            </div>
            <div className="hourly-date-picker-actions">
              <button className="hourly-date-today" type="button" onClick={setTodaySelection}>Today</button>
              <button className="hourly-date-cancel" type="button" onClick={() => setDatePickerOpen(false)}>Cancel</button>
            </div>
          </div>
          <div className="hourly-date-picker-months">
            {[0].map((offset) => {
              const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + offset, 1)
              const today = todayString()
              return (
                <div className="hourly-date-picker-month" key={month.toISOString()}>
                  <div className="hourly-date-month-heading">
                    {offset === 0 ? (
                      <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}>
                        <ChevronLeft size={18} aria-hidden="true" />
                      </button>
                    ) : <span />}
                    <strong>{monthLabel(month)}</strong>
                    {offset === 0 ? (
                      <button type="button" aria-label="Next month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}>
                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                    ) : <span />}
                  </div>
                  <div className="hourly-date-grid hourly-date-weekdays" aria-hidden="true">
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => <span key={day}>{day}</span>)}
                  </div>
                  <div className="hourly-date-grid">
                    {calendarDays(month).map((day) => {
                      const key = dateKey(day)
                      const selected = key === startDate || key === endDate
                      const inRange = Boolean(startDate && endDate && key > startDate && key < endDate)
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`hourly-date-day${day.getMonth() !== month.getMonth() ? ' outside' : ''}${selected ? ' selected' : ''}${inRange ? ' in-range' : ''}${key === today ? ' today' : ''}`}
                          aria-pressed={selected}
                          onClick={() => chooseCalendarDate(day)}
                        >{day.getDate()}</button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="hourly-date-picker-footer">
            <span>{startDate ? (datePickerMode === 'single' ? displayDate(startDate) : endDate ? `${displayDate(startDate)} – ${displayDate(endDate)}` : `${displayDate(startDate)} · Single day`) : 'Choose a date'}</span>
            <button type="button" className="hourly-date-load" onClick={loadSelectedDates} disabled={!startDate || Boolean(endDate && startDate > endDate)}>
              <CalendarDays size={16} aria-hidden="true" /> Load
            </button>
          </div>
        </section>
      )}

      {!datePickerOpen && !loadedStartDate && view !== 'transactions' && (
        <div className="hourly-sales-date-prompt">
          <CalendarDays size={22} aria-hidden="true" />
          <strong>Select a date to load hourly sales</strong>
          <span>Choose one day or a date range, then click Load.</span>
        </div>
      )}

      {!datePickerOpen && loadedStartDate && (view === 'daily' || view === 'summary' || view === 'summary-reports') && (
        <>
          {reportIsLoading && (
            <HourlySalesLoading
              message={view === 'summary' || view === 'summary-reports'
                ? 'Loading summaries for the selected date range...'
                : 'Loading reports for the selected date range...'}
            />
          )}
          {reportError && <div className="hourly-sales-message error" role="alert">{reportError}</div>}
          {!reportIsLoading && !reportError && view === 'daily' && reports.map((report) => (
            <section className="hourly-sales-day-report" key={report.businessDate}>
              <HourlyDailyReport report={report} />
            </section>
          ))}
          {!reportIsLoading && !reportError && view === 'summary' && reports.length > 0 && (
            <HourlyProductionSummary
              key={`${reports[0].locationName}-${reports[0].businessDate}-${reports[reports.length - 1].businessDate}`}
              reports={reports}
            />
          )}
          {!reportIsLoading && !reportError && view === 'summary-reports' && reports.length > 0 && (
            <HourlySummaryReports
              key={`${reports[0].locationName}-${reports[0].businessDate}-${reports[reports.length - 1].businessDate}`}
              reports={reports}
            />
          )}
        </>
      )}

      {!datePickerOpen && loadedStartDate && view === 'records' && (
        <HourlyRecords
          startDate={loadedStartDate}
          endDate={loadedEndDate}
          locationName={locationName}
          refreshCount={refreshCount}
        />
      )}

      {!datePickerOpen && view === 'transactions' && (
        <div className="hourly-transactions-layout">
          <HourlyEntryForm
            businessDate={transactionDate}
            onSaved={handleEntrySaved}
            selectedRecord={selectedRecord}
            onSelectionCleared={() => setSelectedRecord(null)}
            entryKind={entryKind}
            onKindChange={setEntryKind}
          />
          <HourlyRecords
            startDate={transactionDate}
            endDate={transactionDate}
            locationName={locationName}
            refreshCount={refreshCount}
            selectable
            selectedRecord={selectedRecord}
            onSelectRecord={selectTransactionRecord}
          />
        </div>
      )}
    </main>
  )
}

export default HourlySalesPage
