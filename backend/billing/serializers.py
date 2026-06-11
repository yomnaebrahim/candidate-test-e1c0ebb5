from rest_framework import serializers

from .models import Invoice, InvoiceLine


class InvoiceLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceLine
        fields = ['id', 'date', 'hours', 'daily_rate', 'amount']


class InvoiceListSerializer(serializers.ModelSerializer):
    month = serializers.SerializerMethodField()
    company_name = serializers.CharField(source='company.name')
    freelancer_name = serializers.CharField(source='freelancer.name')

    class Meta:
        model = Invoice
        fields = ['id', 'month', 'company_name', 'freelancer_name', 'total_amount', 'email_sent_at', 'created_at']

    def get_month(self, obj) -> str:
        return obj.month.strftime('%Y-%m')


class InvoiceDetailSerializer(InvoiceListSerializer):
    lines = InvoiceLineSerializer(many=True)

    class Meta(InvoiceListSerializer.Meta):
        fields = InvoiceListSerializer.Meta.fields + ['lines']
