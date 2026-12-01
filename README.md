# Digital Wallet & Settlement Simulator (LiberiaPay)

A production-style full-stack digital wallet, double-entry ledger, simulated settlement batch, and reconciliation platform built with **React (Vite + Tailwind CSS + Recharts)** and **Django REST Framework + PostgreSQL + JWT**.

---

## Architecture Overview

```
digital-wallet-simulator/
├── backend/
│   ├── config/          # Django settings, URLs, DRF/JWT config, role permissions
│   ├── accounts/        # Custom User model, JWT auth APIs, seed_demo_data command
│   ├── customers/       # Customer profile & portal APIs
│   ├── merchants/       # Merchant profile, incoming payments, payable & settlement APIs
│   ├── wallets/         # Fixed-precision LRD Wallet model with non-negative constraint
│   ├── transactions/    # Payment initiation, callback simulation, atomic financial logic, tests
│   ├── ledger/          # Double-entry LedgerEntry model & balance validation APIs
│   ├── settlements/     # SettlementBatch & SettlementTransaction (1:1 link prevents duplicates)
│   └── reconciliation/  # Reconciliation audit engine & PostgreSQL history
├── frontend/
│   └── src/
│       ├── components/  # PortalLayout, ProtectedRoute, StatusBadge, ConfirmDialog, StatCard
│       ├── context/     # AuthContext with JWT storage & session hydration
│       ├── services/    # Axios client with automatic JWT refresh interceptor
│       └── pages/       # Login, Customer Portal, Merchant Portal, Admin/Operations Portal
├── .gitignore
└── README.md
```

### Key Financial Integrity Guarantees
1. **Fixed-Precision Money**: All monetary fields use `DecimalField(max_digits=14, decimal_places=2)` (never floats).
2. **Two-Phase Payment Lifecycle**:
   - Customer payment initiation creates `PROVIDER_PENDING` **without** deducting the wallet balance.
   - Admin callback simulation (`Simulate Success`) runs inside `transaction.atomic()` with `select_for_update()` row locks on `Transaction`, `Wallet`, and `Merchant`, rechecks `wallet.balance >= txn.amount`, deducts wallet balance, credits merchant payable, sets status to `LEDGER_POSTED`, and writes balanced double-entry `LedgerEntry` rows (`DEBIT CUSTOMER_WALLET`, `CREDIT MERCHANT_PAYABLE`).
   - Admin callback simulation (`Simulate Failure`) marks `FAILED` without touching wallet, merchant payable, or ledger.
   - Duplicate processing of non-pending transactions is rejected with `400 Bad Request`.
3. **Settlement Simulation (`SETTLEMENT_SIMULATED_ONLY`)**:
   - Only `LEDGER_POSTED` transactions not already linked in `SettlementTransaction` (`OneToOneField` constraint) are eligible.
   - Groups by merchant, generates a unique `batch_reference`, and decrements `outstanding_payable_balance`.
4. **Reconciliation Audit**:
   - Verifies total debits == total credits (`BALANCED`), every `LEDGER_POSTED` transaction matches its ledger entries, no pending/failed transactions have ledger or settlement links, and merchant payables match transactions minus settlements.

---

## Prerequisites

- **Python 3.12+**
- **Node.js 20+** and **npm**
- **PostgreSQL** running locally (default port `5432`)

---

## Backend Setup (Django + PostgreSQL)

1. Navigate to `backend/` and create/activate a virtual environment:
   ```powershell
   cd backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Configure environment variables:
   ```powershell
   copy .env.example .env
   ```
   Edit `backend/.env` with your PostgreSQL credentials (`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`).

3. Create the PostgreSQL database (if it does not exist yet):
   ```sql
   CREATE DATABASE digital_wallet_db;
   ```

4. Run migrations and seed demo data:
   ```powershell
   python manage.py migrate
   python manage.py seed_demo_data
   ```

5. Run automated tests:
   ```powershell
   python manage.py test
   ```

6. Start the backend server:
   ```powershell
   python manage.py runserver 8000
   ```

---

## Frontend Setup (React + Vite)

1. Navigate to `frontend/` and install packages:
   ```powershell
   cd frontend
   npm install
   ```

2. Configure environment variables:
   ```powershell
   copy .env.example .env
   ```
   (`VITE_API_BASE_URL=http://localhost:8000/api`)

3. Start the development server:
   ```powershell
   npm run dev
   ```
   Open http://localhost:5173 in your browser.

---

## Demo Login Credentials

| Role | Identifier | Password / PIN | Notes |
| --- | --- | --- | --- |
| **Customer** | `+231770000001` | `1234` | Initial wallet balance: `10,000.00 LRD` |
| **Merchant** | `mer_demo_001` | `1234` | Market Stall (`ACTIVE` POS) |
| **Admin / Ops** | `admin` | `admin123` | Full callback, ledger, settlement & reconciliation access |

