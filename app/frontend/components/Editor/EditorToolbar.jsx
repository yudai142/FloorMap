import React, { useState } from 'react'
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
  historyIndex,
  historyLength,
}) {
  const { setCurrentTool, drawMode, setDrawMode, selectedColor, setSelectedColor, selectedElements, clearSelection } = useEditorStore()
  const hasSelection = selectedElements.length > 0
  const [showLabels, setShowLabels] = useState(() => {
    try {
      return window.localStorage.getItem('editorToolbarShowLabels') === 'true'
    } catch {
      return false
    }
  })
  const toggleLabels = () => {
    setShowLabels((value) => {
      const next = !value
      try {
        window.localStorage.setItem('editorToolbarShowLabels', String(next))
      } catch {
        // 保存できない環境では表示の切り替えだけ行う
      }
      return next
    })
  }
  const btnSize = vertical ? 'btn-xs' : 'btn-sm'
  const labelClass = vertical ? (showLabels ? 'inline' : 'hidden') : 'hidden sm:inline'
  // PC のサイドバーでアイコンだけ表示するときは正方形の小さいボタンにする
  const compact = vertical && !showLabels
  // サイドバーのボタンは文字あり・アイコンのみのどちらでも小さく収める
  const compactBtn = vertical ? `whitespace-nowrap ${showLabels ? 'h-7 min-h-0 px-1 gap-0.5' : 'h-7 w-7 min-h-0 p-0'}` : ''
  const labelSize = vertical ? 'text-[11px]' : 'text-sm'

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

  return (
    <div
      className={
        vertical
          ? `editor-toolbar order-last flex max-h-[38vh] w-full shrink-0 flex-col overflow-hidden border-t border-base-300 bg-base-100 shadow-sm md:order-none md:h-full md:max-h-none md:border-r md:border-t-0 ${showLabels ? 'md:w-52' : 'md:w-32'}`
          : 'editor-toolbar bg-base-100 border-b border-base-300 shadow-sm'
      }
    >
      {vertical && (
        <div className="shrink-0 space-y-1.5 border-b border-slate-200 bg-base-100 p-1.5">
          {vertical && (
            <button
              type="button"
              onClick={toggleLabels}
              aria-pressed={showLabels}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              {showLabels ? '文字あり' : 'アイコンのみ'}
            </button>
          )}
          {/* Grid & Zoom Group */}
          <div className={`border-2 border-cyan-300 rounded-lg bg-cyan-50 shadow-sm ${vertical ? 'p-1.5' : 'p-3'}`}>
            <div className={vertical ? 'grid grid-cols-2 items-center gap-1' : 'flex gap-2 items-center flex-wrap'}>
              <button
                onClick={onToggleGrid}
                className={`btn ${btnSize} ${compactBtn} gap-1 font-medium transition-all border-2 text-slate-900 ${
                  showGrid
                    ? 'btn-success shadow-md border-slate-900'
                    : 'btn-outline hover:border-cyan-400 hover:bg-cyan-100 border-slate-300'
                }`}
              >
                <span className="text-lg">⊞</span>
                <span className={labelClass}>グリッド</span>
              </button>
              <span className={`${vertical ? 'col-span-2 ' : ''}text-xs font-bold text-cyan-700 ${labelClass}`}>ズーム:</span>
              <div className={vertical ? 'col-span-2 flex items-center justify-between gap-0.5' : 'contents'}>
              <button
                onClick={onZoomOut}
                className={`btn btn-xs btn-outline hover:btn-info font-bold transition-all ${compactBtn}`}
              >
                −
              </button>
              <span className={`${vertical ? 'text-xs' : 'text-sm'} font-bold ${vertical ? '' : 'w-12'} text-center text-cyan-700 bg-white rounded px-1 py-0.5`}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={onZoomIn}
                className={`btn btn-xs btn-outline hover:btn-info font-bold transition-all ${compactBtn}`}
              >
                +
              </button>
              </div>
              <button
                onClick={onZoomReset}
                className={`btn btn-xs btn-outline hover:btn-info font-bold transition-all ${compactBtn}`}
                title="ズームをリセット (100%)"
              >
                <span className="text-sm">↺</span>
                <span className={labelClass}>リセット</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <div className={vertical ? 'flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-1.5' : 'flex gap-3 p-4 flex-wrap'}>
        {/* Tool Selection Group */}
        <div className={`border-2 border-blue-300 rounded-lg bg-blue-50 shadow-sm ${vertical ? 'p-1.5' : 'p-3'}`}>
          <div className={vertical ? (compact ? 'grid grid-cols-3 gap-1' : 'grid grid-cols-2 gap-1') : 'flex gap-1 flex-wrap'}>
            {tools.map((tool) => {
              const isDeselect = tool.id === 'select' && hasSelection
              return (
              <button
                key={tool.id}
                onClick={() => (isDeselect ? clearSelection() : setCurrentTool(tool.id))}
                className={`btn ${btnSize} ${compactBtn} gap-1 font-medium transition-all text-slate-900 border-2 ${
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
                <span className={`${labelClass} ${labelSize}`}>
                  {isDeselect ? `選択解除 (${selectedElements.length})` : tool.label}
                </span>
              </button>
              )
            })}
          </div>
        </div>

        {/* History Controls Group */}
        <div className={`border-2 border-orange-300 rounded-lg bg-orange-50 shadow-sm ${vertical ? 'p-1.5' : 'p-3'}`}>
          <div className={vertical ? 'flex flex-wrap items-center gap-1' : 'flex gap-2 items-center'}>
            <span className={`text-xs font-bold text-orange-700 ${labelClass}`}>編集:</span>
            <button
              onClick={onUndo}
              disabled={historyIndex <= 0}
              className={`btn ${btnSize} ${compactBtn} btn-outline hover:btn-warning disabled:btn-ghost disabled:opacity-50 gap-1 font-medium transition-all`}
              title="戻す (Ctrl+Z)"
            >
              <span className="text-lg">↶</span>
              <span className={labelClass}>戻す</span>
            </button>
            <button
              onClick={onRedo}
              disabled={historyIndex >= historyLength - 1}
              className={`btn ${btnSize} ${compactBtn} btn-outline hover:btn-warning disabled:btn-ghost disabled:opacity-50 gap-1 font-medium transition-all`}
              title="やり直す (Ctrl+Y)"
            >
              <span className="text-lg">↷</span>
              <span className={labelClass}>やり直す</span>
            </button>
          </div>
        </div>

        {/* Draw Mode Group */}
        {['line', 'rectangle', 'circle', 'arrow', 'polygon'].includes(currentTool) && (
          <div className={`border-2 border-purple-300 rounded-lg bg-purple-50 shadow-sm ${vertical ? 'p-1.5' : 'p-3'}`}>
            <div className={vertical ? 'flex flex-wrap items-center gap-1' : 'flex gap-2 items-center'}>
              <span className={`text-xs font-bold text-purple-700 ${labelClass}`}>描画:</span>
              <button
                onClick={() => setDrawMode('click')}
                className={`btn ${btnSize} ${vertical ? 'h-7 min-h-0 px-1 text-[11px] whitespace-nowrap' : ''} font-medium transition-all border-2 ${
                  drawMode === 'click'
                    ? 'btn-secondary shadow-md border-slate-900'
                    : 'btn-outline hover:border-purple-400 hover:bg-purple-100 border-slate-300'
                }`}
              >
                {compact ? '2点' : '2点選択'}
              </button>
              <button
                onClick={() => setDrawMode('drag')}
                className={`btn ${btnSize} ${vertical ? 'h-7 min-h-0 px-1 text-[11px] whitespace-nowrap' : ''} font-medium transition-all border-2 ${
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
        <div className={`border-2 border-green-300 rounded-lg bg-green-50 shadow-sm ${vertical ? 'p-1.5' : 'p-3'}`}>
          <div className={vertical ? 'flex flex-wrap items-center gap-1' : 'flex gap-2 items-center'}>
            <span className={`text-xs font-bold text-green-700 ${labelClass}`}>色:</span>
            <div className={vertical ? 'grid grid-cols-4 gap-1' : 'flex gap-2'}>
              {colorPresets.map((preset) => (
                <button
                  key={preset.value}
                  onClick={() => setSelectedColor(preset.value)}
                  className={`${vertical ? 'h-5 w-5' : 'h-8 w-8'} rounded-lg border-3 transition-all cursor-pointer shadow-sm hover:scale-110 ${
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


      </div>
    </div>
  )
}
