// ============================================
// ANALYTICS DASHBOARD COMPONENT
// ============================================
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { LineChart, Line, BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const PIE_COLORS = ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

export default function AnalyticsDashboard({ api }) {
  const [summary, setSummary] = useState(null);
  const [trafficByHour, setTrafficByHour] = useState([]);
  const [trafficByDay, setTrafficByDay] = useState([]);
  const [topPages, setTopPages] = useState([]);
  const [loginAnalytics, setLoginAnalytics] = useState(null);
  const [errors, setErrors] = useState(null);
  const [health, setHealth] = useState(null);
  const [stats, setStats] = useState(null);
  const [liveUsers, setLiveUsers] = useState(null);
  const [audience, setAudience] = useState({ countries: [], devices: [], browsers: [] });
  const [funnel, setFunnel] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDays, setSelectedDays] = useState(7);

  useEffect(() => {
    fetchAllAnalytics();
  }, [selectedDays]);

  const fetchAllAnalytics = async () => {
    try {
      setLoading(true);
      const results = await Promise.allSettled([
        api.get('/analytics/dashboard/summary'),
        api.get('/analytics/dashboard/traffic-by-hour'),
        api.get('/analytics/dashboard/traffic-by-day'),
        api.get(`/analytics/dashboard/top-pages?days=${selectedDays}`),
        api.get(`/analytics/dashboard/login-analytics?days=${selectedDays}`),
        api.get('/analytics/dashboard/errors'),
        api.get('/analytics/dashboard/health'),
        api.get(`/analytics/dashboard/statistics?days=${selectedDays}`),
        api.get('/analytics/dashboard/live-users'),
        api.get(`/analytics/dashboard/audience-breakdown?days=${selectedDays}`),
        api.get(`/analytics/dashboard/conversion-funnel?days=${selectedDays}`),
      ]);

      const getData = (index) => (results[index].status === 'fulfilled' ? results[index].value.data : null);

      const summaryRes = getData(0);
      const hourRes = getData(1);
      const dayRes = getData(2);
      const pagesRes = getData(3);
      const loginRes = getData(4);
      const errorsRes = getData(5);
      const healthRes = getData(6);
      const statsRes = getData(7);
      const liveUsersRes = getData(8);
      const audienceRes = getData(9);
      const funnelRes = getData(10);

      if (summaryRes) setSummary(summaryRes);
      if (hourRes) setTrafficByHour(hourRes);
      if (dayRes) setTrafficByDay(dayRes);
      if (pagesRes) setTopPages(pagesRes);
      if (loginRes) setLoginAnalytics(loginRes);
      if (errorsRes) setErrors(errorsRes);
      if (healthRes) setHealth(healthRes);
      if (statsRes) setStats(statsRes);
      if (liveUsersRes) setLiveUsers(liveUsersRes);
      if (audienceRes) setAudience(audienceRes);
      if (funnelRes?.stages) setFunnel(funnelRes.stages);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ icon, label, value, color, subtext }) => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl p-6 border border-white/5 hover:border-white/10 transition-all"
    >
      <div className="flex items-start justify-between mb-4">
        <div className={`w-12 h-12 rounded-xl bg-${color}/10 flex items-center justify-center text-2xl`}>
          {icon}
        </div>
      </div>
      <p className="text-3xl font-bold mb-1">{value}</p>
      <p className="text-white/40 text-sm">{label}</p>
      {subtext && <p className="text-white/60 text-xs mt-2">{subtext}</p>}
    </motion.div>
  );

  const HealthStatus = ({ status }) => {
    const colors = {
      healthy: 'bg-green-500',
      degraded: 'bg-yellow-500',
      unhealthy: 'bg-red-500',
    };
    return (
      <div className="flex items-center gap-2">
        <div className={`w-3 h-3 rounded-full ${colors[status]}`} />
        <span className="capitalize text-sm font-medium">{status}</span>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-4xl font-bold mb-2">Analytics Dashboard</h2>
          <p className="text-white/40">Real-time website performance & user activity</p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map(days => (
            <button
              key={days}
              onClick={() => setSelectedDays(days)}
              className={`px-4 py-2 rounded-lg transition-all ${selectedDays === days ? 'bg-white/10 border border-white/20' : 'border border-white/5 hover:border-white/10'}`}
            >
              {days}D
            </button>
          ))}
        </div>
      </div>

      {/* Website Health Status */}
      {health && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-6 border border-white/5"
        >
          <h3 className="font-bold text-xl mb-4">Website Health</h3>
          <div className="grid grid-cols-4 gap-4">
            <div>
              <p className="text-white/40 text-sm mb-2">Status</p>
              <HealthStatus status={health.status} />
            </div>
            <div>
              <p className="text-white/40 text-sm mb-2">Uptime</p>
              <p className="text-2xl font-bold">{health.uptime}%</p>
            </div>
            <div>
              <p className="text-white/40 text-sm mb-2">Errors (1h)</p>
              <p className="text-2xl font-bold">{health.recentErrors}</p>
            </div>
            <div>
              <p className="text-white/40 text-sm mb-2">Requests (1h)</p>
              <p className="text-2xl font-bold">{health.recentRequests}</p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Today's Stats */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard
            icon="👁️"
            label="Today's Page Views"
            value={summary.today.pageViews}
            color="blue"
          />
          <StatCard
            icon="👤"
            label="Unique Users"
            value={summary.today.uniqueUsers}
            color="purple"
          />
          <StatCard
            icon="🔐"
            label="Logins Today"
            value={summary.today.logins}
            color="green"
          />
          <StatCard
            icon="⚠️"
            label="Errors Today"
            value={summary.today.errors}
            color="red"
          />
        </div>
      )}

      {/* Overall Statistics */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatCard
            icon="📊"
            label={`Total Page Views (${stats.period})`}
            value={stats.totalPageViews}
            color="blue"
          />
          <StatCard
            icon="👥"
            label={`Unique Visitors (${stats.period})`}
            value={stats.uniqueVisitors}
            color="purple"
          />
          <StatCard
            icon="🛒"
            label={`Purchases (${stats.period})`}
            value={stats.totalPurchases}
            color="green"
          />
        </div>
      )}

      {(liveUsers || funnel.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {liveUsers && (
            <StatCard
              icon="🟢"
              label={`Live Users (${liveUsers.windowMinutes || 5}m)`}
              value={liveUsers.liveUsers || 0}
              color="green"
              subtext="Active visitors right now"
            />
          )}
          {funnel.length > 0 && (
            <StatCard
              icon="🎯"
              label="Visit to Purchase"
              value={`${funnel[funnel.length - 1]?.conversionFromVisits || 0}%`}
              color="blue"
              subtext="Overall conversion rate"
            />
          )}
        </div>
      )}

      {/* Traffic Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hourly Traffic */}
        {trafficByHour.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-2xl p-6 border border-white/5"
          >
            <h3 className="font-bold text-xl mb-4">Traffic by Hour (Today)</h3>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={trafficByHour}>
                <defs>
                  <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                <XAxis dataKey="hour" stroke="rgba(255,255,255,0.5)" />
                <YAxis stroke="rgba(255,255,255,0.5)" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '8px',
                  }}
                />
                <Area type="monotone" dataKey="views" stroke="#8b5cf6" fillOpacity={1} fill="url(#colorViews)" />
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>
        )}

        {/* Daily Traffic */}
        {trafficByDay.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-2xl p-6 border border-white/5"
          >
            <h3 className="font-bold text-xl mb-4">Daily Traffic (Last {selectedDays} days)</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={trafficByDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                <XAxis dataKey="date" stroke="rgba(255,255,255,0.5)" />
                <YAxis stroke="rgba(255,255,255,0.5)" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '8px',
                  }}
                />
                <Bar dataKey="views" fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </motion.div>
        )}
      </div>

      {/* Login Analytics */}
      {loginAnalytics && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-6 border border-white/5"
        >
          <h3 className="font-bold text-xl mb-4">Login Analytics (Last {selectedDays} days)</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div>
              <p className="text-white/40 text-sm mb-2">Peak Login Hour</p>
              <p className="text-2xl font-bold">{loginAnalytics.peakLoginHour}:00</p>
            </div>
            <div>
              <p className="text-white/40 text-sm mb-2">Peak Logins</p>
              <p className="text-2xl font-bold">{loginAnalytics.peakLoginCount}</p>
            </div>
            <div>
              <p className="text-white/40 text-sm mb-2">Total Logins</p>
              <p className="text-2xl font-bold">
                {loginAnalytics.loginsByDay.reduce((sum, d) => sum + d.totalLogins, 0)}
              </p>
            </div>
            <div>
              <p className="text-white/40 text-sm mb-2">Avg Daily</p>
              <p className="text-2xl font-bold">
                {loginAnalytics.loginsByDay.length > 0
                  ? Math.round(loginAnalytics.loginsByDay.reduce((sum, d) => sum + d.totalLogins, 0) / loginAnalytics.loginsByDay.length)
                  : 0}
              </p>
            </div>
          </div>
          {loginAnalytics.loginsByDay.length > 0 && (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={loginAnalytics.loginsByDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                <XAxis dataKey="date" stroke="rgba(255,255,255,0.5)" />
                <YAxis stroke="rgba(255,255,255,0.5)" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Line type="monotone" dataKey="totalLogins" stroke="#10b981" strokeWidth={2} name="Total Logins" />
                <Line type="monotone" dataKey="uniqueUsers" stroke="#f59e0b" strokeWidth={2} name="Unique Users" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </motion.div>
      )}

      {(audience.devices?.length > 0 || audience.browsers?.length > 0 || audience.countries?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {audience.devices?.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-2xl p-6 border border-white/5"
            >
              <h3 className="font-bold text-xl mb-4">Device Split</h3>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={audience.devices} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                    {audience.devices.map((entry, index) => (
                      <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </motion.div>
          )}

          {audience.browsers?.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-2xl p-6 border border-white/5"
            >
              <h3 className="font-bold text-xl mb-4">Browser Split</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={audience.browsers}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis dataKey="name" stroke="rgba(255,255,255,0.5)" />
                  <YAxis stroke="rgba(255,255,255,0.5)" />
                  <Tooltip />
                  <Bar dataKey="value" fill="#06b6d4" />
                </BarChart>
              </ResponsiveContainer>
            </motion.div>
          )}

          {audience.countries?.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-2xl p-6 border border-white/5"
            >
              <h3 className="font-bold text-xl mb-4">Top Countries</h3>
              <div className="space-y-2">
                {audience.countries.slice(0, 8).map((country) => (
                  <div key={country.name} className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/5">
                    <span className="text-sm font-medium">{country.name}</span>
                    <span className="text-sm text-white/70">{country.value}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      )}

      {funnel.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-6 border border-white/5"
        >
          <h3 className="font-bold text-xl mb-4">Conversion Funnel</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={funnel}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
              <XAxis dataKey="name" stroke="rgba(255,255,255,0.5)" />
              <YAxis yAxisId="left" stroke="rgba(255,255,255,0.5)" />
              <YAxis yAxisId="right" orientation="right" stroke="rgba(255,255,255,0.5)" />
              <Tooltip />
              <Legend />
              <Bar yAxisId="left" dataKey="users" fill="#a3e635" name="Users" />
              <Line yAxisId="right" dataKey="conversionFromVisits" stroke="#f59e0b" strokeWidth={2} name="Conversion %" />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      )}

      {/* Top Pages */}
      {topPages.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-6 border border-white/5"
        >
          <h3 className="font-bold text-xl mb-4">Top Pages</h3>
          <div className="space-y-3">
            {topPages.map((page, idx) => (
              <div key={idx} className="flex items-center justify-between p-4 rounded-lg bg-white/5 border border-white/5 hover:border-white/10 transition-all">
                <div className="flex items-center gap-3 flex-1">
                  <span className="text-lg font-bold text-purple-400 w-8 text-center">{idx + 1}</span>
                  <div className="flex-1">
                    <p className="font-medium truncate">{page.page}</p>
                    <p className="text-sm text-white/40">{page.uniqueUsers} unique users</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold">{page.views}</p>
                  <p className="text-xs text-white/40">views</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Errors */}
      {errors && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-6 border border-white/5"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-xl">Error Logs</h3>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-red-500/10 text-red-400">
              {errors.total} total
            </span>
          </div>

          {/* Error Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {errors.stats.map(stat => (
              <div key={stat._id} className="p-4 rounded-lg bg-white/5 border border-white/5">
                <p className="text-white/40 text-sm mb-2 capitalize">{stat._id.replace('_', ' ')}</p>
                <p className="text-2xl font-bold text-red-400">{stat.count}</p>
              </div>
            ))}
          </div>

          {/* Recent Errors */}
          <div className="space-y-2">
            {errors.errors.slice(0, 5).map((error, idx) => (
              <div key={idx} className="p-4 rounded-lg bg-white/5 border border-red-500/20 hover:border-red-500/40 transition-all">
                <div className="flex items-start justify-between mb-2">
                  <span className="text-sm font-medium text-red-400 capitalize">{error.errorType}</span>
                  <span className="text-xs text-white/40">
                    {new Date(error.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm text-white/60 truncate">{error.message}</p>
                {error.endpoint && (
                  <p className="text-xs text-white/40 mt-1">{error.endpoint}</p>
                )}
              </div>
            ))}
          </div>
        </motion.div>
      )}

      <button
        onClick={fetchAllAnalytics}
        className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all font-medium"
      >
        Refresh Analytics
      </button>
    </div>
  );
}
