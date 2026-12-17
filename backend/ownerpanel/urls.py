from django.urls import path

from . import views

urlpatterns = [
    path("summary/", views.summary),
    path("accounts/", views.accounts),
    path("charts/", views.charts),
    path("pages/", views.pages),
]
