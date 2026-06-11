from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.pagination import OptionalPageNumberPagination
from core.permissions import IsCompanyAdmin, IsFreelancer
from .models import Contract, TimesheetEntry
from .serializers import (
    ContractCreateSerializer,
    ContractSerializer,
    TimesheetEntrySerializer,
)


class ContractListView(APIView):
    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsCompanyAdmin()]
        return [IsAuthenticated()]

    def get(self, request):
        qs = self._get_queryset(request.user)
        return Response(ContractSerializer(qs, many=True).data)

    def post(self, request):
        # Manual contract creation — primarily a convenience for walking through
        # the app by hand. A company admin creates contracts for their own company;
        # the company is taken from the admin, never trusted from the request body.

        serializer = ContractCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        contract = serializer.save(company=request.user.company_admin.company)
        return Response(ContractSerializer(contract).data, status=status.HTTP_201_CREATED)

    def _get_queryset(self, user):
        if hasattr(user, 'company_admin'):
            return Contract.objects.filter(
                company=user.company_admin.company
            ).select_related('company', 'freelancer')
        if hasattr(user, 'freelancer'):
            return Contract.objects.filter(
                freelancer=user.freelancer
            ).select_related('company', 'freelancer')
        return Contract.objects.none()


class ContractDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        # Fetch the contract and verify the current user should be able to see it.
        # Company admins see contracts belonging to their company; freelancers see their own.
        # Note: this permission check and the queryset construction are both inline here.
        # TODO: extract permission checking into a reusable mixin or policy object
        user = request.user

        if hasattr(user, 'company_admin'):
            try:
                contract = Contract.objects.select_related('company', 'freelancer').get(
                    pk=pk, company=user.company_admin.company
                )
            except Contract.DoesNotExist:
                return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        elif hasattr(user, 'freelancer'):
            try:
                contract = Contract.objects.select_related('company', 'freelancer').get(
                    pk=pk, freelancer=user.freelancer
                )
            except Contract.DoesNotExist:
                return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        else:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response(ContractSerializer(contract).data)


class TimesheetListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsFreelancer()]
        return [IsAuthenticated()]

    def get(self, request):
        user = request.user

        if hasattr(user, 'company_admin'):
            qs = TimesheetEntry.objects.filter(
                contract__company=user.company_admin.company
            ).select_related('contract__company', 'contract__freelancer')
        elif hasattr(user, 'freelancer'):
            qs = TimesheetEntry.objects.filter(
                contract__freelancer=user.freelancer
            ).select_related('contract__company', 'contract__freelancer')
        else:
            qs = TimesheetEntry.objects.none()

        # Filter by status query param
        status_param = request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)

        # TODO: move filter logic to a proper FilterSet class when we add django-filter
        contract_params = request.query_params.getlist('contract')
        if contract_params:
            try:
                contract_ids = [int(p) for p in contract_params]
            except ValueError:
                return Response({'contract': 'Filter values must be integers.'}, status=status.HTTP_400_BAD_REQUEST)
            qs = qs.filter(contract_id__in=contract_ids)

        freelancer_params = request.query_params.getlist('freelancer')
        if freelancer_params:
            try:
                freelancer_ids = [int(p) for p in freelancer_params]
            except ValueError:
                return Response({'freelancer': 'Filter values must be integers.'}, status=status.HTTP_400_BAD_REQUEST)
            qs = qs.filter(contract__freelancer_id__in=freelancer_ids)

        date_from_param = request.query_params.get('date_from')
        if date_from_param:
            qs = qs.filter(date__gte=date_from_param)

        date_to_param = request.query_params.get('date_to')
        if date_to_param:
            qs = qs.filter(date__lte=date_to_param)

        paginator = OptionalPageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        if page is not None:
            return paginator.get_paginated_response(TimesheetEntrySerializer(page, many=True).data)
        return Response(TimesheetEntrySerializer(qs, many=True).data)

    def post(self, request):
        serializer = TimesheetEntrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        contract_id = request.data.get('contract')
        try:
            contract = Contract.objects.get(pk=contract_id, freelancer=request.user.freelancer)
        except Contract.DoesNotExist:
            return Response({'contract': 'Invalid contract.'}, status=status.HTTP_400_BAD_REQUEST)

        entry = serializer.save(contract=contract, status=TimesheetEntry.Status.SUBMITTED)
        return Response(TimesheetEntrySerializer(entry).data, status=status.HTTP_201_CREATED)


class TimesheetDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        user = request.user

        if hasattr(user, 'company_admin'):
            try:
                entry = TimesheetEntry.objects.select_related(
                    'contract__company', 'contract__freelancer'
                ).get(pk=pk, contract__company=user.company_admin.company)
            except TimesheetEntry.DoesNotExist:
                return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        elif hasattr(user, 'freelancer'):
            try:
                entry = TimesheetEntry.objects.select_related(
                    'contract__company', 'contract__freelancer'
                ).get(pk=pk, contract__freelancer=user.freelancer)
            except TimesheetEntry.DoesNotExist:
                return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        else:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        if hasattr(user, 'freelancer') and 'status' in request.data:
            return Response(
                {'status': 'Freelancers cannot change the status of an entry.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        new_status = request.data.get('status')
        rejection_reason = request.data.get('rejection_reason')

        if new_status == TimesheetEntry.Status.REJECTED and not rejection_reason:
            return Response(
                {'rejection_reason': 'This field is required when rejecting an entry.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = TimesheetEntrySerializer(entry, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        save_kwargs = {}
        if new_status == TimesheetEntry.Status.APPROVED:
            save_kwargs['rejection_reason'] = ''
        serializer.save(**save_kwargs)
        return Response(serializer.data)


class TimesheetBulkUpdateView(APIView):
    permission_classes = [IsCompanyAdmin]

    def post(self, request):
        ids = request.data.get('ids', [])
        new_status = request.data.get('status')
        rejection_reason = request.data.get('rejection_reason', '')

        if not ids or not isinstance(ids, list):
            return Response({'ids': 'A non-empty list of IDs is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if new_status not in (TimesheetEntry.Status.APPROVED, TimesheetEntry.Status.REJECTED):
            return Response({'status': 'Must be "approved" or "rejected".'}, status=status.HTTP_400_BAD_REQUEST)

        if new_status == TimesheetEntry.Status.REJECTED and not rejection_reason:
            return Response(
                {'rejection_reason': 'This field is required when rejecting entries.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        qs = TimesheetEntry.objects.filter(
            pk__in=ids,
            contract__company=request.user.company_admin.company,
            status=TimesheetEntry.Status.SUBMITTED,
        )

        update_kwargs = {'status': new_status}
        if new_status == TimesheetEntry.Status.REJECTED:
            update_kwargs['rejection_reason'] = rejection_reason
        else:
            update_kwargs['rejection_reason'] = ''

        updated_count = qs.update(**update_kwargs)

        return Response({'updated': updated_count, 'total': len(ids)})
