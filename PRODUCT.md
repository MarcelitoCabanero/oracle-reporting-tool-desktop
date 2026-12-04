# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are mixed store and HQ operations teams working in J.CO store operations. Store staff perform POS and store-side reporting and reconciliation; HQ operations and finance users review, approve, export, and compare operational data.

## Product Purpose

Oracle Reporting Tool Desktop provides store operations reporting, synchronization, reconciliation, approvals, and maintenance workflows across local POS and HQ systems.

Success means users can complete an accurate and reliable combined reporting, reconciliation, and synchronization workflow across store and HQ data.

## Positioning

The product combines POS reporting, hourly operational entry, hybrid local/HQ database querying, store maintenance, deposit approvals, and remittance reconciliation in one Windows desktop application that continues operating through local-first workflows during HQ outages.

## Operating Context

The application runs as a Windows desktop app for store and HQ operational users. It operates against SQL Server databases for a local POS and HQ/OracleDB, with background synchronization and notification polling. Users export operational reports and work with date ranges, locations, approval states, and transaction records.

## Capabilities and Constraints

- Preserve Electron, React 19, TypeScript, Vite, and SQL Server (`mssql`) implementation.
- Preserve Windows desktop delivery and the local POS plus HQ/OracleDB operating model.
- Preserve local-first POS login and login continuity when HQ is unavailable.
- Preserve role-based access, including administrator-only settings.
- Preserve hourly sales entry, sales reports, sync outbox behavior, deposit monitoring and approvals, FTP integration, remittance reconciliation, maintenance, and Excel/PDF export workflows.
- Saved database and FTP credentials are treated as sensitive configuration; password fields preserve existing saved secrets when left blank.
- The `HQ_DB_*` and `LOCAL_DB_*` environment variables provide defaults and may be overridden through saved application settings.

## Brand Commitments

- The product name is Oracle Reporting Tool / Oracle Reporting Tool Desktop.
- J.CO branding is present through J.CO logo assets and J.CO store terminology.
- Existing J.CO logo assets in `public/` and `src/assets/` must remain available unless a future explicitly approved rebrand changes them.

## Evidence on Hand

- Product and feature documentation: `README.md`
- Existing J.CO logo assets: `public/J-co_logo_updated.png`, `public/jco-logo.png`, `public/favicon.svg`, `src/assets/jco-logo.png`, and `src/assets/hero.png`
- Excel export template: `Report Template.xlsx`
- Database setup and migration evidence: `database-setup/`, `database-migrations/`, and `backup/`
- Environment defaults: `.env.example`
- Implemented Electron entry points and IPC modules: `electron/` and `src/`

No confirmed benchmark, customer count, testimonial, pricing, or external deployment claim is on hand. These must not be fabricated.

## Product Principles

- Local POS operations remain usable when HQ connectivity fails.
- Store and HQ databases have clearly defined roles: the local database supports POS continuity and stores pending changes; the HQ database provides shared operational reporting and synchronization.
- Operational accuracy takes precedence over presentation-only behavior.
- Exports and reports preserve the formatting and calculations required for store operations.
- Sensitive credentials stay encrypted or masked and do not become routine UI payloads.

## Accessibility & Inclusion

- Provide keyboard-operable controls and readable labels for operational workflows.
- Preserve visible text, icon, status, and error feedback so actions remain understandable in light and dark themes.
- No additional product-specific accessibility standard was confirmed.
