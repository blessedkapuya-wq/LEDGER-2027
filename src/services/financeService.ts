import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Budget,
  ContributionGroupType,
  CurrencyCode,
  DebtItem,
  FIELD_LIMITS,
  GroupContribution,
  Habit,
  HabitFrequency,
  RecurringItem,
  SavingsGoal,
  Transaction,
  TransactionSplit,
  TransactionType,
  UserProfile,
  WalletAccount,
  WalletAccountType,
} from '../types';

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function clampAmount(val: number, allowZero = false, allowNegative = false): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return allowZero ? 0 : 0.01;
  const rounded = Math.round(num * 100) / 100;
  const min = allowNegative ? -FIELD_LIMITS.AMOUNT_MAX : allowZero ? 0 : 0.01;
  return Math.min(FIELD_LIMITS.AMOUNT_MAX, Math.max(min, rounded));
}

function makeDocId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${randomPart}`;
}

function sanitizeSplits(splits?: TransactionSplit[]): TransactionSplit[] | undefined {
  if (!splits || splits.length < 2) return undefined;
  const valid = splits
    .filter((s) => s.category.trim().length > 0 && Number(s.amount) > 0)
    .slice(0, FIELD_LIMITS.SPLITS_MAX)
    .map((s) => ({
      category: clampString(s.category, FIELD_LIMITS.CATEGORY_MAX),
      amount: clampAmount(s.amount),
    }));
  return valid.length >= 2 ? valid : undefined;
}

export async function ensureUserProfile(
  user: User,
  defaultCurrency: CurrencyCode = 'USD',
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const displayName = clampString(
    user.displayName || user.email?.split('@')[0] || 'Account Owner',
    FIELD_LIMITS.DISPLAY_NAME_MAX,
  );
  const email = clampString(user.email || 'user@example.com', 160);

  const newProfile: UserProfile = {
    uid: user.uid,
    displayName,
    email,
    currency: defaultCurrency,
    monthlyIncomeTarget: 6500,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, newProfile);
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserCurrency(
  uid: string,
  currency: CurrencyCode,
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      currency,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileSettings(
  uid: string,
  updates: {
    displayName: string;
    currency: CurrencyCode;
    monthlyIncomeTarget: number;
  },
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: clampString(updates.displayName || 'Account Owner', FIELD_LIMITS.DISPLAY_NAME_MAX),
      currency: updates.currency,
      monthlyIncomeTarget: clampAmount(updates.monthlyIncomeTarget, true),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface TransactionInput {
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  account: string;
  notes?: string;
  splits?: TransactionSplit[];
}

function buildTransactionCreatePayload(uid: string, input: TransactionInput): Record<string, unknown> {
  const cleanNotes = input.notes ? clampString(input.notes, FIELD_LIMITS.NOTES_MAX) : '';
  const cleanSplits = sanitizeSplits(input.splits);
  const effectiveAmount = cleanSplits
    ? clampAmount(cleanSplits.reduce((s, item) => s + item.amount, 0))
    : clampAmount(input.amount);
  const effectiveCategory = cleanSplits
    ? cleanSplits[0].category
    : clampString(input.category || 'Other Expense', FIELD_LIMITS.CATEGORY_MAX);

  const payload: Record<string, unknown> = {
    uid,
    type: input.type,
    amount: effectiveAmount,
    category: effectiveCategory,
    description: clampString(input.description || 'Untitled Entry', FIELD_LIMITS.DESCRIPTION_MAX),
    date: input.date,
    account: clampString(input.account || 'Bank Account', FIELD_LIMITS.ACCOUNT_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanNotes.length > 0) {
    payload.notes = cleanNotes;
  }
  if (cleanSplits) {
    payload.splits = cleanSplits;
  }
  return payload;
}

export async function createTransaction(uid: string, input: TransactionInput): Promise<string> {
  const id = makeDocId('tx');
  const path = `users/${uid}/transactions/${id}`;
  const ref = doc(db, 'users', uid, 'transactions', id);
  const payload = buildTransactionCreatePayload(uid, input);

  try {
    await setDoc(ref, payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function batchImportTransactions(
  uid: string,
  inputs: TransactionInput[],
): Promise<number> {
  if (inputs.length === 0) return 0;
  const chunkSize = 400;
  let imported = 0;

  for (let i = 0; i < inputs.length; i += chunkSize) {
    const chunk = inputs.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    chunk.forEach((input, idx) => {
      const ref = doc(collection(db, 'users', uid, 'transactions'), makeDocId(`csv${i + idx}`));
      batch.set(ref, buildTransactionCreatePayload(uid, input));
    });
    try {
      await batch.commit();
      imported += chunk.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/transactions`);
    }
  }
  return imported;
}

