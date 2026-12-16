/**
 * What each module page shows, and what it lets you add.
 *
 * A module page used to report only how many rows each table held, which told
 * the owner nothing they could act on. These views name the tables worth
 * showing, the columns worth reading, and the fields worth filling in.
 *
 * Column and field names are checked against the live schema - if one here
 * does not exist the query fails loudly rather than silently returning
 * nothing. `options` mirror the table's CHECK constraint.
 */

export type ColumnFormat = "text" | "number" | "money" | "date" | "time" | "bool";

export type ViewColumn = {
  key: string;
  label: string;
  format?: ColumnFormat;
};

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "money"
  | "date"
  | "datetime"
  | "time"
  | "select"
  | "checkbox";

export type ViewField = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** Allowed values, mirrored from the table's CHECK constraint. */
  options?: string[];
  placeholder?: string;
  step?: string;
  /** A date field that starts on today, in the owner's own time zone. */
  defaultToday?: boolean;
};

export type RecordView = {
  table: string;
  label: string;
  columns: ViewColumn[];
  orderBy: string;
  ascending?: boolean;
  limit?: number;
  /** Fields for adding a row. Omit to make the table read-only here. */
  fields?: ViewField[];
  /**
   * Columns that together identify a row, when the table allows only one per
   * owner. Adding a row for a day that already has one updates it instead of
   * failing on the unique constraint. Without this, a second entry for the same
   * day returns raw Postgres text to the person.
   */
  upsertOn?: string[];
  /** Shows a "Paid" control that rolls the due date forward. */
  markPaid?: boolean;
  /**
   * A reference table shared by every account rather than owned by one person.
   * It has no `user_id` column, so the page must not filter by owner and the
   * row must not offer Edit or Remove - the database only grants SELECT.
   */
  shared?: boolean;
};

