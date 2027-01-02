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
    const name = window.prompt('テンプレート名', savedName)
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
  // ルーム名・テンプレート名の編集（入力欄からフォーカスが外れたときに保存する）
  const nameUrl = persistence?.nameUrl
  const [savedName, setSavedName] = useState(entity.name)
  const [nameDraft, setNameDraft] = useState(entity.name)
  const [nameError, setNameError] = useState(null)
  const [isSavingName, setIsSavingName] = useState(false)
  const nameCancelRef = useRef(false)

  const saveName = async () => {
    if (nameCancelRef.current) {
      nameCancelRef.current = false
      return
    }
    if (!nameUrl || isSavingName) return
    const next = nameDraft.trim()
    if (next === savedName) {
      setNameDraft(savedName)
      setNameError(null)
      return
    }
    if (!next) {
      setNameDraft(savedName)
      setNameError('名前を入力してください')
      return
    }

    setIsSavingName(true)
    setNameError(null)
    try {
      const response = await fetch(nameUrl, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || '',
        },
        body: JSON.stringify({ [persistence.nameBodyKey]: { name: next } }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setNameDraft(savedName)
        setNameError(data?.errors?.name?.[0] || '名前を変更できませんでした')
        return
      }
      setSavedName(next)
      setNameDraft(next)
    } catch {
      setNameDraft(savedName)
      setNameError('名前を変更できませんでした')
    } finally {
      setIsSavingName(false)
    }
  }
  // スマホでは設定の並びを初期状態で隠し、ボタンで開く（PC は常に表示）
  const [isSettingsVisible, setIsSettingsVisible] = useState(false)
  const [templatePage, setTemplatePage] = useState(1)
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

  const saveActions = (
    <>
            <button
              type="button"
              onClick={() => saver?.save()}
              disabled={!saver || saver.saving}
              aria-label="保存"
              className="whitespace-nowrap rounded-md border border-lime-500 bg-lime-400 px-3 py-0.5 text-xs font-bold text-slate-900 hover:bg-lime-300 disabled:opacity-60"
            >
              {saver?.saving ? '保存中...' : '💾 保存'}
            </button>
            {saveAsTemplateUrl && (
              <button
                type="button"
                onClick={saveAsTemplate}
                disabled={saver?.saving}
                className="whitespace-nowrap rounded-md border border-indigo-400 bg-indigo-200 px-3 py-0.5 text-xs font-bold text-slate-900 hover:bg-indigo-300 disabled:opacity-60"
              >
                📋 テンプレートとして保存
              </button>
            )}
    </>
  )

  return (
    <div className="flex h-[calc(100vh-6rem)] min-h-[560px] flex-col bg-base-100">
      {/* Header */}
      <div className="bg-white border-b border-base-300 shadow-sm">
        <div className="max-w-full px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 md:gap-4">
            <a href={backHref} className="shrink-0 whitespace-nowrap text-sm font-medium text-blue-600 hover:text-blue-800">
              ← 戻る
            </a>
            <div className="flex min-w-0 flex-1 basis-full flex-col md:basis-auto">
              <input
                type="text"
                aria-label="名前"
                title={nameDraft}
                value={nameDraft}
                disabled={!nameUrl || isSavingName}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={saveName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') {
                    nameCancelRef.current = true
                    setNameDraft(savedName)
                    setNameError(null)
                    e.currentTarget.blur()
                  }
                }}
                className="min-w-0 truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-xl font-bold text-slate-900 hover:border-slate-300 focus:border-blue-400 focus:bg-white focus:outline-none disabled:cursor-default md:text-2xl"
              />
              {nameError && <span className="px-1 text-sm text-red-600">{nameError}</span>}
            </div>
            {hasUnsavedChanges && (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-orange-500 px-3 py-1 text-sm font-semibold text-white shadow">
                ● 未保存の変更
              </span>
            )}
            <span className="badge badge-lg shrink-0 whitespace-nowrap">
              {canvasSize.width} × {canvasSize.height}px
            </span>
            <button
              type="button"
              onClick={() => setIsSettingsVisible((open) => !open)}
              aria-expanded={isSettingsVisible}
              className="whitespace-nowrap rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-600 hover:bg-slate-50 md:hidden"
            >
              {isSettingsVisible ? '設定を閉じる' : '設定'}
            </button>
            <div className={`${isSettingsVisible ? 'flex' : 'hidden'} flex-wrap items-center gap-2 md:flex`}>
          <div className="flex items-center gap-3">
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
          <div className="flex items-center gap-3 rounded border border-blue-200 bg-blue-50 px-2 py-1">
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
            <div className="flex items-center gap-2">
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
            </div>
          </div>
        </div>
      </div>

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

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Canvas
          room={{ ...entity, width: canvasSize.width, height: canvasSize.height }}
          initialShapes={shapes || []}
          initialSeats={seats || []}
          onSave={handleSaveCanvas}
          onSaveReady={setSaver}
          actions={saveActions}
          canvasSize={canvasSize}
          onCanvasSizeChange={setCanvasSize}
          persistence={persistence}
        />
        </div>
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
