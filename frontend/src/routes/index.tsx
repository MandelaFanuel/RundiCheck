import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import Dashboard from '../pages/Dashboard';
import Login from '../pages/Login';
import Register from '../pages/Register';
import Employees from '../pages/Employees';
import Attendance from '../pages/Attendance';
import EmployeeDashboard from '../pages/EmployeeDashboard';
import LeaveRequestsPage from '../pages/LeaveRequestsPage';
import WarningsPage from '../pages/WarningsPage';
import HistoryPage from '../pages/HistoryPage';
import PrivateRoute from '../components/PrivateRoute';

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<PrivateRoute />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/employees" element={<Employees />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/leave-requests" element={<LeaveRequestsPage />} />
        <Route path="/warnings" element={<WarningsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/employee-dashboard" element={<EmployeeDashboard />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};

export default AppRoutes;
