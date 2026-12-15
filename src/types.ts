export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'AUD'
  | 'ZAR'
  | 'JPY'
  | 'CHF'
  | 'INR'
  | 'NGN'
  | 'KES'
  | 'TZS'
  | 'BRL'
  | 'MXN'
  | 'SGD';

export type TransactionType = 'income' | 'expense';

export type ViewTab =
  | 'overview'
  | 'transactions'
  | 'wallets'
  | 'plan'
  | 'goals'
  | 'habits'
  | 'achievements';

// 'all' represents all 12 months of 2027; '01'..'12' represents a single 2027 month
export type MonthFilter =
  | 'all'
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09'
  | '10'
  | '11'
  | '12';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  currency: CurrencyCode;
  monthlyIncomeTarget: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransactionSplit {
  category: string;
  amount: number;
}

export interface Transaction {
  id: string;
  uid: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string; // YYYY-MM-DD
  account: string;
  notes?: string;
  splits?: TransactionSplit[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Budget {
  id: string;
  uid: string;
  category: string;
  monthlyLimit: number;
  year: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecurringItem {
  id: string;
  uid: string;
  title: string;
  type: TransactionType;
  amount: number;
  category: string;
  dayOfMonth: number;
  account: string;
  active: boolean;
  lastLoggedMonth?: string; // YYYY-MM
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavingsGoal {
  id: string;
  uid: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  category: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WalletAccountType =
  | 'bank'
  | 'checking'
  | 'savings'
  | 'mobile_money'
  | 'credit'
  | 'cash'
  | 'investment';

export interface WalletAccount {
  id: string;
  uid: string;
  name: string;
  accountType: WalletAccountType;
  openingBalance: number;
  institution?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DebtItem {
  id: string;
  uid: string;
  title: string;
  lender: string;
  totalAmount: number;
  remainingBalance: number;
  interestRate: number;
  minimumPayment: number;
  dueDay: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomCategory {
  id: string;
  uid: string;
  name: string;
  type: TransactionType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ContributionGroupType = 'VICOBA' | 'SACCOS';

export interface GroupContribution {
  id: string;
  uid: string;
  groupName: string;
  groupType: ContributionGroupType;
  monthlyAmount: number;
  totalContributed: number;
  dueDay: number;
  account: string;
  lastPaidMonth?: string; // YYYY-MM
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HabitFrequency = 'daily' | 'weekly';

export interface Habit {
  id: string;
  uid: string;
  title: string;
  category: string;
  frequency: HabitFrequency;
  targetPerWeek: number;
  completedDates: string[]; // YYYY-MM-DD
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  CATEGORY_MAX: 48,
  DESCRIPTION_MAX: 120,
  ACCOUNT_MAX: 48,
  NOTES_MAX: 300,
  TITLE_MAX: 80,
  GROUP_NAME_MAX: 80,
  INSTITUTION_MAX: 60,
  LENDER_MAX: 60,
  SPLITS_MAX: 10,
  HABITS_DATES_MAX: 400,
  AMOUNT_MAX: 100000000,
} as const;

export const CURRENCIES: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: 'TZS', label: 'Tanzanian Shilling (TSh)', symbol: 'TSh' },
  { code: 'USD', label: 'US Dollar ($)', symbol: '$' },
  { code: 'EUR', label: 'Euro (€)', symbol: '€' },
  { code: 'GBP', label: 'British Pound (£)', symbol: '£' },
  { code: 'CAD', label: 'Canadian Dollar (CA$)', symbol: 'CA$' },
  { code: 'AUD', label: 'Australian Dollar (A$)', symbol: 'A$' },
  { code: 'ZAR', label: 'South African Rand (R)', symbol: 'R' },
  { code: 'JPY', label: 'Japanese Yen (¥)', symbol: '¥' },
  { code: 'CHF', label: 'Swiss Franc (CHF)', symbol: 'CHF' },
  { code: 'INR', label: 'Indian Rupee (₹)', symbol: '₹' },
  { code: 'NGN', label: 'Nigerian Naira (₦)', symbol: '₦' },
  { code: 'KES', label: 'Kenyan Shilling (KSh)', symbol: 'KSh' },
  { code: 'BRL', label: 'Brazilian Real (R$)', symbol: 'R$' },
  { code: 'MXN', label: 'Mexican Peso (MX$)', symbol: 'MX$' },
  { code: 'SGD', label: 'Singapore Dollar (S$)', symbol: 'S$' },
];

export const MONTHS_2027: { key: Exclude<MonthFilter, 'all'>; short: string; full: string }[] = [
  { key: '01', short: 'Jan', full: 'January' },
  { key: '02', short: 'Feb', full: 'February' },
  { key: '03', short: 'Mar', full: 'March' },
  { key: '04', short: 'Apr', full: 'April' },
  { key: '05', short: 'May', full: 'May' },
  { key: '06', short: 'Jun', full: 'June' },
  { key: '07', short: 'Jul', full: 'July' },
  { key: '08', short: 'Aug', full: 'August' },
  { key: '09', short: 'Sep', full: 'September' },
  { key: '10', short: 'Oct', full: 'October' },
  { key: '11', short: 'Nov', full: 'November' },
  { key: '12', short: 'Dec', full: 'December' },
];

export const EXPENSE_CATEGORIES = [
  'Housing & Rent',
  'Groceries',
  'Dining & Coffee',
  'Utilities & Internet',
  'Transportation',
  'VICOBA / SACCOS Contribution',
  'Health & Insurance',
  'Software & Subscriptions',
  'Travel & Leisure',
  'Shopping & Gear',
  'Debt Repayment',
  'Taxes & Fees',
  'Education',
  'Other Expense',
] as const;

export const INCOME_CATEGORIES = [
  'Salary & Payroll',
  'Business & Sales',
  'Freelance & Consulting',
  'VICOBA / SACCOS Payout',
  'Dividends & Interest',
  'Bonus & Equity',
  'Rental Income',
  'Refunds & Reimbursements',
  'Other Income',
] as const;

export const ACCOUNTS = [
  'Bank Account',
  'Mobile Money',
  'Primary Checking',
  'High-Yield Savings',
  'Rewards Credit Card',
  'Cash Wallet',
  'Brokerage Account',
] as const;

export const WALLET_TYPE_LABELS: Record<WalletAccountType, string> = {
  bank: 'Bank Account',
  mobile_money: 'Mobile Money',
  checking: 'Checking',
  savings: 'Savings',
  credit: 'Credit Card',
  cash: 'Cash',
  investment: 'Investment',
};

export const GOAL_CATEGORIES = [
  'Emergency Reserve',
  'Tax Reserve',
  'Home & Property',
  'Travel & Sabbatical',
  'Investments',
  'Major Purchase',
] as const;

export const HABIT_CATEGORIES = [
  'Money & Budget',
  'Savings & Investing',
  'Health & Fitness',
  'Learning & Focus',
  'Mindfulness & Faith',
  'Home & Routine',
] as const;

export function getTransactionCategoryAmounts(tx: Transaction): TransactionSplit[] {
  if (tx.splits && tx.splits.length >= 2) {
    return tx.splits;
  }
  return [{ category: tx.category, amount: tx.amount }];
}

export function formatMoney(amount: number, currency: CurrencyCode = 'TZS', signed = false): string {
  const zeroDecimals = currency === 'JPY' || currency === 'TZS';
  const absFormatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: zeroDecimals ? 0 : 2,
    maximumFractionDigits: zeroDecimals ? 0 : 2,
  }).format(Math.abs(amount));

  if (amount < 0) {
    return `-${absFormatted}`;
  }
  if (signed && amount > 0) {
    return `+${absFormatted}`;
  }
  return absFormatted;
}

export function formatCompactMoney(amount: number, currency: CurrencyCode = 'TZS'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: Math.abs(amount) >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(amount);
}

export function formatDateLabel(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}
