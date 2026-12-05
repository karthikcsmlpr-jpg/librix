# LIBRIX Database Architecture & Setup Guide

## 1. Normalized PostgreSQL Schema
LIBRIX uses 9 normalized PostgreSQL tables defined in `src/db/schema.ts` and mirrored in `migrations/001_init_librix.sql`:

1. `profiles` — Authenticated administrators and students (`uid`, `email`, `role`, `usn`, `department`, `semester`, `phone`, `account_status`).
2. `categories` — Academic subject classifications (`name`, `code`).
3. `books` — Bibliographic book records (`isbn`, `title`, `author`, `publisher`, `category_id`, `publication_year`, `shelf_location`).
4. `book_copies` — Individual physical volumes (`id` UUID, `book_id`, unique `accession_number`, unique unpredictable `qr_token`, `status`).
5. `borrowings` — Circulation loan records linking a specific `copy_id` to a `student_id` (`issue_date`, `due_date`, `return_date`, `status`). Protected by partial unique index `borrowings_active_copy_uidx` (`WHERE return_date IS NULL`) to prevent concurrent double-issuing.
6. `reservations` — Student reservation queue (`book_id`, `copy_id`, `student_id`, `status`, `queue_position`, `expires_at`).
7. `fines` — Overdue fine ledger tied 1:1 to `borrowing_id` (`amount`, `overdue_days`, `daily_rate`, `status`, `paid_at`).
8. `library_settings` — Configurable policy parameters (`max_books_per_student`, `borrowing_duration_days`, `daily_fine_rate`, `reservation_hold_hours`, `max_active_reservations`).
9. `activity_logs` — Audit trail of administrative and circulation mutations.

## 2. Database Provisioning & Migrations
- In AI Studio, Cloud SQL for PostgreSQL is provisioned with `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, and `SQL_ADMIN_PASSWORD` injected at runtime.
- Schema updates are managed via Drizzle (`src/db/drizzle.config.ts` and `src/db/schema.ts`).
- If deploying to an external PostgreSQL or Supabase PostgreSQL instance, execute `migrations/001_init_librix.sql` against your database.

## 3. Demonstration Data
Sign in as an Administrator and click **Load Demo Data** on the Dashboard to safely seed clearly tagged demonstration records (`is_demo = true`): 6 categories, 10 CS textbooks, 28 QR-tagged physical copies, 6 demo students, historical loans, overdue loans, fines, and reservations. You can remove all demonstration rows at any time with **Clear Demo Data**.
