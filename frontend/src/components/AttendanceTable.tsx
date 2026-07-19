import React from 'react';
import { AttendanceRecord } from '../types';

interface AttendanceTableProps {
    data: AttendanceRecord[];
}

const AttendanceTable: React.FC<AttendanceTableProps> = ({ data }) => {
    if (!data || data.length === 0) {
        return <div>No attendance records.</div>;
    }

    return (
        <table>
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Employee Name</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                {data.map((record) => (
                    <tr key={record.id}>
                        <td>{record.date}</td>
                        <td>{record.employeeName ?? record.userId}</td>
                        <td>{record.status}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

export default AttendanceTable;