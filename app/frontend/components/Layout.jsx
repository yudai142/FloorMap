import React, { useEffect, useRef, useState } from 'react'

function UserMenu({ username, onLogout }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const handlePointer = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false)
    }
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 hover:bg-slate-100 transition"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
          {(username || '?').charAt(0).toUpperCase()}
        </span>
        <span className="hidden text-sm font-medium text-slate-700 sm:inline">{username}</span>
        <span className="text-xs text-slate-400">▾</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-44 rounded-lg bg-white py-1 shadow-lg ring-1 ring-slate-200"
        >
          <a
            href="/users/edit"
            role="menuitem"
            className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            名前変更
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={onLogout}
            className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
          >
            ログアウト
          </button>
        </div>
      )}
    </div>
  )
}

export default function Layout({ children, auth = {}, wide = false }) {
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || ''
  const path = window.location.pathname
  const inRooms = path.startsWith('/rooms')
  const inTemplates = path.startsWith('/floor_plan_templates')
  const navLinkClass = (active) =>
    `flex h-16 items-center border-b-2 px-1 text-sm font-medium transition ${
      active
        ? 'border-blue-600 text-blue-700'
        : 'border-transparent text-slate-600 hover:text-slate-900'
    }`

  const handleLogout = (e) => {
    e.preventDefault()
    if (confirm('ログアウトしてもよろしいですか？')) {
      const form = document.createElement('form')
      form.method = 'POST'
      form.action = '/users/sign_out'

      const methodInput = document.createElement('input')
      methodInput.type = 'hidden'
      methodInput.name = '_method'
      methodInput.value = 'DELETE'
      form.appendChild(methodInput)

      if (csrfToken) {
        const tokenInput = document.createElement('input')
        tokenInput.type = 'hidden'
        tokenInput.name = 'authenticity_token'
        tokenInput.value = csrfToken
        form.appendChild(tokenInput)
      }

      document.body.appendChild(form)
      form.submit()
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ヘッダー */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <a href="/" className="text-lg font-bold text-blue-600 transition hover:text-blue-800 sm:text-xl">
              🗺️ FloorMap
            </a>
            {auth?.is_authenticated && (
              <nav className="flex items-center gap-3 sm:gap-6">
                <a
                  href="/rooms"
                  aria-current={inRooms ? 'page' : undefined}
                  className={`whitespace-nowrap ${navLinkClass(inRooms)}`}
                >
                  ルーム
                </a>
                <a
                  href="/floor_plan_templates/public"
                  aria-current={inTemplates ? 'page' : undefined}
                  className={`whitespace-nowrap ${navLinkClass(inTemplates)}`}
                >
                  テンプレート
                </a>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-3">
            {auth?.is_authenticated ? (
              <UserMenu username={auth.user?.username} onLogout={handleLogout} />
            ) : (
              <>
                <a href="/users/sign_in" className="px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900">
                  ログイン
                </a>
                <a
                  href="/users/sign_up"
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                  サインアップ
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      {/* メインコンテンツ */}
      <main className={wide ? 'px-4 py-4' : 'mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8'}>
        {children}
      </main>
    </div>
  )
}
