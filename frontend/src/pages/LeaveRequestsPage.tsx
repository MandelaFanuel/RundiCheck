import React from 'react';
import DashboardShell from '../components/DashboardShell';
import AdminLeaveRequestsContent from '../components/AdminLeaveRequestsContent';

const LeaveRequestsPage: React.FC = () => (
  <DashboardShell title="Gestion des congés" subtitle="Approbation, refus motivé et synchronisation avec les employés.">
    <AdminLeaveRequestsContent />
  </DashboardShell>
);

export default LeaveRequestsPage;
