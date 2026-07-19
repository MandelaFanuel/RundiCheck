from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from apps.users.models import User
from apps.attendance.models import AttendanceRecord

class AttendanceAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='testuser',
            password='testpassword'
        )
        self.client.login(username='testuser', password='testpassword')
        self.attendance_url = reverse('attendance-list')

    def test_create_attendance_record(self):
        data = {
            'user': self.user.id,
            'date': '2023-10-01',
            'status': 'present'
        }
        response = self.client.post(self.attendance_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(AttendanceRecord.objects.count(), 1)
        self.assertEqual(AttendanceRecord.objects.get().status, 'present')

    def test_get_attendance_records(self):
        AttendanceRecord.objects.create(user=self.user, date='2023-10-01', status='present')
        response = self.client.get(self.attendance_url, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

    def test_create_attendance_record_unauthenticated(self):
        self.client.logout()
        data = {
            'user': self.user.id,
            'date': '2023-10-01',
            'status': 'present'
        }
        response = self.client.post(self.attendance_url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)