/**
 * Every table that holds a person's own records.
 *
 * The export route used to carry its own short list and silently miss tables
 * (weight milestones, coach messages and several module tables were only
 * there by luck). Keeping one list here, checked against the live schema,
 * means an export is complete by construction.
 *
 * The two reference libraries (foods, exercises) are deliberately absent:
 * they are shared, read-only catalogues, not anybody's data.
 */
export const PERSONAL_TABLES = [
  "assistant_actions",
  "assistant_messages",
  "bills",
  "body_measurements",
  "budgets",
  "childcare_arrangements",
  "coach_messages",
  "daily_tasks",
  "debt_payments",
  "debts",
  "documents",
  "employment_records",
  "exercise_performance",
  "expense_entries",
  "family_events",
  "family_members",
  "family_tasks",
  "finance_accounts",
  "finance_scenarios",
  "food_diary_entries",
  "goal_milestones",
  "goals",
  "home_bills",
  "household_tasks",
  "income_entries",
  "interview_prep",
  "job_applications",
  "maintenance_reminders",
  "module_settings",
  "networking_contacts",
  "performance_reviews",
  "profiles",
  "progress_photos",
  "reminders",
  "salary_history",
  "saved_meal_items",
  "saved_meals",
  "savings_goals",
  "school_records",
  "shopping_list_items",
  "sleep_entries",
  "step_entries",
  "subscriptions",
  "travel_wishlist",
  "trip_items",
  "trips",
  "vehicle_expenses",
  "vehicles",
  "water_entries",
  "weight_entries",
  "weight_milestones",
  "work_projects",
  "workout_plan_days",
  "workout_sessions",
] as const;

/** The column that ties a row to its owner. `profiles` is keyed by id. */
export function ownerColumn(table: string): "id" | "user_id" {
  return table === "profiles" ? "id" : "user_id";
}
