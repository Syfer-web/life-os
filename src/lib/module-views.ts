/**
 * What each module page actually shows.
 *
 * A module page used to report only how many rows each table held, which told
 * the owner nothing they could act on. These views name the tables worth
 * showing and the columns worth reading, so the page lists the records
 * themselves.
 *
 * Column names are checked against the live schema - if a column here does not
 * exist the query fails loudly rather than silently returning nothing.
 */

export type ColumnFormat = "text" | "number" | "money" | "date" | "time" | "bool";

export type ViewColumn = {
  key: string;
  label: string;
  format?: ColumnFormat;
};

export type RecordView = {
  table: string;
  label: string;
  columns: ViewColumn[];
  orderBy: string;
  ascending?: boolean;
  limit?: number;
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
    },
  ],
  fitness: [
    {
      table: "weight_entries",
      label: "Weight",
      columns: [
        { key: "logged_on", label: "Date", format: "date" },
        { key: "weight_kg", label: "Weight (kg)", format: "number" },
        { key: "note", label: "Note" },
      ],
      orderBy: "logged_on",
    },
    {
      table: "food_diary_entries",
      label: "Food diary",
      columns: [
        { key: "logged_on", label: "Date", format: "date" },
        { key: "meal_category", label: "Meal" },
        { key: "name", label: "Food" },
        { key: "kcal", label: "kcal", format: "number" },
        { key: "protein_g", label: "Protein (g)", format: "number" },
      ],
      orderBy: "logged_on",
      limit: 20,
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
        { key: "due_day", label: "Day of month", format: "number" },
        { key: "frequency", label: "Frequency" },
      ],
      orderBy: "due_day",
      ascending: true,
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
    },
    {
      table: "travel_wishlist",
      label: "Wishlist",
      columns: [
        { key: "place", label: "Place" },
        { key: "estimated_cost", label: "Estimated cost", format: "money" },
      ],
      orderBy: "created_at",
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
    },
  ],
};
