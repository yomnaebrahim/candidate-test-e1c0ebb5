from django.db import models

from accounts.models import Company, Freelancer


class Contract(models.Model):
    class Status(models.TextChoices):
        ACTIVE = 'active', 'Active'
        CLOSED = 'closed', 'Closed'

    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='contracts')
    freelancer = models.ForeignKey(Freelancer, on_delete=models.CASCADE, related_name='contracts')
    daily_rate = models.DecimalField(max_digits=8, decimal_places=2)
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=10, choices=Status, default=Status.ACTIVE)

    def __str__(self):
        return f'{self.freelancer.name} @ {self.company.name} ({self.status})'


class TimesheetEntry(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        SUBMITTED = 'submitted', 'Submitted'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    contract = models.ForeignKey(Contract, on_delete=models.CASCADE, related_name='timesheet_entries')
    date = models.DateField()
    hours = models.DecimalField(max_digits=5, decimal_places=2)
    status = models.CharField(max_length=10, choices=Status, default=Status.DRAFT)
    rejection_reason = models.TextField(blank=True, null=True)

    class Meta:
        unique_together = ('contract', 'date')
        ordering = ['-date']

    def __str__(self):
        return f'{self.contract} — {self.date} ({self.hours}h, {self.status})'
