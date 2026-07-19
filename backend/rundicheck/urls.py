from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse


def api_root(_request):
    return JsonResponse({
        'name': 'RundiCheck API',
        'endpoints': {
            'users': '/api/users/',
            'attendance': '/api/attendance/',
            'auth': '/api/auth/',
        },
    })

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', api_root),
    path('api/users/', include('apps.users.urls')),
    path('api/attendance/', include('apps.attendance.urls')),
    path('api/auth/', include('apps.users.auth_urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
