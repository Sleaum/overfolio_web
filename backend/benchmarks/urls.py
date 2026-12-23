from django.urls import path

from .views import assets, benchmarks

urlpatterns = [
    path("", benchmarks),
    path("assets/", assets),
]
