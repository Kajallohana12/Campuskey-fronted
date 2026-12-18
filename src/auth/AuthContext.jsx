import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  api,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from '../api/client'

const AuthContext = createContext(null)
const BIOMETRIC_SESSION_MS = 10 * 60 * 1000

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [faceVerifiedAt, setFaceVerifiedAt] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function restoreSession() {
      if (!getAccessToken()) {
        setLoading(false)
        return
      }

      try {
        const me = await api.me()
        if (!cancelled) setUser(me)
      } catch {
        clearTokens()
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    restoreSession()
    return () => {
      cancelled = true
    }
  }, [])

  const markFaceVerified = useCallback(() => {
    setFaceVerifiedAt(Date.now())
  }, [])

  const lockFaceSession = useCallback(() => {
    setFaceVerifiedAt(null)
  }, [])

  async function login(username, password) {
    const result = await api.login(username, password)
    if (result.requiresTwoFactor) {
      return result
    }
    setTokens(result.accessToken, result.refreshToken)
    setFaceVerifiedAt(null)
    setUser(result.user)
    return result.user
  }

  async function verifyTwoFactor(twoFactorToken, code) {
    const result = await api.verifyTwoFactor(twoFactorToken, code)
    setTokens(result.accessToken, result.refreshToken)
    setFaceVerifiedAt(null)
    setUser(result.user)
    return result.user
  }

  async function logout() {
    const refreshToken = getRefreshToken()
    if (refreshToken) {
      try {
        await api.logout(refreshToken)
      } catch {
        // Signing out locally is enough even if the API is unreachable.
      }
    }
    clearTokens()
    setFaceVerifiedAt(null)
    setUser(null)
  }

  async function changePassword(currentPassword, newPassword) {
    await api.changePassword(currentPassword, newPassword)
    // The server revokes every refresh token on password change.
    clearTokens()
    setFaceVerifiedAt(null)
    setUser(null)
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      faceVerifiedAt,
      biometricSessionMs: BIOMETRIC_SESSION_MS,
      markFaceVerified,
      lockFaceSession,
      login,
      verifyTwoFactor,
      logout,
      changePassword,
    }),
    [user, loading, faceVerifiedAt, markFaceVerified, lockFaceSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
