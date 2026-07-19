import React from 'react';
import DashboardShell from '../components/DashboardShell';
import AdminWarningsContent from '../components/AdminWarningsContent';

const WarningsPage: React.FC = () => (
  <DashboardShell title="Avertissements" subtitle="Envoi écrit, notification employé et réponse consultable.">
    <AdminWarningsContent />
  </DashboardShell>
);

export default WarningsPage;
