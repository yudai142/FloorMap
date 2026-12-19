import React from 'react'
import { useEditorStore } from '../../store/editorStore'
import './EditorToolbar.css'

export default function EditorToolbar({
  vertical = false,
  currentTool,
  zoom,
  showGrid,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onToggleGrid,
  onUndo,
  onRedo,
  onSave,
  onSaveAsTemplate,
  isSaving,
  hasUnsavedChanges,
  historyIndex,
  historyLength,
}) {
  const { setCurrentTool, drawMode, setDrawMode, selectedColor, setSelectedColor, selectedElements, clearSelection } = useEditorStore()
  const hasSelection = selectedElements.length > 0
  const labelClass = vertical ? 'hidden' : 'hidden sm:inline'

  const tools = [
    { id: 'select', label: '選択', emoji: '↖' },
    { id: 'seat', label: '座席', emoji: '🪑' },
    { id: 'line', label: '直線', emoji: '—' },
    { id: 'rectangle', label: '四角形', emoji: '▭' },
    { id: 'circle', label: '円', emoji: '●' },
    { id: 'arrow', label: '矢印', emoji: '→' },
    { id: 'text', label: 'テキスト', emoji: 'T' },
    { id: 'polygon', label: 'ポリゴン', emoji: '▲' },
    { id: 'fill', label: '塗りつぶし', emoji: '🪣' },
    { id: 'delete', label: '削除', emoji: '🗑️' },
  ]

  const colorPresets = [
    { name: '青', value: '#3b82f6' },
    { name: '赤', value: '#ef4444' },
    { name: '緑', value: '#22c55e' },
    { name: '黄', value: '#eab308' },
    { name: '紫', value: '#a855f7' },
    { name: 'オレンジ', value: '#f97316' },
    { name: '黒', value: '#1f2937' },
    { name: 'グレー', value: '#6b7280' },
  ]

  const saveControls = (
    <>

          {/* Save Button Group */}
          <button
            onClick={onSave}
            aria-label="保存"
            disabled={isSaving}
            className={`btn btn-lg gap-2 font-bold transition-all text-slate-900 bg-lime-400 border-2 border-lime-500 rounded-lg ${
              hasUnsavedChanges
                ? 'shadow-lg hover:shadow-xl'
                : 'hover:bg-lime-300'
            }`}
          >
              {isSaving ? (
                <>
                  <span className="loading loading-spinner loading-sm"></span>
                  保存中...
                </>
              ) : (
                <>
                  <span className="text-2xl">💾</span>
                  <span className={labelClass}>保存</span>
                </>
              )}
          </button>

          {onSaveAsTemplate && (
            <button
              type="button"
              onClick={onSaveAsTemplate}
            aria-label="テンプレートとして保存"
              disabled={isSaving}
              className="btn btn-lg gap-2 font-bold text-slate-900 bg-indigo-200 border-2 border-indigo-400 rounded-lg hover:bg-indigo-300"
            >
              <span className="text-2xl">📋</span>
              <span className={labelClass}>テンプレートとして保存</span>
            </button>
          )}
    </>
  )

  return (
    <div
      className={
        vertical
          ? 'editor-toolbar flex h-full w-28 shrink-0 flex-col overflow-y-auto border-r border-base-300 bg-base-100 shadow-sm'
          : 'editor-toolbar bg-base-100 border-b border-base-300 shadow-sm'
      }
    >
      <div className={vertical ? 'flex flex-col gap-3 p-2' : 'flex gap-3 p-4 flex-wrap'}>
        {vertical && saveControls}
        {vertical && <div className="border-t border-slate-200"></div>}
        {/* Tool Selection Group */}
        <div className="border-2 border-blue-300 rounded-lg p-3 bg-blue-50 shadow-sm">
          <div className={vertical ? 'grid grid-cols-2 gap-1' : 'flex gap-1 flex-wrap'}>
            {tools.map((tool) => {
              const isDeselect = tool.id === 'select' && hasSelection
              return (
              <button
                key={tool.id}
                onClick={() => (isDeselect ? clearSelection() : setCurrentTool(tool.id))}
                className={`btn btn-sm gap-1 font-medium transition-all text-slate-900 border-2 ${
                  isDeselect
                    ? 'btn-warning border-slate-900 shadow-lg'
                    : currentTool === tool.id
                    ? tool.id === 'delete'
                      ? 'btn-error border-slate-900 shadow-lg'
                      : 'btn-info border-slate-900 shadow-lg'
                    : tool.id === 'delete'
                    ? 'btn-error btn-outline hover:btn-error'
                    : 'btn-outline hover:border-blue-400 hover:bg-blue-100 border-slate-300'
                }`}
                title={isDeselect ? '選択解除' : tool.label}
              >
                <span className="text-lg">{isDeselect ? '✕' : tool.emoji}</span>
                <span className={`${labelClass} text-sm`}>
                  {isDeselect ? `選択解除 (${selectedElements.length})` : tool.label}
                </span>
              </button>
              )
            })}
          </div>
        </div>

        {/* History Controls Group */}
        <div className="border-2 border-orange-300 rounded-lg p-3 bg-orange-50 shadow-sm">
          <div className={vertical ? 'flex flex-col items-start gap-2' : 'flex gap-2 items-center'}>
            <span className="text-xs font-bold text-orange-700">編集:</span>
            <button
              onClick={onUndo}
              disabled={historyIndex <= 0}
              className="btn btn-sm btn-outline hover:btn-warning disabled:btn-ghost disabled:opacity-50 gap-1 font-medium transition-all"
              title="戻す (Ctrl+Z)"
            >
              <span className="text-lg">↶</span>
              <span className={labelClass}>戻す</span>
            </button>
            <button
              onClick={onRedo}
              disabled={historyIndex >= historyLength - 1}
              className="btn btn-sm btn-outline hover:btn-warning disabled:btn-ghost disabled:opacity-50 gap-1 font-medium transition-all"
              title="やり直す (Ctrl+Y)"
            >
              <span className="text-lg">↷</span>
              <span className={labelClass}>やり直す</span>
            </button>
          </div>
        </div>

        {/* Draw Mode Group */}
        {['line', 'rectangle', 'circle', 'arrow', 'polygon'].includes(currentTool) && (
          <div className="border-2 border-purple-300 rounded-lg p-3 bg-purple-50 shadow-sm">
            <div className={vertical ? 'flex flex-col items-start gap-2' : 'flex gap-2 items-center'}>
              <span className="text-xs font-bold text-purple-700">描画:</span>
              <button
                onClick={() => setDrawMode('click')}
                className={`btn btn-sm font-medium transition-all border-2 ${
                  drawMode === 'click'
                    ? 'btn-secondary shadow-md border-slate-900'
                    : 'btn-outline hover:border-purple-400 hover:bg-purple-100 border-slate-300'
                }`}
              >
                2点選択
              </button>
              <button
                onClick={() => setDrawMode('drag')}
                className={`btn btn-sm font-medium transition-all border-2 ${
                  drawMode === 'drag'
                    ? 'btn-secondary shadow-md border-slate-900'
                    : 'btn-outline hover:border-purple-400 hover:bg-purple-100 border-slate-300'
                }`}
              >
                ドラッグ
              </button>
            </div>
          </div>
        )}

        {/* Color Picker Group */}
        <div className="border-2 border-green-300 rounded-lg p-3 bg-green-50 shadow-sm">
          <div className={vertical ? 'flex flex-col items-start gap-2' : 'flex gap-2 items-center'}>
            <span className={`text-xs font-bold text-green-700 ${labelClass}`}>色:</span>
            <div className={vertical ? 'grid grid-cols-2 gap-1' : 'flex gap-2'}>
              {colorPresets.map((preset) => (
                <button
                  key={preset.value}
                  onClick={() => setSelectedColor(preset.value)}
                  className={`w-8 h-8 rounded-lg border-3 transition-all cursor-pointer shadow-sm hover:scale-110 ${
                    selectedColor === preset.value
                      ? 'border-slate-900 ring-3 ring-offset-1 ring-green-400 scale-110'
                      : 'border-slate-400 hover:border-slate-600'
                  }`}
                  style={{ backgroundColor: preset.value }}
                  title={preset.name}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Grid & Zoom Group */}
        <div className="border-2 border-cyan-300 rounded-lg p-3 bg-cyan-50 shadow-sm">
          <div className={vertical ? 'flex flex-col items-start gap-2' : 'flex gap-2 items-center flex-wrap'}>
            <button
              onClick={onToggleGrid}
              className={`btn btn-sm gap-1 font-medium transition-all border-2 text-slate-900 ${
                showGrid
                  ? 'btn-success shadow-md border-slate-900'
                  : 'btn-outline hover:border-cyan-400 hover:bg-cyan-100 border-slate-300'
              }`}
            >
              <span className="text-lg">⊞</span>
              <span className={labelClass}>グリッド</span>
            </button>
            <span className={`text-xs font-bold text-cyan-700 ${labelClass}`}>ズーム:</span>
            <button
              onClick={onZoomOut}
              className="btn btn-xs btn-outline hover:btn-info font-bold transition-all"
            >
              −
            </button>
            <span className="text-sm font-bold w-12 text-center text-cyan-700 bg-white rounded px-1 py-0.5">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={onZoomIn}
              className="btn btn-xs btn-outline hover:btn-info font-bold transition-all"
            >
              +
            </button>
            <button
              onClick={onZoomReset}
              className="btn btn-xs btn-outline hover:btn-info font-bold transition-all"
            >
              リセット
            </button>
          </div>
        </div>

        {!vertical && <div className="flex-1"></div>}
        {!vertical && saveControls}
      </div>
    </div>
  )
}
