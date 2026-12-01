from django.contrib.auth import get_user_model
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    profile = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'phone', 'role', 'profile']

    def get_profile(self, obj):
        if obj.role == User.ROLE_CUSTOMER and hasattr(obj, 'customer_profile'):
            customer = obj.customer_profile
            wallet = getattr(customer, 'wallet', None)
            return {
                'id': customer.id,
                'name': customer.name,
                'mobile': customer.mobile,
                'wallet_id': wallet.wallet_id if wallet else None,
            }
        if obj.role == User.ROLE_MERCHANT and hasattr(obj, 'merchant_profile'):
            merchant = obj.merchant_profile
            return {
                'id': merchant.id,
                'merchant_id': merchant.merchant_id,
                'name': merchant.name,
                'pos_status': merchant.pos_status,
            }
        if obj.role == User.ROLE_ADMIN:
            return {
                'name': obj.get_full_name() or obj.username,
                'username': obj.username,
            }
        return None


class LoginSerializer(serializers.Serializer):
    role = serializers.ChoiceField(
        choices=[User.ROLE_CUSTOMER, User.ROLE_MERCHANT, User.ROLE_ADMIN],
        required=False,
    )
    identifier = serializers.CharField(required=False, allow_blank=False)
    username = serializers.CharField(required=False, allow_blank=False)
    mobile = serializers.CharField(required=False, allow_blank=False)
    merchant_id = serializers.CharField(required=False, allow_blank=False)
    password = serializers.CharField(required=False, allow_blank=False, write_only=True)
    pin = serializers.CharField(required=False, allow_blank=False, write_only=True)

    def validate(self, attrs):
        role = attrs.get('role')
        secret = attrs.get('password') or attrs.get('pin')
        identifier = (
            attrs.get('identifier')
            or attrs.get('mobile')
            or attrs.get('merchant_id')
            or attrs.get('username')
        )

        if not identifier:
            raise serializers.ValidationError({'identifier': 'Login identifier is required.'})
        if not secret:
            raise serializers.ValidationError({'password': 'Password or PIN is required.'})

        identifier = identifier.strip()
        user = None

        if role == User.ROLE_CUSTOMER:
            user = User.objects.filter(role=User.ROLE_CUSTOMER, phone=identifier).first()
            if not user:
                user = User.objects.filter(
                    role=User.ROLE_CUSTOMER, customer_profile__mobile=identifier
                ).first()
        elif role == User.ROLE_MERCHANT:
            user = User.objects.filter(
                role=User.ROLE_MERCHANT, merchant_profile__merchant_id=identifier
            ).first()
            if not user:
                user = User.objects.filter(role=User.ROLE_MERCHANT, username=identifier).first()
        elif role == User.ROLE_ADMIN:
            user = User.objects.filter(role=User.ROLE_ADMIN, username=identifier).first()
        else:
            user = (
                User.objects.filter(username=identifier).first()
                or User.objects.filter(phone=identifier).first()
                or User.objects.filter(merchant_profile__merchant_id=identifier).first()
            )

        if not user or not user.is_active or not user.check_password(secret):
            raise serializers.ValidationError({'detail': 'Invalid credentials.'})

        attrs['user'] = user
        return attrs

