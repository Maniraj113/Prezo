// src/types/database.ts
// Typed definitions that mirror the Supabase schema exactly.
// Update this file whenever the database schema changes.

export type UserRole = 'rep' | 'area_manager' | 'division_manager' | 'admin' | 'ceo'
export type Profile = Employee
export type VisitReaction = 'interested' | 'neutral' | 'resistant'

export type CommitmentTier = 'committed' | 'partially_committed' | 'uncommitted'

export type Tenant = {
  id: string
  slug: string
  name: string
  logo_url?: string | null
  primary_color: string
  plan: 'starter' | 'growth' | 'enterprise'
  is_active: boolean
  created_at: string
}

export type Employee = {
  id: string
  tenant_id?: string
  name: string
  role: UserRole
  manager_id: string | null
  headquarters: string | null
  territory?: string | null
  phone: string | null
  email: string
  employee_id: string | null
  created_at: string
  auth_user_id: string | null
  manager_employee_id: string | null
  division: string
  status: 'active' | 'inactive'
  last_active_at?: string | null
}


export type DoctorClassification = 'core' | 'focus' | 'non_prescriber'

export type Doctor = {
  id: string
  tenant_id?: string
  name: string
  specialty: string | null
  clinic_name: string | null
  /** Clinic / hospital address (v36) */
  clinic_address?: string | null
  /** Medical council registration number, unique among active doctors (v36) */
  registration_no?: string | null
  city: string | null
  area: string | null
  phone: string | null
  prescribing_status: string | null
  interests: string[] | null
  behavior_notes: string | null
  assigned_rep_id: string | null
  follow_up_date: string | null
  status: 'active' | 'inactive'
  created_at: string
  dob: string | null
  anniversary: string | null
  rep_employee_id: string | null
  planned_by_role: string | null
  division: string
  converted_date: string | null
  updated_at: string
  classification?: DoctorClassification | null
  headquarters?: string | null
  territory?: string | null
  source_system?: string | null
}

export type Product = {
  id: string
  tenant_id?: string
  name: string
  category: string | null
  form: string | null
  mrp: number | null
  is_high_selling: boolean
  notes: string | null
  created_at: string
  division: string
}

export type Visit = {
  id: string
  tenant_id?: string
  doctor_id: string
  rep_id: string
  visit_date: string
  products_pushed: string[] | null   // Array of product UUIDs
  reaction: VisitReaction | null
  promises: string | null            // e.g., 'Send WhatsApp with study link'
  personal_notes: string | null      // e.g., 'Mentioned son's school exam'
  next_action: string | null
  follow_up_date: string | null      // ISO date string
  // CEO Req 2: Doctor Commitment (Primary Win Criteria)
  committed: boolean                 // True when doctor commits to using the product
  commitment_status?: 'committed' | 'partially_committed' | 'uncommitted' | null
  committed_at: string | null        // ISO timestamp of commitment
  committed_product_ids: string[] | null  // Product UUIDs they committed to
  // CEO Req 6: Role-based log visibility
  logged_by_role: 'rep' | 'manager' // 'manager' logs are hidden from reps
  created_at: string
  updated_at: string
}

export type SalesLog = {
  id: string
  tenant_id?: string
  doctor_id: string
  rep_id: string
  pharmacy_name: string
  product_id: string
  quantity: number
  unit_price: number
  total_value: number
  log_date: string
  created_at: string
  pharmacy_area?: string | null
  pharmacy_contact?: string | null
  interaction_notes?: string | null
}

export type DailyPlan = {
  id: string
  tenant_id?: string
  rep_id: string
  doctor_id: string
  plan_date: string
  planned_by_role: string
  status: 'pending' | 'completed' | 'missed' | 'cancelled'
  visited_at: string | null
  visit_id: string | null
  created_at: string
}

export type Stockist = {
  id: string
  tenant_id?: string
  name: string
  code: string | null
  headquarters: string
  division: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  is_placeholder: boolean
  status: 'active' | 'inactive'
  created_at: string
  updated_at: string
}