export const MODULE_VIEWS: Record<string, RecordView[]> = {
  finance: [
    {
      table: "finance_accounts",
      label: "Accounts",
      columns: [
        { key: "name", label: "Account" },
        { key: "account_type", label: "Type" },
        { key: "balance", label: "Balance", format: "money" },
      ],
      orderBy: "created_at",
      fields: [
        { key: "name", label: "Account name", type: "text", required: true, placeholder: "e.g. Current account" },
        {
          key: "account_type",
          label: "Type",
          type: "select",
          required: true,
          options: ["current", "savings", "credit_card", "loan", "cash", "investment", "pension"],
        },
        { key: "institution", label: "Institution", type: "text", placeholder: "e.g. Barclays" },
        { key: "balance", label: "Balance", type: "money", required: true, placeholder: "e.g. 2450.00" },
        { key: "is_asset", label: "This is an asset (money you have)", type: "checkbox" },
      ],
    },
    {
      table: "income_entries",
      label: "Income",
      columns: [
        { key: "received_on", label: "Received", format: "date" },
        { key: "source", label: "Source" },
        { key: "category", label: "Category" },
        { key: "amount", label: "Amount", format: "money" },
      ],
      orderBy: "received_on",
      fields: [
        { key: "received_on", label: "Received on", type: "date", required: true },
        { key: "amount", label: "Amount", type: "money", required: true, placeholder: "e.g. 3400.00" },
        {
          key: "category",
          label: "Category",
          type: "select",
          options: ["salary", "bonus", "freelance", "dividend", "gift", "refund", "other"],
        },
        { key: "source", label: "Source", type: "text", placeholder: "e.g. Employer" },
        { key: "note", label: "Note", type: "text" },
      ],
    },
    {
      table: "expense_entries",
      label: "Spending",
      columns: [
        { key: "spent_on", label: "Spent", format: "date" },
        { key: "merchant", label: "Merchant" },
        { key: "category", label: "Category" },
        { key: "amount", label: "Amount", format: "money" },
      ],
      orderBy: "spent_on",
      fields: [
        { key: "spent_on", label: "Spent on", type: "date", required: true },
        { key: "amount", label: "Amount", type: "money", required: true, placeholder: "e.g. 42.50" },
        { key: "category", label: "Category", type: "text", required: true, placeholder: "e.g. Groceries" },
        { key: "merchant", label: "Merchant", type: "text", placeholder: "e.g. Sainsbury's" },
        { key: "is_fixed", label: "Fixed cost", type: "checkbox" },
      ],
    },
    {
      table: "bills",
      label: "Bills",
      columns: [
        { key: "name", label: "Bill" },
        { key: "amount", label: "Amount", format: "money" },
        { key: "next_due_on", label: "Next due", format: "date" },
        { key: "frequency", label: "Frequency" },
      ],
      orderBy: "next_due_on",
      ascending: true,
      markPaid: true,
      fields: [
        { key: "name", label: "Bill", type: "text", required: true, placeholder: "e.g. Council tax" },
        { key: "amount", label: "Amount", type: "money", required: true },
        { key: "next_due_on", label: "Next due", type: "date" },
        {
          key: "frequency",
          label: "Frequency",
          type: "select",
          options: ["weekly", "monthly", "quarterly", "annual", "one_off"],
        },
        { key: "due_day", label: "Day of month (1-31)", type: "number" },
        { key: "category", label: "Category", type: "text" },
        { key: "autopay", label: "Paid automatically", type: "checkbox" },
      ],
    },
    {
      table: "debts",
      label: "Debts",
      columns: [
        { key: "creditor", label: "Creditor" },
        { key: "debt_type", label: "Type" },
        { key: "balance", label: "Balance", format: "money" },
        { key: "apr", label: "APR %", format: "number" },
      ],
      orderBy: "created_at",
      fields: [
        { key: "creditor", label: "Creditor", type: "text", required: true, placeholder: "e.g. Card provider" },
        {
          key: "debt_type",
          label: "Type",
          type: "select",
          options: ["credit_card", "loan", "overdraft", "bnpl", "other"],
        },
        { key: "balance", label: "Balance", type: "money", required: true },
        { key: "apr", label: "APR %", type: "number", step: "0.01" },
        { key: "minimum_payment", label: "Minimum payment", type: "money" },
        { key: "target_payoff", label: "Target payoff date", type: "date" },
      ],
    },
  ],
  family: [
    {
      table: "family_members",
      label: "People",
      columns: [
        { key: "name", label: "Name" },
        { key: "relationship", label: "Relationship" },
        { key: "birth_date", label: "Birthday", format: "date" },
      ],
      orderBy: "created_at",
      fields: [
        { key: "name", label: "Name", type: "text", required: true },
        { key: "relationship", label: "Relationship", type: "text", placeholder: "e.g. Partner" },
        { key: "birth_date", label: "Birthday", type: "date" },
        { key: "is_child", label: "This is a child", type: "checkbox" },
      ],
    },
    {
      table: "family_events",
      label: "Events",
      columns: [
        { key: "starts_at", label: "When", format: "date" },
        { key: "title", label: "Event" },
        { key: "category", label: "Category" },
        { key: "location", label: "Where" },
      ],
      orderBy: "starts_at",
      ascending: true,
      fields: [
        { key: "title", label: "Event", type: "text", required: true, placeholder: "e.g. Parents evening" },
        { key: "starts_at", label: "Starts", type: "datetime", required: true },
        { key: "category", label: "Category", type: "text", placeholder: "e.g. School" },
        { key: "location", label: "Where", type: "text" },
        { key: "notes", label: "Notes", type: "textarea" },
      ],
    },
  ],
  fitness: [
    {
      table: "weight_entries",
      label: "Weight",
      columns: [
        { key: "logged_on", label: "Date", format: "date" },
        { key: "weight_kg", label: "Weight (kg)", format: "number" },
        { key: "kcal_min", label: "kcal low", format: "number" },
        { key: "kcal_max", label: "kcal high", format: "number" },
        { key: "note", label: "Note" },
      ],
      orderBy: "logged_on",
      // One row per day, so a second entry for a day replaces the first rather
      // than failing on weight_entries_user_id_logged_on_key.
      upsertOn: ["user_id", "logged_on"],
      fields: [
        { key: "logged_on", label: "Date", type: "date", required: true, defaultToday: true },
        { key: "weight_kg", label: "Weight (kg)", type: "number", required: true, step: "0.05" },
        { key: "kcal_min", label: "Calories low", type: "number", placeholder: "e.g. 1610" },
        { key: "kcal_max", label: "Calories high", type: "number", placeholder: "e.g. 1905" },
        {
          key: "note",
          label: "Note",
          type: "textarea",
          placeholder: "e.g. Food log incomplete",
        },
      ],
    },
    {
      table: "food_diary_entries",
      label: "Food diary",
      columns: [
        { key: "logged_on", label: "Date", format: "date" },
        { key: "meal_category", label: "Meal" },
        { key: "name", label: "Food" },
        { key: "quantity", label: "Amount", format: "number" },
        { key: "kcal", label: "kcal", format: "number" },
        { key: "protein_g", label: "Protein (g)", format: "number" },
      ],
      orderBy: "logged_on",
      limit: 20,
      fields: [
        { key: "logged_on", label: "Date", type: "date", required: true, defaultToday: true },
        {
          key: "meal_category",
          label: "Meal",
          type: "select",
          required: true,
          options: ["breakfast", "lunch", "afternoon_snack", "dinner", "snack"],
        },
        { key: "name", label: "Food", type: "text", required: true, placeholder: "e.g. Basmati rice" },
        { key: "quantity", label: "Amount", type: "number", required: true, step: "0.1", placeholder: "e.g. 180" },
        { key: "unit", label: "Unit", type: "text", placeholder: "g" },
        { key: "kcal", label: "Calories", type: "number", placeholder: "e.g. 234" },
        { key: "protein_g", label: "Protein (g)", type: "number", step: "0.1" },
        { key: "carbs_g", label: "Carbs (g)", type: "number", step: "0.1" },
        { key: "fat_g", label: "Fat (g)", type: "number", step: "0.1" },
        { key: "note", label: "Note", type: "textarea" },
      ],
    },
    {
      table: "step_entries",
      label: "Steps",
      columns: [
        { key: "logged_on", label: "Date", format: "date" },
        { key: "steps", label: "Steps", format: "number" },
        { key: "walk_minutes", label: "Walk (min)", format: "number" },
        { key: "distance_km", label: "Distance (km)", format: "number" },
        { key: "note", label: "Note" },
      ],
      orderBy: "logged_on",
      // One row per day, so a second entry updates the first rather than
      // failing on step_entries_user_id_logged_on_key.
      upsertOn: ["user_id", "logged_on"],
      fields: [
        { key: "logged_on", label: "Date", type: "date", required: true, defaultToday: true },
        { key: "steps", label: "Steps", type: "number", required: true, placeholder: "e.g. 8400" },
        { key: "walk_minutes", label: "Walk (min)", type: "number" },
        { key: "distance_km", label: "Distance (km)", type: "number", step: "0.01" },
        { key: "active_minutes", label: "Active (min)", type: "number" },
        { key: "note", label: "Note", type: "textarea" },
      ],
    },
    {
      table: "water_entries",
      label: "Water",
      columns: [
        { key: "logged_on", label: "Date", format: "date" },
        { key: "amount_ml", label: "Amount (ml)", format: "number" },
        { key: "logged_at", label: "Logged", format: "time" },
      ],
      orderBy: "logged_at",
      limit: 20,
      fields: [
        { key: "logged_on", label: "Date", type: "date", required: true, defaultToday: true },
        { key: "amount_ml", label: "Amount (ml)", type: "number", required: true, placeholder: "e.g. 500" },
      ],
    },
    {
      table: "foods",
      label: "Food reference",
      columns: [
        { key: "name", label: "Food" },
        { key: "category", label: "Category" },
        { key: "state", label: "State" },
        { key: "per_100g_kcal", label: "kcal / 100g", format: "number" },
        { key: "per_100g_protein", label: "Protein (g)", format: "number" },
        { key: "per_100g_carbs", label: "Carbs (g)", format: "number" },
        { key: "per_100g_fat", label: "Fat (g)", format: "number" },
      ],
      orderBy: "name",
      ascending: true,
      limit: 200,
      shared: true,
    },
    {
      table: "workout_sessions",
      label: "Workouts",
      columns: [
        { key: "session_date", label: "Date", format: "date" },
        { key: "name", label: "Session" },
        { key: "duration_min", label: "Minutes", format: "number" },
        { key: "completed", label: "Completed", format: "bool" },
      ],
      orderBy: "session_date",
    },
    {
      table: "sleep_entries",
      label: "Sleep",
      columns: [
        { key: "slept_on", label: "Date", format: "date" },
        { key: "bedtime", label: "Bedtime", format: "time" },
        { key: "wake_time", label: "Wake", format: "time" },
        { key: "duration_min", label: "Minutes", format: "number" },
      ],
      orderBy: "slept_on",
    },
    {
      table: "body_measurements",
      label: "Body measurements",
      columns: [
        { key: "measured_on", label: "Date", format: "date" },
        { key: "waist_cm", label: "Waist (cm)", format: "number" },
        { key: "chest_cm", label: "Chest (cm)", format: "number" },
        { key: "hips_cm", label: "Hips (cm)", format: "number" },
        { key: "thighs_cm", label: "Thighs (cm)", format: "number" },
      ],
      orderBy: "measured_on",
      fields: [
        { key: "measured_on", label: "Measured on", type: "date", required: true },
        { key: "waist_cm", label: "Waist (cm)", type: "number", step: "0.1" },
        { key: "chest_cm", label: "Chest (cm)", type: "number", step: "0.1" },
        { key: "hips_cm", label: "Hips (cm)", type: "number", step: "0.1" },
        { key: "arms_cm", label: "Arms (cm)", type: "number", step: "0.1" },
        { key: "thighs_cm", label: "Thighs (cm)", type: "number", step: "0.1" },
        { key: "neck_cm", label: "Neck (cm)", type: "number", step: "0.1" },
      ],
    },
  ],
  career: [
    {
      table: "employment_records",
      label: "Employment",
      columns: [
        { key: "role", label: "Role" },
        { key: "employer", label: "Employer" },
        { key: "started_on", label: "Started", format: "date" },
        { key: "salary", label: "Salary", format: "money" },
      ],
      orderBy: "started_on",
      fields: [
        { key: "employer", label: "Employer", type: "text", required: true },
        { key: "role", label: "Role", type: "text", required: true },
        { key: "started_on", label: "Started on", type: "date" },
        { key: "salary", label: "Salary", type: "money" },
        { key: "is_current", label: "This is my current job", type: "checkbox" },
      ],
    },
    {
      table: "job_applications",
      label: "Applications",
      columns: [
        { key: "company", label: "Company" },
        { key: "role", label: "Role" },
        { key: "status", label: "Status" },
        { key: "applied_on", label: "Applied", format: "date" },
      ],
      orderBy: "applied_on",
      fields: [
        { key: "company", label: "Company", type: "text", required: true },
        { key: "role", label: "Role", type: "text", required: true },
        {
          key: "status",
          label: "Status",
          type: "select",
          options: ["saved", "applied", "screening", "interview", "offer", "rejected", "withdrawn"],
        },
        { key: "applied_on", label: "Applied on", type: "date" },
        { key: "location", label: "Location", type: "text" },
        { key: "salary", label: "Salary", type: "money" },
        { key: "url", label: "Link", type: "text", placeholder: "https://" },
      ],
    },
    {
      table: "work_projects",
      label: "Projects",
      columns: [
        { key: "name", label: "Project" },
        { key: "status", label: "Status" },
        { key: "due_on", label: "Due", format: "date" },
        { key: "priority", label: "Priority" },
      ],
      orderBy: "created_at",
      fields: [
        { key: "name", label: "Project", type: "text", required: true },
        {
          key: "status",
          label: "Status",
          type: "select",
          options: ["planned", "active", "blocked", "done"],
        },
        { key: "due_on", label: "Due", type: "date" },
        { key: "priority", label: "Priority", type: "text", placeholder: "e.g. High" },
        { key: "notes", label: "Notes", type: "textarea" },
      ],
    },
  ],
  home: [
    {
      table: "home_bills",
      label: "Household bills",
      columns: [
        { key: "name", label: "Bill" },
        { key: "category", label: "Category" },
        { key: "amount", label: "Amount", format: "money" },
        { key: "next_due_on", label: "Next due", format: "date" },
        { key: "frequency", label: "Frequency" },
      ],
      orderBy: "next_due_on",
      ascending: true,
      markPaid: true,
      fields: [
        { key: "name", label: "Bill", type: "text", required: true },
        { key: "amount", label: "Amount", type: "money", required: true },
        {
          key: "category",
          label: "Category",
          type: "select",
          options: ["rent", "mortgage", "utility", "insurance", "council", "subscription", "other"],
        },
        { key: "due_day", label: "Day of month (1-31)", type: "number" },
        {
          key: "frequency",
          label: "Frequency",
          type: "select",
          options: ["weekly", "monthly", "quarterly", "annual", "one_off"],
        },
        { key: "provider", label: "Provider", type: "text" },
        { key: "autopay", label: "Paid automatically", type: "checkbox" },
      ],
    },
    {
      table: "subscriptions",
      label: "Subscriptions",
      columns: [
        { key: "name", label: "Subscription" },
        { key: "amount", label: "Amount", format: "money" },
        { key: "billing_cycle", label: "Cycle" },
        { key: "next_renewal", label: "Next renewal", format: "date" },
      ],
      orderBy: "next_renewal",
      ascending: true,
      fields: [
        { key: "name", label: "Subscription", type: "text", required: true },
        { key: "amount", label: "Amount", type: "money", required: true },
        {
          key: "billing_cycle",
          label: "Cycle",
          type: "select",
          options: ["weekly", "monthly", "quarterly", "annual"],
        },
        { key: "next_renewal", label: "Next renewal", type: "date" },
        { key: "category", label: "Category", type: "text" },
        { key: "active", label: "Still active", type: "checkbox" },
      ],
    },
    {
      table: "household_tasks",
      label: "Household tasks",
      columns: [
        { key: "title", label: "Task" },
        { key: "due_on", label: "Due", format: "date" },
        { key: "status", label: "Status" },
      ],
      orderBy: "due_on",
      ascending: true,
      fields: [
        { key: "title", label: "Task", type: "text", required: true },
        { key: "due_on", label: "Due", type: "date" },
        { key: "status", label: "Status", type: "select", options: ["open", "done"] },
        { key: "recurrence", label: "Repeats", type: "text", placeholder: "e.g. Monthly" },
      ],
    },
    {
      table: "reminders",
      label: "Reminders",
      columns: [
        { key: "remind_at", label: "When", format: "date" },
        { key: "title", label: "Reminder" },
        { key: "recurrence", label: "Repeats" },
      ],
      orderBy: "remind_at",
      ascending: true,
      fields: [
        { key: "title", label: "Reminder", type: "text", required: true, placeholder: "e.g. Renew home insurance" },
        { key: "remind_at", label: "When", type: "datetime", required: true },
        { key: "recurrence", label: "Repeats", type: "text", placeholder: "e.g. Yearly" },
        { key: "is_shared", label: "Shared with the household", type: "checkbox" },
      ],
    },
    {
      table: "daily_tasks",
      label: "Daily tasks",
      columns: [
        { key: "task_date", label: "Date", format: "date" },
        { key: "title", label: "Task" },
        { key: "time_block", label: "When" },
        { key: "done", label: "Done", format: "bool" },
      ],
      orderBy: "task_date",
      limit: 30,
      fields: [
        { key: "task_date", label: "Date", type: "date", required: true, defaultToday: true },
        { key: "title", label: "Task", type: "text", required: true, placeholder: "e.g. Order repeat prescription" },
        { key: "time_block", label: "When", type: "text", placeholder: "e.g. Morning" },
        { key: "is_shared", label: "Shared with the household", type: "checkbox" },
        { key: "done", label: "Done", type: "checkbox" },
      ],
    },
  ],
  travel: [
    {
      table: "trips",
      label: "Trips",
      columns: [
        { key: "name", label: "Trip" },
        { key: "destination", label: "Destination" },
        { key: "starts_on", label: "From", format: "date" },
        { key: "ends_on", label: "To", format: "date" },
        { key: "budget", label: "Budget", format: "money" },
        { key: "status", label: "Status" },
      ],
      orderBy: "starts_on",
      fields: [
        { key: "name", label: "Trip", type: "text", required: true },
        { key: "destination", label: "Destination", type: "text" },
        { key: "starts_on", label: "From", type: "date" },
        { key: "ends_on", label: "To", type: "date" },
        { key: "budget", label: "Budget", type: "money" },
        { key: "status", label: "Status", type: "select", options: ["idea", "planned", "booked", "completed"] },
        { key: "travellers", label: "Travellers", type: "text" },
      ],
    },
    {
      table: "travel_wishlist",
      label: "Wishlist",
      columns: [
        { key: "place", label: "Place" },
        { key: "estimated_cost", label: "Estimated cost", format: "money" },
      ],
      orderBy: "created_at",
      fields: [
        { key: "place", label: "Place", type: "text", required: true },
        { key: "estimated_cost", label: "Estimated cost", type: "money" },
        { key: "notes", label: "Notes", type: "textarea" },
      ],
    },
  ],
  goals: [
    {
      table: "goals",
      label: "Goals",
      columns: [
        { key: "title", label: "Goal" },
        { key: "category", label: "Area" },
        { key: "current_value", label: "Current", format: "number" },
        { key: "target_value", label: "Target", format: "number" },
        { key: "unit", label: "Unit" },
        { key: "deadline", label: "Deadline", format: "date" },
        { key: "status", label: "Status" },
      ],
      orderBy: "created_at",
      fields: [
        { key: "title", label: "Goal", type: "text", required: true, placeholder: "e.g. Get below 90 kg" },
        {
          key: "category",
          label: "Area",
          type: "select",
          options: ["financial", "health", "family", "career", "lifestyle", "education", "personal"],
        },
        { key: "current_value", label: "Current value", type: "number", step: "0.01" },
        { key: "target_value", label: "Target value", type: "number", step: "0.01" },
        { key: "unit", label: "Unit", type: "text", placeholder: "e.g. kg" },
        { key: "deadline", label: "Deadline", type: "date" },
        { key: "status", label: "Status", type: "select", options: ["active", "paused", "achieved", "dropped"] },
      ],
    },
  ],
};

/** The module a table belongs to, or null if it is not writable from here. */
export function moduleOfTable(table: string): string | null {
  for (const [moduleKey, views] of Object.entries(MODULE_VIEWS)) {
    if (views.some((v) => v.table === table)) return moduleKey;
  }
  return null;
}

export function viewForTable(table: string): RecordView | null {
  for (const views of Object.values(MODULE_VIEWS)) {
    const found = views.find((v) => v.table === table);
    if (found) return found;
  }
  return null;
}
