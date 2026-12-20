from django.urls import path

from .views import macro

urlpatterns = [
    path("", macro),
]
