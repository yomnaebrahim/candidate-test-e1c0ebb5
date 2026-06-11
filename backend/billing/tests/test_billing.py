import datetime
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.contrib.auth.models import User
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from accounts.models import Company, CompanyAdmin, Freelancer
from billing.models import BillingRun, Invoice, InvoiceLine
from contracts.models import Contract, TimesheetEntry


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def northstar():
    return Company.objects.create(name='NorthStar', billing_email='billing@northstar.test')


@pytest.fixture
def meridian():
    return Company.objects.create(name='Meridian', billing_email='accounts@meridian.test')


@pytest.fixture
def admin_user(northstar):
    user = User.objects.create_user(username='admin@test.test', email='admin@test.test', password='x')
    CompanyAdmin.objects.create(user=user, company=northstar)
    return user


@pytest.fixture
def admin_client(admin_user):
    client = APIClient()
    token, _ = Token.objects.get_or_create(user=admin_user)
    client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
    return client


@pytest.fixture
def freelancer_user():
    user = User.objects.create_user(
        username='freelancer@test.test', email='freelancer@test.test', password='x'
    )
    Freelancer.objects.create(user=user, name='Test Freelancer')
    return user


@pytest.fixture
def freelancer_client(freelancer_user):
    client = APIClient()
    token, _ = Token.objects.get_or_create(user=freelancer_user)
    client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
    return client


@pytest.fixture
def active_contract(northstar, freelancer_user):
    return Contract.objects.create(
        company=northstar,
        freelancer=freelancer_user.freelancer,
        daily_rate=Decimal('600.00'),
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 12, 31),
        status='active',
    )


@pytest.fixture
def approved_entry(active_contract):
    return TimesheetEntry.objects.create(
        contract=active_contract,
        date=datetime.date(2026, 4, 7),
        hours=Decimal('8.0'),
        status='approved',
    )


@pytest.fixture
def second_approved_entry(active_contract):
    return TimesheetEntry.objects.create(
        contract=active_contract,
        date=datetime.date(2026, 4, 8),
        hours=Decimal('4.0'),
        status='approved',
    )


# ---------------------------------------------------------------------------
# POST /api/billing/runs/ — core billing logic
# ---------------------------------------------------------------------------

@pytest.mark.django_db
def test_billing_run_creates_invoice(admin_client, approved_entry):
    resp = admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    assert resp.status_code == 201
    assert resp.data['invoices_generated'] == 1
    assert resp.data['status'] == 'completed'
    assert Invoice.objects.count() == 1


@pytest.mark.django_db
def test_billing_run_calculates_amount_correctly(admin_client, approved_entry, second_approved_entry):
    # 8h entry: (8/8) * 600 = 600.00
    # 4h entry: (4/8) * 600 = 300.00
    # total: 900.00
    admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    invoice = Invoice.objects.get()
    assert invoice.total_amount == Decimal('900.00')
    assert InvoiceLine.objects.count() == 2


@pytest.mark.django_db
def test_billing_run_creates_line_snapshots(admin_client, approved_entry):
    admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    line = InvoiceLine.objects.get()
    assert line.date == approved_entry.date
    assert line.hours == approved_entry.hours
    assert line.daily_rate == active_contract_rate(approved_entry)
    assert line.timesheet_entry == approved_entry


def active_contract_rate(entry):
    return entry.contract.daily_rate


@pytest.mark.django_db
def test_billing_run_stores_billing_run_record(admin_client, approved_entry):
    resp = admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    run = BillingRun.objects.get()
    assert run.invoices_created == 1
    assert run.month == datetime.date(2026, 4, 1)
    assert resp.data['run_id'] == run.pk


@pytest.mark.django_db
def test_billing_run_skips_non_approved_entries(admin_client, active_contract):
    TimesheetEntry.objects.create(
        contract=active_contract, date=datetime.date(2026, 4, 1),
        hours=Decimal('8.0'), status='submitted',
    )
    TimesheetEntry.objects.create(
        contract=active_contract, date=datetime.date(2026, 4, 2),
        hours=Decimal('8.0'), status='draft',
    )
    TimesheetEntry.objects.create(
        contract=active_contract, date=datetime.date(2026, 4, 3),
        hours=Decimal('8.0'), status='rejected',
    )

    resp = admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    assert resp.data['invoices_generated'] == 0
    assert Invoice.objects.count() == 0


