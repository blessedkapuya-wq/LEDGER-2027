import React, { useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  CheckSquare,
  Download,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Moon,
  PieChart,
  Plus,
  Settings,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  ACCOUNTS,
  Budget,
  ContributionGroupType,
  CURRENCIES,
  CurrencyCode,
  CustomCategory,
  DebtItem,
  EXPENSE_CATEGORIES,
  formatMoney,
  GroupContribution,
  Habit,
  INCOME_CATEGORIES,
  MonthFilter,
  MONTHS_2027,
  RecurringItem,
  SavingsGoal,
  Transaction,
  UserProfile,
  ViewTab,
  WalletAccount,
  WalletAccountType,
} from './types';
import {
  batchImportTransactions,
  BudgetInput,
  contributeToGoal,
  ContributionInput,
  createBudget,
  createContribution,
  createCustomCategory,
  createDebtItem,
  createGoal,
  createHabit,
  createRecurringItem,
  createTransaction,
  createWalletAccount,
  DebtInput,
  deleteBudget,
  deleteContribution,
  deleteCustomCategory,
  deleteDebtItem,
  deleteGoal,
  deleteHabit,
  deleteRecurringItem,
  deleteTransaction,
  deleteWalletAccount,
  downloadAppZip,
  ensureUserProfile,
  GoalInput,
  HabitInput,
  logRecurringForMonth,
  payContributionForMonth,
  recordDebtPayment,
  RecurringInput,
  seedSample2027Plan,
  seedStarterHabits,
  setupBusinessInvestmentPlan,
  toggleContributionActive,
  toggleHabitActive,
  toggleHabitDate,
  toggleRecurringActive,
  TransactionInput,
  transferBetweenWallets,
  updateBudget,
  updateContribution,
  updateDebtItem,
  updateGoal,
  updateHabit,
  updateRecurringItem,
  updateTransaction,
  updateUserCurrency,
  updateUserProfileSettings,
  updateWalletAccount,
  WalletAccountInput,
} from './services/financeService';
import { OverviewView } from './components/OverviewView';
import { TransactionsView } from './components/TransactionsView';
import { WalletsView } from './components/WalletsView';
import { MonthlyPlanView } from './components/MonthlyPlanView';
import { GoalsView } from './components/GoalsView';
import { HabitsView } from './components/HabitsView';
import { AchievementsView } from './components/AchievementsView';
import { CsvImportModal } from './components/CsvImportModal';
import { OfflineIndicator, PWAInstallBanner, PWAInstallButton } from './components/PWAControls';
import {
  BudgetModal,
  ContributionModal,
  DebtModal,
  GoalModal,
  HabitModal,
  PreferencesModal,
  RecurringModal,
  TransactionModal,
  TransferModal,
  WalletModal,
} from './components/Modals';

