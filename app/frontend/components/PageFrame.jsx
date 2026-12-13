import React from 'react'

export default function PageFrame({ title, description, tabs, toolbar, count, action, children }) {
  return (
    <div className="space-y-6 px-16">
      <header className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          {action}
        </div>
        {tabs}
      </header>

      {toolbar && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          {toolbar}
          {count !== undefined && <span className="ml-auto text-sm text-slate-500">{count} 件</span>}
        </div>
      )}

      {children}
    </div>
  )
}
