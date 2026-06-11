import logging
import re

from django.template.loader import render_to_string

logger = logging.getLogger(__name__)


def generate_invoice_pdf(invoice) -> bytes | None:
    """Render the invoice HTML template and convert to PDF bytes.

    Returns None and logs the error if generation fails so the caller can
    decide whether to send the email without an attachment.
    """
    try:
        from weasyprint import HTML  # lazy import — only needed at call time

        html = render_to_string('billing/invoice.html', {'invoice': invoice})
        return HTML(string=html).write_pdf()
    except Exception:
        logger.exception('PDF generation failed for invoice %s', invoice.pk)
        return None


def invoice_filename(invoice) -> str:
    """Build a safe filename for the PDF attachment."""
    company = re.sub(r'[^\w]+', '_', invoice.company.name).strip('_')
    freelancer = re.sub(r'[^\w]+', '_', invoice.freelancer.name).strip('_')
    return f'invoice_{invoice.month:%Y-%m}_{company}_{freelancer}.pdf'
