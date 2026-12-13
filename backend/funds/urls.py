from django.urls import path

from .views import funds, refresh

urlpatterns = [
    path("", funds),
    path("refresh/", refresh),
]
