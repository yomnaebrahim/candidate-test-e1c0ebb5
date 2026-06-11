import datetime
from decimal import Decimal

import pytest

from contracts.models import TimesheetEntry


@pytest.mark.django_db
def test_bulk_approve(admin_client, submitted_entry):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 200
    assert resp.data['updated'] == 1
    submitted_entry.refresh_from_db()
    assert submitted_entry.status == 'approved'


@pytest.mark.django_db
def test_bulk_approve_multiple(admin_client, active_contract):
    e1 = TimesheetEntry.objects.create(
        contract=active_contract, date=datetime.date(2026, 5, 1),
        hours=Decimal('8.0'), status='submitted',
    )
    e2 = TimesheetEntry.objects.create(
        contract=active_contract, date=datetime.date(2026, 5, 2),
        hours=Decimal('6.0'), status='submitted',
    )
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [e1.id, e2.id],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 200
    assert resp.data['updated'] == 2
    assert resp.data['total'] == 2
    e1.refresh_from_db()
    e2.refresh_from_db()
    assert e1.status == 'approved'
    assert e2.status == 'approved'


@pytest.mark.django_db
def test_bulk_reject_with_reason(admin_client, submitted_entry):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'rejected',
        'rejection_reason': 'Does not match agreed scope.',
    }, format='json')
    assert resp.status_code == 200
    assert resp.data['updated'] == 1
    submitted_entry.refresh_from_db()
    assert submitted_entry.status == 'rejected'
    assert submitted_entry.rejection_reason == 'Does not match agreed scope.'


@pytest.mark.django_db
def test_bulk_reject_requires_reason(admin_client, submitted_entry):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'rejected',
    }, format='json')
    assert resp.status_code == 400
    assert 'rejection_reason' in resp.data


@pytest.mark.django_db
def test_bulk_reject_empty_reason_returns_400(admin_client, submitted_entry):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'rejected',
        'rejection_reason': '',
    }, format='json')
    assert resp.status_code == 400
    assert 'rejection_reason' in resp.data


@pytest.mark.django_db
def test_bulk_update_invalid_status(admin_client, submitted_entry):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'pending',
    }, format='json')
    assert resp.status_code == 400
    assert 'status' in resp.data


@pytest.mark.django_db
def test_bulk_update_missing_ids(admin_client):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 400
    assert 'ids' in resp.data


@pytest.mark.django_db
def test_bulk_update_empty_ids_list(admin_client):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 400
    assert 'ids' in resp.data


@pytest.mark.django_db
def test_bulk_update_requires_auth(api_client, submitted_entry):
    resp = api_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 401


@pytest.mark.django_db
def test_freelancer_cannot_bulk_update(freelancer_client, submitted_entry):
    resp = freelancer_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 403


@pytest.mark.django_db
def test_bulk_update_silently_ignores_other_company_entries(admin_client, other_contract):
    """IDs belonging to another company are filtered out — not an error, just not updated."""
    other_entry = TimesheetEntry.objects.create(
        contract=other_contract,
        date=datetime.date(2026, 4, 1),
        hours=Decimal('8.0'),
        status='submitted',
    )
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [other_entry.id],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 200
    assert resp.data['updated'] == 0
    other_entry.refresh_from_db()
    assert other_entry.status == 'submitted'


@pytest.mark.django_db
def test_bulk_update_only_updates_submitted_entries(admin_client, active_contract):
    """Already-approved entries in the id list are not re-processed."""
    already_approved = TimesheetEntry.objects.create(
        contract=active_contract,
        date=datetime.date(2026, 5, 3),
        hours=Decimal('8.0'),
        status='approved',
    )
    submitted = TimesheetEntry.objects.create(
        contract=active_contract,
        date=datetime.date(2026, 5, 4),
        hours=Decimal('8.0'),
        status='submitted',
    )
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [already_approved.id, submitted.id],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 200
    assert resp.data['updated'] == 1
    assert resp.data['total'] == 2


@pytest.mark.django_db
def test_bulk_update_response_shape(admin_client, submitted_entry):
    resp = admin_client.post('/api/timesheets/bulk-update/', {
        'ids': [submitted_entry.id],
        'status': 'approved',
    }, format='json')
    assert resp.status_code == 200
    assert set(resp.data.keys()) == {'updated', 'total'}
