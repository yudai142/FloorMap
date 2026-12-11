import React from 'react'

export function filterTemplates(templates, query) {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return templates
  return templates.filter(
    (template) =>
      template.name.toLowerCase().includes(keyword) ||
      (template.description || '').toLowerCase().includes(keyword)
  )
}

export default function TemplateSearch({ value, onChange }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="テンプレート名または説明で検索..."
      aria-label="テンプレートを検索"
      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    />
  )
}
