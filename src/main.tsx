import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { ReauthProvider } from './components/ReauthDialog'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ReauthProvider>
          <App />
        </ReauthProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
