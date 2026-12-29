/**
 * Adversarial Security Rules Specification Tests (Dirty Dozen)
 * Verifies that all 12 attack vectors are rejected by firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read on /students', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email write on /transactions', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Self-role escalation on /users/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user PII read on /users/{otherUid}', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Cross-class student list query by wali_kelas', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Cross-class transaction create by wali_kelas', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unauthorized negative balance withdrawal by wali_kelas', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Shadow field injection (ghost key) on /students', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'ID poisoning with invalid characters or oversized ID', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Transaction deletion attempt', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Terminal cancelled transaction mutation', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Client timestamp spoofing on createdAt', expected: 'PERMISSION_DENIED' },
];
