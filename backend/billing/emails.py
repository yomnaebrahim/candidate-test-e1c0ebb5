import logging

from django.conf import settings
from django.core.mail import EmailMessage
from django.utils import timezone

from .pdf import generate_invoice_pdf, invoice_filename

logger = logging.getLogger(__name__)


def send_invoice_email(invoice_id: int) -> bool:
    from .models import Invoice

    try:
        invoice = Invoice.objects.select_related(
            'company', 'freelancer__user'
        ).prefetch_related('lines').get(pk=invoice_id)
    except Invoice.DoesNotExist:
        logger.error('send_invoice_email: invoice %s not found', invoice_id)
        return False

    month_label = invoice.month.strftime('%B %Y')
    lines_text = '\n'.join(
        f'  {line.date}  {line.hours}h  @  £{line.daily_rate}/day  =  £{line.amount}'
        for line in invoice.lines.all()
    )
    body = (
        f'Company:    {invoice.company.name}\n'
        f'Period:     {month_label}\n'
        f'Freelancer: {invoice.freelancer.name}\n'
        f'\nTotal: £{invoice.total_amount}\n'
        f'\nLine items:\n{lines_text}\n'
    )

    recipients = [invoice.company.billing_email]
    if invoice.freelancer.user.email:
        recipients.append(invoice.freelancer.user.email)

    try:
        email = EmailMessage(
            subject=f'Invoice {invoice.company.name} — {month_label} - {invoice.freelancer.name}',
            body=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=recipients,
        )

        pdf = generate_invoice_pdf(invoice)
        if pdf:
            email.attach(invoice_filename(invoice), pdf, 'application/pdf')
        else:
            logger.warning('Sending invoice %s email without PDF attachment', invoice_id)

        email.send(fail_silently=False)
        Invoice.objects.filter(pk=invoice_id).update(email_sent_at=timezone.now())
        return True
    except Exception:
        logger.exception('Failed to send invoice email for invoice %s', invoice_id)
        return False
