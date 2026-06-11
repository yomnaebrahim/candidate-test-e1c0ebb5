from decimal import Decimal

from django.db import transaction
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from contracts.models import TimesheetEntry

from .emails import send_invoice_email
from .models import BillingRun, Invoice, InvoiceLine
from .tasks import send_invoice_email_task
from core.pagination import OptionalPageNumberPagination
from core.permissions import IsCompanyAdmin, IsFreelancer
from core.utils import parse_month
from .serializers import InvoiceDetailSerializer, InvoiceListSerializer

DAILY_HOURS = 8


class BillingRunView(APIView):
    permission_classes = [IsCompanyAdmin]

    def post(self, request):
        month_str = (request.data or {}).get('month', '')
        try:
            month_date = parse_month(month_str)
        except (ValueError, AttributeError):
            return Response(
                {'error': 'Invalid or missing month. Expected format: YYYY-MM.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        company = request.user.company_admin.company

        with transaction.atomic():
            run = BillingRun.objects.create(
                company=company,
                month=month_date,
                triggered_by=request.user,
            )

            entries = (
                TimesheetEntry.objects.filter(
                    contract__company=company,
                    date__year=month_date.year,
                    date__month=month_date.month,
                    status=TimesheetEntry.Status.APPROVED,
                )
                .select_related('contract', 'contract__freelancer')
            )

            # Group entries by freelancer
            entries_by_freelancer: dict = {}
            for entry in entries:
                freelancer = entry.contract.freelancer
                entries_by_freelancer.setdefault(freelancer, []).append(entry)

            invoices_created = 0
            for freelancer, freelancer_entries in entries_by_freelancer.items():
                invoice, created = Invoice.objects.get_or_create(
                    company=company,
                    freelancer=freelancer,
                    month=month_date,
                    defaults={'billing_run': run, 'total_amount': Decimal('0')},
                )

                if created:
                    lines = []
                    total = Decimal('0')
                    for entry in freelancer_entries:
                        amount = (entry.hours / DAILY_HOURS) * entry.contract.daily_rate
                        lines.append(
                            InvoiceLine(
                                invoice=invoice,
                                timesheet_entry=entry,
                                date=entry.date,
                                hours=entry.hours,
                                daily_rate=entry.contract.daily_rate,
                                amount=amount,
                            )
                        )
                        total += amount

                    InvoiceLine.objects.bulk_create(lines)
                    invoice.total_amount = total
                    invoice.save(update_fields=['total_amount'])
                    invoices_created += 1

                    # Fire email only after the transaction commits successfully.
                    # If SMTP fails, the invoice row is already committed and
                    # email_sent_at stays None for later retry identification.
                    invoice_id = invoice.pk
                    transaction.on_commit(lambda _id=invoice_id: send_invoice_email_task.delay(_id))

            run.invoices_created = invoices_created
            run.save(update_fields=['invoices_created'])

        return Response({
            'run_id': run.pk,
            'invoices_generated': invoices_created,
            'status': 'completed',
        }, status=status.HTTP_201_CREATED)


class InvoiceListView(APIView):
    permission_classes = [IsAuthenticated, IsCompanyAdmin | IsFreelancer]

    def get(self, request):
        month_str = request.query_params.get('month', '')

        if hasattr(request.user, 'company_admin'):
            qs = Invoice.objects.filter(company=request.user.company_admin.company)
        else:
            qs = Invoice.objects.filter(freelancer=request.user.freelancer)

        if month_str:
            try:
                month_date = parse_month(month_str)
                qs = qs.filter(month=month_date)
            except (ValueError, AttributeError):
                return Response(
                    {'error': 'Invalid month format. Expected: YYYY-MM.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        qs = qs.select_related('company', 'freelancer')
        paginator = OptionalPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        if page is not None:
            return paginator.get_paginated_response(InvoiceListSerializer(page, many=True).data)
        return Response(InvoiceListSerializer(qs, many=True).data)


class InvoiceResendEmailView(APIView):
    permission_classes = [IsCompanyAdmin]

    def post(self, request, pk):
        try:
            invoice = Invoice.objects.select_related('company').get(pk=pk)
        except Invoice.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        if invoice.company != request.user.company_admin.company:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        sent = send_invoice_email(invoice.pk)
        if not sent:
            return Response(
                {'detail': 'Failed to send email. Check server logs.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        invoice.refresh_from_db(fields=['email_sent_at'])
        return Response({'email_sent_at': invoice.email_sent_at})


class InvoiceDetailView(APIView):
    permission_classes = [IsAuthenticated, IsCompanyAdmin | IsFreelancer]

    def get(self, request, pk):
        try:
            invoice = Invoice.objects.select_related(
                'company', 'freelancer__user'
            ).prefetch_related('lines').get(pk=pk)
        except Invoice.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        if hasattr(request.user, 'company_admin'):
            if invoice.company != request.user.company_admin.company:
                return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        else:
            if invoice.freelancer != request.user.freelancer:
                return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response(InvoiceDetailSerializer(invoice).data)
