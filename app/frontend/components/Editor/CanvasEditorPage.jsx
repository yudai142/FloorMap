import React, { useEffect, useRef, useState } from 'react'
import Canvas from './Canvas'
import { useEditorStore } from '../../store/editorStore'
import { findFreePlacement, getShapeBounds, offsetShape, seatBounds, unionBounds } from './utils/shapeBounds'
import Pagination, { PageSizeSelect } from '../FloorPlanTemplates/Pagination'

export default function CanvasEditorPage({ entity, backHref, shapes, seats, currentUser, persistence, showAutoCheckout = true, templates, initialTemplateId, saveAsTemplateUrl }) {
  const saveAsTemplate = async () => {
    if (useEditorStore.getState().hasUnsavedChanges) {
      alert('未保存の変更があります。先に保存してから、テンプレートとして保存してください')
      return
    }
    const name = window.prompt('テンプレート名', entity.name)
    if (!name || !name.trim()) return

    const response = await fetch(saveAsTemplateUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || '',
      },
      body: JSON.stringify({ template: { name: name.trim() } }),
    })
    if (!response.ok) {
      alert('テンプレートの保存に失敗しました')
      return
    }
    const data = await response.json()
    window.location.href = data.url
  }

  const hasUnsavedChanges = useEditorStore((state) => state.hasUnsavedChanges)
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false)
  const [templatePage, setTemplatePage] = useState(1)
  const [isSettingsOpen, setIsSettingsOpen] = useState(() =>
    typeof window === 'undefined' || window.matchMedia('(min-width: 768px)').matches
  )
  const [saver, setSaver] = useState(null)
  const [templatesPerPage, setTemplatesPerPage] = useState(9)
  const pageCount = Math.max(1, Math.ceil((templates?.length || 0) / templatesPerPage))
  const pagedTemplates = (templates || []).slice((templatePage - 1) * templatesPerPage, templatePage * templatesPerPage)
  const [importError, setImportError] = useState('')
  const autoImportedRef = useRef(false)

  useEffect(() => {
    if (!initialTemplateId || autoImportedRef.current) return
    autoImportedRef.current = true
    importTemplate(initialTemplateId)
    // Runs once on mount when the editor is opened from a template page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const importTemplate = async (templateId) => {
    setImportError('')
    setIsTemplateModalOpen(false)
    try {
      const response = await fetch(`/floor_plan_templates/${templateId}/content`, {
        headers: { Accept: 'application/json' },
      })
      if (!response.ok) {
        setImportError('テンプレートを読み込めませんでした')
        return
      }
      const content = await response.json()
      const state = useEditorStore.getState()
      const stamp = Date.now()

      const templateBounds = unionBounds([
        ...(content.floor_plan_data || []).map((shape) => getShapeBounds(shape)),
        ...(content.seats || []).map((seat) => seatBounds(seat.position_x, seat.position_y)),
      ])
      const occupiedBounds = [
        ...state.shapes.map((shape) => getShapeBounds(shape)),
        ...state.seats.map((seat) => seatBounds(seat.x, seat.y)),
      ].filter(Boolean)
      const placement = templateBounds
        ? findFreePlacement(occupiedBounds, templateBounds, canvasSize)
        : { offsetX: 0, offsetY: 0, width: canvasSize.width, height: canvasSize.height }
      if (placement.width !== canvasSize.width || placement.height !== canvasSize.height) {
        setCanvasSize({ ...canvasSize, width: placement.width, height: placement.height })
      }
      const { offsetX, offsetY } = placement

      const addedShapes = (content.floor_plan_data || []).map((shape, index) => ({
        ...shape,
        ...offsetShape(shape, offsetX, offsetY),
        id: `tpl-${stamp}-${index}`,
      }))

      const usedLabels = new Set(state.seats.map((seat) => seat.label))
      let nextNumber = Math.max(0, ...state.seats.map((seat) => parseInt(String(seat.label).replace(/\D/g, ''), 10) || 0)) + 1
      const nextLabel = () => {
        while (usedLabels.has(`S${nextNumber}`)) nextNumber++
        const label = `S${nextNumber}`
        usedLabels.add(label)
        nextNumber++
        return label
      }

      const addedSeats = []
      let nextSeatId = Math.min(0, ...state.seats.map((seat) => seat.id)) - 1
      for (const seat of content.seats || []) {
        addedSeats.push({
          id: nextSeatId--,
          label: nextLabel(),
          x: seat.position_x + offsetX,
          y: seat.position_y + offsetY,
          occupied: false,
          occupant_name: '不明',
          seat_type: seat.seat_type,
        })
      }

      const allShapes = [...state.shapes, ...addedShapes]
      const allSeats = [...state.seats, ...addedSeats]
      state.setShapes(allShapes)
      state.setSeats(allSeats)
      state.setSelectedElements([
        ...addedShapes.map((shape) => ({ type: 'shape', id: shape.id })),
        ...addedSeats.map((seat) => ({ type: 'seat', id: seat.id })),
      ])
      state.setCurrentTool('select')
      state.saveToHistory(allSeats, allShapes)
      useEditorStore.setState({ hasUnsavedChanges: true })
    } catch (err) {
      setImportError('テンプレートを読み込めませんでした')
    }
  }
  const [canvasSize, setCanvasSize] = useState({ width: entity.width, height: entity.height })
  const [autoCheckoutEnabled, setAutoCheckoutEnabled] = useState(entity.auto_checkout_enabled || false)
  const [autoCheckoutTime, setAutoCheckoutTime] = useState(entity.auto_checkout_time || '')

  const handleSaveCanvas = async () => {
    if (!persistence.settingsUrl) return

    const roomUpdates = {
      width: canvasSize.width,
      height: canvasSize.height,
      auto_checkout_enabled: autoCheckoutEnabled,
      auto_checkout_time: autoCheckoutTime
    }

    try {
      await fetch(persistence.settingsUrl, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content
        },
        body: JSON.stringify({
          room: roomUpdates
        })
      })
    } catch (error) {
      console.error('Error updating room settings:', error)
    }
  }

  return (
    <div className="flex h-[calc(100vh-6rem)] min-h-[560px] flex-col bg-base-100">
      {/* Header */}
      <div className="bg-white border-b border-base-300 shadow-sm">
        <div className="max-w-full px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 md:gap-4">
            <a href={backHref} className="text-sm font-medium text-blue-600 hover:text-blue-800">
              ← 戻る
            </a>
            <h1 className="text-2xl font-bold text-slate-900">{entity.name}</h1>
            {hasUnsavedChanges && (
              <span className="px-3 py-1 rounded-full bg-orange-500 text-white text-sm font-semibold shadow">
                ● 未保存の変更
              </span>
            )}
            <span className="badge badge-lg">
              {canvasSize.width} × {canvasSize.height}px
            </span>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 md:ml-auto md:w-auto">
              <button
                type="button"
                onClick={() => saver?.save()}
                disabled={!saver || saver.saving}
                aria-label="保存"
                className="whitespace-nowrap rounded-md border border-lime-500 bg-lime-400 px-3 py-1 md:px-4 text-sm font-bold text-slate-900 hover:bg-lime-300 disabled:opacity-60"
              >
                {saver?.saving ? '保存中...' : '💾 保存'}
              </button>
              {saveAsTemplateUrl && (
                <button
                  type="button"
                  onClick={saveAsTemplate}
                  disabled={saver?.saving}
                  className="whitespace-nowrap rounded-md border border-indigo-400 bg-indigo-200 px-3 py-1 md:px-4 text-sm font-bold text-slate-900 hover:bg-indigo-300 disabled:opacity-60"
                >
                  📋 テンプレートとして保存
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSettingsOpen((open) => !open)}
                aria-expanded={isSettingsOpen}
                className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-600 hover:bg-slate-50"
              >
                {isSettingsOpen ? '設定を閉じる' : '設定を開く'}
              </button>
            </div>
          </div>
          <p className="mt-1 hidden text-sm text-slate-600 md:block">
            座席配置図エディタ - ツールを選択して、キャンバスをクリック・ドラッグして描画
          </p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Canvas
          room={{ ...entity, width: canvasSize.width, height: canvasSize.height }}
          initialShapes={shapes || []}
          initialSeats={seats || []}
          onSave={handleSaveCanvas}
          onSaveReady={setSaver}
          canvasSize={canvasSize}
          onCanvasSizeChange={setCanvasSize}
          persistence={persistence}
        />
        </div>
        {isSettingsOpen && (
        <aside className="max-h-[40vh] w-full shrink-0 space-y-4 overflow-y-auto border-t border-slate-200 bg-white p-4 md:max-h-none md:w-80 md:border-l md:border-t-0">
          <div className="flex items-center gap-4 mt-2">
            <div className="flex items-center gap-2">
              <label className="text-sm text-slate-600">幅:</label>
              <input
                type="number"
                min="100"
                value={canvasSize.width || entity.width || 1000}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 100
                  setCanvasSize({ ...canvasSize, width: val })
                }}
                className="w-20 px-2 py-1 border border-slate-300 rounded text-sm"
              />
              <span className="text-sm text-slate-600">px</span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-slate-600">高さ:</label>
              <input
                type="number"
                min="100"
                value={canvasSize.height || entity.height || 700}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 100
                  setCanvasSize({ ...canvasSize, height: val })
                }}
                className="w-20 px-2 py-1 border border-slate-300 rounded text-sm"
              />
              <span className="text-sm text-slate-600">px</span>
            </div>
          </div>

          {showAutoCheckout && (
          <div className="flex items-center gap-4 mt-3 p-3 bg-blue-50 rounded border border-blue-200">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCheckoutEnabled}
                onChange={(e) => setAutoCheckoutEnabled(e.target.checked)}
                className="w-4 h-4"
              />
              <span className="text-sm font-medium text-slate-700">全員離席設定を有効にする</span>
            </label>
            {autoCheckoutEnabled && (
              <div className="flex items-center gap-2">
                <label htmlFor="auto-checkout-time" className="text-sm text-slate-600">
                  離席時刻:
                </label>
                <input
                  id="auto-checkout-time"
                  type="time"
                  value={autoCheckoutTime}
                  onChange={(e) => setAutoCheckoutTime(e.target.value)}
                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                />
              </div>
            )}
          </div>
          )}

          {templates && (
            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => {
                  setTemplatePage(1)
                  setIsTemplateModalOpen(true)
                }}
                className="px-3 py-1 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700"
              >
                テンプレートから読み込む
              </button>
              {importError && <span className="text-sm text-red-600">{importError}</span>}
            </div>
          )}

          {templates && isTemplateModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
              onClick={() => setIsTemplateModalOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="template-modal-title"
                className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[80vh] overflow-y-auto p-6"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4">
                  <h2 id="template-modal-title" className="text-xl font-semibold text-slate-900">
                    テンプレートを選択
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsTemplateModalOpen(false)}
                    className="text-slate-500 hover:text-slate-800"
                    aria-label="閉じる"
                  >
                    ✕
                  </button>
                </div>
                <div className="flex justify-end mb-4">
                  <PageSizeSelect
                    id="templates-per-page"
                    value={templatesPerPage}
                    onChange={(count) => {
                      setTemplatesPerPage(count)
                      setTemplatePage(1)
                    }}
                  />
                </div>
                {templates.length > 0 ? (
                  <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {pagedTemplates.map((template) => (
                      <button
                        key={template.id}
                        type="button"
                        onClick={() => importTemplate(template.id)}
                        className="text-left bg-white border border-slate-200 rounded-lg p-3 hover:border-blue-500 hover:shadow"
                      >
                        {template.preview_image_url ? (
                          <img
                            src={template.preview_image_url}
                            alt={`${template.name}の上面図`}
                            className="w-full h-32 object-contain bg-slate-50 rounded mb-2"
                          />
                        ) : (
                          <div className="w-full h-32 bg-slate-100 rounded mb-2 flex items-center justify-center text-xs text-slate-400">
                            プレビューなし
                          </div>
                        )}
                        <div className="text-sm font-medium text-slate-900 truncate">{template.name}</div>
                      </button>
                    ))}
                  </div>
                  <Pagination page={templatePage} pageCount={pageCount} onChange={setTemplatePage} />
                  </>
                ) : (
                  <p className="text-slate-500">読み込めるテンプレートがありません</p>
                )}
              </div>
            </div>
          )}
        </aside>
        )}
      </div>

      {/* Footer */}
      <div className="bg-slate-50 border-t border-slate-200 px-4 py-2 text-xs text-slate-500 text-center">
        <p>
          ユーザー: {currentUser?.email || 'Anonymous'} | React + Zustand Canvas Editor (Phase 1)
        </p>
      </div>
    </div>
  )
}
