from django.contrib.auth.models import User
from django.db import models

from accounts.models import Company, Freelancer


class BillingRun(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='billing_runs')
    month = models.DateField(db_index=True)
    triggered_by = models.ForeignKey(
        User, on_delete=models.PROTECT, null=False, related_name='billing_runs'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    invoices_created = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'BillingRun {self.company.name} {self.month:%Y-%m}'


class Invoice(models.Model):
    billing_run = models.ForeignKey(BillingRun, on_delete=models.CASCADE, related_name='invoices')
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='invoices')
    freelancer = models.ForeignKey(Freelancer, on_delete=models.CASCADE, related_name='invoices')
    month = models.DateField(db_index=True)  # always first of month
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    email_sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('company', 'freelancer', 'month')
        ordering = ['-month']

    def __str__(self):
        return f'Invoice #{self.pk} {self.company.name} / {self.freelancer.name} {self.month:%Y-%m}'


class InvoiceLine(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name='lines')
    timesheet_entry = models.ForeignKey(
        'contracts.TimesheetEntry',
        on_delete=models.PROTECT,
        null=True,
        related_name='invoice_lines',
    )
    date = models.DateField()
    hours = models.DecimalField(max_digits=5, decimal_places=2)
    daily_rate = models.DecimalField(max_digits=8, decimal_places=2)
    amount = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        ordering = ['date']

    def __str__(self):
        return f'Line {self.date} {self.hours}h @ {self.daily_rate}'
