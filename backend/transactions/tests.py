from decimal import Decimal
from django.core.management import call_command
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from customers.models import Customer
from ledger.models import LedgerEntry
from merchants.models import Merchant
from reconciliation.models import Reconciliation
from settlements.models import SettlementBatch, SettlementTransaction
from transactions.models import Transaction


class DigitalWalletSimulatorTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_demo_data')

    def setUp(self):
        self.client = APIClient()

    def _login(self, role, identifier, password):
        res = self.client.post(
            '/api/auth/login/',
            {'role': role, 'identifier': identifier, 'password': password},
            format='json',
        )
        return res

    def _auth_client(self, role, identifier, password):
        res = self._login(role, identifier, password)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return client

    def test_all_three_login_roles_and_invalid_login(self):
        cust_res = self._login('CUSTOMER', '+231770000001', '1234')
        self.assertEqual(cust_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cust_res.data['user']['role'], 'CUSTOMER')

        merch_res = self._login('MERCHANT', 'mer_demo_001', '1234')
        self.assertEqual(merch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(merch_res.data['user']['role'], 'MERCHANT')

        admin_res = self._login('ADMIN', 'admin', 'admin123')
        self.assertEqual(admin_res.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_res.data['user']['role'], 'ADMIN')

        bad_res = self._login('CUSTOMER', '+231770000001', 'wrongpin')
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        bad_role = self._login('ADMIN', '+231770000001', '1234')
        self.assertEqual(bad_role.status_code, status.HTTP_400_BAD_REQUEST)

    def test_role_restrictions_enforced_on_backend(self):
        cust_client = self._auth_client('CUSTOMER', '+231770000001', '1234')
        merch_client = self._auth_client('MERCHANT', 'mer_demo_001', '1234')
        admin_client = self._auth_client('ADMIN', 'admin', 'admin123')

        # Customer cannot access merchant or admin endpoints
        self.assertEqual(cust_client.get('/api/merchant/dashboard/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(cust_client.get('/api/admin/dashboard/').status_code, status.HTTP_403_FORBIDDEN)

        # Merchant cannot access customer or admin endpoints
        self.assertEqual(merch_client.get('/api/customer/dashboard/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(merch_client.get('/api/admin/ledger/').status_code, status.HTTP_403_FORBIDDEN)

        # Admin cannot access customer or merchant portal endpoints
        self.assertEqual(admin_client.get('/api/customer/wallet/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(admin_client.get('/api/merchant/payments/').status_code, status.HTTP_403_FORBIDDEN)

        # Customer only sees own transactions
        cust_txns = cust_client.get('/api/customer/transactions/').data['results']
        for txn in cust_txns:
            self.assertEqual(txn['customer_mobile'], '+231770000001')

        # Merchant only sees own incoming payments
        merch_txns = merch_client.get('/api/merchant/payments/').data['results']
        for txn in merch_txns:
            self.assertEqual(txn['merchant_id'], 'mer_demo_001')

    def test_payment_initiation_validation_food_and_water(self):
        cust_client = self._auth_client('CUSTOMER', '+231770000001', '1234')

        # Food payment initiation
        food_res = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '100.00', 'category': 'Food'},
            format='json',
        )
        self.assertEqual(food_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(food_res.data['status'], 'PROVIDER_PENDING')
        self.assertEqual(food_res.data['category'], 'Food')

        # Water payment initiation
        water_res = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '50.00', 'category': 'Water'},
            format='json',
        )
        self.assertEqual(water_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(water_res.data['status'], 'PROVIDER_PENDING')
        self.assertEqual(water_res.data['category'], 'Water')

        # Wallet balance must NOT change while PROVIDER_PENDING
        wallet_res = cust_client.get('/api/customer/wallet/')
        self.assertEqual(Decimal(wallet_res.data['balance']), Decimal('10000.00'))

        # Invalid amounts: 0, negative, non-numeric, exceeding balance
        for bad_amount in ['0', '-25.00', 'abc', '999999.00']:
            res = cust_client.post(
                '/api/customer/payments/initiate/',
                {'merchant': 'mer_demo_001', 'amount': bad_amount, 'category': 'Food'},
                format='json',
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid category
        bad_cat = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '50.00', 'category': 'Electronics'},
            format='json',
        )
        self.assertEqual(bad_cat.status_code, status.HTTP_400_BAD_REQUEST)

    def test_successful_and_failed_payment_processing_and_duplicate_prevention(self):
        cust_client = self._auth_client('CUSTOMER', '+231770000001', '1234')
        admin_client = self._auth_client('ADMIN', 'admin', 'admin123')
        merch_client = self._auth_client('MERCHANT', 'mer_demo_001', '1234')

        initial_merchant_bal = Decimal(merch_client.get('/api/merchant/balance/').data['outstanding_payable_balance'])

        # Initiate 100 LRD Food payment
        init_res = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '100.00', 'category': 'Food'},
            format='json',
        )
        txn_id = init_res.data['transaction_id']

        # Admin simulates SUCCESS
        succ_res = admin_client.post(f'/api/admin/transactions/{txn_id}/simulate-success/')
        self.assertEqual(succ_res.status_code, status.HTTP_200_OK)
        self.assertEqual(succ_res.data['status'], 'LEDGER_POSTED')

        # Duplicate processing must fail
        dup_succ = admin_client.post(f'/api/admin/transactions/{txn_id}/simulate-success/')
        self.assertEqual(dup_succ.status_code, status.HTTP_400_BAD_REQUEST)
        dup_fail = admin_client.post(f'/api/admin/transactions/{txn_id}/simulate-failure/')
        self.assertEqual(dup_fail.status_code, status.HTTP_400_BAD_REQUEST)

        # Verify wallet deducted by 100 LRD
        wallet_bal = Decimal(cust_client.get('/api/customer/wallet/').data['balance'])
        self.assertEqual(wallet_bal, Decimal('9900.00'))

        # Verify merchant payable increased by 100 LRD
        new_merchant_bal = Decimal(merch_client.get('/api/merchant/balance/').data['outstanding_payable_balance'])
        self.assertEqual(new_merchant_bal, initial_merchant_bal + Decimal('100.00'))

        # Verify double-entry ledger is balanced
        ledger_check = admin_client.get('/api/admin/ledger/validate/').data
        self.assertEqual(ledger_check['status'], 'BALANCED')
        self.assertEqual(Decimal(ledger_check['total_debits']), Decimal(ledger_check['total_credits']))

        # Initiate another payment and simulate FAILURE
        fail_init = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '200.00', 'category': 'Water'},
            format='json',
        )
        fail_txn_id = fail_init.data['transaction_id']
        fail_res = admin_client.post(f'/api/admin/transactions/{fail_txn_id}/simulate-failure/')
        self.assertEqual(fail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fail_res.data['status'], 'FAILED')

        # Verify wallet and merchant payable unchanged after failure
        self.assertEqual(Decimal(cust_client.get('/api/customer/wallet/').data['balance']), Decimal('9900.00'))
        self.assertEqual(
            Decimal(merch_client.get('/api/merchant/balance/').data['outstanding_payable_balance']),
            new_merchant_bal,
        )
        self.assertEqual(LedgerEntry.objects.filter(transaction__transaction_id=fail_txn_id).count(), 0)

    def test_settlement_batch_creation_duplicate_prevention_and_reconciliation(self):
        cust_client = self._auth_client('CUSTOMER', '+231770000001', '1234')
        admin_client = self._auth_client('ADMIN', 'admin', 'admin123')
        merch_client = self._auth_client('MERCHANT', 'mer_demo_001', '1234')

        # Create and succeed a 100 LRD payment to Market Stall
        init_res = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '100.00', 'category': 'Food'},
            format='json',
        )
        txn_id = init_res.data['transaction_id']
        admin_client.post(f'/api/admin/transactions/{txn_id}/simulate-success/')

        # Create settlement batch
        batch_res = admin_client.post('/api/admin/settlements/create-batch/', {}, format='json')
        self.assertEqual(batch_res.status_code, status.HTTP_201_CREATED)
        for batch in batch_res.data['batches']:
            self.assertEqual(batch['status'], 'SETTLEMENT_SIMULATED_ONLY')

        # Transaction included exactly once
        self.assertEqual(
            SettlementTransaction.objects.filter(transaction__transaction_id=txn_id).count(),
            1,
        )

        # Running settlement again with no new posted transactions must reject
        dup_batch = admin_client.post('/api/admin/settlements/create-batch/', {}, format='json')
        self.assertEqual(dup_batch.status_code, status.HTTP_400_BAD_REQUEST)

        # Merchant outstanding payable balance drops to 0.00 and settlement history updates
        merch_settlements = merch_client.get('/api/merchant/settlements/').data
        self.assertEqual(Decimal(merch_settlements['outstanding_payable_balance']), Decimal('0.00'))
        self.assertGreaterEqual(len(merch_settlements['settlements']), 1)

        # Run reconciliation
        rec_res = admin_client.post('/api/admin/reconciliation/run/', {}, format='json')
        self.assertEqual(rec_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rec_res.data['status'], 'MATCHED')
        self.assertEqual(rec_res.data['ledger_status'], 'BALANCED')
        self.assertEqual(rec_res.data['settlement_status'], 'SIMULATED_ONLY')
        self.assertGreaterEqual(Reconciliation.objects.count(), 1)

    def test_insufficient_balance_recheck_on_simulate_success(self):
        cust_client = self._auth_client('CUSTOMER', '+231770000001', '1234')
        admin_client = self._auth_client('ADMIN', 'admin', 'admin123')

        t1 = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '6000.00', 'category': 'Food'},
            format='json',
        ).data['transaction_id']
        t2 = cust_client.post(
            '/api/customer/payments/initiate/',
            {'merchant': 'mer_demo_001', 'amount': '6000.00', 'category': 'Water'},
            format='json',
        ).data['transaction_id']

        self.assertEqual(
            admin_client.post(f'/api/admin/transactions/{t1}/simulate-success/').status_code,
            status.HTTP_200_OK,
        )
        # Second exceeds remaining 4000.00 LRD balance -> must fail
        second_res = admin_client.post(f'/api/admin/transactions/{t2}/simulate-success/')
        self.assertEqual(second_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            Decimal(cust_client.get('/api/customer/wallet/').data['balance']),
            Decimal('4000.00'),
        )

    def test_reconciliation_detects_discrepancy(self):
        admin_client = self._auth_client('ADMIN', 'admin', 'admin123')
        # Inject an unbalanced ledger entry directly to verify reconciliation catches it
        posted_txn = Transaction.objects.filter(status=Transaction.STATUS_LEDGER_POSTED).first()
        LedgerEntry.objects.create(
            entry_id='LDG-BAD-TEST',
            transaction=posted_txn,
            account='TEST_IMBALANCE',
            debit_amount=Decimal('50.00'),
            credit_amount=Decimal('0.00'),
            description='Simulated ledger discrepancy',
        )
        rec_res = admin_client.post('/api/admin/reconciliation/run/', {}, format='json')
        self.assertEqual(rec_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rec_res.data['status'], 'DISCREPANCY')
        self.assertEqual(rec_res.data['ledger_status'], 'UNBALANCED')
        self.assertGreater(rec_res.data['details']['discrepancy_count'], 0)