@pytest.mark.django_db
def test_billing_run_skips_other_months(admin_client, active_contract, approved_entry):
    # approved_entry is in April; run billing for May
    resp = admin_client.post('/api/billing/runs/', {'month': '2026-05'}, format='json')

    assert resp.data['invoices_generated'] == 0


# ---------------------------------------------------------------------------
# Idempotency
# ---------------------------------------------------------------------------

@pytest.mark.django_db
def test_billing_run_idempotent(admin_client, approved_entry):
    first = admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')
    second = admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    assert first.data['invoices_generated'] == 1
    assert second.data['invoices_generated'] == 0  # already existed, skipped
    assert Invoice.objects.count() == 1             # still only one invoice
    assert BillingRun.objects.count() == 2          # two run records though


@pytest.mark.django_db
def test_billing_run_idempotent_lines_not_duplicated(admin_client, approved_entry):
    admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')
    admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    assert InvoiceLine.objects.count() == 1


# ---------------------------------------------------------------------------
# Email behaviour
# ---------------------------------------------------------------------------

@pytest.mark.django_db(transaction=True)
def test_email_sent_to_both_recipients_after_billing_run(admin_client, approved_entry):
    from django.test import override_settings
    import django.core.mail

    with override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
        django.core.mail.outbox = []
        admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    assert len(django.core.mail.outbox) == 1
    recipients = django.core.mail.outbox[0].recipients()
    assert 'billing@northstar.test' in recipients
    assert 'freelancer@test.test' in recipients


@pytest.mark.django_db(transaction=True)
def test_email_failure_leaves_invoice_intact(admin_client, approved_entry):
    from django.test import override_settings

    with override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
        with patch('billing.emails.EmailMessage') as MockEmail:
            MockEmail.return_value.send.side_effect = Exception('SMTP down')
            admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    # Invoice is committed despite email failure
    assert Invoice.objects.count() == 1
    invoice = Invoice.objects.get()
    assert invoice.email_sent_at is None


@pytest.mark.django_db(transaction=True)
def test_email_sent_at_is_set_on_success(admin_client, approved_entry):
    from django.test import override_settings
    import django.core.mail

    with override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
        django.core.mail.outbox = []
        admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

    invoice = Invoice.objects.get()
    assert invoice.email_sent_at is not None


# ---------------------------------------------------------------------------
# Permissions — billing run
# ---------------------------------------------------------------------------

@pytest.mark.django_db
def test_billing_run_requires_auth(approved_entry):
    client = APIClient()
    resp = client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')
    assert resp.status_code == 401


@pytest.mark.django_db
def test_freelancer_cannot_trigger_billing_run(freelancer_client, approved_entry):
    resp = freelancer_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')
    assert resp.status_code == 403


@pytest.mark.django_db
def test_billing_run_rejects_invalid_month(admin_client):
    resp = admin_client.post('/api/billing/runs/', {'month': 'not-a-month'}, format='json')
    assert resp.status_code == 400


# ---------------------------------------------------------------------------
# Invoice list — GET /api/invoices/
# ---------------------------------------------------------------------------

@pytest.fixture
def existing_invoice(northstar, admin_user, freelancer_user, active_contract):
    """A pre-existing invoice (bypasses billing run)."""
    run = BillingRun.objects.create(
        company=northstar, month=datetime.date(2026, 4, 1), triggered_by=admin_user
    )
    return Invoice.objects.create(
        billing_run=run,
        company=northstar,
        freelancer=freelancer_user.freelancer,
        month=datetime.date(2026, 4, 1),
        total_amount=Decimal('600.00'),
    )


@pytest.mark.django_db
def test_invoice_list_requires_auth(existing_invoice):
    resp = APIClient().get('/api/invoices/?month=2026-04')
    assert resp.status_code == 401


@pytest.mark.django_db
def test_admin_sees_own_company_invoices(admin_client, existing_invoice):
    resp = admin_client.get('/api/invoices/?month=2026-04')
    assert resp.status_code == 200
    assert len(resp.data) == 1
    assert resp.data[0]['id'] == existing_invoice.pk


