# KalaSetu Firestore Security Specification

## Data Invariants
1. PII (`email`, `phone`, `savedAddresses`) resides exclusively in `/userPrivate/{userId}` and is readable/writable only by `request.auth.uid == userId` or `isAdmin()`.
2. Artisan verification (`verified: true`) and `/admins/{adminId}` mutations are strictly restricted to verified Admins (`ananya.nayaka1212@gmail.com` with `email_verified == true` or `/admins/$(request.auth.uid)`).
3. Historical `/products/{productId}` and `/orders/{orderId}` documents cannot be deleted (`allow delete: if false`); products preserve history via `status: 'archived'`.
4. Bulk enquiries (`/bulkEnquiries/{enquiryId}`) and Orders (`/orders/{orderId}`) enforce terminal-state locks once `delivered`, `cancelled`, `returned`, `exchanged`, or `declined`.
5. Every `create` enforces `createdAt == request.time`, exact `keys().hasAll(...) && keys().hasOnly(...)`, and `ownerUid / customerUid == request.auth.uid`.

## Dirty Dozen Payloads (Blocked with PERMISSION_DENIED)
1. Shadow Update: Updating `/artisans/{id}` with `{ verified: true }` as the artisan owner.
2. Identity Spoofing: Creating `/products/{id}` with `ownerUid: "other-user"`.
3. Ghost Key Injection: Creating `/users/{uid}` with `{ isAdmin: true }`.
4. PII Scraping: Reading `/userPrivate/{otherUid}` as another signed-in user.
5. Unfiltered List Scraping: Listing `/orders` without scoping to `customerUid` or `artisanOwnerUids`.
6. Terminal State Bypass: Updating an `/orders/{id}` whose existing `stage` is `"Delivered"` without admin role.
7. Historical Purge Attempt: Deleting `/products/{id}` or `/orders/{id}`.
8. Timestamp Forgery: Creating `/reviews/{id}` with backdated `createdAt`.
9. Email Spoofing: Accessing Admin routes with `email: "ananya.nayaka1212@gmail.com"` when `email_verified: false`.
10. Resource Poisoning: Creating `/products/{id}` with a 2KB document ID or unbounded string.
11. Orphaned Reference: Creating `/reviews/{id}` referencing a non-existent `productId`.
12. Role Escalation: Creating `/admins/{uid}` as a standard user.
