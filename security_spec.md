# Security Specification — Ledger 2027

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}` and its subcollections (`transactions`, `budgets`, `recurring`, `goals`, `accounts`, `debts`, `categories`, `contributions`, `habits`) belongs exclusively to `userId` (`request.auth.uid == userId` and `data.uid == request.auth.uid`). Cross-user reads, lists, or writes are always denied.
2. **Parent Existence Gate**: No transaction, budget, recurring item, savings goal, wallet account, debt item, custom category, group contribution, or habit can be created or updated unless the parent `/users/{userId}` document exists.
3. **Immutable Ownership & Creation Time**: `uid` and `createdAt` can never be altered after document creation; `createdAt` and `updatedAt` must equal `request.time` at creation and `updatedAt` must equal `request.time` on update.
4. **Strict Field Allowlisting**: All documents enforce `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` per named update action.
5. **Bounded Types & Ranges**: Monetary amounts are clamped within safe numeric limits (`<= 100000000`), `splits` arrays are strictly bounded (`2..10` items with validated first-element schema), `completedDates` arrays on habits are bounded (`<= 400` validated `YYYY-MM-DD` dates), `targetPerWeek` is integer `1..7`, `interestRate` is bounded `0..100`, `dueDay` is integer `1..31`, dates match `YYYY-MM-DD`, and all strings carry explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Transaction Read**: User B attempts `get` on `/users/userA/transactions/tx1` -> `PERMISSION_DENIED`.
2. **User Enumeration List**: Authenticated user attempts `list` on `/users` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A creates `/users/userA/accounts/acc1` with `uid: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A creates debt or transaction with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Negative Amount Poisoning**: User A creates transaction or debt `totalAmount: -500` -> `PERMISSION_DENIED`.
6. **String Resource Exhaustion**: User A creates custom category with a 5,000-character `name` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User A creates document with ID `"../../../../etc/passwd"` or 200-char ID -> `PERMISSION_DENIED`.
8. **Backdated Server Timestamp Spoof**: User A creates wallet account with a client-forged `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Field Mutation**: User A updates `uid` or `createdAt` on an existing debt item -> `PERMISSION_DENIED`.
10. **Unverified Email Bypass**: Request with `email_verified: false` attempts write -> `PERMISSION_DENIED`.
11. **Unbounded Split Array Poisoning**: User A creates transaction with 50 split items or invalid split object -> `PERMISSION_DENIED`.
12. **PII Email Modification**: User A attempts to update `email` on `/users/userA` via partial update -> `PERMISSION_DENIED`.
