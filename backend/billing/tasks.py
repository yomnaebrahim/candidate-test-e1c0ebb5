from celery import shared_task

from .emails import send_invoice_email


@shared_task(bind=True, max_retries=3)
def send_invoice_email_task(self, invoice_id: int) -> None:
    from .models import Invoice

    # Idempotency guard: if a previous task instance already sent this email
    # (e.g. a duplicate dispatched by retry_unsent_invoice_emails on a prior day),
    # skip rather than send again.
    if Invoice.objects.filter(pk=invoice_id, email_sent_at__isnull=False).exists():
        return

    success = send_invoice_email(invoice_id)
    if not success:
        # Exponential-ish backoff: 60s, 120s, 180s
        raise self.retry(countdown=60 * (self.request.retries + 1))


RETRY_SWEEP_LIMIT = 500


@shared_task
def retry_unsent_invoice_emails() -> None:
    from .models import Invoice

    # Cap per-sweep to avoid thundering-herd after a sustained SMTP outage.
    # Any invoices beyond the limit are picked up by the next daily run.
    invoice_ids = list(
        Invoice.objects.filter(email_sent_at=None)
        .values_list('id', flat=True)[:RETRY_SWEEP_LIMIT]
    )
    for invoice_id in invoice_ids:
        send_invoice_email_task.delay(invoice_id)
