from datetime import timedelta
from decimal import Decimal

from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import transaction as db_transaction
from django.test import TransactionTestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from accounts.ws_tickets import issue_ws_ticket
from config.asgi import application
from customers.models import Customer
from merchants.models import Merchant
from reconciliation.services import run_reconciliation
from settlements.services import create_settlement_batches
from transactions.models import Transaction
from transactions.services import (
    initiate_customer_payment,
    simulate_payment_failure,
    simulate_payment_success,
)

User = get_user_model()


class WebSocketRealtimeTests(TransactionTestCase):
    def setUp(self):
        call_command('seed_demo_data')
        self.cust_a = Customer.objects.select_related('user', 'wallet').get(mobile='+231770000001')
        self.cust_b = Customer.objects.select_related('user', 'wallet').get(mobile='+231770000002')
        self.merch_1 = Merchant.objects.select_related('user').get(merchant_id='mer_demo_001')
        self.merch_2 = Merchant.objects.select_related('user').get(merchant_id='mer_demo_002')
        self.admin_user = User.objects.get(username='admin')

    def _get_ws_ticket(self, role, identifier, password):
        client = APIClient()
        login_res = client.post(
            '/api/auth/login/',
            {'role': role, 'identifier': identifier, 'password': password},
            format='json',
        )
        self.assertEqual(login_res.status_code, 200)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")
        ticket_res = client.post('/api/auth/ws-ticket/')
        self.assertEqual(ticket_res.status_code, 200)
        return ticket_res.data['ticket']

    async def _connect_with_ticket(self, ticket):
        comm = WebsocketCommunicator(application, f'/ws/events/?ticket={ticket}')
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        ready = await comm.receive_json_from()
        self.assertEqual(ready['event'], 'connection.ready')
        return comm

    async def _receive_n_events(self, comm, count):
        events = []
        for _ in range(count):
            events.append(await comm.receive_json_from(timeout=2.0))
        self.assertTrue(await comm.receive_nothing(timeout=0.15))
        return events

    async def test_ws_authentication_and_rejection_cases(self):
        # 1. Unauthenticated connection rejected
        anon = WebsocketCommunicator(application, '/ws/events/')
        connected, _ = await anon.connect()
        self.assertFalse(connected)

        # 2. Invalid ticket rejected
        bad_ticket = WebsocketCommunicator(application, '/ws/events/?ticket=invalid-ticket')
        connected, _ = await bad_ticket.connect()
        self.assertFalse(connected)

        # 3. Invalid JWT header rejected
        bad_jwt = WebsocketCommunicator(
            application,
            '/ws/events/',
            headers=[(b'authorization', b'Bearer invalid.jwt.token')],
        )
        connected, _ = await bad_jwt.connect()
        self.assertFalse(connected)

        # 4. Expired JWT rejected
        expired_token = AccessToken.for_user(self.cust_a.user)
        expired_token.set_exp(lifetime=-timedelta(minutes=5))
        expired_ws = WebsocketCommunicator(
            application,
            '/ws/events/',
            headers=[(b'authorization', f'Bearer {str(expired_token)}'.encode())],
        )
        connected, _ = await expired_ws.connect()
        self.assertFalse(connected)

        # 5. Inactive user rejected
        await sync_to_async(User.objects.filter(id=self.cust_b.user_id).update)(is_active=False)
        inactive_ticket = await sync_to_async(issue_ws_ticket)(self.cust_b.user_id)
        inactive_ws = WebsocketCommunicator(application, f'/ws/events/?ticket={inactive_ticket}')
        connected, _ = await inactive_ws.connect()
        self.assertFalse(connected)

        # 6. Single-use ticket cannot be reused after connecting once
        ticket = await sync_to_async(self._get_ws_ticket)('CUSTOMER', '+231770000001', '1234')
        comm = await self._connect_with_ticket(ticket)
        await comm.disconnect()

        reused = WebsocketCommunicator(application, f'/ws/events/?ticket={ticket}')
        connected, _ = await reused.connect()
        self.assertFalse(connected)

    async def test_multi_role_isolated_realtime_events_and_commit_safety(self):
        t_cust_a = await sync_to_async(self._get_ws_ticket)('CUSTOMER', '+231770000001', '1234')
        t_cust_b = await sync_to_async(self._get_ws_ticket)('CUSTOMER', '+231770000002', '1234')
        t_merch_1 = await sync_to_async(self._get_ws_ticket)('MERCHANT', 'mer_demo_001', '1234')
        t_merch_2 = await sync_to_async(self._get_ws_ticket)('MERCHANT', 'mer_demo_002', '1234')
        t_admin = await sync_to_async(self._get_ws_ticket)('ADMIN', 'admin', 'admin123')

        ws_cust_a = await self._connect_with_ticket(t_cust_a)
        ws_cust_b = await self._connect_with_ticket(t_cust_b)
        ws_merch_1 = await self._connect_with_ticket(t_merch_1)
        ws_merch_2 = await self._connect_with_ticket(t_merch_2)
        ws_admin = await self._connect_with_ticket(t_admin)

        # Attempt arbitrary group subscription from customer socket -> must be ignored
        await ws_cust_a.send_json_to({'action': 'subscribe', 'group': 'admin_operations'})

        # 1. Payment initiation (Customer A -> Market Stall mer_demo_001, 500 LRD Food)
        txn = await sync_to_async(initiate_customer_payment)(
            self.cust_a, self.merch_1, Decimal('500.00'), Transaction.CATEGORY_FOOD
        )

        cust_a_evts = await self._receive_n_events(ws_cust_a, 1)
        self.assertTrue(await ws_cust_b.receive_nothing(timeout=0.15))
        merch_1_evts = await self._receive_n_events(ws_merch_1, 1)
        self.assertTrue(await ws_merch_2.receive_nothing(timeout=0.15))
        admin_evts = await self._receive_n_events(ws_admin, 1)

        self.assertEqual([e['event'] for e in cust_a_evts], ['transaction.created'])
        self.assertEqual([e['event'] for e in merch_1_evts], ['merchant.transaction_updated'])
        self.assertEqual([e['event'] for e in admin_evts], ['admin.transaction_created'])

        # 2. Simulate SUCCESS -> Customer A wallet -500, Merchant 1 payable +500, Ledger balanced
        await sync_to_async(simulate_payment_success)(txn.transaction_id)

        cust_a_names = [e['event'] for e in await self._receive_n_events(ws_cust_a, 3)]
        self.assertTrue(await ws_cust_b.receive_nothing(timeout=0.15))
        merch_1_names = [e['event'] for e in await self._receive_n_events(ws_merch_1, 3)]
        self.assertTrue(await ws_merch_2.receive_nothing(timeout=0.15))
        admin_names = [e['event'] for e in await self._receive_n_events(ws_admin, 3)]

        self.assertEqual(
            set(cust_a_names),
            {'transaction.updated', 'payment.success', 'wallet.balance_updated'},
        )
        self.assertEqual(
            set(merch_1_names),
            {'merchant.transaction_updated', 'merchant.payment_received', 'merchant.payable_updated'},
        )
        self.assertEqual(
            set(admin_names),
            {'admin.transaction_updated', 'admin.payment_processed', 'admin.ledger_updated'},
        )

        await sync_to_async(self.cust_a.wallet.refresh_from_db)()
        self.assertEqual(self.cust_a.wallet.balance, Decimal('9500.00'))

        # 3. Payment FAILURE -> no wallet deduction, failure events emitted
        fail_txn = await sync_to_async(initiate_customer_payment)(
            self.cust_a, self.merch_1, Decimal('100.00'), Transaction.CATEGORY_WATER
        )
        await self._receive_n_events(ws_cust_a, 1)
        await self._receive_n_events(ws_merch_1, 1)
        await self._receive_n_events(ws_admin, 1)

        await sync_to_async(simulate_payment_failure)(fail_txn.transaction_id)

        cust_a_fail = [e['event'] for e in await self._receive_n_events(ws_cust_a, 2)]
        merch_1_fail = [e['event'] for e in await self._receive_n_events(ws_merch_1, 1)]
        admin_fail = [e['event'] for e in await self._receive_n_events(ws_admin, 2)]

        self.assertEqual(set(cust_a_fail), {'transaction.updated', 'payment.failed'})
        self.assertEqual(set(merch_1_fail), {'merchant.transaction_updated'})
        self.assertEqual(set(admin_fail), {'admin.transaction_updated', 'admin.payment_processed'})

        await sync_to_async(self.cust_a.wallet.refresh_from_db)()
        self.assertEqual(self.cust_a.wallet.balance, Decimal('9500.00'))

        # 4. Settlement batch creation -> customer settlement_updated, merchant settlement + payable_updated, admin settlement
        await sync_to_async(create_settlement_batches)(merchant_identifier='mer_demo_001')

        cust_a_settle = [e['event'] for e in await self._receive_n_events(ws_cust_a, 1)]
        # Customer B also had a seeded unsettled LEDGER_POSTED txn on mer_demo_001, so drain Customer B
        cust_b_settle = [e['event'] for e in await self._receive_n_events(ws_cust_b, 1)]
        merch_1_settle = [e['event'] for e in await self._receive_n_events(ws_merch_1, 3)]
        self.assertTrue(await ws_merch_2.receive_nothing(timeout=0.15))
        admin_settle = [e['event'] for e in await self._receive_n_events(ws_admin, 2)]

        self.assertEqual(cust_a_settle, ['transaction.settlement_updated'])
        self.assertEqual(cust_b_settle, ['transaction.settlement_updated'])
        self.assertEqual(
            set(merch_1_settle),
            {'merchant.settlement_created', 'merchant.settlement_updated', 'merchant.payable_updated'},
        )
        self.assertEqual(set(admin_settle), {'admin.settlement_created', 'admin.settlement_updated'})

        await sync_to_async(self.merch_1.refresh_from_db)()
        self.assertEqual(self.merch_1.outstanding_payable_balance, Decimal('0.00'))

        # 5. Reconciliation -> admin receives admin.reconciliation_completed, customer/merchant do NOT
        await sync_to_async(run_reconciliation)()
        admin_rec = [e['event'] for e in await self._receive_n_events(ws_admin, 1)]
        self.assertEqual(admin_rec, ['admin.reconciliation_completed'])
        self.assertTrue(await ws_cust_a.receive_nothing(timeout=0.15))
        self.assertTrue(await ws_merch_1.receive_nothing(timeout=0.15))

        # 6. Rolled-back transaction must NOT publish any WebSocket events
        def _rolled_back_op():
            try:
                with db_transaction.atomic():
                    initiate_customer_payment(
                        self.cust_a, self.merch_1, Decimal('25.00'), Transaction.CATEGORY_FOOD
                    )
                    raise RuntimeError('Simulated DB rollback')
            except RuntimeError:
                pass

        await sync_to_async(_rolled_back_op)()
        self.assertTrue(await ws_cust_a.receive_nothing(timeout=0.15))
        self.assertTrue(await ws_admin.receive_nothing(timeout=0.15))

        await ws_cust_a.disconnect()
        await ws_cust_b.disconnect()
        await ws_merch_1.disconnect()
        await ws_merch_2.disconnect()
        await ws_admin.disconnect()