export type SecondarySale = {
  id: string
  tenant_id?: string
  division: string
  headquarters: string
  stockist_id: string | null
  stockist_name: string
  product_id: string | null
  product_name: string
  category: string
  nrv: number
  sec_qty: number
  fo_qty: number
  sec_value: number
  fo_value: number
  total_value: number
  month_year: string
  entered_by: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

// Joined types used in components

/** Employee fields shown for a doctor's assigned rep and in rep pickers */
export type RepOption = {
  id: string
  name: string
  employee_id?: string | null
  headquarters?: string | null
  territory?: string | null
  phone?: string | null
  role?: string
  division?: string | null
  status?: string | null
}

/** A doctor's visit with the visiting employee's name (doctor profile) */
export type DoctorVisitDetail = Visit & { employees: { name: string } | null }

/** A doctor's sales log with employee and product (doctor profile) */
export type DoctorSaleDetail = SalesLog & {
  employees: { name: string } | null
  products: { name: string; mrp: number | null; category: string | null } | null
}
export interface DoctorWithProfile extends Doctor {
  assigned_rep?: Employee
}

export interface VisitWithDetails extends Visit {
  doctor?: Doctor
  rep?: Employee
  products?: Product[]
}

// This is the Database type required by the Supabase client
export type Database = {
  public: {
    Tables: {
      employees: {
        Row: Employee
        Insert: {
          tenant_id?: string | null
          id?: string
          name: string
          role: UserRole
          manager_id?: string | null
          headquarters?: string | null
          territory?: string | null
          phone?: string | null
          email: string
          employee_id?: string | null
          auth_user_id?: string | null
          manager_employee_id?: string | null
          division?: string
          status?: string
          last_active_at?: string | null
        }
        Update: {
          last_active_at?: string | null
          tenant_id?: string | null
          id?: string
          name?: string
          role?: UserRole
          manager_id?: string | null
          headquarters?: string | null
          territory?: string | null
          phone?: string | null
          email?: string
          employee_id?: string | null
          auth_user_id?: string | null
          manager_employee_id?: string | null
          division?: string
          status?: string
        }
        Relationships: []
      },
      doctors: {
        Row: Doctor
        Insert: {
          tenant_id?: string | null
          name: string
          specialty?: string | null
          clinic_name?: string | null
          clinic_address?: string | null
          registration_no?: string | null
          city?: string | null
          area?: string | null
          phone?: string | null
          prescribing_status?: string | null
          interests?: string[] | null
          behavior_notes?: string | null
          assigned_rep_id?: string | null
          status?: 'active' | 'inactive'
          follow_up_date?: string | null
          dob?: string | null
          anniversary?: string | null
          rep_employee_id?: string | null
          planned_by_role?: string | null
          division?: string
          converted_date?: string | null
          updated_at?: string
          classification?: DoctorClassification | null
          headquarters?: string | null
          territory?: string | null
          source_system?: string | null
          id?: string
          created_at?: string
        }
        Update: {
          tenant_id?: string | null
          name?: string
          specialty?: string | null
          clinic_name?: string | null
          clinic_address?: string | null
          registration_no?: string | null
          city?: string | null
          area?: string | null
          phone?: string | null
          prescribing_status?: string | null
          interests?: string[] | null
          behavior_notes?: string | null
          assigned_rep_id?: string | null
          status?: 'active' | 'inactive'
          follow_up_date?: string | null
          dob?: string | null
          anniversary?: string | null
          rep_employee_id?: string | null
          planned_by_role?: string | null
          division?: string
          converted_date?: string | null
          updated_at?: string
          classification?: DoctorClassification | null
          headquarters?: string | null
          territory?: string | null
          source_system?: string | null
        }
        Relationships: []
      },
      products: {
        Row: Product
        Insert: {
          tenant_id?: string | null
          name: string
          category?: string | null
          form?: string | null
          mrp?: number | null
          is_high_selling?: boolean
          notes?: string | null
          division?: string
        }
        Update: {
          tenant_id?: string | null
          name?: string
          category?: string | null
          form?: string | null
          mrp?: number | null
          is_high_selling?: boolean
          notes?: string | null
          division?: string
        }
        Relationships: []
      },
      visits: {
        Row: Visit
        Insert: {
          tenant_id?: string | null
          doctor_id: string
          rep_id: string
          visit_date: string
          products_pushed?: string[] | null
          reaction?: VisitReaction | null
          promises?: string | null
          personal_notes?: string | null
          next_action?: string | null
          follow_up_date?: string | null
          committed?: boolean
          commitment_status?: 'committed' | 'partially_committed' | 'uncommitted' | null
          committed_at?: string | null
          committed_product_ids?: string[] | null
          logged_by_role?: 'rep' | 'manager'
          updated_at?: string
          id?: string
          created_at?: string
        }
        Update: {
          tenant_id?: string | null
          doctor_id?: string
          rep_id?: string
          visit_date?: string
          products_pushed?: string[] | null
          reaction?: VisitReaction | null
          promises?: string | null
          personal_notes?: string | null
          next_action?: string | null
          follow_up_date?: string | null
          committed?: boolean
          commitment_status?: 'committed' | 'partially_committed' | 'uncommitted' | null
          committed_at?: string | null
          committed_product_ids?: string[] | null
          logged_by_role?: 'rep' | 'manager'
          updated_at?: string
        }
        Relationships: []
      },
      sales_logs: {
        Row: SalesLog
        Insert: {
          tenant_id?: string | null
          id?: string
          doctor_id: string
          rep_id: string
          pharmacy_name: string
          pharmacy_area?: string | null
          pharmacy_contact?: string | null
          interaction_notes?: string | null
          product_id: string
          quantity: number
          unit_price: number
          total_value: number
          log_date?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          tenant_id?: string | null
          id?: string
          doctor_id?: string
          rep_id?: string
          pharmacy_name?: string
          pharmacy_area?: string | null
          pharmacy_contact?: string | null
          interaction_notes?: string | null
          product_id?: string
          quantity?: number
          unit_price?: number
          total_value?: number
          log_date?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      },
      daily_plans: {
        Row: DailyPlan
        Insert: {
          tenant_id?: string | null
          id?: string
          rep_id: string
          doctor_id: string
          plan_date: string
          planned_by_role?: string
          status?: 'pending' | 'completed' | 'missed' | 'cancelled'
          visited_at?: string | null
          visit_id?: string | null
          created_at?: string
        }
        Update: {
          tenant_id?: string | null
          id?: string
          rep_id?: string
          doctor_id?: string
          plan_date?: string
          planned_by_role?: string
          status?: 'pending' | 'completed' | 'missed' | 'cancelled'
          visited_at?: string | null
          visit_id?: string | null
          created_at?: string
        }
        Relationships: []
      },
      announcements: {
        Row: {
          id: string
          tenant_id: string | null
          title: string
          content: string
          priority: 'low' | 'normal' | 'high' | 'critical'
          category: 'system' | 'maintenance' | 'feature' | 'general' | 'system_config'
          created_at: string
          updated_at: string
          expires_at: string | null
          is_active: number | boolean
          created_by: string | null
          banner_type: string | null
          icon_type: string | null
          link_url: string | null
          link_text: string | null
          start_date: string | null
          display_priority: number
          target_role: string | null
          target_division: string | null
        }
        Insert: {
          tenant_id?: string | null
          id?: string
          title: string
          content: string
          priority?: 'low' | 'normal' | 'high' | 'critical'
          category?: 'system' | 'maintenance' | 'feature' | 'general' | 'system_config'
          created_at?: string
          updated_at?: string
          expires_at?: string | null
          is_active?: number | boolean
          created_by?: string | null
          banner_type?: string | null
          icon_type?: string | null
          link_url?: string | null
          link_text?: string | null
          start_date?: string | null
          display_priority?: number
          target_role?: string | null
          target_division?: string | null
        }
        Update: {
          tenant_id?: string | null
          id?: string
          title?: string
          content?: string
          priority?: 'low' | 'normal' | 'high' | 'critical'
          category?: 'system' | 'maintenance' | 'feature' | 'general' | 'system_config'
          created_at?: string
          updated_at?: string
          expires_at?: string | null
          is_active?: number | boolean
          created_by?: string | null
          banner_type?: string | null
          icon_type?: string | null
          link_url?: string | null
          link_text?: string | null
          start_date?: string | null
          display_priority?: number
          target_role?: string | null
          target_division?: string | null
        }
        Relationships: []
      },
      event_logs: {
        Row: EventLog
        Insert: {
          id?: string
          employee_id?: string | null
          user_role?: string | null
          event_name: string
          screen_name?: string | null
          endpoint?: string | null
          http_method?: string | null
          response_time_ms?: number | null
          status_code?: number | null
          error_message?: string | null
          metadata?: Record<string, unknown>
          created_at?: string
        }
        Update: {
          id?: string
          employee_id?: string | null
          user_role?: string | null
          event_name?: string
          screen_name?: string | null
          endpoint?: string | null
          http_method?: string | null
          response_time_ms?: number | null
          status_code?: number | null
          error_message?: string | null
          metadata?: Record<string, unknown>
          created_at?: string
        }
        Relationships: []
      },
      stockists: {
        Row: Stockist
        Insert: {
          tenant_id?: string | null
          id?: string
          name: string
          code?: string | null
          headquarters: string
          division: string
          contact_person?: string | null
          phone?: string | null
          email?: string | null
          address?: string | null
          is_placeholder?: boolean
          status?: 'active' | 'inactive'
          created_at?: string
          updated_at?: string
        }
        Update: {
          tenant_id?: string | null
          id?: string
          name?: string
          code?: string | null
          headquarters?: string
          division?: string
          contact_person?: string | null
          phone?: string | null
          email?: string | null
          address?: string | null
          is_placeholder?: boolean
          status?: 'active' | 'inactive'
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      },
      secondary_sales: {
        Row: SecondarySale
        Insert: {
          tenant_id?: string | null
          id?: string
          division: string
          headquarters: string
          stockist_id?: string | null
          stockist_name: string
          product_id?: string | null
          product_name: string
          category: string
          nrv: number
          sec_qty?: number
          fo_qty?: number
          sec_value?: number
          fo_value?: number
          total_value?: number
          month_year: string
          entered_by?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          tenant_id?: string | null
          id?: string
          division?: string
          headquarters?: string
          stockist_id?: string | null
          stockist_name?: string
          product_id?: string | null
          product_name?: string
          category?: string
          nrv?: number
          sec_qty?: number
          fo_qty?: number
          sec_value?: number
          fo_value?: number
          total_value?: number
          month_year?: string
          entered_by?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      doctor_commitment_logs: {
        Row: {
          id: string
          tenant_id: string | null
          doctor_id: string
          changed_by: string
          old_tier: 'committed' | 'partially_committed' | 'uncommitted' | null
          new_tier: 'committed' | 'partially_committed' | 'uncommitted'
          old_converted_date: string | null
          new_converted_date: string | null
          reason: string | null
          created_at: string
        }
        Insert: {
          id?: string
          tenant_id?: string | null
          doctor_id: string
          changed_by: string
          old_tier?: 'committed' | 'partially_committed' | 'uncommitted' | null
          new_tier: 'committed' | 'partially_committed' | 'uncommitted'
          old_converted_date?: string | null
          new_converted_date?: string | null
          reason?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          tenant_id?: string | null
          doctor_id?: string
          changed_by?: string
          old_tier?: 'committed' | 'partially_committed' | 'uncommitted' | null
          new_tier?: 'committed' | 'partially_committed' | 'uncommitted'
          old_converted_date?: string | null
          new_converted_date?: string | null
          reason?: string | null
          created_at?: string
        }
        Relationships: []
      }
      work_activity_types: {
        Row: {
          id: string
          tenant_id: string
          code: string
          label: string
          color: string
          counts_as_working_day: boolean
          requires_note: boolean
          allowed_roles: string[] | null
          pay_factor: number
          is_active: boolean
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          tenant_id: string
          code: string
          label: string
          color?: string
          counts_as_working_day?: boolean
          requires_note?: boolean
          allowed_roles?: string[] | null
          pay_factor?: number
          is_active?: boolean
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          tenant_id?: string
          code?: string
          label?: string
          color?: string
          counts_as_working_day?: boolean
          requires_note?: boolean
          allowed_roles?: string[] | null
          pay_factor?: number
          is_active?: boolean
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      work_activity_logs: {
        Row: {
          id: string
          tenant_id: string
          employee_id: string
          activity_date: string
          activity_type_id: string
          note: string | null
          recorded_by: string
          created_at: string
        }
        Insert: {
          id?: string
          tenant_id: string
          employee_id: string
          activity_date: string
          activity_type_id: string
          note?: string | null
          recorded_by: string
          created_at?: string
        }
        Update: {
          id?: string
          tenant_id?: string
          employee_id?: string
          activity_date?: string
          activity_type_id?: string
          note?: string | null
          recorded_by?: string
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    // Reporting rollups and visit sync (migration v20)
    Functions: {
      rpt_doctor_month_series: {
        Args: { p_tenant_id: string; p_from_month: string; p_to_month: string; p_rep_ids?: string[] }
        Returns: { doctor_id: string; visits: number[]; sales: number[] }[]
      }
      rpt_daily_rep_counts: {
        Args: { p_tenant_id: string; p_start: string; p_end: string }
        Returns: { rep_id: string; visit_day: string; visit_count: number; committed_count: number }[]
      }
      sync_visit_links: {
        Args: { p_visit_id: string }
        Returns: undefined
      }
      rpt_doctor_cadence: {
        Args: {
          p_tenant_id: string
          p_month: string
          p_assigned_rep_ids?: string[]
          p_division?: string
          p_doctor_ids?: string[]
          p_classification?: string
          p_unmet?: string
          p_search?: string
          p_rep_target?: number
          p_manager_target?: number
          p_limit?: number
          p_offset?: number
        }
        Returns: DoctorCadenceDbRow[]
      }
      rpt_cadence_scoreboard: {
        Args: { p_tenant_id: string; p_month: string; p_as_of: string; p_rep_target?: number; p_manager_target?: number; p_working_dows?: number[] }
        Returns: CadenceScoreDbRow[]
      }
      // One call per screen, filtering and paging in SQL (migration v25). Shapes in src/services/screenData.ts
      app_team_scope: { Args: { p_tenant_id: string; p_viewer_id: string; p_role: string }; Returns: string[] | null }
      app_doctor_page: { Args: Record<string, unknown>; Returns: unknown }
      app_doctor_birthdays: { Args: Record<string, unknown>; Returns: unknown }
      app_planner_pool: { Args: Record<string, unknown>; Returns: unknown }
      app_team_roster: { Args: Record<string, unknown>; Returns: unknown }
      app_person_points: { Args: Record<string, unknown>; Returns: { employee_id: string; target_days: number; committed_doctors: number }[] }
      rpt_visits_by_day_role: { Args: Record<string, unknown>; Returns: { visit_day: string; role: string; visits: number }[] }
      rpt_secondary_totals: { Args: Record<string, unknown>; Returns: { sec: number; fo: number; total: number }[] }
      rpt_visits_by_day: { Args: Record<string, unknown>; Returns: { visit_day: string; visits: number }[] }
      rpt_last_visit_by_employee: { Args: { p_tenant_id: string; p_since: string }; Returns: { employee_id: string; last_visit: string }[] }
      rpt_visits_by_person_day: { Args: Record<string, unknown>; Returns: unknown }
      rpt_missing_details: { Args: Record<string, unknown>; Returns: unknown }
      rpt_missing_details_doctors: { Args: Record<string, unknown>; Returns: unknown }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

/** Row of rpt_doctor_cadence (migration v22) */
export type DoctorCadenceDbRow = {
  doctor_id: string
  doctor_name: string
  classification: string
  specialty: string | null
  area: string | null
  city: string | null
  division: string | null
  dob: string | null
  anniversary: string | null
  converted_date: string | null
  prescribing_status: string | null
  assigned_rep_id: string | null
  area_manager_id: string | null
  division_manager_id: string | null
  rep_visits: number
  rep_visit_days: string[]
  am_visits: number
  am_visit_days: string[]
  dm_visits: number
  dm_visit_days: string[]
  other_visits: number
  last_visit: string | null
  last_sale_date: string | null
  rep_met: boolean
  am_met: boolean | null
  dm_met: boolean | null
  total_count: number
}

/** Row of rpt_cadence_scoreboard (migration v22) */
export type CadenceScoreDbRow = {
  employee_id: string
  role: string
  scope_doctors: number
  doctors_met: number
  doctors_visited: number
  own_visits: number
  all_visits: number
  focus_doctors: number
  focus_committed: number
  core_doctors: number
  core_met: number
  streak_days: number
}

export type MeuAmorEventName = 
  | 'App Opened'
  | 'Executive Dashboard Viewed'
  | 'Doctor Directory Viewed'
  | 'Doctor Profile Viewed'
  | 'Doctor Visit Logged'
  | 'Doctor Commitment Recorded'
  | 'Daily Planner Viewed'
  | 'Followups Queue Viewed'
  | 'Sales Logged'
  | 'Product Catalog Viewed'
  | 'Employee Directory Viewed'
  | 'CEO Briefing Generated'
  | 'API Request'
  | 'API Error'

export type EventLog = {
  id: string
  employee_id?: string | null
  user_role?: string | null
  event_name: string
  screen_name?: string | null
  endpoint?: string | null
  http_method?: string | null
  response_time_ms?: number | null
  status_code?: number | null
  error_message?: string | null
  metadata?: Record<string, unknown>
  created_at: string
}