@pytest.mark.django_db
def test_admin_does_not_see_other_company_invoices(admin_client, admin_user, meridian, freelancer_user):
    run = BillingRun.objects.create(
        company=meridian, month=datetime.date(2026, 4, 1), triggered_by=admin_user
    )
    other_invoice = Invoice.objects.create(
        billing_run=run,
        company=meridian,
        freelancer=freelancer_user.freelancer,
        month=datetime.date(2026, 4, 1),
        total_amount=Decimal('700.00'),
    )
    resp = admin_client.get('/api/invoices/?month=2026-04')
    assert resp.status_code == 200
    ids = [i['id'] for i in resp.data]
    assert other_invoice.pk not in ids


@pytest.mark.django_db
def test_freelancer_sees_own_invoices(freelancer_client, existing_invoice):
    resp = freelancer_client.get('/api/invoices/?month=2026-04')
    assert resp.status_code == 200
    assert len(resp.data) == 1
    assert resp.data[0]['id'] == existing_invoice.pk


@pytest.mark.django_db
def test_freelancer_does_not_see_other_freelancers_invoices(
    admin_client, admin_user, northstar, active_contract
):
    other_user = User.objects.create_user(username='other@test.test', email='other@test.test', password='x')
    other_freelancer = Freelancer.objects.create(user=other_user, name='Other')
    other_client = APIClient()
    token, _ = Token.objects.get_or_create(user=other_user)
    other_client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

    run = BillingRun.objects.create(
        company=northstar, month=datetime.date(2026, 4, 1), triggered_by=admin_user
    )
    Invoice.objects.create(
        billing_run=run,
        company=northstar,
        freelancer=active_contract.freelancer,
        month=datetime.date(2026, 4, 1),
        total_amount=Decimal('600.00'),
    )

    resp = other_client.get('/api/invoices/?month=2026-04')
    assert resp.status_code == 200
    assert resp.data == []


@pytest.mark.django_db
def test_invoice_list_month_filter(admin_client, admin_user, northstar, freelancer_user):
    run = BillingRun.objects.create(
        company=northstar, month=datetime.date(2026, 4, 1), triggered_by=admin_user
    )
    april_invoice = Invoice.objects.create(
        billing_run=run, company=northstar, freelancer=freelancer_user.freelancer,
        month=datetime.date(2026, 4, 1), total_amount=Decimal('600.00'),
    )
    run2 = BillingRun.objects.create(
        company=northstar, month=datetime.date(2026, 5, 1), triggered_by=admin_user
    )
    Invoice.objects.create(
        billing_run=run2, company=northstar, freelancer=freelancer_user.freelancer,
        month=datetime.date(2026, 5, 1), total_amount=Decimal('300.00'),
    )

    resp = admin_client.get('/api/invoices/?month=2026-04')
    assert resp.status_code == 200
    assert len(resp.data) == 1
    assert resp.data[0]['id'] == april_invoice.pk


# ---------------------------------------------------------------------------
# Invoice detail — GET /api/invoices/<pk>/
# ---------------------------------------------------------------------------

@pytest.mark.django_db
def test_invoice_detail_returns_lines(admin_client, existing_invoice, approved_entry):
    InvoiceLine.objects.create(
        invoice=existing_invoice,
        timesheet_entry=approved_entry,
        date=approved_entry.date,
        hours=approved_entry.hours,
        daily_rate=Decimal('600.00'),
        amount=Decimal('600.00'),
    )
    resp = admin_client.get(f'/api/invoices/{existing_invoice.pk}/')
    assert resp.status_code == 200
    assert len(resp.data['lines']) == 1
    assert resp.data['total_amount'] == '600.00'


@pytest.mark.django_db
def test_invoice_detail_not_found(admin_client):
    resp = admin_client.get('/api/invoices/99999/')
    assert resp.status_code == 404


@pytest.mark.django_db
def test_admin_cannot_see_other_company_invoice_detail(admin_client, admin_user, meridian, freelancer_user):
    run = BillingRun.objects.create(
        company=meridian, month=datetime.date(2026, 4, 1), triggered_by=admin_user
    )
    other_invoice = Invoice.objects.create(
        billing_run=run,
        company=meridian,
        freelancer=freelancer_user.freelancer,
        month=datetime.date(2026, 4, 1),
        total_amount=Decimal('700.00'),
    )
    resp = admin_client.get(f'/api/invoices/{other_invoice.pk}/')
    assert resp.status_code == 404


# ---------------------------------------------------------------------------
# Task idempotency — duplicate dispatch protection
# ---------------------------------------------------------------------------