const NAV_ITEMS: { id: ViewTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: ListOrdered },
  { id: 'wallets', label: 'Wallets', icon: Wallet },
  { id: 'plan', label: 'Monthly Plan', icon: PieChart },
  { id: 'goals', label: 'Goals & Debt', icon: Target },
  { id: 'habits', label: 'Habits', icon: CheckSquare },
  { id: 'achievements', label: 'Achievements', icon: Award },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [contributions, setContributions] = useState<GroupContribution[]>([]);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [accounts, setAccounts] = useState<WalletAccount[]>([]);
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<ViewTab>('overview');
  const [selectedMonth, setSelectedMonth] = useState<MonthFilter>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Currency preference state (persisted locally + synced with Firestore profile, defaults to TZS)
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(() => {
    if (typeof window === 'undefined') return 'TZS';
    const migrated = localStorage.getItem('ledger2027_tzs_default_v1') === '1';
    const saved = localStorage.getItem('ledger2027_currency') as CurrencyCode | null;
    if (!migrated && (!saved || saved === 'USD')) {
      return 'TZS';
    }
    return saved && CURRENCIES.some((c) => c.code === saved) ? saved : 'TZS';
  });

  // Dark / Light theme state (defaults to eye-friendly dark slate unless user chose light)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('ledger2027_theme') !== 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('ledger2027_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('ledger2027_theme', 'light');
    }
  }, [darkMode]);

  // Modal states
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [editingRecurring, setEditingRecurring] = useState<RecurringItem | null>(null);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<WalletAccount | null>(null);
  const [walletPrefillName, setWalletPrefillName] = useState<string | undefined>(undefined);
  const [walletDefaultType, setWalletDefaultType] = useState<WalletAccountType | undefined>(
    undefined,
  );

  const [contributionModalOpen, setContributionModalOpen] = useState(false);
  const [editingContribution, setEditingContribution] = useState<GroupContribution | null>(null);
  const [contributionDefaultType, setContributionDefaultType] = useState<
    ContributionGroupType | undefined
  >(undefined);

  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);

  const [transferModalOpen, setTransferModalOpen] = useState(false);

  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

  const [prefsModalOpen, setPrefsModalOpen] = useState(false);

  const [zipRequested, setZipRequested] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('download-zip') === '1';
  });
  const [zipStatus, setZipStatus] = useState<'idle' | 'downloading' | 'ready' | 'error'>('idle');
  const [zipError, setZipError] = useState<string | null>(null);

  // Auth listener & mobile redirect completion
  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
      );
    });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfileReady(false);
        setProfile(null);
        setTransactions([]);
        setBudgets([]);
        setContributions([]);
        setRecurring([]);
        setGoals([]);
        setAccounts([]);
        setDebts([]);
        setCustomCategories([]);
        setHabits([]);
        setDataLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const triggerZipDownload = async (activeUser: User) => {
    setZipStatus('downloading');
    setZipError(null);
    try {
      await downloadAppZip(activeUser);
      setZipStatus('ready');
    } catch (err) {
      setZipError(err instanceof Error ? err.message : 'Unable to download ZIP archive.');
      setZipStatus('error');
    }
  };

  useEffect(() => {
    if (!authReady || !user || !zipRequested || zipStatus !== 'idle') return;
    if (typeof window !== 'undefined' && window.location.search.includes('download-zip')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    void triggerZipDownload(user);
  }, [authReady, user, zipRequested, zipStatus]);

  // Ensure user profile doc exists before attaching subcollection listeners
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setDataLoading(true);

    ensureUserProfile(user, selectedCurrency)
      .then(async (prof) => {
        const migrated = localStorage.getItem('ledger2027_tzs_default_v1') === '1';
        let effectiveProf = prof;

        if (!migrated && prof.currency === 'USD') {
          await updateUserCurrency(user.uid, 'TZS');
          effectiveProf = { ...prof, currency: 'TZS' };
        }
        localStorage.setItem('ledger2027_tzs_default_v1', '1');

        if (!cancelled) {
          setProfile(effectiveProf);
          setSelectedCurrency(effectiveProf.currency);
          localStorage.setItem('ledger2027_currency', effectiveProf.currency);
          setProfileReady(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time Firestore listeners (active only once authenticated and profileReady)
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;
    const uid = user.uid;

    const surfaceSnapshotError = (err: unknown, op: OperationType, path: string) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const profData = snap.data() as UserProfile;
          setProfile(profData);
          setSelectedCurrency(profData.currency);
          localStorage.setItem('ledger2027_currency', profData.currency);
        }
      },
      (err) => surfaceSnapshotError(err, OperationType.GET, `users/${uid}`),
    );

    const txQuery = query(collection(db, 'users', uid, 'transactions'), where('uid', '==', uid));
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Transaction, 'id'>), id: d.id }));
        setTransactions(list);
        setDataLoading(false);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/transactions`),
    );

    const bgtQuery = query(collection(db, 'users', uid, 'budgets'), where('uid', '==', uid));
    const unsubBudgets = onSnapshot(
      bgtQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<Budget, 'id'>), id: d.id }))
          .sort((a, b) => a.category.localeCompare(b.category));
        setBudgets(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/budgets`),
    );

    const recQuery = query(collection(db, 'users', uid, 'recurring'), where('uid', '==', uid));
    const unsubRecurring = onSnapshot(
      recQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<RecurringItem, 'id'>),
          id: d.id,
        }));
        setRecurring(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/recurring`),
    );

    const goalsQuery = query(collection(db, 'users', uid, 'goals'), where('uid', '==', uid));
    const unsubGoals = onSnapshot(
      goalsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<SavingsGoal, 'id'>), id: d.id }))
          .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
        setGoals(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/goals`),
    );

    const accQuery = query(collection(db, 'users', uid, 'accounts'), where('uid', '==', uid));
    const unsubAccounts = onSnapshot(
      accQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<WalletAccount, 'id'>), id: d.id }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setAccounts(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/accounts`),
    );

    const debtQuery = query(collection(db, 'users', uid, 'debts'), where('uid', '==', uid));
    const unsubDebts = onSnapshot(
      debtQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<DebtItem, 'id'>), id: d.id }))
          .sort((a, b) => b.remainingBalance - a.remainingBalance);
        setDebts(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/debts`),
    );

    const catQuery = query(collection(db, 'users', uid, 'categories'), where('uid', '==', uid));
    const unsubCats = onSnapshot(
      catQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<CustomCategory, 'id'>), id: d.id }))
          .sort((a, b) => a.name.localeCompare(b.name));
        setCustomCategories(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/categories`),
    );

    const conQuery = query(collection(db, 'users', uid, 'contributions'), where('uid', '==', uid));
    const unsubContributions = onSnapshot(
      conQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<GroupContribution, 'id'>), id: d.id }))
          .sort((a, b) => a.dueDay - b.dueDay);
        setContributions(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/contributions`),
    );

    const habitQuery = query(collection(db, 'users', uid, 'habits'), where('uid', '==', uid));
    const unsubHabits = onSnapshot(
      habitQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<Habit, 'id'>), id: d.id }))
          .sort((a, b) => {
            if (a.active !== b.active) return a.active ? -1 : 1;
            return a.title.localeCompare(b.title);
          });
        setHabits(list);
      },
      (err) => surfaceSnapshotError(err, OperationType.LIST, `users/${uid}/habits`),
    );

    return () => {
      unsubProfile();
      unsubTx();
      unsubBudgets();
      unsubRecurring();
      unsubGoals();
      unsubAccounts();
      unsubDebts();
      unsubCats();
      unsubContributions();
      unsubHabits();
    };
  }, [authReady, user, profileReady]);

  if (asyncError) {
    throw asyncError;
  }

  const expenseCategories = useMemo(() => {
    const custom = customCategories.filter((c) => c.type === 'expense').map((c) => c.name);
    return Array.from(new Set([...EXPENSE_CATEGORIES, ...custom]));
  }, [customCategories]);

  const incomeCategories = useMemo(() => {
    const custom = customCategories.filter((c) => c.type === 'income').map((c) => c.name);
    return Array.from(new Set([...INCOME_CATEGORIES, ...custom]));
  }, [customCategories]);

  const accountNames = useMemo(() => {
    if (accounts.length > 0) {
      return Array.from(new Set([...accounts.map((a) => a.name), ...ACCOUNTS]));
    }
    return [...ACCOUNTS];
  }, [accounts]);

  const filteredTransactions = useMemo(() => {
    if (selectedMonth === 'all') {
      return transactions.filter((t) => t.date.startsWith('2027-'));
    }
    const prefix = `2027-${selectedMonth}`;
    return transactions.filter((t) => t.date.startsWith(prefix));
  }, [transactions, selectedMonth]);

  const goalsMetCount = useMemo(
    () => goals.filter((g) => g.targetAmount > 0 && g.currentAmount >= g.targetAmount).length,
    [goals],
  );

  const handleSignIn = async () => {
    setAuthError(null);
    const isStandaloneOrMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        /iphone|ipad|ipod|android/i.test(window.navigator.userAgent));

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';

      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        (isStandaloneOrMobile && code === 'auth/cancelled-popup-request')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(
            redirectErr instanceof Error
              ? redirectErr.message
              : 'Unable to complete Google sign-in.',
          );
          return;
        }
      }

      if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
        setAuthError(
          `Add "${window.location.hostname}" to Firebase Authentication Authorized Domains to sign in from this URL.`,
        );
        return;
      }

      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSeedSamplePlan = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedSample2027Plan(user.uid);
    } finally {
      setSeeding(false);
    }
  };

  const handleSetupBusinessPlan = async () => {
    if (!user || !profileReady) return;
    await setupBusinessInvestmentPlan(user.uid, {
      existingGoals: goals,
      existingAccounts: accounts,
    });
    setSelectedCurrency('TZS');
    localStorage.setItem('ledger2027_currency', 'TZS');
  };

  const handleSaveTransaction = async (input: TransactionInput) => {
    if (!user) return;
    if (editingTx) {
      await updateTransaction(user.uid, editingTx.id, input);
    } else {
      await createTransaction(user.uid, input);
    }
  };

  const handleSaveBudget = async (input: BudgetInput) => {
    if (!user) return;
    if (editingBudget) {
      await updateBudget(user.uid, editingBudget.id, input);
    } else {
      await createBudget(user.uid, input);
    }
  };

  const handleSaveRecurring = async (input: RecurringInput) => {
    if (!user) return;
    if (editingRecurring) {
      await updateRecurringItem(user.uid, editingRecurring.id, input);
    } else {
      await createRecurringItem(user.uid, input);
    }
  };

  const handleSaveGoal = async (input: GoalInput) => {
    if (!user) return;
    if (editingGoal) {
      await updateGoal(user.uid, editingGoal.id, input);
    } else {
      await createGoal(user.uid, input);
    }
  };

  const handleSaveWallet = async (input: WalletAccountInput) => {
    if (!user) return;
    if (editingWallet) {
      await updateWalletAccount(user.uid, editingWallet.id, input);
    } else {
      await createWalletAccount(user.uid, input);
    }
  };

  const handleSaveContribution = async (input: ContributionInput) => {
    if (!user) return;
    if (editingContribution) {
      await updateContribution(user.uid, editingContribution.id, input);
    } else {
      await createContribution(user.uid, input);
    }
  };

  const handleSaveDebt = async (input: DebtInput) => {
    if (!user) return;
    if (editingDebt) {
      await updateDebtItem(user.uid, editingDebt.id, input);
    } else {
      await createDebtItem(user.uid, input);
    }
  };

  const handleSaveHabit = async (input: HabitInput) => {
    if (!user) return;
    if (editingHabit) {
      await updateHabit(user.uid, editingHabit.id, input);
    } else {
      await createHabit(user.uid, input);
    }
  };

  const handleCurrencyChange = async (nextCurrency: CurrencyCode) => {
    setSelectedCurrency(nextCurrency);
    localStorage.setItem('ledger2027_currency', nextCurrency);
    localStorage.setItem('ledger2027_tzs_default_v1', '1');
    if (user && profileReady) {
      await updateUserCurrency(user.uid, nextCurrency);
    }
  };

  const currency = selectedCurrency;
  const currentTabLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#EEF2F6] dark:bg-[#090C10] flex items-center justify-center p-6">
        <div className="text-sm text-slate-500 dark:text-slate-400">
          Loading Ledger 2027...
        </div>
      </div>
    );
  }

  if (!user) {
    const previewMultiplier =
      currency === 'TZS'
        ? 2600
        : currency === 'KES'
          ? 130
          : currency === 'NGN'
            ? 1550
            : currency === 'JPY'
              ? 150
              : currency === 'INR'
                ? 84
                : currency === 'ZAR'
                  ? 18
                  : 1;
    const previewNet = 2840 * previewMultiplier;
    const previewBudgetCap = 3600 * previewMultiplier;
    const previewSpent = 2410 * previewMultiplier;
    const previewGoal = 12500 * previewMultiplier;
    const miniHeights = [54, 62, 58, 70, 66, 78, 74, 84, 80, 90, 86, 95];

    return (
      <div className="min-h-screen bg-[#EEF2F6] dark:bg-[#090C10] flex flex-col justify-between p-6 md:p-12">
        <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            Ledger 2027
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle color theme"
              className="p-2 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1F2735] bg-white/80 dark:bg-[#10141B] rounded-lg hover:bg-white dark:hover:bg-[#161C26] transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="max-w-6xl w-full mx-auto my-auto py-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Personal Finance Workspace · Fiscal Year 2027
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.12]">
              Track your money in 2027.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Record income and expenses by hand, check what you have left, and follow your savings goals.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-3 px-6 py-3 text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                Sign in with Google
              </button>

              <label className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium bg-white dark:bg-[#10141B] border border-slate-200 dark:border-[#1F2735] rounded-lg text-slate-700 dark:text-slate-300">
                <span>Currency:</span>
                <select
                  aria-label="Select default currency"
                  value={selectedCurrency}
                  onChange={(e) => void handleCurrencyChange(e.target.value as CurrencyCode)}
                  className="bg-transparent font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code} className="bg-white dark:bg-[#10141B]">
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {zipRequested && (
              <div className="max-w-md px-3.5 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-800 dark:text-emerald-300">
                Sign in with your Google account to immediately download <span className="font-mono font-semibold">ledger-2027-app.zip</span>.
              </div>
            )}

            {authError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 max-w-md">{authError}</p>
            )}
          </div>

          <div className="lg:col-span-5 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl p-6 space-y-6">
            <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 dark:border-[#1B2230] pb-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  2027 Workspace Preview · {currency}
                </div>
                <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatMoney(previewNet, currency, true)}
                </div>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Jan – Dec 2027
              </span>
            </div>

            {/* 12-Month Trajectory Silhouette */}
            <div>
              <div className="flex items-end gap-1.5 h-20">
                {miniHeights.map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      className="w-full rounded-t-sm bg-emerald-600/80 dark:bg-emerald-500/80"
                      style={{ height: `${h}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500">
                <span>Jan</span>
                <span>Apr</span>
                <span>Jul</span>
                <span>Oct</span>
                <span>Dec</span>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#1B2230] text-xs">
              <div className="py-3 flex items-baseline justify-between gap-4">
                <span className="text-slate-600 dark:text-slate-300">Monthly Budget Pacing</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                  {formatMoney(previewSpent, currency)} / {formatMoney(previewBudgetCap, currency)}
                </span>
              </div>
              <div className="py-3 flex items-baseline justify-between gap-4">
                <span className="text-slate-600 dark:text-slate-300">2027 Reserve Target</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                  {formatMoney(previewGoal, currency)}
                </span>
              </div>
              <div className="py-3 flex items-baseline justify-between gap-4">
                <span className="text-slate-600 dark:text-slate-300">Supported Currencies</span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  15 Global (incl. TZS)
                </span>
              </div>
            </div>
          </div>
        </main>

        <footer className="max-w-6xl w-full mx-auto text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>Ledger 2027</span>
          <span>Private cloud-synced financial workspace</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EEF2F6] dark:bg-[#090C10] flex print:block print:bg-white">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-[#10141B] border-r border-slate-200/80 dark:border-[#1F2735] flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 print:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-6 border-b border-slate-200/80 dark:border-[#1F2735] flex items-center justify-between">
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              Ledger 2027
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-slate-100 dark:bg-[#171D28] text-slate-900 dark:text-slate-50'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#141922]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-600 dark:text-emerald-400' : ''}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Account Footer */}
        <div className="p-4 border-t border-slate-200/80 dark:border-[#1F2735] space-y-3">
          <PWAInstallButton variant="sidebar" />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1F2735] rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={() => setPrefsModalOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#1F2735] rounded-lg hover:bg-slate-50 dark:hover:bg-[#171D28] transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {profile?.displayName ?? user.displayName ?? 'Account Owner'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              title="Sign out"
              className="p-2 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-[#171D28] transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <PWAInstallBanner />
        {(zipRequested || zipStatus !== 'idle') && (
          <div className="bg-slate-900 text-slate-100 border-b border-slate-800 px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
            <div className="flex items-center gap-2.5 min-w-0">
              <Download className="w-4 h-4 text-emerald-400 shrink-0" />
              {zipStatus === 'downloading' && (
                <span>Preparing <span className="font-mono">ledger-2027-app.zip</span>...</span>
              )}
              {zipStatus === 'ready' && (
                <span>
                  Download started for <span className="font-mono">ledger-2027-app.zip</span>. Use the button if your browser blocked automatic downloads.
                </span>
              )}
              {zipStatus === 'error' && (
                <span className="text-rose-300">{zipError || 'Unable to download ZIP archive.'}</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={zipStatus === 'downloading'}
                onClick={() => void triggerZipDownload(user)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-md disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {zipStatus === 'downloading' ? 'Packaging...' : 'Download Ledger 2027 (.zip)'}
              </button>
              <button
                type="button"
                aria-label="Dismiss ZIP download banner"
                onClick={() => {
                  setZipRequested(false);
                  setZipStatus('idle');
                  setZipError(null);
                }}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        {/* Top Bar Contract: Breadcrumb on Left, 1 Primary CTA on Right */}
        <header className="h-14 lg:h-16 bg-white/95 dark:bg-[#10141B] border-b border-slate-200/80 dark:border-[#1F2735] px-4 sm:px-8 flex items-center justify-between gap-4 sm:gap-8 shrink-0 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171D28] rounded-lg"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
              Ledger 2027 <span className="mx-1.5 text-slate-300 dark:text-slate-700">/</span>{' '}
              <span className="text-slate-900 dark:text-slate-100 font-semibold">
                {currentTabLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setTxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 min-h-[40px] text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Transaction</span>
          </button>
        </header>

        {/* Workspace Month & Currency Toolbar */}
        <div className="bg-white/60 dark:bg-[#0D1117] border-b border-slate-200/80 dark:border-[#1F2735] px-4 sm:px-8 py-2.5 flex items-center justify-between gap-2.5 print:hidden">
          <label className="inline-flex items-center gap-2 px-3 py-2 min-h-[40px] text-xs font-medium bg-slate-100 dark:bg-[#161C26] border border-slate-200/80 dark:border-[#1F2735] rounded-lg text-slate-600 dark:text-slate-300 flex-1 sm:flex-initial min-w-0">
            <span className="text-slate-500 dark:text-slate-400 shrink-0">Month:</span>
            <select
              aria-label="Select 2027 month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value as MonthFilter)}
              className="bg-transparent font-medium text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer w-full sm:w-auto truncate"
            >
              <option
                value="all"
                className="bg-white dark:bg-[#10141B] text-slate-900 dark:text-slate-100"
              >
                All 2027
              </option>
              {MONTHS_2027.map((m) => (
                <option
                  key={m.key}
                  value={m.key}
                  className="bg-white dark:bg-[#10141B] text-slate-900 dark:text-slate-100"
                >
                  {m.full} 2027
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-2 px-3 py-2 min-h-[40px] text-xs font-medium bg-slate-100 dark:bg-[#161C26] border border-slate-200/80 dark:border-[#1F2735] rounded-lg text-slate-600 dark:text-slate-300 shrink-0">
            <span className="text-slate-500 dark:text-slate-400">Currency:</span>
            <select
              aria-label="Select currency"
              value={currency}
              onChange={(e) => void handleCurrencyChange(e.target.value as CurrencyCode)}
              className="bg-transparent font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              {CURRENCIES.map((c) => (
                <option
                  key={c.code}
                  value={c.code}
                  className="bg-white dark:bg-[#10141B] text-slate-900 dark:text-slate-100"
                >
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-4 pb-24 sm:p-8 sm:pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {dataLoading ? (
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl"
                  />
                ))}
              </div>
              <div className="h-72 bg-white/95 dark:bg-[#10141B] border border-slate-200/80 dark:border-[#1F2735] rounded-xl" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  transactions={transactions}
                  filteredTransactions={filteredTransactions}
                  budgets={budgets}
                  accounts={accounts}
                  recurring={recurring}
                  contributions={contributions}
                  goals={goals}
                  debts={debts}
                  habits={habits}
                  goalsMetCount={goalsMetCount}
                  goalsTotalCount={goals.length}
                  expenseCategories={expenseCategories}
                  incomeCategories={incomeCategories}
                  accountNames={accountNames}
                  currency={currency}
                  selectedMonth={selectedMonth}
                  onSelectMonth={setSelectedMonth}
                  onNavigate={setActiveTab}
                  onQuickAddTransaction={async (input) => {
                    await createTransaction(user.uid, input);
                  }}
                  onOpenReceiptModal={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onEditTransaction={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onDeleteTransaction={(id) => deleteTransaction(user.uid, id)}
                  onToggleHabitToday={(habit, dateStr) => toggleHabitDate(user.uid, habit, dateStr)}
                  onAddHabit={() => {
                    setEditingHabit(null);
                    setHabitModalOpen(true);
                  }}
                  onSeedStarterHabits={() => seedStarterHabits(user.uid)}
                  onLogRecurring={(item, monthKey) => logRecurringForMonth(user.uid, item, monthKey)}
                  onPayContribution={(item, monthKey) => payContributionForMonth(user.uid, item, monthKey)}
                  onOpenTransfer={() => setTransferModalOpen(true)}
                  onSeedSamplePlan={handleSeedSamplePlan}
                  onSetupBusinessPlan={handleSetupBusinessPlan}
                  seeding={seeding}
                />
              )}

              {activeTab === 'transactions' && (
                <TransactionsView
                  transactions={filteredTransactions}
                  expenseCategories={expenseCategories}
                  incomeCategories={incomeCategories}
                  accountNames={accountNames}
                  currency={currency}
                  selectedMonth={selectedMonth}
                  onAdd={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onImportCsv={() => setCsvModalOpen(true)}
                  onEdit={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onDelete={(id) => deleteTransaction(user.uid, id)}
                />
              )}

              {activeTab === 'wallets' && (
                <WalletsView
                  accounts={accounts}
                  transactions={transactions}
                  currency={currency}
                  onAdd={(opts) => {
                    setEditingWallet(null);
                    setWalletPrefillName(opts?.prefillName);
                    setWalletDefaultType(opts?.defaultType);
                    setWalletModalOpen(true);
                  }}
                  onEdit={(acc) => {
                    setEditingWallet(acc);
                    setWalletPrefillName(undefined);
                    setWalletDefaultType(undefined);
                    setWalletModalOpen(true);
                  }}
                  onDelete={(id) => deleteWalletAccount(user.uid, id)}
                  onTransfer={() => setTransferModalOpen(true)}
                />
              )}

              {activeTab === 'plan' && (
                <MonthlyPlanView
                  budgets={budgets}
                  contributions={contributions}
                  recurring={recurring}
                  customCategories={customCategories}
                  allTransactions={transactions}
                  filteredTransactions={filteredTransactions}
                  currency={currency}
                  selectedMonth={selectedMonth}
                  onAddBudget={() => {
                    setEditingBudget(null);
                    setBudgetModalOpen(true);
                  }}
                  onEditBudget={(b) => {
                    setEditingBudget(b);
                    setBudgetModalOpen(true);
                  }}
                  onDeleteBudget={(id) => deleteBudget(user.uid, id)}
                  onAddContribution={(defaultType) => {
                    setEditingContribution(null);
                    setContributionDefaultType(defaultType);
                    setContributionModalOpen(true);
                  }}
                  onEditContribution={(item) => {
                    setEditingContribution(item);
                    setContributionDefaultType(undefined);
                    setContributionModalOpen(true);
                  }}
                  onToggleContributionActive={(id, active) =>
                    toggleContributionActive(user.uid, id, active)
                  }
                  onPayContributionForMonth={(item, monthKey) =>
                    payContributionForMonth(user.uid, item, monthKey)
                  }
                  onDeleteContribution={(id) => deleteContribution(user.uid, id)}
                  onAddRecurring={() => {
                    setEditingRecurring(null);
                    setRecurringModalOpen(true);
                  }}
                  onEditRecurring={(r) => {
                    setEditingRecurring(r);
                    setRecurringModalOpen(true);
                  }}
                  onToggleRecurringActive={(id, active) => toggleRecurringActive(user.uid, id, active)}
                  onLogRecurringForMonth={(item, monthKey) => logRecurringForMonth(user.uid, item, monthKey)}
                  onDeleteRecurring={(id) => deleteRecurringItem(user.uid, id)}
                  onCreateCategory={async (name, type) => {
                    await createCustomCategory(user.uid, name, type);
                  }}
                  onDeleteCategory={(id) => deleteCustomCategory(user.uid, id)}
                />
              )}

              {activeTab === 'goals' && (
                <GoalsView
                  goals={goals}
                  debts={debts}
                  accountNames={accountNames}
                  currency={currency}
                  onAddGoal={() => {
                    setEditingGoal(null);
                    setGoalModalOpen(true);
                  }}
                  onEditGoal={(g) => {
                    setEditingGoal(g);
                    setGoalModalOpen(true);
                  }}
                  onContributeGoal={(g, amt) => contributeToGoal(user.uid, g, amt)}
                  onDeleteGoal={(id) => deleteGoal(user.uid, id)}
                  onAddDebt={() => {
                    setEditingDebt(null);
                    setDebtModalOpen(true);
                  }}
                  onEditDebt={(d) => {
                    setEditingDebt(d);
                    setDebtModalOpen(true);
                  }}
                  onRecordDebtPayment={(debt, amount, opts) =>
                    recordDebtPayment(user.uid, debt, amount, {
                      ...opts,
                      date: `2027-${selectedMonth === 'all' ? '01' : selectedMonth}-15`,
                    })
                  }
                  onDeleteDebt={(id) => deleteDebtItem(user.uid, id)}
                  onSetupBusinessPlan={handleSetupBusinessPlan}
                />
              )}

              {activeTab === 'habits' && (
                <HabitsView
                  habits={habits}
                  onAddHabit={() => {
                    setEditingHabit(null);
                    setHabitModalOpen(true);
                  }}
                  onEditHabit={(h) => {
                    setEditingHabit(h);
                    setHabitModalOpen(true);
                  }}
                  onToggleDate={(habit, dateStr) => toggleHabitDate(user.uid, habit, dateStr)}
                  onToggleActive={(id, active) => toggleHabitActive(user.uid, id, active)}
                  onDeleteHabit={(id) => deleteHabit(user.uid, id)}
                  onSeedStarters={() => seedStarterHabits(user.uid)}
                />
              )}

              {activeTab === 'achievements' && (
                <AchievementsView
                  goals={goals}
                  debts={debts}
                  budgets={budgets}
                  contributions={contributions}
                  transactions={transactions}
                  habits={habits}
                  currency={currency}
                  onAddGoal={() => {
                    setEditingGoal(null);
                    setGoalModalOpen(true);
                  }}
                  onEditGoal={(g) => {
                    setEditingGoal(g);
                    setGoalModalOpen(true);
                  }}
                  onContributeGoal={(g, amt) => contributeToGoal(user.uid, g, amt)}
                  onNavigate={setActiveTab}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {txModalOpen && (
        <TransactionModal
          initial={editingTx}
          selectedMonth={selectedMonth}
          expenseCategories={expenseCategories}
          incomeCategories={incomeCategories}
          accountNames={accountNames}
          onClose={() => {
            setTxModalOpen(false);
            setEditingTx(null);
          }}
          onSave={handleSaveTransaction}
        />
      )}

      {csvModalOpen && (
        <CsvImportModal
          currency={currency}
          accountNames={accountNames}
          expenseCategories={expenseCategories}
          incomeCategories={incomeCategories}
          onClose={() => setCsvModalOpen(false)}
          onImport={(rows) => batchImportTransactions(user.uid, rows)}
        />
      )}

      {budgetModalOpen && (
        <BudgetModal
          initial={editingBudget}
          expenseCategories={expenseCategories}
          onClose={() => {
            setBudgetModalOpen(false);
            setEditingBudget(null);
          }}
          onSave={handleSaveBudget}
        />
      )}

      {recurringModalOpen && (
        <RecurringModal
          initial={editingRecurring}
          expenseCategories={expenseCategories}
          incomeCategories={incomeCategories}
          accountNames={accountNames}
          onClose={() => {
            setRecurringModalOpen(false);
            setEditingRecurring(null);
          }}
          onSave={handleSaveRecurring}
        />
      )}

      {goalModalOpen && (
        <GoalModal
          initial={editingGoal}
          onClose={() => {
            setGoalModalOpen(false);
            setEditingGoal(null);
          }}
          onSave={handleSaveGoal}
        />
      )}

      {walletModalOpen && (
        <WalletModal
          initial={editingWallet}
          prefillName={walletPrefillName}
          defaultAccountType={walletDefaultType}
          onClose={() => {
            setWalletModalOpen(false);
            setEditingWallet(null);
            setWalletPrefillName(undefined);
            setWalletDefaultType(undefined);
          }}
          onSave={handleSaveWallet}
        />
      )}

      {contributionModalOpen && (
        <ContributionModal
          initial={editingContribution}
          defaultGroupType={contributionDefaultType}
          accountNames={accountNames}
          onClose={() => {
            setContributionModalOpen(false);
            setEditingContribution(null);
            setContributionDefaultType(undefined);
          }}
          onSave={handleSaveContribution}
        />
      )}

      {debtModalOpen && (
        <DebtModal
          initial={editingDebt}
          onClose={() => {
            setDebtModalOpen(false);
            setEditingDebt(null);
          }}
          onSave={handleSaveDebt}
        />
      )}

      {transferModalOpen && (
        <TransferModal
          accountNames={accountNames}
          selectedMonth={selectedMonth}
          onClose={() => setTransferModalOpen(false)}
          onSave={(input) => transferBetweenWallets(user.uid, input)}
        />
      )}

      {habitModalOpen && (
        <HabitModal
          initial={editingHabit}
          onClose={() => {
            setHabitModalOpen(false);
            setEditingHabit(null);
          }}
          onSave={handleSaveHabit}
        />
      )}

      {prefsModalOpen && profile && (
        <PreferencesModal
          profile={profile}
          onClose={() => setPrefsModalOpen(false)}
          onSave={(updates) => updateUserProfileSettings(user.uid, updates)}
          onDownloadZip={() => downloadAppZip(user)}
        />
      )}

      {/* Mobile Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#10141B]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-[#1F2735] print:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-5 h-15">
          {[
            { id: 'overview' as ViewTab, label: 'Home', icon: LayoutDashboard },
            { id: 'transactions' as ViewTab, label: 'Ledger', icon: ListOrdered },
            { id: 'wallets' as ViewTab, label: 'Wallets', icon: Wallet },
            { id: 'habits' as ViewTab, label: 'Habits', icon: CheckSquare },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id && !mobileMenuOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
                  isActive
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-expanded={mobileMenuOpen}
            aria-label="More views and settings"
            className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
              mobileMenuOpen ||
              activeTab === 'plan' ||
              activeTab === 'goals' ||
              activeTab === 'achievements'
                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Menu className="w-5 h-5 shrink-0" />
            <span className="text-[11px] leading-none whitespace-nowrap">More</span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
