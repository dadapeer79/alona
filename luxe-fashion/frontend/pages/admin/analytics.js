// ============================================
// ANALYTICS ADMIN PAGE
// ============================================
import AdminLayout from '../../components/admin/AdminLayout';
import AnalyticsDashboard from '../../components/admin/AnalyticsDashboard';
import api from '../../lib/api';

export default function AnalyticsPage() {
  return (
    <AdminLayout>
      <div className="min-h-screen bg-gradient-to-br from-black via-purple-900/20 to-black p-4 md:p-8">
        <AnalyticsDashboard api={api} />
      </div>
    </AdminLayout>
  );
}
