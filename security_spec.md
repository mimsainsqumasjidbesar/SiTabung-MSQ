# Security Specification — SiTabung MSQ

## 1. Data Invariants
1. **User Role & PII Isolation**: Only `admin` or the user themselves (`request.auth.uid == userId`) can read `/users/{userId}`. Non-admin users can never list all users or escalate their `role` or `assignedClassId`.
2. **Homeroom Scoping (`wali_kelas`)**: A `wali_kelas` user must have `isActive == true` and a valid `assignedClassId`. They may only read (`get`/`list`) or write students and transactions where `resource.data.classId == assignedClassId` (and on create, `incoming().classId == assignedClassId`).
3. **Immutable Ledger & Admin-Only Cancellation**: Transactions in `/transactions/{txId}` cannot be deleted. Only an `admin` can transition `status` from `'valid'` to `'cancelled'` with a non-empty `cancelReason`. Once `'cancelled'`, a transaction is locked in a terminal state.
4. **Overdraft Prevention**: Non-admin (`wali_kelas`) users cannot create a `withdraw` transaction where `balanceAfter < 0` or `isOverdraftOverride == true`. Only `admin` can authorize an overdraft override with a non-empty `overrideReason`.
5. **Global Settings Protection**: Only `admin` can modify `/settings/madrasah` or `/classes/{classId}`.
6. **Temporal & Identity Integrity**: All `createdAt` / `updatedAt` timestamps on Firestore writes must equal `request.time`. All `recordedBy` fields must equal `request.auth.uid`.
7. **Master Gate & Document Existence**: Creating a transaction requires the referenced `studentId` document in `/students/{studentId}` to exist and match `incoming().classId`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read on `/students`**: Missing `request.auth` -> DENIED.
2. **Unverified email write**: Authenticated user with `email_verified == false` attempting to create transaction -> DENIED.
3. **Self-Role Escalation**: `wali_kelas` updating `/users/{ownUid}` with `{ role: "admin" }` -> DENIED.
4. **Cross-User PII Read**: `wali_kelas` reading `/users/{otherTeacherUid}` -> DENIED.
5. **Cross-Class Student List**: `wali_kelas` (assigned to `1A`) listing `/students` where `classId == "2A"` or without `where('classId', '==', '1A')` -> DENIED.
6. **Cross-Class Transaction Create**: `wali_kelas` (assigned to `1A`) creating transaction for `classId: "2A"` -> DENIED.
7. **Unauthorized Overdraft**: `wali_kelas` creating `withdraw` transaction with `balanceAfter: -50000` -> DENIED.
8. **Shadow Field Injection**: Writing `/students/{id}` with extra ghost field `isVerified: true` -> DENIED.
9. **Resource Exhaustion / ID Poisoning**: Creating `/students/` with 500-char ID or invalid characters `../admin` -> DENIED.
10. **Transaction Deletion**: Any user attempting `delete` on `/transactions/{txId}` -> DENIED.
11. **Terminal State Mutation**: Attempting to update a transaction whose `status == "cancelled"` back to `"valid"` -> DENIED.
12. **Client Timestamp Spoofing**: Creating `/transactions/{txId}` with a client-supplied past timestamp instead of `request.time` -> DENIED.
