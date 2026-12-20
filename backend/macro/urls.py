from django.urls import path

from .views import macro, markets

urlpatterns = [
    path("", macro),
    path("markets/", markets),
]
