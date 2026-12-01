from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction as db_transaction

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
from wallets.models import Wallet

User = get_user_model()


class Command(BaseCommand):
    help = 'Seed demo accounts, wallets, merchants, sample transactions, ledger, settlement, and reconciliation.'

    def handle(self, *args, **options):
        with db_transaction.atomic():
            # 1. Admin account
            admin_user, created = User.objects.get_or_create(
                username='admin',
                defaults={
                    'role': User.ROLE_ADMIN,
                    'is_staff': True,
                    'is_superuser': True,
                    'first_name': 'Operations',
                    'last_name': 'Admin',
                },
            )
            if created or not admin_user.check_password('admin123'):
                admin_user.role = User.ROLE_ADMIN
                admin_user.is_staff = True
                admin_user.is_superuser = True
                admin_user.set_password('admin123')
                admin_user.save()

            # 2. Demo Customer (+231770000001 / PIN 1234)
            demo_cust_user, cust_created = User.objects.get_or_create(
                username='+231770000001',
                defaults={
                    'phone': '+231770000001',
                    'role': User.ROLE_CUSTOMER,
                },
            )
            if cust_created:
                demo_cust_user.set_password('1234')
                demo_cust_user.save()

            demo_customer, _ = Customer.objects.get_or_create(
                user=demo_cust_user,
                defaults={
                    'name': 'Demo Customer',
                    'mobile': '+231770000001',
                },
            )
            demo_wallet, demo_wallet_created = Wallet.objects.get_or_create(
                customer=demo_customer,
                defaults={
                    'wallet_id': 'WAL-DEMO-001',
                    'balance': Decimal('10250.00'),
                    'currency': 'LRD',
                },
            )

            # 3. Second Customer for rich historical activity
            grace_user, grace_created = User.objects.get_or_create(
                username='+231770000002',
                defaults={
                    'phone': '+231770000002',
                    'role': User.ROLE_CUSTOMER,
                },
            )
            if grace_created:
                grace_user.set_password('1234')
                grace_user.save()

            grace_customer, _ = Customer.objects.get_or_create(
                user=grace_user,
                defaults={
                    'name': 'Grace Kollie',
                    'mobile': '+231770000002',
                },
            )
            Wallet.objects.get_or_create(
                customer=grace_customer,
                defaults={
                    'wallet_id': 'WAL-DEMO-002',
                    'balance': Decimal('5750.00'),
                    'currency': 'LRD',
                },
            )

            # 4. Merchants
            merchants_spec = [
                ('mer_demo_001', 'Market Stall', Merchant.POS_ACTIVE),
                ('mer_demo_002', 'Monrovia Fresh Water', Merchant.POS_ACTIVE),
                ('mer_demo_003', 'Central Grocers', Merchant.POS_ACTIVE),
            ]
            merchants = {}
            for m_id, m_name, pos_status in merchants_spec:
                m_user, m_user_created = User.objects.get_or_create(
                    username=m_id,
                    defaults={'role': User.ROLE_MERCHANT},
                )
                if m_user_created:
                    m_user.set_password('1234')
                    m_user.save()

                merchant, _ = Merchant.objects.get_or_create(
                    merchant_id=m_id,
                    defaults={
                        'user': m_user,
                        'name': m_name,
                        'pos_status': pos_status,
                    },
                )
                merchants[m_id] = merchant

            # 5. Seed sample transactions only if none exist yet (idempotent)
            if not Transaction.objects.exists():
                # Demo Customer: 250 LRD Water -> Monrovia Fresh Water (LEDGER_POSTED -> leaves exact 10,000.00 LRD)
                t1 = initiate_customer_payment(
                    demo_customer, merchants['mer_demo_002'], Decimal('250.00'), Transaction.CATEGORY_WATER
                )
                simulate_payment_success(t1.transaction_id)

                # Create 1 sample settlement batch for mer_demo_002 from t1
                create_settlement_batches(merchant_identifier='mer_demo_002')

                # Demo Customer: 150 LRD Food -> Market Stall (FAILED)
                t2 = initiate_customer_payment(
                    demo_customer, merchants['mer_demo_001'], Decimal('150.00'), Transaction.CATEGORY_FOOD
                )
                simulate_payment_failure(t2.transaction_id, reason='Provider timeout during authorization')

                # Grace Kollie: 300 LRD Food -> Market Stall (LEDGER_POSTED, unsettled)
                t3 = initiate_customer_payment(
                    grace_customer, merchants['mer_demo_001'], Decimal('300.00'), Transaction.CATEGORY_FOOD
                )
                simulate_payment_success(t3.transaction_id)

                # Grace Kollie: 450 LRD Food -> Central Grocers (LEDGER_POSTED, unsettled)
                t4 = initiate_customer_payment(
                    grace_customer, merchants['mer_demo_003'], Decimal('450.00'), Transaction.CATEGORY_FOOD
                )
                simulate_payment_success(t4.transaction_id)

                # Grace Kollie: 200 LRD Water -> Monrovia Fresh Water (PROVIDER_PENDING)
                initiate_customer_payment(
                    grace_customer, merchants['mer_demo_002'], Decimal('200.00'), Transaction.CATEGORY_WATER
                )

                # Initial baseline reconciliation record
                run_reconciliation()

        demo_wallet.refresh_from_db()
        self.stdout.write(self.style.SUCCESS(
            f'Demo data seeded successfully. Demo customer balance: {demo_wallet.balance} {demo_wallet.currency}'
        ))

