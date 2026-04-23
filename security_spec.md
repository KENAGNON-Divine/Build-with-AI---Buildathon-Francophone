# Security Specification - Au-delà du portefeuille

## Data Invariants
1. A transaction MUST belong to the user who created it (`userId == request.auth.uid`).
2. A user's Trust Score can only be updated by the system or derived logic (in this prototype, we allow owner update but strictly validate the shape).
3. Savings goals belong strictly to the authenticated owner.
4. Users cannot read other users' transactions or private profiles.

## The Dirty Dozen Payloads (Rejections)
1. Write transaction with `userId` of another user.
2. Update transaction `amount` to a negative number or a string.
3. Update `userId` field (immutability).
4. Create a user profile with an extremely large `businessName` (resource poisoning).
5. Join a "game" or process without being authenticated.
6. Delete another user's transaction.
7. Update `createdAt` timestamp (immutability).
8. List all transactions without a filter (blanket read).
9. Create a transaction with a 1MB description string (DoS).
10. Update trust score to a value > 1000.
11. Read PII (email/phone) of another user.
12. Create a goal with a deadline in the past (logic skip).

## Test Runner (Logic Overview)
The `firestore.rules` will be validated against these invariants.
- `isSignedIn()` check on all writes.
- `isOwner(userId)` check on all data access.
- `isValidTransaction()`, `isValidProfile()`, `isValidGoal()` helpers.
