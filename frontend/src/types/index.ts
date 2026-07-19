export interface User {
    id: number;
    username: string;
    email: string;
    firstName: string;
    lastName: string;
    isActive: boolean;
}

export interface AttendanceRecord {
    id: number;
    userId: number;
    date: string;
    status: 'present' | 'absent' | 'late';
    employeeName?: string;
}

export interface AuthResponse {
    token: string;
    user: User;
}

export interface LoginCredentials {
    username: string;
    password: string;
}

export interface RegisterUser {
    username: string;
    email: string;
    password: string;
    firstName: string;
    lastName: string;
}