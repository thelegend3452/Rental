import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import { DataProvider } from './lib/db'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import PropertyPage from './pages/PropertyPage'
import Expenses from './pages/Expense'
import Settings from './pages/Settings'

export default function App() {
  const { user, loading } = useAuth()

  if (loading) return null
  if (!user) return <Login />

  return (
      <DataProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/bolig/:id" element={<PropertyPage />} />
              <Route path="/utgifter" element={<Expenses />} />
              <Route path="/innstillinger" element={<Settings />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </DataProvider>
  )
}