import axios from 'axios';

const getApiBaseUrl = () => {
    const configuredUrl = process.env.REACT_APP_API_URL || '';
    const browserHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const isLocalBrowser = ['localhost', '127.0.0.1', '::1'].includes(browserHost);

    if (configuredUrl) {
        try {
            const parsed = new URL(configuredUrl);
            if (['localhost', '127.0.0.1', '::1'].includes(parsed.hostname) && !isLocalBrowser) {
                return `http://${browserHost}:8000/api/`;
            }
            return configuredUrl;
        } catch {
            return configuredUrl;
        }
    }

    return `http://${isLocalBrowser ? 'localhost' : browserHost}:8000/api/`;
};

const api = axios.create({
    baseURL: getApiBaseUrl(),
    headers: {
        'Content-Type': 'application/json',
    },
});

// Intercepteur pour ajouter le token
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Token ${token}`;
    }
    if (config.data instanceof FormData) {
        delete config.headers['Content-Type'];
    }
    return config;
});

// Intercepteur pour gérer les erreurs
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

// ============================================
// USER AUTHENTICATION
// ============================================
export const login = async (credentials: { email: string; password: string }) => {
    const { email, password } = credentials;
    const username = email;
    const response = await api.post('/auth/login/', { username, password });
    if (response.data.token) {
        localStorage.setItem('token', response.data.token);
        if (response.data.user) {
            localStorage.setItem('user', JSON.stringify(response.data.user));
        }
    }
    return response.data;
};

export const logout = async () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    const response = await api.post('/auth/logout/');
    return response.data;
};

export const checkAuth = async () => {
    const response = await api.get('/auth/check/');
    return response.data;
};

// ============================================
// EMPLOYEE MANAGEMENT
// ============================================
export const fetchEmployees = async () => {
    const response = await api.get('/users/');
    return response.data;
};

export const fetchEmployee = async (id: string) => {
    const response = await api.get(`/users/${id}/`);
    return response.data;
};

export const createEmployee = async (employeeData: any) => {
    const response = await api.post('/users/', employeeData);
    return response.data;
};

export const updateEmployee = async (id: string, employeeData: any) => {
    const response = await api.put(`/users/${id}/`, employeeData);
    return response.data;
};

export const deleteEmployee = async (id: string) => {
    const response = await api.delete(`/users/${id}/`);
    return response.data;
};

export const banEmployee = async (id: string) => {
    const response = await api.post(`/users/${id}/ban/`);
    return response.data;
};

export const unbanEmployee = async (id: string) => {
    const response = await api.post(`/users/${id}/unban/`);
    return response.data;
};

export const fetchEmployeeWarnings = async (id: string) => {
    const response = await api.get(`/users/${id}/warnings/`);
    return response.data;
};

export const createEmployeeWarning = async (id: string, data: { subject: string; message: string }) => {
    const response = await api.post(`/users/${id}/warnings/`, data);
    return response.data;
};

export const respondEmployeeWarning = async (employeeId: string, warningId: string, responseText: string) => {
    const response = await api.post(`/users/${employeeId}/warnings/${warningId}/respond/`, { response: responseText });
    return response.data;
};

export const getWarningMessages = async (employeeId: string, warningId: string) => {
    const response = await api.get(`/users/${employeeId}/warnings/${warningId}/messages/`);
    return response.data;
};

export const sendWarningMessage = async (employeeId: string, warningId: string, body: string) => {
    const response = await api.post(`/users/${employeeId}/warnings/${warningId}/messages/`, { body });
    return response.data;
};

export const getCurrentUserProfile = async () => {
    const response = await api.get('/users/profile/');
    return response.data;
};

export const updateUserProfile = async (profileData: any) => {
    const response = await api.patch('/users/profile/', profileData);
    return response.data;
};

// ============================================
// ATTENDANCE MANAGEMENT
// ============================================
export const fetchAttendanceRecords = async (params?: any) => {
    const response = await api.get('/attendance/', { params });
    return response.data;
};

export const fetchAttendanceData = fetchAttendanceRecords;

export const fetchAttendanceRecord = async (id: string) => {
    const response = await api.get(`/attendance/${id}/`);
    return response.data;
};

export const createAttendanceRecord = async (attendanceData: any) => {
    const response = await api.post('/attendance/', attendanceData);
    return response.data;
};

export const updateAttendanceRecord = async (id: string, attendanceData: any) => {
    const response = await api.put(`/attendance/${id}/`, attendanceData);
    return response.data;
};

export const deleteAttendanceRecord = async (id: string) => {
    const response = await api.delete(`/attendance/${id}/`);
    return response.data;
};

// ============================================
// ATTENDANCE ACTIONS
// ============================================
export const checkIn = async () => {
    const response = await api.post('/attendance/check_in/');
    return response.data;
};

export const checkOut = async () => {
    const response = await api.post('/attendance/check_out/');
    return response.data;
};

export const getTodayAttendance = async () => {
    const response = await api.get('/attendance/today/');
    return response.data;
};

export const getWeekAttendance = async () => {
    const response = await api.get('/attendance/week/');
    return response.data;
};

export const getMonthAttendance = async () => {
    const response = await api.get('/attendance/month/');
    return response.data;
};

export const updateAttendanceStatus = async (id: string, status: string) => {
    const response = await api.put(`/attendance/${id}/update_status/`, { status });
    return response.data;
};

export const fetchKioskAttendance = async (date: string) => {
    const response = await api.get('/attendance/kiosk/', { params: { date } });
    return response.data;
};

export const markAttendanceStatus = async (data: {
    user_id: number;
    date: string;
    status: 'present' | 'late' | 'absent';
    late_minutes?: number;
}) => {
    const response = await api.post('/attendance/mark-status/', data);
    return response.data;
};

// ============================================
// STATISTICS
// ============================================
export const getAttendanceStats = async (period: 'weekly' | 'monthly' | 'yearly' = 'monthly', date?: string) => {
    const response = await api.get('/attendance/stats/', { params: { period, date } });
    return response.data;
};

export const getAttendanceHistory = async (params?: { date?: string; page?: number; page_size?: number }) => {
    const response = await api.get('/attendance/history/', { params });
    return response.data;
};

export const getWorkShift = async (date?: string) => {
    const response = await api.get('/attendance/shift/', { params: date ? { date } : undefined });
    return response.data;
};

export const startWorkShift = async () => {
    const response = await api.post('/attendance/start-shift/');
    return response.data;
};

export const closeWorkShift = async () => {
    const response = await api.post('/attendance/close-shift/');
    return response.data;
};

export const scheduleWorkShift = async (data: { date: string; scheduled_start_time: string }) => {
    const response = await api.post('/attendance/schedule-shift/', data);
    return response.data;
};

// ============================================
// LEAVE REQUESTS MANAGEMENT
// ============================================
export const createLeaveRequest = async (data: any) => {
    const response = await api.post('/attendance/leave-requests/', data);
    return response.data;
};

export const getLeaveRequests = async (params?: any) => {
    const response = await api.get('/attendance/leave-requests/', { params });
    return response.data;
};

export const getLeaveRequest = async (id: string) => {
    const response = await api.get(`/attendance/leave-requests/${id}/`);
    return response.data;
};

export const updateLeaveRequest = async (id: string, data: any) => {
    const response = await api.put(`/attendance/leave-requests/${id}/`, data);
    return response.data;
};

export const deleteLeaveRequest = async (id: string) => {
    const response = await api.delete(`/attendance/leave-requests/${id}/`);
    return response.data;
};

export const approveLeaveRequest = async (id: string) => {
    const response = await api.post(`/attendance/leave-requests/${id}/approve/`);
    return response.data;
};

export const rejectLeaveRequest = async (id: string, rejectionReason = 'Refus administratif') => {
    const response = await api.post(`/attendance/leave-requests/${id}/reject/`, { rejection_reason: rejectionReason });
    return response.data;
};

export const rejectLeaveRequestWithReason = async (id: string, rejectionReason: string) => {
    const response = await api.post(`/attendance/leave-requests/${id}/reject/`, { rejection_reason: rejectionReason });
    return response.data;
};

export const getLeaveMessages = async (id: string) => {
    const response = await api.get(`/attendance/leave-requests/${id}/messages/`);
    return response.data;
};

export const sendLeaveMessage = async (id: string, body: string) => {
    const response = await api.post(`/attendance/leave-requests/${id}/messages/`, { body });
    return response.data;
};

export const fetchNotifications = async (params?: { unread?: boolean }) => {
    const response = await api.get('/users/notifications/', {
        params: params?.unread ? { unread: 'true' } : undefined,
    });
    return response.data;
};

export const markNotificationsRead = async (ids?: number[]) => {
    const response = await api.post('/users/notifications/mark-read/', ids ? { ids } : {});
    return response.data;
};

export const getPushPublicKey = async () => {
    const response = await api.get('/users/notifications/push-public-key/');
    return response.data;
};

export const subscribeToPushNotifications = async (subscription: PushSubscriptionJSON) => {
    const response = await api.post('/users/notifications/push-subscribe/', subscription);
    return response.data;
};

export const getRealtimeWebSocketUrl = () => {
    const token = localStorage.getItem('token');
    const apiBase = api.defaults.baseURL || getApiBaseUrl();
    const parsed = new URL(apiBase);
    parsed.protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    parsed.pathname = '/ws/realtime/';
    parsed.search = token ? `?token=${encodeURIComponent(token)}` : '';
    return parsed.toString();
};

export default api;
