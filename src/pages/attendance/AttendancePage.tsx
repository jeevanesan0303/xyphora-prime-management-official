
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

import {
  Users,
  UserCheck,
  UserX,
  Clock,
  CalendarDays,
  CalendarCheck,
  LogOut,
  Download,
  Plus,
  Settings,
  BarChart3,
  Pencil,
  X,
  Search,
  RefreshCw,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react'

import { supabase } from '../../lib/supabase'

/* =========================================================
   TYPES
========================================================= */

type Tab = 'daily' | 'leaves' | 'reports' | 'settings'

type AttendanceStatus =
  | 'present'
  | 'late'
  | 'absent'
  | 'half_day'
  | 'on_leave'
  | 'holiday'
  | 'day_off'

type LeaveStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'

interface Employee {
  id: string
  employee_id: string
  full_name: string
  role: string
  status: string
  joining_date: string
  avatar_url: string | null
}

interface Attendance {
  id: string
  employee_id: string
  attendance_date: string
  check_in: string | null
  check_out: string | null
  break_minutes: number
  status: AttendanceStatus
  remarks: string
}

interface Leave {
  id: string
  employee_id: string
  leave_type: string
  start_date: string
  end_date: string
  reason: string
  status: LeaveStatus
  admin_remarks: string
}

interface OfficeSettings {
  id: number
  office_start_time: string
  office_end_time: string
  grace_period_minutes: number
  default_break_minutes: number
  working_days: number[]
  timezone: string
}

interface Holiday {
  id: string
  holiday_name: string
  holiday_date: string
  holiday_type: string
  description: string
}

interface AttendanceForm {
  employee_id: string
  attendance_date: string
  check_in: string
  check_out: string
  break_minutes: number
  status: AttendanceStatus
  remarks: string
}

interface LeaveForm {
  employee_id: string
  leave_type: string
  start_date: string
  end_date: string
  reason: string
  status: LeaveStatus
  admin_remarks: string
}

interface HolidayForm {
  holiday_name: string
  holiday_date: string
  holiday_type: string
  description: string
}

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_SETTINGS: OfficeSettings = {
  id: 1,
  office_start_time: '09:00',
  office_end_time: '17:30',
  grace_period_minutes: 15,
  default_break_minutes: 60,
  working_days: [1, 2, 3, 4, 5],
  timezone: 'Asia/Colombo',
}

const STATUS_OPTIONS: {
  value: AttendanceStatus
  label: string
}[] = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
  { value: 'half_day', label: 'Half Day' },
  { value: 'on_leave', label: 'On Leave' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'day_off', label: 'Day Off' },
]

const LEAVE_TYPES = [
  { value: 'annual', label: 'Annual Leave' },
  { value: 'sick', label: 'Sick Leave' },
  { value: 'casual', label: 'Casual Leave' },
  { value: 'personal', label: 'Personal Leave' },
  { value: 'emergency', label: 'Emergency Leave' },
  { value: 'half_day', label: 'Half Day Leave' },
  { value: 'unpaid', label: 'Unpaid Leave' },
  { value: 'other', label: 'Other' },
]

const DAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
]

const INPUT =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-purple-500 focus:ring-2 focus:ring-purple-100'

const BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#7C3AED] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-50'

const SECONDARY =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50'

const TABS = [
  { id: 'daily', label: 'Daily Attendance', icon: CalendarCheck },
  { id: 'leaves', label: 'Leave Records', icon: CalendarDays },
  { id: 'reports', label: 'Monthly Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const

/* =========================================================
   HELPERS
========================================================= */

function today(timezone = 'Asia/Colombo') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || ''

  return `${get('year')}-${get('month')}-${get('day')}`
}

function currentTime(timezone = 'Asia/Colombo') {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date())
}

function timeMinutes(value: string) {
  const [hours, minutes, seconds = 0] =
    value.split(':').map(Number)

  return hours * 60 + minutes + seconds / 60
}

function formatTime(value: string | null) {
  if (!value) return '—'

  const [hours, minutes] = value.split(':').map(Number)

  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${
    hours >= 12 ? 'PM' : 'AM'
  }`
}

function formatDate(value: string) {
  if (!value) return '—'

  return new Date(`${value}T00:00:00Z`).toLocaleDateString(
    'en-GB',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }
  )
}

function workingMinutes(record: Attendance) {
  if (!record.check_in || !record.check_out) return 0

  return Math.max(
    0,
    timeMinutes(record.check_out) -
      timeMinutes(record.check_in) -
      record.break_minutes
  )
}

function formatDuration(minutes: number) {
  const rounded = Math.round(minutes)

  return `${Math.floor(rounded / 60)}h ${rounded % 60}m`
}

function arrivalStatus(
  checkIn: string,
  settings: OfficeSettings
): AttendanceStatus {
  if (!checkIn) return 'present'

  return timeMinutes(checkIn) >
    timeMinutes(settings.office_start_time) +
      settings.grace_period_minutes
    ? 'late'
    : 'present'
}

function titleCase(value: string) {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function getError(error: unknown) {
  if (
    error &&
    typeof error === 'object' &&
    'message' in error
  ) {
    return String(error.message)
  }

  return 'Something went wrong. Please try again.'
}

function exportCSV(
  filename: string,
  headings: string[],
  rows: (string | number)[][]
) {
  const escape = (value: string | number) => {
    let text = String(value)

    // Prevent spreadsheet formula injection.
    if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
      text = "'" + text
    }

    return `"${text.replace(/"/g, '""')}"`
  }

  const csv = [headings, ...rows]
    .map((row) => row.map(escape).join(','))
    .join('\r\n')

  const blob = new Blob(['\uFEFF', csv], {
    type: 'text/csv;charset=utf-8;',
  })

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename

  document.body.appendChild(link)
  link.click()
  link.remove()

  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function statusColor(status: string) {
  const colors: Record<string, string> = {
    present: 'bg-green-50 text-green-700',
    late: 'bg-amber-50 text-amber-700',
    absent: 'bg-red-50 text-red-700',
    half_day: 'bg-orange-50 text-orange-700',
    on_leave: 'bg-purple-50 text-purple-700',
    holiday: 'bg-blue-50 text-blue-700',
    day_off: 'bg-gray-100 text-gray-600',
    approved: 'bg-green-50 text-green-700',
    pending: 'bg-amber-50 text-amber-700',
    rejected: 'bg-red-50 text-red-700',
    cancelled: 'bg-gray-100 text-gray-600',
    not_marked: 'bg-gray-100 text-gray-500',
  }

  return colors[status] || 'bg-gray-100 text-gray-600'
}

