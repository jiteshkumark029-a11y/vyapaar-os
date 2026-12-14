# VyaparOS Security Specification & Red Team Threat Model

## 1. Data Invariants
1. **Strict Owner Isolation**: Every `/users/{userId}` document is readable and writable only by `request.auth.uid == userId` with verified email. Every `/businesses/{businessId}` document and every nested subcollection (`products`, `customers`, `suppliers`, `sales`, `purchases`, `expenses`, `invoices`, `ledgerEntries`, `stockAdjustments`, `auditLogs`) is readable and writable only by the owner of `/businesses/{businessId}` (`ownerId == request.auth.uid`) with verified email.
2. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must match `request.time` on creation/mutation, and `createdAt` and `ownerId` / `businessId` are immutable after creation.
3. **Terminal State Locking**: Cancelled `sales` and `invoices` cannot be mutated back into active states.
4. **Immutable Audit & Ledger**: `auditLogs`, `ledgerEntries`, and `stockAdjustments` are append-only (`allow update: if false;` on `auditLogs` and `stockAdjustments`).
5. **Owner-Only Branding Studio**: `/appConfig/branding` is publicly readable for app initialization (`get`), while `create`/`update` are restricted exclusively to the authorized application owner (`jiteshkumark029@gmail.com` with `email_verified == true`).
6. **Size & Type Bounds**: Every string field enforces `.size() <= MAX`, every line-item array enforces `.size() <= 50`, and every document ID matches `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Business Read**: User B attempts `get(/businesses/bizA)` -> `PERMISSION_DENIED`.
2. **Owner Spoofing on Create**: User B creates `/businesses/bizB` with `ownerId: "userA"` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: User A creates a product with extra field `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` check).
4. **Unverified Email Bypass**: User A with `email_verified: false` attempts to create a sale -> `PERMISSION_DENIED`.
5. **1MB String Poisoning (ID)**: User A creates a product at `/businesses/bizA/products/<200-char-id>` -> `PERMISSION_DENIED` (`isValidId`).
6. **1MB String Poisoning (Name)**: User A updates product `name` to a 5,000-character string -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A creates a sale with a backdated `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Owner Mutation**: User A updates a sale attempting to change `ownerId` or `businessId` -> `PERMISSION_DENIED`.
9. **Cancelled Sale Resurrection**: User A attempts to change a sale with `status == 'cancelled'` back to `'paid'` -> `PERMISSION_DENIED`.
10. **Blanket List Query Scraping**: User B runs `list` on `/businesses/bizA/customers` -> `PERMISSION_DENIED`.
11. **Unauthorized Branding Override**: Non-owner user attempts to update `/appConfig/branding` -> `PERMISSION_DENIED`.
12. **Audit Log Tampering**: User A attempts to update or delete an existing `/businesses/bizA/auditLogs/log1` -> `PERMISSION_DENIED`.
