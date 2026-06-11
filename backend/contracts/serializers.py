from django.utils import timezone
from rest_framework import serializers

from accounts.serializers import CompanySerializer, FreelancerSerializer
from .models import Contract, TimesheetEntry


class ContractSerializer(serializers.ModelSerializer):
    company = CompanySerializer(read_only=True)
    freelancer = FreelancerSerializer(read_only=True)

    class Meta:
        model = Contract
        fields = ['id', 'company', 'freelancer', 'daily_rate', 'start_date', 'end_date', 'status']


class ContractCreateSerializer(serializers.ModelSerializer):
    """Write-only serialiser for manually creating a contract.

    The company is supplied by the view (the admin's own company), so it is
    not accepted from the client. Reads still go through ContractSerializer.
    """

    class Meta:
        model = Contract
        fields = ['freelancer', 'daily_rate', 'start_date', 'end_date', 'status']

    def validate(self, attrs):
        if attrs['end_date'] < attrs['start_date']:
            raise serializers.ValidationError(
                {'end_date': 'End date must be on or after the start date.'}
            )
        return attrs


class TimesheetEntrySerializer(serializers.ModelSerializer):
    # TODO: move validation logic (rejection_reason check) out of the view and into validate() here
    contract_id = serializers.IntegerField(read_only=True)  # redundant: 'contract' already exposes the FK id
    contract_detail = ContractSerializer(source='contract', read_only=True)

    class Meta:
        model = TimesheetEntry
        fields = ['id', 'contract', 'contract_id', 'contract_detail', 'date', 'hours', 'status', 'rejection_reason']
        read_only_fields = ['id', 'contract_id', 'contract_detail']

    def validate_date(self, value):
        if value > timezone.now().date():
            raise serializers.ValidationError('Cannot log hours for a future date.')
        return value

    def validate_hours(self, value):
        if value <= 0 or value > 24:
            raise serializers.ValidationError('Hours must be between 0 and 24.')
        return value