/* =========================================================
   REUSABLE UI
========================================================= */

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${statusColor(status)}`}
    >
      {titleCase(status)}
    </span>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-gray-700">
        {label}
      </span>

      {children}
    </label>
  )
}

function Modal({
  title,
  description,
  children,
  onClose,
  busy,
}: {
  title: string
  description: string
  children: ReactNode
  onClose: () => void
  busy: boolean
}) {
  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-start justify-between border-b border-gray-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {title}
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              {description}
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {children}
        </div>
      </div>
    </div>
  )
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-14">
      <CalendarCheck
        size={32}
        className="mb-3 text-gray-300"
      />

      <p className="text-sm text-gray-500">
        {message}
      </p>
    </div>
  )
}

/* =========================================================
   MAIN ATTENDANCE PAGE
========================================================= */

export default function AttendancePage() {
  const [activeTab, setActiveTab] = useState<Tab>('daily')

  const [selectedDate, setSelectedDate] = useState(today())

  const [selectedMonth, setSelectedMonth] =
    useState(today().slice(0, 7))

  const [employees, setEmployees] = useState<Employee[]>([])
  const [attendance, setAttendance] = useState<Attendance[]>([])
  const [monthlyAttendance, setMonthlyAttendance] =
    useState<Attendance[]>([])

  const [leaves, setLeaves] = useState<Leave[]>([])
  const [holidays, setHolidays] = useState<Holiday[]>([])

  const [settings, setSettings] =
    useState<OfficeSettings>(DEFAULT_SETTINGS)

  const [settingsForm, setSettingsForm] =
    useState<OfficeSettings>(DEFAULT_SETTINGS)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [attendanceForm, setAttendanceForm] =
    useState<AttendanceForm | null>(null)

  const [editingAttendanceId, setEditingAttendanceId] =
    useState<string | null>(null)

  const [leaveForm, setLeaveForm] =
    useState<LeaveForm | null>(null)

  const [editingLeaveId, setEditingLeaveId] =
    useState<string | null>(null)

  const [holidayForm, setHolidayForm] =
    useState<HolidayForm | null>(null)

  const [editingHolidayId, setEditingHolidayId] =
    useState<string | null>(null)

  /* =======================================================
     LOAD DATABASE DATA
  ======================================================= */

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    setLoadFailed(false)

    try {
      const [year, month] = selectedMonth.split('-').map(Number)

      const monthStart = `${selectedMonth}-01`

      const nextMonth = new Date(
        Date.UTC(year, month, 1)
      ).toISOString().slice(0, 10)

      const results = await Promise.all([
        supabase
          .from('employees')
          .select(
            'id, employee_id, full_name, role, status, joining_date, avatar_url'
          )
          .order('full_name'),

        supabase
          .from('employee_attendance')
          .select('*')
          .eq('attendance_date', selectedDate),

        supabase
          .from('employee_leaves')
          .select('*')
          .order('start_date', { ascending: false }),

        supabase
          .from('attendance_settings')
          .select('*')
          .eq('id', 1)
          .single(),

        supabase
          .from('company_holidays')
          .select('*')
          .order('holiday_date'),

        supabase
          .from('employee_attendance')
          .select('*')
          .gte('attendance_date', monthStart)
          .lt('attendance_date', nextMonth),
      ])

      for (const result of results) {
        if (result.error) throw result.error
      }

      setEmployees((results[0].data || []) as Employee[])
      setAttendance((results[1].data || []) as Attendance[])
      setLeaves((results[2].data || []) as Leave[])

      const officeSettings =
        results[3].data as OfficeSettings

      setSettings(officeSettings)
      setSettingsForm(officeSettings)

      setHolidays((results[4].data || []) as Holiday[])

      setMonthlyAttendance(
        (results[5].data || []) as Attendance[]
      )
    } catch (err) {
      setError(getError(err))
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }, [selectedDate, selectedMonth])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (!notice) return

    const timer = setTimeout(() => setNotice(''), 7000)

    return () => clearTimeout(timer)
  }, [notice])

  /* =======================================================
     DERIVED EMPLOYEE DATA
  ======================================================= */

  const activeEmployees = employees.filter(
    (employee) =>
      employee.status.toLowerCase() === 'active'
  )

  const dailyEmployees = employees.filter(
    (employee) =>
      (
        employee.status.toLowerCase() === 'active' &&
        employee.joining_date <= selectedDate
      ) ||
      attendance.some(
        (record) => record.employee_id === employee.id
      )
  )

  const employeeName = (id: string) =>
    employees.find((employee) => employee.id === id)
      ?.full_name || 'Unknown employee'

  const getAttendance = (employeeId: string) =>
    attendance.find(
      (record) => record.employee_id === employeeId
    )

  const getApprovedLeave = (employeeId: string) =>
    leaves.find(
      (leave) =>
        leave.employee_id === employeeId &&
        leave.status === 'approved' &&
        leave.start_date <= selectedDate &&
        leave.end_date >= selectedDate
    )

  const selectedHoliday = holidays.find(
    (holiday) => holiday.holiday_date === selectedDate
  )

  const selectedWeekday = new Date(
    `${selectedDate}T00:00:00Z`
  ).getUTCDay()

  const isWorkingDay =
    settings.working_days.includes(selectedWeekday)

  function getDailyStatus(employeeId: string) {
    const record = getAttendance(employeeId)

    if (record) return record.status

    const leave = getApprovedLeave(employeeId)

    if (leave) {
      return leave.leave_type === 'half_day'
        ? 'half_day'
        : 'on_leave'
    }

    if (selectedHoliday) return 'holiday'
    if (!isWorkingDay) return 'day_off'

    return 'not_marked'
  }

  const filteredEmployees = dailyEmployees.filter(
    (employee) => {
      const matchesSearch =
        `${employee.full_name} ${employee.employee_id} ${employee.role}`
          .toLowerCase()
          .includes(search.toLowerCase())

      const matchesStatus =
        statusFilter === 'all' ||
        getDailyStatus(employee.id) === statusFilter

      return matchesSearch && matchesStatus
    }
  )

  const summary = [
    {
      label: 'Total Employees',
      value: dailyEmployees.length,
      icon: Users,
      color: 'text-gray-700',
      bg: 'bg-gray-100',
    },
    {
      label: 'Present',
      value: attendance.filter(
        (record) => record.status === 'present'
      ).length,
      icon: UserCheck,
      color: 'text-green-600',
      bg: 'bg-green-50',
    },
    {
      label: 'Late Arrivals',
      value: attendance.filter(
        (record) => record.status === 'late'
      ).length,
      icon: Clock,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
    },
    {
      label: 'Absent',
      value: attendance.filter(
        (record) => record.status === 'absent'
      ).length,
      icon: UserX,
      color: 'text-red-600',
      bg: 'bg-red-50',
    },
    {
      label: 'On Leave',
      value: dailyEmployees.filter(
        (employee) =>
          getDailyStatus(employee.id) === 'on_leave'
      ).length,
      icon: CalendarDays,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
    },
    {
      label: 'Checked Out',
      value: attendance.filter(
        (record) => Boolean(record.check_out)
      ).length,
      icon: LogOut,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
  ]

  /* =======================================================
     ATTENDANCE FORM
  ======================================================= */

  function openAttendance(
    employeeId = '',
    record?: Attendance
  ) {
    setError('')
    setEditingAttendanceId(record?.id || null)

    setAttendanceForm({
      employee_id: record?.employee_id || employeeId,
      attendance_date:
        record?.attendance_date || selectedDate,
      check_in: record?.check_in?.slice(0, 5) || '',
      check_out: record?.check_out?.slice(0, 5) || '',
      break_minutes:
        record?.break_minutes ??
        settings.default_break_minutes,
      status: record?.status || 'present',
      remarks: record?.remarks || '',
    })
  }

  async function saveAttendance(event: FormEvent) {
    event.preventDefault()

    if (!attendanceForm || saving || loadFailed) return

    const form = attendanceForm

    setError('')

    if (!form.employee_id || !form.attendance_date) {
      setError('Please select an employee and date.')
      return
    }

    if (form.attendance_date > today(settings.timezone)) {
      setError('Attendance cannot be recorded for a future date.')
      return
    }

    const employee = employees.find(
      (item) => item.id === form.employee_id
    )

    if (!employee || form.attendance_date < employee.joining_date) {
      setError('Attendance cannot be before the employee joining date.')
      return
    }

    const requiresTime = [
      'present',
      'late',
      'half_day',
    ].includes(form.status)

    if (requiresTime && !form.check_in) {
      setError('Please enter the employee check-in time.')
      return
    }

    if (form.check_out && !form.check_in) {
      setError('Check-in time is required before check-out.')
      return
    }

    if (
      form.check_in &&
      form.check_out &&
      timeMinutes(form.check_out) < timeMinutes(form.check_in)
    ) {
      setError('Check-out cannot be earlier than check-in.')
      return
    }

    if (
      !Number.isInteger(form.break_minutes) ||
      form.break_minutes < 0
    ) {
      setError('Please enter a valid break duration.')
      return
    }

    if (
      requiresTime &&
      form.check_in &&
      form.check_out &&
      form.break_minutes >
        timeMinutes(form.check_out) -
          timeMinutes(form.check_in)
    ) {
      setError('Break duration cannot exceed the time spent at work.')
      return
    }

    const finalStatus =
      form.status === 'present' || form.status === 'late'
        ? arrivalStatus(form.check_in, settings)
        : form.status

    const payload = {
      employee_id: form.employee_id,
      attendance_date: form.attendance_date,
      check_in: requiresTime ? form.check_in || null : null,
      check_out: requiresTime ? form.check_out || null : null,
      break_minutes: requiresTime ? form.break_minutes : 0,
      status: finalStatus,
      remarks: form.remarks.trim(),
    }

    setSaving(true)

    try {
      const query = editingAttendanceId
        ? supabase
            .from('employee_attendance')
            .update(payload)
            .eq('id', editingAttendanceId)
        : supabase
            .from('employee_attendance')
            .insert(payload)

      const { error: dbError } = await query
        .select('id')
        .single()

      if (dbError) {
        if (dbError.code === '23505') {
          throw new Error(
            'Attendance already exists for this employee and date. Edit the existing record instead.'
          )
        }

        throw dbError
      }

      setAttendanceForm(null)
      setNotice('Attendance saved successfully.')

      if (selectedDate !== form.attendance_date) {
        setSelectedDate(form.attendance_date)
      } else {
        await loadData()
      }
    } catch (err) {
      setError(getError(err))
    } finally {
      setSaving(false)
    }
  }

  /* =======================================================
     LEAVE MANAGEMENT
  ======================================================= */

  function openLeave(record?: Leave) {
    setError('')
    setEditingLeaveId(record?.id || null)

    setLeaveForm({
      employee_id: record?.employee_id || '',
      leave_type: record?.leave_type || 'annual',
      start_date: record?.start_date || selectedDate,
      end_date: record?.end_date || selectedDate,
      reason: record?.reason || '',
      status: record?.status || 'approved',
      admin_remarks: record?.admin_remarks || '',
    })
  }

  async function saveLeave(event: FormEvent) {
    event.preventDefault()

    if (!leaveForm || saving || loadFailed) return

    setError('')

    const form = leaveForm

    if (!form.employee_id || !form.reason.trim()) {
      setError('Employee and leave reason are required.')
      return
    }

    if (!form.start_date || !form.end_date) {
      setError('Please select the leave dates.')
      return
    }

    if (form.end_date < form.start_date) {
      setError('End date cannot be earlier than start date.')
      return
    }

    if (
      form.leave_type === 'half_day' &&
      form.start_date !== form.end_date
    ) {
      setError('Half-day leave must be on a single date.')
      return
    }

    const employee = employees.find(
      (item) => item.id === form.employee_id
    )

    if (!employee || form.start_date < employee.joining_date) {
      setError('Leave cannot be before the employee joining date.')
      return
    }

    const overlapping = leaves.some(
      (leave) =>
        leave.id !== editingLeaveId &&
        leave.employee_id === form.employee_id &&
        ['pending', 'approved'].includes(leave.status) &&
        leave.start_date <= form.end_date &&
        leave.end_date >= form.start_date
    )

    if (
      overlapping &&
      ['pending', 'approved'].includes(form.status)
    ) {
      setError('An overlapping leave record already exists.')
      return
    }

    setSaving(true)

    try {
      const payload = {
        ...form,
        reason: form.reason.trim(),
        admin_remarks: form.admin_remarks.trim(),
      }

      const query = editingLeaveId
        ? supabase
            .from('employee_leaves')
            .update(payload)
            .eq('id', editingLeaveId)
        : supabase
            .from('employee_leaves')
            .insert(payload)

      const { error: dbError } = await query
        .select('id')
        .single()

      if (dbError) throw dbError

      setLeaveForm(null)
      setNotice('Leave record saved successfully.')

      await loadData()
    } catch (err) {
      setError(getError(err))
    } finally {
      setSaving(false)
    }
  }

  /* =======================================================
     OFFICE SETTINGS
  ======================================================= */

  async function saveSettings(event: FormEvent) {
    event.preventDefault()

    if (saving || loadFailed) return

    setError('')

    const duration =
      timeMinutes(settingsForm.office_end_time) -
      timeMinutes(settingsForm.office_start_time)

    if (duration <= 0) {
      setError('Office closing time must be after opening time.')
      return
    }

    if (
      !Number.isInteger(settingsForm.default_break_minutes) ||
      settingsForm.default_break_minutes < 0 ||
      settingsForm.default_break_minutes > duration
    ) {
      setError('Please enter a valid default break duration.')
      return
    }

    if (
      !Number.isInteger(settingsForm.grace_period_minutes) ||
      settingsForm.grace_period_minutes < 0
    ) {
      setError('Please enter a valid grace period.')
      return
    }

    if (!settingsForm.working_days.length) {
      setError('Select at least one working day.')
      return
    }

    setSaving(true)

    try {
      const { error: dbError } = await supabase
        .from('attendance_settings')
        .update({
          office_start_time: settingsForm.office_start_time,
          office_end_time: settingsForm.office_end_time,
          grace_period_minutes:
            settingsForm.grace_period_minutes,
          default_break_minutes:
            settingsForm.default_break_minutes,
          working_days: settingsForm.working_days,
        })
        .eq('id', 1)
        .select('id')
        .single()

      if (dbError) throw dbError

      setNotice('Office settings updated successfully.')

      await loadData()
    } catch (err) {
      setError(getError(err))
    } finally {
      setSaving(false)
    }
  }

  /* =======================================================
     HOLIDAYS
  ======================================================= */

  function openHoliday(record?: Holiday) {
    setError('')
    setEditingHolidayId(record?.id || null)

    setHolidayForm({
      holiday_name: record?.holiday_name || '',
      holiday_date: record?.holiday_date || selectedDate,
      holiday_type: record?.holiday_type || 'public',
      description: record?.description || '',
    })
  }

  async function saveHoliday(event: FormEvent) {
    event.preventDefault()

    if (!holidayForm || saving || loadFailed) return

    setError('')

    if (!holidayForm.holiday_name.trim()) {
      setError('Holiday name is required.')
      return
    }

    setSaving(true)

    try {
      const payload = {
        ...holidayForm,
        holiday_name: holidayForm.holiday_name.trim(),
        description: holidayForm.description.trim(),
      }

      const query = editingHolidayId
        ? supabase
            .from('company_holidays')
            .update(payload)
            .eq('id', editingHolidayId)
        : supabase
            .from('company_holidays')
            .insert(payload)

      const { error: dbError } = await query
        .select('id')
        .single()

      if (dbError) throw dbError

      setHolidayForm(null)
      setNotice('Holiday saved successfully.')

      await loadData()
    } catch (err) {
      setError(getError(err))
    } finally {
      setSaving(false)
    }
  }

  /* =======================================================
     MONTHLY REPORTS
  ======================================================= */

  const monthlyReports = employees
    .filter(
      (employee) =>
        employee.status.toLowerCase() === 'active' ||
        monthlyAttendance.some(
          (record) => record.employee_id === employee.id
        )
    )
    .map((employee) => {
      const records = monthlyAttendance.filter(
        (record) => record.employee_id === employee.id
      )

      return {
        employee,
        present: records.filter(
          (record) => record.status === 'present'
        ).length,
        late: records.filter(
          (record) => record.status === 'late'
        ).length,
        absent: records.filter(
          (record) => record.status === 'absent'
        ).length,
        halfDay: records.filter(
          (record) => record.status === 'half_day'
        ).length,
        leave: records.filter(
          (record) => record.status === 'on_leave'
        ).length,
        totalMinutes: records.reduce(
          (sum, record) => sum + workingMinutes(record),
          0
        ),
      }
    })

  function exportDaily() {
    exportCSV(
      `XP-Attendance-${selectedDate}.csv`,
      [
        'Employee ID',
        'Employee Name',
        'Date',
        'Check In',
        'Check Out',
        'Break Minutes',
        'Working Hours',
        'Status',
        'Remarks',
      ],
      filteredEmployees.map((employee) => {
        const record = getAttendance(employee.id)

        return [
          employee.employee_id,
          employee.full_name,
          selectedDate,
          record?.check_in || '',
          record?.check_out || '',
          record?.break_minutes || 0,
          record?.check_out
            ? formatDuration(workingMinutes(record))
            : '',
          titleCase(getDailyStatus(employee.id)),
          record?.remarks || '',
        ]
      })
    )
  }

  function exportMonthly() {
    exportCSV(
      `XP-Monthly-Attendance-${selectedMonth}.csv`,
      [
        'Employee ID',
        'Employee Name',
        'Present',
        'Late',
        'Absent',
        'Half Day',
        'Recorded Leave Days',
        'Working Hours',
      ],
      monthlyReports.map((report) => [
        report.employee.employee_id,
        report.employee.full_name,
        report.present,
        report.late,
        report.absent,
        report.halfDay,
        report.leave,
        formatDuration(report.totalMinutes),
      ])
    )
  }

  /* =======================================================
     FORM ERROR
  ======================================================= */

  const formError = error ? (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700"
    >
      <AlertCircle size={17} className="mt-0.5 shrink-0" />
      <span>{error}</span>
    </div>
  ) : null

  /* =======================================================
     PAGE UI
  ======================================================= */

  return (
    <div className="space-y-6">

      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Attendance
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Manage employee attendance, working hours and leave records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading || saving}
            className={SECONDARY}
            title="Refresh records"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
          </button>

          <button
            type="button"
            disabled={loading || saving || loadFailed}
            onClick={() => {
              if (activeTab === 'leaves') {
                openLeave()
              } else {
                openAttendance()
              }
            }}
            className={BUTTON}
          >
            <Plus size={16} />

            {activeTab === 'leaves'
              ? 'Add Leave'
              : 'Add Record'}
          </button>
        </div>
      </div>

      {/* Notifications */}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-green-100 bg-green-50 p-4 text-sm text-green-700"
        >
          <div className="flex items-center gap-2">
            <Check size={17} />
            {notice}
          </div>

          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {!attendanceForm &&
        !leaveForm &&
        !holidayForm &&
        formError}

      {/* Summary cards */}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {summary.map((item) => {
          const Icon = item.icon

          return (
            <div
              key={item.label}
              className="rounded-xl border border-gray-200 bg-white p-4 transition hover:border-purple-200 hover:shadow-sm"
            >
              <div
                className={`mb-3 flex h-9 w-9 items-center justify-center rounded-lg ${item.bg}`}
              >
                <Icon size={18} className={item.color} />
              </div>

              <p className="text-xs font-medium text-gray-500">
                {item.label}
              </p>

              <p className="mt-2 text-2xl font-bold text-gray-900">
                {loading || loadFailed ? '—' : item.value}
              </p>
            </div>
          )
        })}
      </div>

      {/* Tabs */}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex overflow-x-auto border-b border-gray-200 px-4">
          {TABS.map((tab) => {
            const Icon = tab.icon

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id)
                  setError('')
                }}
                className={`flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-4 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? 'border-purple-600 text-purple-600'
                    : 'border-transparent text-gray-500 hover:text-gray-900'
                }`}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            )
          })}
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20">
            <Loader2
              size={28}
              className="animate-spin text-purple-600"
            />

            <p className="text-sm text-gray-500">
              Loading attendance records...
            </p>
          </div>
        ) : loadFailed ? (
          <EmptyState message="Unable to load records. Please refresh and check your permissions." />
        ) : (
          <>

            {/* =============================================
                DAILY ATTENDANCE
            ============================================= */}

            {activeTab === 'daily' && (
              <div className="space-y-5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">
                      Daily Attendance
                    </h2>

                    <p className="mt-1 text-xs text-gray-500">
                      {formatDate(selectedDate)} ·{' '}
                      {dailyEmployees.length} employees
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      aria-label="Attendance date"
                      value={selectedDate}
                      onChange={(event) =>
                        event.target.value &&
                        setSelectedDate(event.target.value)
                      }
                      className={`${INPUT} w-auto!`}
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDate(today(settings.timezone))
                      }
                      className={SECONDARY}
                    >
                      Today
                    </button>

                    <button
                      type="button"
                      onClick={exportDaily}
                      className={SECONDARY}
                    >
                      <Download size={15} />
                      Export
                    </button>
                  </div>
                </div>

                {(selectedHoliday || !isWorkingDay) && (
                  <div className="rounded-lg bg-purple-50 px-4 py-3 text-sm text-purple-700">
                    {selectedHoliday
                      ? `Company holiday: ${selectedHoliday.holiday_name}`
                      : 'This date is a scheduled non-working day.'}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <div className="relative min-w-50 flex-1">
                    <Search
                      size={16}
                      className="absolute left-3 top-3 text-gray-400"
                    />

                    <input
                      value={search}
                      onChange={(event) =>
                        setSearch(event.target.value)
                      }
                      placeholder="Search employees..."
                      className={`${INPUT} pl-9`}
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value)
                    }
                    className={`${INPUT} w-auto!`}
                  >
                    <option value="all">All Statuses</option>
                    <option value="not_marked">Not Marked</option>

                    {STATUS_OPTIONS.map((option) => (
                      <option
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full whitespace-nowrap text-left text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500">
                      <tr>
                        {[
                          'Employee',
                          'Check In',
                          'Check Out',
                          'Break',
                          'Working Hours',
                          'Status',
                          'Actions',
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="px-4 py-3 font-medium"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {filteredEmployees.map((employee) => {
                        const record = getAttendance(employee.id)

                        return (
                          <tr
                            key={employee.id}
                            className="transition hover:bg-gray-50/60"
                          >
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-3">
                                {employee.avatar_url ? (
                                  <img
                                    src={employee.avatar_url}
                                    alt=""
                                    className="h-9 w-9 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-semibold text-purple-700">
                                    {employee.full_name
                                      .split(' ')
                                      .slice(0, 2)
                                      .map((name) => name[0])
                                      .join('')
                                      .toUpperCase()}
                                  </div>
                                )}

                                <div>
                                  <p className="font-medium text-gray-900">
                                    {employee.full_name}
                                  </p>

                                  <p className="mt-0.5 text-xs text-gray-400">
                                    {employee.employee_id} · {employee.role}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-4 text-gray-700">
                              {formatTime(record?.check_in || null)}
                            </td>

                            <td className="px-4 py-4 text-gray-700">
                              {formatTime(record?.check_out || null)}
                            </td>

                            <td className="px-4 py-4 text-gray-500">
                              {record
                                ? `${record.break_minutes} min`
                                : '—'}
                            </td>

                            <td className="px-4 py-4 font-medium text-gray-800">
                              {record?.check_out
                                ? formatDuration(
                                    workingMinutes(record)
                                  )
                                : '—'}
                            </td>

                            <td className="px-4 py-4">
                              <StatusBadge
                                status={getDailyStatus(employee.id)}
                              />
                            </td>

                            <td className="px-4 py-4">
                              <button
                                type="button"
                                onClick={() =>
                                  openAttendance(employee.id, record)
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-100 px-3 py-1.5 text-xs font-medium text-purple-600 hover:bg-purple-50"
                              >
                                {record ? (
                                  <Pencil size={13} />
                                ) : (
                                  <Plus size={13} />
                                )}

                                {record ? 'Edit' : 'Mark'}
                              </button>
                            </td>
                          </tr>
                        )
                      })}

                      {!filteredEmployees.length && (
                        <tr>
                          <td colSpan={7}>
                            <EmptyState message="No matching employees found." />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <p className="text-xs text-gray-400">
                  Unmarked employees are not automatically counted as absent.
                  Approved leave and holidays appear when no manual attendance
                  record exists.
                </p>
              </div>
            )}

            {/* =============================================
                LEAVE RECORDS
            ============================================= */}

            {activeTab === 'leaves' && (
              <div className="space-y-5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">
                      Employee Leave Records
                    </h2>

                    <p className="mt-1 text-xs text-gray-500">
                      Manage leave requests, dates and reasons.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openLeave()}
                    className={BUTTON}
                  >
                    <Plus size={15} />
                    Record Leave
                  </button>
                </div>

                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full text-left text-sm">
                    <thead className="whitespace-nowrap bg-gray-50 text-xs text-gray-500">
                      <tr>
                        {[
                          'Employee',
                          'Leave Type',
                          'Start Date',
                          'End Date',
                          'Reason',
                          'Status',
                          'Actions',
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="px-4 py-3 font-medium"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {leaves.map((leave) => (
                        <tr key={leave.id} className="hover:bg-gray-50">
                          <td className="whitespace-nowrap px-4 py-4 font-medium">
                            {employeeName(leave.employee_id)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            {titleCase(leave.leave_type)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            {formatDate(leave.start_date)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4">
                            {formatDate(leave.end_date)}
                          </td>

                          <td className="min-w-45 max-w-75 whitespace-pre-wrap wrap-break-word px-4 py-4 text-gray-500">
                            {leave.reason}
                          </td>

                          <td className="px-4 py-4">
                            <StatusBadge status={leave.status} />
                          </td>

                          <td className="px-4 py-4">
                            <button
                              type="button"
                              onClick={() => openLeave(leave)}
                              className="rounded-lg p-2 text-purple-600 hover:bg-purple-50"
                              aria-label="Edit leave"
                            >
                              <Pencil size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}

                      {!leaves.length && (
                        <tr>
                          <td colSpan={7}>
                            <EmptyState message="No leave records available." />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* =============================================
                MONTHLY REPORTS
            ============================================= */}

            {activeTab === 'reports' && (
              <div className="space-y-5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-gray-900">
                      Monthly Attendance Report
                    </h2>

                    <p className="mt-1 text-xs text-gray-500">
                      Summary of saved employee attendance records.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="month"
                      value={selectedMonth}
                      onChange={(event) =>
                        event.target.value &&
                        setSelectedMonth(event.target.value)
                      }
                      className={`${INPUT} w-auto!`}
                    />

                    <button
                      type="button"
                      onClick={exportMonthly}
                      className={SECONDARY}
                    >
                      <Download size={15} />
                      Export CSV
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full whitespace-nowrap text-left text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500">
                      <tr>
                        {[
                          'Employee',
                          'Present',
                          'Late',
                          'Absent',
                          'Half Day',
                          'Recorded Leave',
                          'Working Hours',
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="px-4 py-3 font-medium"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {monthlyReports.map((report) => (
                        <tr
                          key={report.employee.id}
                          className="hover:bg-gray-50"
                        >
                          <td className="px-4 py-4">
                            <p className="font-medium text-gray-900">
                              {report.employee.full_name}
                            </p>

                            <p className="text-xs text-gray-400">
                              {report.employee.employee_id}
                            </p>
                          </td>

                          <td className="px-4 py-4 font-medium text-green-600">
                            {report.present}
                          </td>

                          <td className="px-4 py-4 font-medium text-amber-600">
                            {report.late}
                          </td>

                          <td className="px-4 py-4 font-medium text-red-600">
                            {report.absent}
                          </td>

                          <td className="px-4 py-4">
                            {report.halfDay}
                          </td>

                          <td className="px-4 py-4 text-purple-600">
                            {report.leave}
                          </td>

                          <td className="px-4 py-4 font-semibold">
                            {formatDuration(report.totalMinutes)}
                          </td>
                        </tr>
                      ))}

                      {!monthlyReports.length && (
                        <tr>
                          <td colSpan={7}>
                            <EmptyState message="No employee reports available." />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <p className="text-xs text-gray-400">
                  Reports count saved attendance records only.
                  Late arrivals are shown separately from present days.
                  Approved leave periods without corresponding attendance
                  records are not included in recorded leave totals.
                </p>
              </div>
            )}

            {/* =============================================
                SETTINGS
            ============================================= */}

            {activeTab === 'settings' && (
              <div className="space-y-8 p-5">
                <form
                  onSubmit={saveSettings}
                  className="space-y-5"
                >
                  <div>
                    <h2 className="font-semibold text-gray-900">
                      Office Working Hours
                    </h2>

                    <p className="mt-1 text-xs text-gray-500">
                      Configure attendance rules for your company.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Office Opening Time">
                      <input
                        type="time"
                        required
                        value={settingsForm.office_start_time}
                        onChange={(event) =>
                          setSettingsForm({
                            ...settingsForm,
                            office_start_time: event.target.value,
                          })
                        }
                        className={INPUT}
                      />
                    </Field>

                    <Field label="Office Closing Time">
                      <input
                        type="time"
                        required
                        value={settingsForm.office_end_time}
                        onChange={(event) =>
                          setSettingsForm({
                            ...settingsForm,
                            office_end_time: event.target.value,
                          })
                        }
                        className={INPUT}
                      />
                    </Field>

                    <Field label="Grace Period (Minutes)">
                      <input
                        type="number"
                        min={0}
                        required
                        value={settingsForm.grace_period_minutes}
                        onChange={(event) =>
                          setSettingsForm({
                            ...settingsForm,
                            grace_period_minutes:
                              Number(event.target.value),
                          })
                        }
                        className={INPUT}
                      />
                    </Field>

                    <Field label="Default Break (Minutes)">
                      <input
                        type="number"
                        min={0}
                        required
                        value={settingsForm.default_break_minutes}
                        onChange={(event) =>
                          setSettingsForm({
                            ...settingsForm,
                            default_break_minutes:
                              Number(event.target.value),
                          })
                        }
                        className={INPUT}
                      />
                    </Field>
                  </div>

                  <div>
                    <p className="mb-3 text-xs font-semibold text-gray-700">
                      Working Days
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {DAYS.map((day) => {
                        const selected =
                          settingsForm.working_days.includes(day.value)

                        return (
                          <button
                            key={day.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setSettingsForm({
                                ...settingsForm,
                                working_days: selected
                                  ? settingsForm.working_days.filter(
                                      (value) => value !== day.value
                                    )
                                  : [
                                      ...settingsForm.working_days,
                                      day.value,
                                    ],
                              })
                            }
                            className={`rounded-lg border px-4 py-2 text-sm font-medium ${
                              selected
                                ? 'border-purple-600 bg-purple-50 text-purple-700'
                                : 'border-gray-200 text-gray-500'
                            }`}
                          >
                            {day.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg border border-gray-100 bg-gray-50 p-4 text-sm text-gray-600">
                    Time zone: <strong>{settings.timezone}</strong>

                    <p className="mt-2">
                      Expected daily working hours:{' '}
                      <strong>
                        {formatDuration(
                          Math.max(
                            0,
                            timeMinutes(settingsForm.office_end_time) -
                              timeMinutes(settingsForm.office_start_time) -
                              settingsForm.default_break_minutes
                          )
                        )}
                      </strong>
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className={BUTTON}
                  >
                    {saving ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Check size={16} />
                    )}

                    Save Settings
                  </button>
                </form>

                <div className="border-t border-gray-200 pt-6">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-gray-900">
                        Company Holidays
                      </h2>

                      <p className="mt-1 text-xs text-gray-500">
                        Manage public and company holidays.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openHoliday()}
                      className={SECONDARY}
                    >
                      <Plus size={15} />
                      Add Holiday
                    </button>
                  </div>

                  <div className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                    {holidays.map((holiday) => (
                      <div
                        key={holiday.id}
                        className="flex items-center justify-between gap-3 p-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="rounded-lg bg-purple-50 p-3 text-purple-600">
                            <CalendarDays size={18} />
                          </div>

                          <div>
                            <p className="text-sm font-medium text-gray-900">
                              {holiday.holiday_name}
                            </p>

                            <p className="mt-1 text-xs text-gray-500">
                              {formatDate(holiday.holiday_date)} ·{' '}
                              {titleCase(holiday.holiday_type)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openHoliday(holiday)}
                          className="rounded-lg p-2 text-purple-600 hover:bg-purple-50"
                          aria-label="Edit holiday"
                        >
                          <Pencil size={16} />
                        </button>
                      </div>
                    ))}

                    {!holidays.length && (
                      <EmptyState message="No company holidays added." />
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ===================================================
          ATTENDANCE MODAL
      =================================================== */}

      {attendanceForm && (
        <Modal
          title={editingAttendanceId ? 'Edit Attendance' : 'Record Attendance'}
          description="Enter employee arrival and departure details."
          busy={saving}
          onClose={() => {
            setAttendanceForm(null)
            setError('')
          }}
        >
          <form onSubmit={saveAttendance} className="space-y-4">
            {formError}

            <Field label="Employee *">
              <select
                required
                disabled={Boolean(editingAttendanceId)}
                value={attendanceForm.employee_id}
                onChange={(event) =>
                  setAttendanceForm({
                    ...attendanceForm,
                    employee_id: event.target.value,
                  })
                }
                className={INPUT}
              >
                <option value="">Select employee</option>

                {employees
                  .filter(
                    (employee) =>
                      activeEmployees.some(
                        (active) => active.id === employee.id
                      ) ||
                      employee.id === attendanceForm.employee_id
                  )
                  .map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.full_name} — {employee.employee_id}
                    </option>
                  ))}
              </select>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Attendance Date *">
                <input
                  type="date"
                  required
                  disabled={Boolean(editingAttendanceId)}
                  max={today(settings.timezone)}
                  value={attendanceForm.attendance_date}
                  onChange={(event) =>
                    setAttendanceForm({
                      ...attendanceForm,
                      attendance_date: event.target.value,
                    })
                  }
                  className={INPUT}
                />
              </Field>

              <Field label="Attendance Status">
                <select
                  value={attendanceForm.status}
                  onChange={(event) =>
                    setAttendanceForm({
                      ...attendanceForm,
                      status: event.target.value as AttendanceStatus,
                    })
                  }
                  className={INPUT}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {['present', 'late', 'half_day'].includes(
              attendanceForm.status
            ) && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Check-in Time *">
                    <input
                      type="time"
                      required
                      value={attendanceForm.check_in}
                      onChange={(event) =>
                        setAttendanceForm({
                          ...attendanceForm,
                          check_in: event.target.value,
                          status:
                            attendanceForm.status === 'half_day'
                              ? 'half_day'
                              : arrivalStatus(
                                  event.target.value,
                                  settings
                                ),
                        })
                      }
                      className={INPUT}
                    />

                    {attendanceForm.attendance_date ===
                      today(settings.timezone) && (
                      <button
                        type="button"
                        onClick={() => {
                          const time = currentTime(settings.timezone)

                          setAttendanceForm({
                            ...attendanceForm,
                            check_in: time,
                            status:
                              attendanceForm.status === 'half_day'
                                ? 'half_day'
                                : arrivalStatus(time, settings),
                          })
                        }}
                        className="mt-1 text-xs font-medium text-purple-600"
                      >
                        Use current time
                      </button>
                    )}
                  </Field>

                  <Field label="Check-out Time">
                    <input
                      type="time"
                      value={attendanceForm.check_out}
                      onChange={(event) =>
                        setAttendanceForm({
                          ...attendanceForm,
                          check_out: event.target.value,
                        })
                      }
                      className={INPUT}
                    />

                    {attendanceForm.attendance_date ===
                      today(settings.timezone) && (
                      <button
                        type="button"
                        onClick={() =>
                          setAttendanceForm({
                            ...attendanceForm,
                            check_out: currentTime(settings.timezone),
                          })
                        }
                        className="mt-1 text-xs font-medium text-purple-600"
                      >
                        Use current time
                      </button>
                    )}
                  </Field>
                </div>

                <Field label="Break Duration (Minutes)">
                  <input
                    type="number"
                    min={0}
                    required
                    value={attendanceForm.break_minutes}
                    onChange={(event) =>
                      setAttendanceForm({
                        ...attendanceForm,
                        break_minutes: Number(event.target.value),
                      })
                    }
                    className={INPUT}
                  />
                </Field>

                {attendanceForm.check_in &&
                  attendanceForm.check_out && (
                    <div className="flex items-center justify-between rounded-lg bg-purple-50 p-4">
                      <span className="text-sm text-purple-700">
                        Net Working Hours
                      </span>

                      <strong className="text-purple-700">
                        {formatDuration(
                          Math.max(
                            0,
                            timeMinutes(attendanceForm.check_out) -
                              timeMinutes(attendanceForm.check_in) -
                              attendanceForm.break_minutes
                          )
                        )}
                      </strong>
                    </div>
                  )}
              </>
            )}

            <Field label="Remarks / Notes">
              <textarea
                rows={3}
                value={attendanceForm.remarks}
                onChange={(event) =>
                  setAttendanceForm({
                    ...attendanceForm,
                    remarks: event.target.value,
                  })
                }
                placeholder="Enter any additional notes..."
                className={INPUT}
              />
            </Field>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setAttendanceForm(null)
                  setError('')
                }}
                className={SECONDARY}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className={BUTTON}
              >
                {saving && (
                  <Loader2 size={16} className="animate-spin" />
                )}

                Save Attendance
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ===================================================
          LEAVE MODAL
      =================================================== */}

      {leaveForm && (
        <Modal
          title={editingLeaveId ? 'Edit Leave' : 'Record Employee Leave'}
          description="Record employee leave dates, type and reason."
          busy={saving}
          onClose={() => {
            setLeaveForm(null)
            setError('')
          }}
        >
          <form onSubmit={saveLeave} className="space-y-4">
            {formError}

            <Field label="Employee *">
              <select
                required
                value={leaveForm.employee_id}
                onChange={(event) =>
                  setLeaveForm({
                    ...leaveForm,
                    employee_id: event.target.value,
                  })
                }
                className={INPUT}
              >
                <option value="">Select employee</option>

                {employees
                  .filter(
                    (employee) =>
                      employee.status.toLowerCase() === 'active' ||
                      employee.id === leaveForm.employee_id
                  )
                  .map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.full_name} — {employee.employee_id}
                    </option>
                  ))}
              </select>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Leave Type *">
                <select
                  required
                  value={leaveForm.leave_type}
                  onChange={(event) =>
                    setLeaveForm({
                      ...leaveForm,
                      leave_type: event.target.value,
                      end_date:
                        event.target.value === 'half_day'
                          ? leaveForm.start_date
                          : leaveForm.end_date,
                    })
                  }
                  className={INPUT}
                >
                  {LEAVE_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Leave Status">
                <select
                  value={leaveForm.status}
                  onChange={(event) =>
                    setLeaveForm({
                      ...leaveForm,
                      status: event.target.value as LeaveStatus,
                    })
                  }
                  className={INPUT}
                >
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </Field>

              <Field label="Start Date *">
                <input
                  type="date"
                  required
                  value={leaveForm.start_date}
                  onChange={(event) =>
                    setLeaveForm({
                      ...leaveForm,
                      start_date: event.target.value,
                      end_date:
                        leaveForm.leave_type === 'half_day' ||
                        leaveForm.end_date < event.target.value
                          ? event.target.value
                          : leaveForm.end_date,
                    })
                  }
                  className={INPUT}
                />
              </Field>

              <Field label="End Date *">
                <input
                  type="date"
                  required
                  disabled={leaveForm.leave_type === 'half_day'}
                  min={leaveForm.start_date}
                  value={leaveForm.end_date}
                  onChange={(event) =>
                    setLeaveForm({
                      ...leaveForm,
                      end_date: event.target.value,
                    })
                  }
                  className={INPUT}
                />
              </Field>
            </div>

            <Field label="Leave Reason *">
              <textarea
                required
                rows={4}
                value={leaveForm.reason}
                onChange={(event) =>
                  setLeaveForm({
                    ...leaveForm,
                    reason: event.target.value,
                  })
                }
                placeholder="Enter the reason for employee leave..."
                className={INPUT}
              />
            </Field>

            <Field label="Administrator Remarks">
              <textarea
                rows={2}
                value={leaveForm.admin_remarks}
                onChange={(event) =>
                  setLeaveForm({
                    ...leaveForm,
                    admin_remarks: event.target.value,
                  })
                }
                placeholder="Optional administrator notes..."
                className={INPUT}
              />
            </Field>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setLeaveForm(null)
                  setError('')
                }}
                className={SECONDARY}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className={BUTTON}
              >
                {saving && (
                  <Loader2 size={16} className="animate-spin" />
                )}

                Save Leave
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ===================================================
          HOLIDAY MODAL
      =================================================== */}

      {holidayForm && (
        <Modal
          title={editingHolidayId ? 'Edit Holiday' : 'Add Company Holiday'}
          description="Configure a non-working company date."
          busy={saving}
          onClose={() => {
            setHolidayForm(null)
            setError('')
          }}
        >
          <form onSubmit={saveHoliday} className="space-y-4">
            {formError}

            <Field label="Holiday Name *">
              <input
                required
                value={holidayForm.holiday_name}
                onChange={(event) =>
                  setHolidayForm({
                    ...holidayForm,
                    holiday_name: event.target.value,
                  })
                }
                placeholder="Enter holiday name"
                className={INPUT}
              />
            </Field>

            <Field label="Holiday Date *">
              <input
                type="date"
                required
                value={holidayForm.holiday_date}
                onChange={(event) =>
                  setHolidayForm({
                    ...holidayForm,
                    holiday_date: event.target.value,
                  })
                }
                className={INPUT}
              />
            </Field>

            <Field label="Holiday Type">
              <select
                value={holidayForm.holiday_type}
                onChange={(event) =>
                  setHolidayForm({
                    ...holidayForm,
                    holiday_type: event.target.value,
                  })
                }
                className={INPUT}
              >
                <option value="public">Public Holiday</option>
                <option value="company">Company Holiday</option>
                <option value="other">Other</option>
              </select>
            </Field>

            <Field label="Description">
              <textarea
                rows={3}
                value={holidayForm.description}
                onChange={(event) =>
                  setHolidayForm({
                    ...holidayForm,
                    description: event.target.value,
                  })
                }
                className={INPUT}
              />
            </Field>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setHolidayForm(null)
                  setError('')
                }}
                className={SECONDARY}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className={BUTTON}
              >
                {saving && (
                  <Loader2 size={16} className="animate-spin" />
                )}

                Save Holiday
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