@pytest.mark.django_db
def test_send_invoice_email_task_skips_already_sent_invoice(existing_invoice):
    from django.utils import timezone
    from billing.tasks import send_invoice_email_task

    existing_invoice.email_sent_at = timezone.now()
    existing_invoice.save(update_fields=['email_sent_at'])

    with patch('billing.emails.EmailMessage') as MockEmail:
        send_invoice_email_task(existing_invoice.pk)

    MockEmail.assert_not_called()


@pytest.mark.django_db(transaction=True)
def test_duplicate_task_dispatch_sends_email_once(admin_client, approved_entry):
    from django.test import override_settings
    from billing.tasks import send_invoice_email_task
    import django.core.mail

    with override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
        django.core.mail.outbox = []
        admin_client.post('/api/billing/runs/', {'month': '2026-04'}, format='json')

        # Simulate beat dispatching the task again for the same invoice
        invoice = Invoice.objects.get()
        send_invoice_email_task(invoice.pk)

    # Email sent exactly once despite two task invocations
    assert len(django.core.mail.outbox) == 1


# ---------------------------------------------------------------------------
# POST /api/invoices/<pk>/resend-email/
# ---------------------------------------------------------------------------

@pytest.mark.django_db(transaction=True)
def test_resend_email_sends_email(admin_client, existing_invoice):
    from django.test import override_settings
    import django.core.mail

    with override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
        django.core.mail.outbox = []
        resp = admin_client.post(f'/api/invoices/{existing_invoice.pk}/resend-email/')

    assert resp.status_code == 200
    assert resp.data['email_sent_at'] is not None
    assert len(django.core.mail.outbox) == 1


@pytest.mark.django_db(transaction=True)
def test_resend_email_updates_email_sent_at(admin_client, existing_invoice):
    from django.test import override_settings
    import django.core.mail

    assert existing_invoice.email_sent_at is None
    with override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend'):
        django.core.mail.outbox = []
        admin_client.post(f'/api/invoices/{existing_invoice.pk}/resend-email/')

    existing_invoice.refresh_from_db()
    assert existing_invoice.email_sent_at is not None


@pytest.mark.django_db
def test_resend_email_returns_502_on_smtp_failure(admin_client, existing_invoice):
    with patch('billing.emails.EmailMessage') as MockEmail:
        MockEmail.return_value.send.side_effect = Exception('SMTP down')
        resp = admin_client.post(f'/api/invoices/{existing_invoice.pk}/resend-email/')

    assert resp.status_code == 502


@pytest.mark.django_db
def test_resend_email_requires_company_admin(freelancer_client, existing_invoice):
    resp = freelancer_client.post(f'/api/invoices/{existing_invoice.pk}/resend-email/')
    assert resp.status_code == 403


@pytest.mark.django_db
def test_resend_email_not_found_for_other_company(admin_client, admin_user, meridian, freelancer_user):
    run = BillingRun.objects.create(
        company=meridian, month=datetime.date(2026, 4, 1), triggered_by=admin_user
    )
    other_invoice = Invoice.objects.create(
        billing_run=run, company=meridian, freelancer=freelancer_user.freelancer,
        month=datetime.date(2026, 4, 1), total_amount=Decimal('700.00'),
    )
    resp = admin_client.post(f'/api/invoices/{other_invoice.pk}/resend-email/')
    assert resp.status_code == 404


@pytest.mark.django_db
def test_freelancer_cannot_see_another_freelancers_invoice_detail(
    freelancer_client, admin_user, northstar, freelancer_user
):
    other_user = User.objects.create_user(username='other2@test.test', email='other2@test.test', password='x')
    other_freelancer = Freelancer.objects.create(user=other_user, name='Other2')
    Contract.objects.create(
        company=northstar, freelancer=other_freelancer,
        daily_rate=Decimal('500.00'),
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 12, 31),
        status='active',
    )
    run = BillingRun.objects.create(
        company=northstar, month=datetime.date(2026, 4, 1), triggered_by=admin_user
    )
    other_invoice = Invoice.objects.create(
        billing_run=run,
        company=northstar,
        freelancer=other_freelancer,
        month=datetime.date(2026, 4, 1),
        total_amount=Decimal('500.00'),
    )
    resp = freelancer_client.get(f'/api/invoices/{other_invoice.pk}/')
    assert resp.status_code == 404