export async function updateTransaction(
  uid: string,
  id: string,
  input: TransactionInput,
): Promise<void> {
  const path = `users/${uid}/transactions/${id}`;
  const ref = doc(db, 'users', uid, 'transactions', id);
  const cleanNotes = input.notes ? clampString(input.notes, FIELD_LIMITS.NOTES_MAX) : '';
  const cleanSplits = sanitizeSplits(input.splits);
  const effectiveAmount = cleanSplits
    ? clampAmount(cleanSplits.reduce((s, item) => s + item.amount, 0))
    : clampAmount(input.amount);
  const effectiveCategory = cleanSplits
    ? cleanSplits[0].category
    : clampString(input.category || 'Other Expense', FIELD_LIMITS.CATEGORY_MAX);

  try {
    await updateDoc(ref, {
      type: input.type,
      amount: effectiveAmount,
      category: effectiveCategory,
      description: clampString(input.description || 'Untitled Entry', FIELD_LIMITS.DESCRIPTION_MAX),
      date: input.date,
      account: clampString(input.account || 'Bank Account', FIELD_LIMITS.ACCOUNT_MAX),
      notes: cleanNotes.length > 0 ? cleanNotes : deleteField(),
      splits: cleanSplits ?? deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/transactions/${id}`;
  const ref = doc(db, 'users', uid, 'transactions', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface WalletTransferInput {
  fromAccount: string;
  toAccount: string;
  amount: number;
  date: string;
  notes?: string;
}

export async function transferBetweenWallets(
  uid: string,
  input: WalletTransferInput,
): Promise<void> {
  const safeAmount = clampAmount(input.amount);
  const fromAcc = clampString(input.fromAccount, FIELD_LIMITS.ACCOUNT_MAX);
  const toAcc = clampString(input.toAccount, FIELD_LIMITS.ACCOUNT_MAX);
  const cleanNotes = input.notes
    ? clampString(input.notes, FIELD_LIMITS.NOTES_MAX)
    : 'Internal wallet transfer';

  const outRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));
  const inRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));

  const batch = writeBatch(db);
  batch.set(outRef, {
    uid,
    type: 'expense',
    amount: safeAmount,
    category: 'Wallet Transfer',
    description: clampString(`Transfer to ${toAcc}`, FIELD_LIMITS.DESCRIPTION_MAX),
    date: input.date,
    account: fromAcc,
    notes: cleanNotes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(inRef, {
    uid,
    type: 'income',
    amount: safeAmount,
    category: 'Wallet Transfer',
    description: clampString(`Transfer from ${fromAcc}`, FIELD_LIMITS.DESCRIPTION_MAX),
    date: input.date,
    account: toAcc,
    notes: cleanNotes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/transactions`);
  }
}

/* -------------------------------------------------------------------------- */
/* Budgets                                                                    */
/* -------------------------------------------------------------------------- */
export interface BudgetInput {
  category: string;
  monthlyLimit: number;
  year?: number;
}

export async function createBudget(uid: string, input: BudgetInput): Promise<string> {
  const id = makeDocId('bgt');
  const path = `users/${uid}/budgets/${id}`;
  const ref = doc(db, 'users', uid, 'budgets', id);
  try {
    await setDoc(ref, {
      uid,
      category: clampString(input.category, FIELD_LIMITS.CATEGORY_MAX),
      monthlyLimit: clampAmount(input.monthlyLimit),
      year: input.year ?? 2027,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBudget(uid: string, id: string, input: BudgetInput): Promise<void> {
  const path = `users/${uid}/budgets/${id}`;
  const ref = doc(db, 'users', uid, 'budgets', id);
  try {
    await updateDoc(ref, {
      category: clampString(input.category, FIELD_LIMITS.CATEGORY_MAX),
      monthlyLimit: clampAmount(input.monthlyLimit),
      year: input.year ?? 2027,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBudget(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/budgets/${id}`;
  const ref = doc(db, 'users', uid, 'budgets', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Recurring Schedules                                                        */
/* -------------------------------------------------------------------------- */
export interface RecurringInput {
  title: string;
  type: TransactionType;
  amount: number;
  category: string;
  dayOfMonth: number;
  account: string;
  active: boolean;
}

export async function createRecurringItem(uid: string, input: RecurringInput): Promise<string> {
  const id = makeDocId('rec');
  const path = `users/${uid}/recurring/${id}`;
  const ref = doc(db, 'users', uid, 'recurring', id);
  const safeDay = Math.min(31, Math.max(1, Math.round(input.dayOfMonth || 1)));
  try {
    await setDoc(ref, {
      uid,
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      type: input.type,
      amount: clampAmount(input.amount),
      category: clampString(input.category, FIELD_LIMITS.CATEGORY_MAX),
      dayOfMonth: safeDay,
      account: clampString(input.account, FIELD_LIMITS.ACCOUNT_MAX),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRecurringItem(
  uid: string,
  id: string,
  input: RecurringInput,
): Promise<void> {
  const path = `users/${uid}/recurring/${id}`;
  const ref = doc(db, 'users', uid, 'recurring', id);
  const safeDay = Math.min(31, Math.max(1, Math.round(input.dayOfMonth || 1)));
  try {
    await updateDoc(ref, {
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      type: input.type,
      amount: clampAmount(input.amount),
      category: clampString(input.category, FIELD_LIMITS.CATEGORY_MAX),
      dayOfMonth: safeDay,
      account: clampString(input.account, FIELD_LIMITS.ACCOUNT_MAX),
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleRecurringActive(
  uid: string,
  id: string,
  active: boolean,
): Promise<void> {
  const path = `users/${uid}/recurring/${id}`;
  const ref = doc(db, 'users', uid, 'recurring', id);
  try {
    await updateDoc(ref, {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecurringItem(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/recurring/${id}`;
  const ref = doc(db, 'users', uid, 'recurring', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function logRecurringForMonth(
  uid: string,
  item: RecurringItem,
  monthKey: string, // '2027-01'..'2027-12'
): Promise<void> {
  const txId = makeDocId('tx');
  const txRef = doc(db, 'users', uid, 'transactions', txId);
  const recRef = doc(db, 'users', uid, 'recurring', item.id);
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const maxDaysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const clampedDay = Math.min(maxDaysInMonth, Math.max(1, item.dayOfMonth));
  const dateStr = `${monthKey}-${String(clampedDay).padStart(2, '0')}`;

  const batch = writeBatch(db);
  batch.set(txRef, {
    uid,
    type: item.type,
    amount: clampAmount(item.amount),
    category: clampString(item.category, FIELD_LIMITS.CATEGORY_MAX),
    description: clampString(item.title, FIELD_LIMITS.DESCRIPTION_MAX),
    date: dateStr,
    account: clampString(item.account, FIELD_LIMITS.ACCOUNT_MAX),
    notes: 'Logged from 2027 recurring schedule',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(recRef, {
    lastLoggedMonth: monthKey,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/recurring/${item.id}`);
  }
}

/* -------------------------------------------------------------------------- */
/* Savings Goals                                                              */
/* -------------------------------------------------------------------------- */
export interface GoalInput {
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  category: string;
}

export async function createGoal(uid: string, input: GoalInput): Promise<string> {
  const id = makeDocId('goal');
  const path = `users/${uid}/goals/${id}`;
  const ref = doc(db, 'users', uid, 'goals', id);
  try {
    await setDoc(ref, {
      uid,
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      targetAmount: clampAmount(input.targetAmount),
      currentAmount: clampAmount(input.currentAmount, true),
      targetDate: input.targetDate,
      category: clampString(input.category, FIELD_LIMITS.CATEGORY_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGoal(uid: string, id: string, input: GoalInput): Promise<void> {
  const path = `users/${uid}/goals/${id}`;
  const ref = doc(db, 'users', uid, 'goals', id);
  try {
    await updateDoc(ref, {
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      targetAmount: clampAmount(input.targetAmount),
      currentAmount: clampAmount(input.currentAmount, true),
      targetDate: input.targetDate,
      category: clampString(input.category, FIELD_LIMITS.CATEGORY_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function contributeToGoal(
  uid: string,
  goal: SavingsGoal,
  deltaAmount: number,
): Promise<void> {
  const path = `users/${uid}/goals/${goal.id}`;
  const ref = doc(db, 'users', uid, 'goals', goal.id);
  const updatedAmount = clampAmount(goal.currentAmount + deltaAmount, true);
  try {
    await updateDoc(ref, {
      currentAmount: updatedAmount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGoal(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/goals/${id}`;
  const ref = doc(db, 'users', uid, 'goals', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setupBusinessInvestmentPlan(
  uid: string,
  options?: { existingGoals?: SavingsGoal[]; existingAccounts?: WalletAccount[] },
): Promise<void> {
  const batch = writeBatch(db);
  const hasGoal = (options?.existingGoals ?? []).some(
    (g) => g.title.toLowerCase().includes('business investment') && g.targetAmount === 5500000,
  );
  const hasVault = (options?.existingAccounts ?? []).some(
    (a) => a.name.toLowerCase() === 'business capital vault',
  );

  if (!hasGoal) {
    const goalRef = doc(db, 'users', uid, 'goals', makeDocId('goal_biz'));
    batch.set(goalRef, {
      uid,
      title: '2027 Business Investment',
      targetAmount: 5500000,
      currentAmount: 0,
      targetDate: '2027-12-31',
      category: 'Investments',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (!hasVault) {
    const walletRef = doc(db, 'users', uid, 'accounts', makeDocId('acc_biz'));
    batch.set(walletRef, {
      uid,
      name: 'Business Capital Vault',
      accountType: 'investment',
      openingBalance: 0,
      institution: '2027 Capital Reserve',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'users', uid), {
    currency: 'TZS',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

/* -------------------------------------------------------------------------- */
/* Wallet Accounts                                                            */
/* -------------------------------------------------------------------------- */
export interface WalletAccountInput {
  name: string;
  accountType: WalletAccountType;
  openingBalance: number;
  institution?: string;
}

export async function createWalletAccount(
  uid: string,
  input: WalletAccountInput,
): Promise<string> {
  const id = makeDocId('acc');
  const path = `users/${uid}/accounts/${id}`;
  const ref = doc(db, 'users', uid, 'accounts', id);
  const cleanInstitution = input.institution
    ? clampString(input.institution, FIELD_LIMITS.INSTITUTION_MAX)
    : '';

  const payload: Record<string, unknown> = {
    uid,
    name: clampString(input.name, FIELD_LIMITS.ACCOUNT_MAX),
    accountType: input.accountType,
    openingBalance: clampAmount(input.openingBalance, true, true),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanInstitution.length > 0) {
    payload.institution = cleanInstitution;
  }

  try {
    await setDoc(ref, payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWalletAccount(
  uid: string,
  id: string,
  input: WalletAccountInput,
): Promise<void> {
  const path = `users/${uid}/accounts/${id}`;
  const ref = doc(db, 'users', uid, 'accounts', id);
  const cleanInstitution = input.institution
    ? clampString(input.institution, FIELD_LIMITS.INSTITUTION_MAX)
    : '';
  try {
    await updateDoc(ref, {
      name: clampString(input.name, FIELD_LIMITS.ACCOUNT_MAX),
      accountType: input.accountType,
      openingBalance: clampAmount(input.openingBalance, true, true),
      institution: cleanInstitution.length > 0 ? cleanInstitution : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWalletAccount(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/accounts/${id}`;
  const ref = doc(db, 'users', uid, 'accounts', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Debts & Loans                                                              */
/* -------------------------------------------------------------------------- */
export interface DebtInput {
  title: string;
  lender: string;
  totalAmount: number;
  remainingBalance: number;
  interestRate: number;
  minimumPayment: number;
  dueDay: number;
}

export async function createDebtItem(uid: string, input: DebtInput): Promise<string> {
  const id = makeDocId('debt');
  const path = `users/${uid}/debts/${id}`;
  const ref = doc(db, 'users', uid, 'debts', id);
  const safeDueDay = Math.min(31, Math.max(1, Math.round(input.dueDay || 1)));
  const safeApr = Math.min(100, Math.max(0, Math.round(Number(input.interestRate || 0) * 100) / 100));

  try {
    await setDoc(ref, {
      uid,
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      lender: clampString(input.lender || 'Lender', FIELD_LIMITS.LENDER_MAX),
      totalAmount: clampAmount(input.totalAmount),
      remainingBalance: clampAmount(input.remainingBalance, true),
      interestRate: safeApr,
      minimumPayment: clampAmount(input.minimumPayment, true),
      dueDay: safeDueDay,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDebtItem(uid: string, id: string, input: DebtInput): Promise<void> {
  const path = `users/${uid}/debts/${id}`;
  const ref = doc(db, 'users', uid, 'debts', id);
  const safeDueDay = Math.min(31, Math.max(1, Math.round(input.dueDay || 1)));
  const safeApr = Math.min(100, Math.max(0, Math.round(Number(input.interestRate || 0) * 100) / 100));

  try {
    await updateDoc(ref, {
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      lender: clampString(input.lender || 'Lender', FIELD_LIMITS.LENDER_MAX),
      totalAmount: clampAmount(input.totalAmount),
      remainingBalance: clampAmount(input.remainingBalance, true),
      interestRate: safeApr,
      minimumPayment: clampAmount(input.minimumPayment, true),
      dueDay: safeDueDay,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordDebtPayment(
  uid: string,
  debt: DebtItem,
  paymentAmount: number,
  options?: { account?: string; date?: string; logAsExpense?: boolean },
): Promise<void> {
  const safePayment = clampAmount(paymentAmount);
  const newBalance = clampAmount(Math.max(0, debt.remainingBalance - safePayment), true);
  const debtRef = doc(db, 'users', uid, 'debts', debt.id);

  const batch = writeBatch(db);
  batch.update(debtRef, {
    remainingBalance: newBalance,
    updatedAt: serverTimestamp(),
  });

  if (options?.logAsExpense) {
    const txRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));
    batch.set(txRef, {
      uid,
      type: 'expense',
      amount: safePayment,
      category: 'Debt Repayment',
      description: clampString(`Payment — ${debt.title}`, FIELD_LIMITS.DESCRIPTION_MAX),
      date: options.date || '2027-01-15',
      account: clampString(options.account || 'Primary Checking', FIELD_LIMITS.ACCOUNT_MAX),
      notes: clampString(`Lender: ${debt.lender}`, FIELD_LIMITS.NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/debts/${debt.id}`);
  }
}

export async function deleteDebtItem(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/debts/${id}`;
  const ref = doc(db, 'users', uid, 'debts', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Custom Categories                                                          */
/* -------------------------------------------------------------------------- */
export async function createCustomCategory(
  uid: string,
  name: string,
  type: TransactionType,
): Promise<string> {
  const id = makeDocId('cat');
  const path = `users/${uid}/categories/${id}`;
  const ref = doc(db, 'users', uid, 'categories', id);
  try {
    await setDoc(ref, {
      uid,
      name: clampString(name, FIELD_LIMITS.CATEGORY_MAX),
      type,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomCategory(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/categories/${id}`;
  const ref = doc(db, 'users', uid, 'categories', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Monthly Group Contributions (VICOBA & SACCOS)                              */
/* -------------------------------------------------------------------------- */
export interface ContributionInput {
  groupName: string;
  groupType: ContributionGroupType;
  monthlyAmount: number;
  totalContributed: number;
  dueDay: number;
  account: string;
  active: boolean;
}

export async function createContribution(
  uid: string,
  input: ContributionInput,
): Promise<string> {
  const id = makeDocId('con');
  const path = `users/${uid}/contributions/${id}`;
  const ref = doc(db, 'users', uid, 'contributions', id);
  const safeDay = Math.min(31, Math.max(1, Math.round(input.dueDay || 1)));
  try {
    await setDoc(ref, {
      uid,
      groupName: clampString(input.groupName, FIELD_LIMITS.GROUP_NAME_MAX),
      groupType: input.groupType,
      monthlyAmount: clampAmount(input.monthlyAmount),
      totalContributed: clampAmount(input.totalContributed, true),
      dueDay: safeDay,
      account: clampString(input.account || 'Mobile Money', FIELD_LIMITS.ACCOUNT_MAX),
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateContribution(
  uid: string,
  id: string,
  input: ContributionInput,
): Promise<void> {
  const path = `users/${uid}/contributions/${id}`;
  const ref = doc(db, 'users', uid, 'contributions', id);
  const safeDay = Math.min(31, Math.max(1, Math.round(input.dueDay || 1)));
  try {
    await updateDoc(ref, {
      groupName: clampString(input.groupName, FIELD_LIMITS.GROUP_NAME_MAX),
      groupType: input.groupType,
      monthlyAmount: clampAmount(input.monthlyAmount),
      totalContributed: clampAmount(input.totalContributed, true),
      dueDay: safeDay,
      account: clampString(input.account || 'Mobile Money', FIELD_LIMITS.ACCOUNT_MAX),
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleContributionActive(
  uid: string,
  id: string,
  active: boolean,
): Promise<void> {
  const path = `users/${uid}/contributions/${id}`;
  const ref = doc(db, 'users', uid, 'contributions', id);
  try {
    await updateDoc(ref, {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function payContributionForMonth(
  uid: string,
  contribution: GroupContribution,
  monthKey: string, // '2027-01'..'2027-12'
): Promise<void> {
  const txId = makeDocId('tx');
  const txRef = doc(db, 'users', uid, 'transactions', txId);
  const conRef = doc(db, 'users', uid, 'contributions', contribution.id);
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const maxDaysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const clampedDay = Math.min(maxDaysInMonth, Math.max(1, contribution.dueDay));
  const dateStr = `${monthKey}-${String(clampedDay).padStart(2, '0')}`;
  const safeAmount = clampAmount(contribution.monthlyAmount);
  const newTotal = clampAmount(contribution.totalContributed + safeAmount, true);

  const batch = writeBatch(db);
  batch.set(txRef, {
    uid,
    type: 'expense',
    amount: safeAmount,
    category: 'VICOBA / SACCOS Contribution',
    description: clampString(
      `${contribution.groupType} Contribution — ${contribution.groupName}`,
      FIELD_LIMITS.DESCRIPTION_MAX,
    ),
    date: dateStr,
    account: clampString(contribution.account || 'Mobile Money', FIELD_LIMITS.ACCOUNT_MAX),
    notes: clampString(
      `Monthly ${contribution.groupType} group contribution`,
      FIELD_LIMITS.NOTES_MAX,
    ),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(conRef, {
    totalContributed: newTotal,
    lastPaidMonth: monthKey,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/contributions/${contribution.id}`);
  }
}

export async function deleteContribution(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/contributions/${id}`;
  const ref = doc(db, 'users', uid, 'contributions', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Personal Habit Tracker                                                     */
/* -------------------------------------------------------------------------- */
export interface HabitInput {
  title: string;
  category: string;
  frequency: HabitFrequency;
  targetPerWeek: number;
  active: boolean;
}

const VALID_DATE_RE = /^202[6-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;

function sanitizeCompletedDates(dates: string[]): string[] {
  const unique = Array.from(new Set(dates.filter((d) => VALID_DATE_RE.test(d)))).sort();
  if (unique.length > FIELD_LIMITS.HABITS_DATES_MAX) {
    return unique.slice(unique.length - FIELD_LIMITS.HABITS_DATES_MAX);
  }
  return unique;
}

export async function createHabit(uid: string, input: HabitInput): Promise<string> {
  const id = makeDocId('hab');
  const path = `users/${uid}/habits/${id}`;
  const ref = doc(db, 'users', uid, 'habits', id);
  const safeTarget = Math.min(7, Math.max(1, Math.round(input.targetPerWeek || 1)));

  try {
    await setDoc(ref, {
      uid,
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      category: clampString(input.category || 'Money & Budget', FIELD_LIMITS.CATEGORY_MAX),
      frequency: input.frequency === 'weekly' ? 'weekly' : 'daily',
      targetPerWeek: safeTarget,
      completedDates: [],
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHabit(
  uid: string,
  id: string,
  input: HabitInput,
): Promise<void> {
  const path = `users/${uid}/habits/${id}`;
  const ref = doc(db, 'users', uid, 'habits', id);
  const safeTarget = Math.min(7, Math.max(1, Math.round(input.targetPerWeek || 1)));

  try {
    await updateDoc(ref, {
      title: clampString(input.title, FIELD_LIMITS.TITLE_MAX),
      category: clampString(input.category || 'Money & Budget', FIELD_LIMITS.CATEGORY_MAX),
      frequency: input.frequency === 'weekly' ? 'weekly' : 'daily',
      targetPerWeek: safeTarget,
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleHabitDate(
  uid: string,
  habit: Habit,
  dateStr: string,
): Promise<void> {
  if (!VALID_DATE_RE.test(dateStr)) {
    throw new Error('Habit check-in date must be a valid date between 2026 and 2029.');
  }
  const path = `users/${uid}/habits/${habit.id}`;
  const ref = doc(db, 'users', uid, 'habits', habit.id);
  const exists = habit.completedDates.includes(dateStr);
  const nextDates = exists
    ? sanitizeCompletedDates(habit.completedDates.filter((d) => d !== dateStr))
    : sanitizeCompletedDates([...habit.completedDates, dateStr]);

  try {
    await updateDoc(ref, {
      completedDates: nextDates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleHabitActive(
  uid: string,
  id: string,
  active: boolean,
): Promise<void> {
  const path = `users/${uid}/habits/${id}`;
  const ref = doc(db, 'users', uid, 'habits', id);
  try {
    await updateDoc(ref, {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHabit(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/habits/${id}`;
  const ref = doc(db, 'users', uid, 'habits', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterHabits(uid: string): Promise<void> {
  const batch = writeBatch(db);
  const starters: HabitInput[] = [
    {
      title: 'Log All Daily Expenses',
      category: 'Money & Budget',
      frequency: 'daily',
      targetPerWeek: 7,
      active: true,
    },
    {
      title: 'No-Spend / Zero Impulse Day',
      category: 'Savings & Investing',
      frequency: 'weekly',
      targetPerWeek: 4,
      active: true,
    },
    {
      title: '30m Exercise or Morning Walk',
      category: 'Health & Fitness',
      frequency: 'weekly',
      targetPerWeek: 5,
      active: true,
    },
    {
      title: 'Read or Study 20 Minutes',
      category: 'Learning & Focus',
      frequency: 'daily',
      targetPerWeek: 7,
      active: true,
    },
  ];

  starters.forEach((h, i) => {
    const ref = doc(collection(db, 'users', uid, 'habits'), makeDocId(`hab${i}`));
    batch.set(ref, {
      uid,
      title: h.title,
      category: h.category,
      frequency: h.frequency,
      targetPerWeek: h.targetPerWeek,
      completedDates: [],
      active: h.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/habits`);
  }
}

/* -------------------------------------------------------------------------- */
/* Receipt Image Scanner (Server API Proxy)                                   */
/* -------------------------------------------------------------------------- */
export interface ParsedReceiptData {
  description: string;
  amount: number;
  date: string;
  type: TransactionType;
  category: string;
  notes: string;
  splits: TransactionSplit[];
}

export async function scanReceiptImage(
  file: File,
  availableCategories: string[],
): Promise<ParsedReceiptData> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read selected receipt image.'));
    reader.readAsDataURL(file);
  });

  const resp = await fetch('/api/parse-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: base64,
      mimeType: file.type || 'image/jpeg',
      availableCategories,
    }),
  });

  const payload = (await resp.json()) as ParsedReceiptData & { error?: string };
  if (!resp.ok) {
    throw new Error(payload.error || 'Receipt scanning failed.');
  }
  return payload;
}

export async function downloadAppZip(user: User): Promise<void> {
  const token = await user.getIdToken();
  const resp = await fetch('/api/export-zip', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!resp.ok) {
    let message = 'Unable to export project archive.';
    try {
      const errBody = (await resp.json()) as { error?: string };
      if (errBody.error) message = errBody.error;
    } catch {
      // Non-JSON error response
    }
    throw new Error(message);
  }

  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ledger-2027-app.zip';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* -------------------------------------------------------------------------- */
/* Sample 2027 Plan Seeder                                                    */
/* -------------------------------------------------------------------------- */
export async function seedSample2027Plan(uid: string): Promise<void> {
  const batch = writeBatch(db);

  const sampleAccounts: Omit<WalletAccount, 'id' | 'uid' | 'createdAt' | 'updatedAt'>[] = [
    { name: 'Bank Account', accountType: 'bank', openingBalance: 3200, institution: 'CRDB / Main Bank' },
    { name: 'Mobile Money', accountType: 'mobile_money', openingBalance: 650, institution: 'M-Pesa / Tigo Pesa' },
    { name: 'High-Yield Savings', accountType: 'savings', openingBalance: 11400, institution: 'Reserve Vault' },
    { name: 'Rewards Credit Card', accountType: 'credit', openingBalance: -420, institution: 'Visa Signature' },
  ];

  sampleAccounts.forEach((acc, i) => {
    const ref = doc(collection(db, 'users', uid, 'accounts'), makeDocId(`acc${i}`));
    batch.set(ref, {
      uid,
      ...acc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const sampleBudgets: Omit<Budget, 'id' | 'uid' | 'createdAt' | 'updatedAt'>[] = [
    { category: 'Housing & Rent', monthlyLimit: 1950, year: 2027 },
    { category: 'Groceries', monthlyLimit: 620, year: 2027 },
    { category: 'Dining & Coffee', monthlyLimit: 320, year: 2027 },
    { category: 'Utilities & Internet', monthlyLimit: 240, year: 2027 },
    { category: 'Transportation', monthlyLimit: 280, year: 2027 },
    { category: 'VICOBA / SACCOS Contribution', monthlyLimit: 400, year: 2027 },
    { category: 'Health & Insurance', monthlyLimit: 260, year: 2027 },
  ];

  sampleBudgets.forEach((b, i) => {
    const ref = doc(collection(db, 'users', uid, 'budgets'), makeDocId(`bgt${i}`));
    batch.set(ref, {
      uid,
      ...b,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const sampleTransactions: Omit<Transaction, 'id' | 'uid' | 'createdAt' | 'updatedAt'>[] = [
    {
      type: 'income',
      amount: 6400,
      category: 'Salary & Payroll',
      description: 'January Primary Payroll',
      date: '2027-01-01',
      account: 'Bank Account',
    },
    {
      type: 'expense',
      amount: 1950,
      category: 'Housing & Rent',
      description: 'Apartment Lease — Jan 2027',
      date: '2027-01-02',
      account: 'Bank Account',
    },
    {
      type: 'expense',
      amount: 184.5,
      category: 'Utilities & Internet',
      description: 'Electric, Water & Fiber Internet',
      date: '2027-01-06',
      account: 'Bank Account',
    },
    {
      type: 'expense',
      amount: 512.4,
      category: 'Groceries',
      description: 'Whole Foods & Weekly Market Runs',
      date: '2027-01-14',
      account: 'Rewards Credit Card',
      splits: [
        { category: 'Groceries', amount: 440.4 },
        { category: 'Dining & Coffee', amount: 72.0 },
      ],
    },
    {
      type: 'expense',
      amount: 215.0,
      category: 'Transportation',
      description: 'Transit Pass & Fuel',
      date: '2027-01-19',
      account: 'Mobile Money',
    },
    {
      type: 'expense',
      amount: 195.8,
      category: 'Dining & Coffee',
      description: 'Neighborhood Dining & Coffee Shops',
      date: '2027-01-25',
      account: 'Rewards Credit Card',
    },
    {
      type: 'income',
      amount: 6400,
      category: 'Salary & Payroll',
      description: 'February Primary Payroll',
      date: '2027-02-01',
      account: 'Bank Account',
    },
    {
      type: 'income',
      amount: 950,
      category: 'Freelance & Consulting',
      description: 'Advisory Workshop Retainer',
      date: '2027-02-11',
      account: 'Bank Account',
    },
    {
      type: 'expense',
      amount: 1950,
      category: 'Housing & Rent',
      description: 'Apartment Lease — Feb 2027',
      date: '2027-02-02',
      account: 'Bank Account',
    },
    {
      type: 'expense',
      amount: 568.25,
      category: 'Groceries',
      description: 'Monthly Groceries & Pantry Stock',
      date: '2027-02-15',
      account: 'Rewards Credit Card',
    },
    {
      type: 'expense',
      amount: 118.0,
      category: 'Software & Subscriptions',
      description: 'Cloud Storage, Music & Productivity Tools',
      date: '2027-02-18',
      account: 'Rewards Credit Card',
    },
    {
      type: 'expense',
      amount: 342.0,
      category: 'Dining & Coffee',
      description: 'Team Dinners & Weekend Cafe',
      date: '2027-02-23',
      account: 'Rewards Credit Card',
    },
    {
      type: 'income',
      amount: 6400,
      category: 'Salary & Payroll',
      description: 'March Primary Payroll',
      date: '2027-03-01',
      account: 'Bank Account',
    },
    {
      type: 'expense',
      amount: 1950,
      category: 'Housing & Rent',
      description: 'Apartment Lease — Mar 2027',
      date: '2027-03-02',
      account: 'Bank Account',
    },
    {
      type: 'expense',
      amount: 495.6,
      category: 'Groceries',
      description: 'Fresh Produce & Household Staples',
      date: '2027-03-10',
      account: 'Rewards Credit Card',
    },
    {
      type: 'expense',
      amount: 210.0,
      category: 'Health & Insurance',
      description: 'Dental Checkup & Gym Membership',
      date: '2027-03-16',
      account: 'Bank Account',
    },
  ];

  sampleTransactions.forEach((tx, i) => {
    const ref = doc(collection(db, 'users', uid, 'transactions'), makeDocId(`tx${i}`));
    batch.set(ref, {
      uid,
      ...tx,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const sampleRecurring: Omit<RecurringItem, 'id' | 'uid' | 'createdAt' | 'updatedAt'>[] = [
    {
      title: 'Monthly Salary Deposit',
      type: 'income',
      amount: 6400,
      category: 'Salary & Payroll',
      dayOfMonth: 1,
      account: 'Bank Account',
      active: true,
      lastLoggedMonth: '2027-03',
    },
    {
      title: 'Apartment Rent',
      type: 'expense',
      amount: 1950,
      category: 'Housing & Rent',
      dayOfMonth: 2,
      account: 'Bank Account',
      active: true,
      lastLoggedMonth: '2027-03',
    },
    {
      title: 'Fiber Internet & Utilities',
      type: 'expense',
      amount: 185,
      category: 'Utilities & Internet',
      dayOfMonth: 6,
      account: 'Bank Account',
      active: true,
      lastLoggedMonth: '2027-01',
    },
    {
      title: 'Cloud & Productivity Suite',
      type: 'expense',
      amount: 118,
      category: 'Software & Subscriptions',
      dayOfMonth: 18,
      account: 'Rewards Credit Card',
      active: true,
      lastLoggedMonth: '2027-02',
    },
  ];

  sampleRecurring.forEach((rec, i) => {
    const ref = doc(collection(db, 'users', uid, 'recurring'), makeDocId(`rec${i}`));
    batch.set(ref, {
      uid,
      ...rec,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const sampleContributions: Omit<GroupContribution, 'id' | 'uid' | 'createdAt' | 'updatedAt'>[] = [
    {
      groupName: 'Upendo VICOBA Group',
      groupType: 'VICOBA',
      monthlyAmount: 150,
      totalContributed: 450,
      dueDay: 5,
      account: 'Mobile Money',
      lastPaidMonth: '2027-03',
      active: true,
    },
    {
      groupName: 'Mwananchi SACCOS Shares',
      groupType: 'SACCOS',
      monthlyAmount: 250,
      totalContributed: 750,
      dueDay: 10,
      account: 'Bank Account',
      lastPaidMonth: '2027-03',
      active: true,
    },
  ];

  sampleContributions.forEach((con, i) => {
    const ref = doc(collection(db, 'users', uid, 'contributions'), makeDocId(`con${i}`));
    batch.set(ref, {
      uid,
      ...con,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const sampleGoals: Omit<SavingsGoal, 'id' | 'uid' | 'createdAt' | 'updatedAt'>[] = [
    {
      title: '6-Month Emergency Reserve',
      targetAmount: 18000,
      currentAmount: 11400,
      targetDate: '2027-10-31',
      category: 'Emergency Reserve',
    },
    {
      title: '2027 Quarterly Tax Reserve',
      targetAmount: 4500,
      currentAmount: 2100,
      targetDate: '2027-06-15',
      category: 'Tax Reserve',
    },
    {
      title: 'Autumn Kyoto & Osaka Trip',
      targetAmount: 3600,
      currentAmount: 1450,
      targetDate: '2027-09-15',
      category: 'Travel & Sabbatical',
    },
  ];

  sampleGoals.forEach((goal, i) => {
    const ref = doc(collection(db, 'users', uid, 'goals'), makeDocId(`goal${i}`));
    batch.set(ref, {
      uid,
      ...goal,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const sampleDebts: Omit<DebtItem, 'id' | 'uid' | 'createdAt' | 'updatedAt'>[] = [
    {
      title: 'Vehicle Financing Loan',
      lender: 'Auto Credit Union',
      totalAmount: 14000,
      remainingBalance: 6850,
      interestRate: 5.9,
      minimumPayment: 340,
      dueDay: 15,
    },
  ];

  sampleDebts.forEach((debt, i) => {
    const ref = doc(collection(db, 'users', uid, 'debts'), makeDocId(`debt${i}`));
    batch.set(ref, {
      uid,
      ...debt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
