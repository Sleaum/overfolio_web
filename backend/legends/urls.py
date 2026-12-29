from django.urls import path

from .views import legends

urlpatterns = [
    path("", legends),
]
