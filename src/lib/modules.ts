export type ModuleKey =
  | "today"
  | "finance"
  | "family"
  | "fitness"
  | "career"
  | "home"
  | "travel"
  | "goals"
  | "assistant";

export type ModuleDef = {
  key: ModuleKey;
  label: string;
  href: string;
  icon: string;
  blurb: string;
  /** Tables this module owns. Shown in the module's empty state so the
   *  architecture is visible rather than implied. */
  tables: string[];
  /** Whether the module is built yet. The route exists either way; this
   *  only changes what the page says. */
  status: "live" | "architecture";
};

export const MODULES: ModuleDef[] = [
  {
    key: "today",
    label: "Today",
    href: "/today",
    icon: "LayoutDashboard",
    blurb: "Everything that matters today, from every module, in one place.",
    tables: ["daily_tasks", "reminders"],
    status: "live",
  },
  {
    key: "finance",
    label: "Finance",
    href: "/finance",
    icon: "Wallet",
    blurb: "Income, spending, bills, debt, savings and net worth.",
    tables: [
      "finance_accounts",
      "income_entries",
      "expense_entries",
      "bills",
      "debts",
      "debt_payments",
      "savings_goals",
      "budgets",
      "finance_scenarios",
    ],
    status: "architecture",
  },
  {
    key: "family",
    label: "Family",
    href: "/family",
    icon: "Users",
    blurb: "Calendar, birthdays, appointments, childcare, school and shared tasks.",
    tables: [
      "family_members",
      "family_events",
      "family_tasks",
      "shopping_list_items",
      "childcare_arrangements",
      "school_records",
    ],
    status: "architecture",
  },
  {
    key: "fitness",
    label: "Fitness",
    href: "/fitness",
    icon: "Activity",
    blurb: "Weight, nutrition, workouts, steps, sleep, water and measurements.",
    tables: [
      "weight_entries",
      "food_diary_entries",
      "saved_meals",
      "workout_sessions",
      "exercise_performance",
      "step_entries",
      "water_entries",
      "sleep_entries",
      "body_measurements",
      "progress_photos",
    ],
    status: "architecture",
  },
  {
    key: "career",
    label: "Career",
    href: "/career",
    icon: "Briefcase",
    blurb: "Employment, salary history, applications, projects and reviews.",
    tables: [
      "employment_records",
      "salary_history",
      "job_applications",
      "interview_prep",
      "work_projects",
      "performance_reviews",
      "networking_contacts",
    ],
    status: "architecture",
  },
  {
    key: "home",
    label: "Home",
    href: "/home",
    icon: "Home",
    blurb: "Household bills, vehicles, maintenance, subscriptions and documents.",
    tables: [
      "home_bills",
      "vehicles",
      "vehicle_expenses",
      "maintenance_reminders",
      "subscriptions",
      "household_tasks",
      "documents",
    ],
    status: "architecture",
  },
  {
    key: "travel",
    label: "Travel",
    href: "/travel",
    icon: "Plane",
    blurb: "Trips, itineraries, bookings, budgets and the places you want to go.",
    tables: ["trips", "trip_items", "travel_wishlist"],
    status: "architecture",
  },
  {
    key: "goals",
    label: "Goals",
    href: "/goals",
    icon: "Target",
    blurb: "Every goal across every area of life, with milestones and progress.",
    tables: ["goals", "goal_milestones"],
    status: "architecture",
  },
  {
    key: "assistant",
    label: "Assistant",
    href: "/assistant",
    icon: "Sparkles",
    blurb: "An AI assistant that reads your real data across every module.",
    tables: ["assistant_messages", "assistant_actions"],
    status: "architecture",
  },
];

export const MODULE_BY_KEY = Object.fromEntries(
  MODULES.map((m) => [m.key, m]),
) as Record<ModuleKey, ModuleDef>;

export function isModuleKey(value: string): value is ModuleKey {
  // `value in obj` is true for every Object.prototype member ("constructor",
  // "toString", "__proto__"), which made those routes throw instead of 404.
  return Object.hasOwn(MODULE_BY_KEY, value);
}
