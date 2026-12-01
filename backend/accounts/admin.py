from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('username', 'phone', 'role', 'is_active')
    fieldsets = BaseUserAdmin.fieldsets + (
        ('Wallet Simulator', {'fields': ('phone', 'role')}),
    )

