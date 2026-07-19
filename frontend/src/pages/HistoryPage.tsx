import React, { useMemo } from 'react';
import DashboardShell from '../components/DashboardShell';
import AttendanceHistoryContent from '../components/AttendanceHistoryContent';

const HistoryPage: React.FC = () => {
  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  }, []);

  const isAdmin = Boolean(currentUser.is_staff || currentUser.is_superuser);

  return (
    <DashboardShell
      title={isAdmin ? 'Historique global' : 'Mon historique'}
      subtitle={isAdmin ? "Historique immuable des pointages de l'entreprise." : 'Votre historique personnel en lecture seule stricte.'}
      employee={!isAdmin}
    >
      <AttendanceHistoryContent isAdmin={isAdmin} />
    </DashboardShell>
  );
};

export default HistoryPage;
