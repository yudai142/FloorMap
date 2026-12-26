import React, { useState, useEffect, useRef, useMemo } from 'react'
import { usePage } from '@inertiajs/react'
import { ErrorAlert, SuccessAlert } from '../../components/Alert'
import { subscribeToRoom, unsubscribeFromRoom } from '../../../javascript/channels/rooms_channel'

// Suppress 422 console errors from check-in/check-out
const originalError = console.error
const originalWarn = console.warn
const suppressMessages = (message) => {
  const msg = String(message)
  return msg.includes('422') && msg.includes('check_in')
}
console.error = function(...args) {
  if (!suppressMessages(args.join(' '))) {
    originalError.apply(console, args)
  }
}
console.warn = function(...args) {
  if (!suppressMessages(args.join(' '))) {
    originalWarn.apply(console, args)
  }
}

export default function RoomShow() {
  const { room, seats: initialSeats, current_user, current_session: initialSession, auth } = usePage().props
  const [alert, setAlert] = useState(null)
  const [seats, setSeats] = useState(initialSeats || [])
  const [sessions, setSessions] = useState([])
  const [seatSort, setSeatSort] = useState('number')
  const [seatFilter, setSeatFilter] = useState('all')

  const seatNumber = (seat) => parseInt(String(seat.seat_identifier || seat.label || '').replace(/\D/g, ''), 10) || 0

  const activeSessionOf = (seat) => sessions.find((s) => s.seat_id === seat.id && s.status === 'active')

  const sortedSeats = useMemo(() => {
    return [...(seats || [])].sort((a, b) => {
      if (seatSort === 'number') return seatNumber(a) - seatNumber(b)
      const sessionA = activeSessionOf(a)
      const sessionB = activeSessionOf(b)
      if (!!sessionA !== !!sessionB) return sessionA ? -1 : 1
      if (sessionA && sessionB) {
        const diff = (new Date(sessionA.check_in_time).getTime() || 0) - (new Date(sessionB.check_in_time).getTime() || 0)
        if (diff !== 0) return diff
      }
      return seatNumber(a) - seatNumber(b)
    })
  }, [seats, sessions, seatSort])

  const visibleSeats = useMemo(
    () => (seatFilter === 'occupied' ? sortedSeats.filter((seat) => activeSessionOf(seat)) : sortedSeats),
    [sortedSeats, sessions, seatFilter]
  )
  const [currentSession, setCurrentSession] = useState(initialSession)
  const [autoCheckoutEnabled, setAutoCheckoutEnabled] = useState(false)
  const [autoCheckoutTime, setAutoCheckoutTime] = useState('')
  const [deviceId, setDeviceId] = useState('')
  const [prevUserSeatId, setPrevUserSeatId] = useState(null)

  // Canvas zoom and pan
  const [zoom, setZoom] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [isResizing, setIsResizing] = useState(null) // 'horizontal', 'vertical', or 'both'
  const [canvasSize, setCanvasSize] = useState({ width: room.width || 1000, height: room.height || 700 })
  const svgRef = useRef(null)

  // Initialize device ID and previous seat on mount
  useEffect(() => {
    try {
      let id = localStorage.getItem('deviceId')
      if (!id) {
        id = `device-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
        localStorage.setItem('deviceId', id)
      }
      setDeviceId(id)

      // 初期座席を設定
      if (initialSession?.seat_id) {
        setPrevUserSeatId(initialSession.seat_id)
      }
    } catch (error) {
      console.error('Failed to initialize device ID:', error)
    }
  }, [])

  // データロード
  const fetchSessions = async () => {
    try {
      let url = `/rooms/${room.share_token}/canvas_data.json`
      // For unauthenticated users, include deviceId in query params
      if (!current_user && deviceId) {
        url += `?device_identifier=${encodeURIComponent(deviceId)}`
      }
      const response = await fetch(url)
      if (!response.ok) {
        return
      }
      const data = await response.json()
      setSessions(data.sessions || [])
      // Update seats data with position and occupant info
      if (data.seats) {
        setSeats(data.seats)
      }
      // Update current session from response
      if (data.current_user_session) {
        setCurrentSession(data.current_user_session)
        setAutoCheckoutEnabled(data.current_user_session.user_auto_checkout_enabled || false)
        // Only update time if server has a value, otherwise preserve user's input
        if (data.current_user_session.user_auto_checkout_time) {
          const dateTime = new Date(data.current_user_session.user_auto_checkout_time)
          const isoString = dateTime.toISOString().slice(0, 16)
          setAutoCheckoutTime(isoString)
        }
        // Don't clear autoCheckoutTime on refresh - preserve user's input
      } else {
        setCurrentSession(null)
        setAutoCheckoutEnabled(false)
        setAutoCheckoutTime('')
      }
    } catch (error) {
      // Silent fail
    }
  }

  useEffect(() => {
    fetchSessions()
    // 3秒ごとにセッション情報を更新
    const interval = setInterval(fetchSessions, 3000)
    return () => clearInterval(interval)
  }, [room.id, deviceId, current_user])

  // ActionCable subscription for real-time updates
  useEffect(() => {
    const subscriptionPromise = subscribeToRoom(room.share_token, {
      onUserAutoCheckoutUpdated: (data) => {
        if (currentSession && data.session_id === currentSession.id) {
          setCurrentSession(prev => ({
            ...prev,
            user_auto_checkout_enabled: data.user_auto_checkout_enabled,
            user_auto_checkout_time: data.user_auto_checkout_time
          }))
          setAutoCheckoutEnabled(data.user_auto_checkout_enabled)
          if (data.user_auto_checkout_time) {
            const dateTime = new Date(data.user_auto_checkout_time)
            const isoString = dateTime.toISOString().slice(0, 16)
            setAutoCheckoutTime(isoString)
          }
        }
      },
      onRoomAutoCheckoutUpdated: (data) => {
        // ルーム全体の自動離席時刻が更新された
        console.log('Room auto checkout updated:', data)
        // Optionally refresh sessions to get latest data
        fetchSessions()
      }
    })

    return () => {
      subscriptionPromise
        .then((subscription) => unsubscribeFromRoom(subscription))
        .catch((err) => console.error('ActionCable unsubscribe failed:', err))
    }
  }, [room.share_token, currentSession])

  // 初期化時に props から設定を復元
  useEffect(() => {
    if (currentSession) {
      setAutoCheckoutEnabled(currentSession.user_auto_checkout_enabled || false)
      if (currentSession.user_auto_checkout_time) {
        // ISO形式に変換
        const dateTime = new Date(currentSession.user_auto_checkout_time)
        const isoString = dateTime.toISOString().slice(0, 16)
        setAutoCheckoutTime(isoString)
      }
    }
  }, [currentSession])

  // チェックボックスの状態が変わったら即座に保存
  const handleCheckboxChange = async (checked) => {
    setAutoCheckoutEnabled(checked)
    try {
      const requestBody = {
        auto_checkout_settings: {
          auto_checkout_enabled: checked,
          auto_checkout_time: autoCheckoutTime || null
        }
      }
      // For unauthenticated users, include device_identifier
      if (!current_user && deviceId) {
        requestBody.device_identifier = deviceId
      }

      const response = await fetch(`/rooms/${room.share_token}/update_auto_checkout_settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content,
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const error = await response.json()
        const errorMsg = error.errors ? error.errors.join(', ') : error.message
        alert(`エラー: ${errorMsg}`)
        setAutoCheckoutEnabled(!checked)
      } else {
        // Refresh sessions after successful save
        await fetchSessions()
      }
    } catch (error) {
      setAutoCheckoutEnabled(!checked)
    }
  }

  // 確定ボタンで日時を保存
  const handleSaveCheckoutTime = async () => {
    try {
      const requestBody = {
        auto_checkout_settings: {
          auto_checkout_enabled: autoCheckoutEnabled,
          auto_checkout_time: autoCheckoutTime
        }
      }
      // For unauthenticated users, include device_identifier
      if (!current_user && deviceId) {
        requestBody.device_identifier = deviceId
      }

      const response = await fetch(`/rooms/${room.share_token}/update_auto_checkout_settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content,
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (response.ok) {
        alert('離席日時を保存しました')
      } else {
        alert('離席日時の保存に失敗しました')
      }
    } catch (error) {
      alert('離席日時の保存に失敗しました')
    }
  }

  const handleCheckIn = async (seatId) => {
    try {
      setAlert(null)
      let checkoutTimer = 60

      // 自動離席が有効な場合、日時から分数を計算
      if (autoCheckoutEnabled && autoCheckoutTime) {
        const checkoutTime = new Date(autoCheckoutTime)
        const now = new Date()
        checkoutTimer = Math.round((checkoutTime - now) / 60000) // 分に変換

        if (checkoutTimer <= 0) {
          setAlert({ type: 'error', message: '離席日時は現在時刻より後に設定してください' })
          return
        }
      }

      // For unauthenticated users, prompt for name
      let userName = null
      if (!current_user) {
        userName = prompt('お名前を入力してください:')
        if (!userName || !userName.trim()) {
          setAlert({ type: 'error', message: 'お名前を入力してください' })
          return
        }
      }

      const requestBody = {
        seat_id: seatId,
        checkout_timer_minutes: checkoutTimer
      }

      // Add device info for unauthenticated users
      if (!current_user && deviceId) {
        requestBody.device_identifier = deviceId
        requestBody.user_name = userName.trim()
      }

      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 30000)

      const response = await fetch('/sessions/check_in.json', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content,
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      // 5秒待機してからUIを更新（status code に関わらず always refresh）
      await new Promise(resolve => setTimeout(resolve, 5000))

      // response が 200 の場合は成功
      if (response.ok) {
        // 5秒待機後に fetchSessions で最新データを取得
        await fetchSessions()

        // seats state の更新を待つため、追加で待機
        await new Promise(resolve => setTimeout(resolve, 500))

        // 現在のユーザー座席を確認
        const currentUserName = current_user ? current_user.name : userName
        const updatedSeats = seats.find(s => s.occupied && s.occupant_name === currentUserName)

        // 座席 ID が変わったかで判定（座席移動 or 新規着席）
        if (prevUserSeatId && prevUserSeatId !== seatId) {
          // 座席移動の場合
          const prevSeat = initialSeats.find(s => s.id === prevUserSeatId)
          const newSeat = initialSeats.find(s => s.id === seatId)
          const prevSeatLabel = prevSeat?.label || `座席${prevUserSeatId}`
          const newSeatLabel = newSeat?.label || `座席${seatId}`
          setAlert({ type: 'success', message: `${prevSeatLabel}から${newSeatLabel}に移動しました` })
          setPrevUserSeatId(seatId)
        } else {
          // 新規着席の場合
          const newSeat = initialSeats.find(s => s.id === seatId)
          const seatLabel = newSeat?.label || `座席${seatId}`
          setAlert({ type: 'success', message: `${seatLabel}に着席しました` })
          setPrevUserSeatId(seatId)
        }

        // 5秒後にアラートを自動消去
        setTimeout(() => setAlert(null), 5000)
      } else {
        await fetchSessions()
      }

      if (autoCheckoutEnabled && autoCheckoutTime) {
        const timeStr = new Date(autoCheckoutTime).toLocaleString('ja-JP')
        console.log(`${timeStr} に自動離席します`)
      }
    } catch (error) {
      setAlert({ type: 'error', message: 'チェックインに失敗しました。もう一度お試しください。' })
      // 5秒後にアラートを自動消去
      setTimeout(() => setAlert(null), 5000)
    }
  }

  const handleCheckOut = async (sessionId) => {
    try {
      setAlert(null)
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 30000)

      const response = await fetch(`/sessions/check_out.json?session_id=${sessionId}`, {
        method: 'DELETE',
        headers: {
          'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content,
          'Accept': 'application/json'
        },
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      // 5秒待機してからUIを更新（status code に関わらず always refresh）
      await new Promise(resolve => setTimeout(resolve, 5000))
      await fetchSessions()

      setAlert({ type: 'success', message: '離席しました' })
      // 5秒後にアラートを自動消去
      setTimeout(() => setAlert(null), 5000)
    } catch (error) {
      setAlert({ type: 'error', message: 'チェックアウトに失敗しました。もう一度お試しください。' })
      // 5秒後にアラートを自動消去
      setTimeout(() => setAlert(null), 5000)
    }
  }

  const canManage = current_user && (current_user.id === room.user_id || current_user.role === 'admin')

  const handleCanvasWheel = (e) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.8 : 1.2
    setZoom(prevZoom => Math.max(0.5, Math.min(5, prevZoom * delta)))
  }

  const handleCanvasMouseDown = (e) => {
    setIsDragging(true)
    setDragStart({ x: e.clientX, y: e.clientY })
  }

  const handleCanvasMouseMove = (e) => {
    if (!isDragging || !svgRef.current) return

    const deltaX = (e.clientX - dragStart.x) * 2.5
    const deltaY = (e.clientY - dragStart.y) * 2.5

    const svg = svgRef.current
    const rect = svg.getBoundingClientRect()
    const svgWidth = rect.width
    const svgHeight = rect.height

    const canvasWidth = (room.width || 1000) * zoom
    const canvasHeight = (room.height || 700) * zoom

    // 制限値を計算
    const maxPanX = Math.max(0, (canvasWidth - svgWidth) / 2)
    const maxPanY = Math.max(0, (canvasHeight - svgHeight) / 2)
    const minPanX = -maxPanX
    const minPanY = -maxPanY

    // panX, panY を制限
    const newPanX = Math.max(minPanX, Math.min(maxPanX, panX + deltaX))
    const newPanY = Math.max(minPanY, Math.min(maxPanY, panY + deltaY))

    setPanX(newPanX)
    setPanY(newPanY)
    setDragStart({ x: e.clientX, y: e.clientY })
  }

  const handleCanvasMouseUp = () => {
    setIsDragging(false)
    setIsResizing(null)
  }

  const handleResizeMouseDown = (direction) => (e) => {
    e.preventDefault()
    setIsResizing(direction)
    setDragStart({ x: e.clientX, y: e.clientY })
  }

  const handleResizeMouseMove = (e) => {
    if (!isResizing) return

    const deltaX = e.clientX - dragStart.x
    const deltaY = e.clientY - dragStart.y

    if (isResizing === 'horizontal' || isResizing === 'both') {
      setCanvasSize(prev => ({
        ...prev,
        width: Math.max(100, prev.width + deltaX)
      }))
    }

    if (isResizing === 'vertical' || isResizing === 'both') {
      setCanvasSize(prev => ({
        ...prev,
        height: Math.max(100, prev.height + deltaY)
      }))
    }

    setDragStart({ x: e.clientX, y: e.clientY })
  }

  return (
    <div className="room-detail-page">
      {/* ナビゲーション */}
      <div className="navbar-header">
        <a href="/rooms" className="back-link">← ルーム一覧に戻る</a>
        <h1 className="room-title">{room.name}</h1>
        {canManage && (
          <div className="action-buttons">
            <a href={`/rooms/${room.share_token}/canvas_editor`} className="btn-primary">
              座席配置図を編集
            </a>
          </div>
        )}
      </div>

      {/* URL共有セクション */}
      <div style={{
        backgroundColor: '#f0f9ff',
        borderBottom: '1px solid #dbeafe',
        padding: '16px 24px',
        margin: '0 0 20px 0'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          justifyContent: 'space-between'
        }}>
          <div style={{ flex: 1 }}>
            <p style={{
              margin: '0 0 8px 0',
              fontSize: '14px',
              fontWeight: '600',
              color: '#1e40af'
            }}>
              🔗 ルームのURLを共有
            </p>
            <p style={{
              margin: '0',
              fontSize: '13px',
              color: '#1e3a8a'
            }}>
              ボタンをクリックしてURLをコピーしたら、他の人に共有してください。リンクを開くだけで着席状況を確認できます。
            </p>
          </div>
          <button
            onClick={() => {
              const url = window.location.href
              navigator.clipboard.writeText(url).then(() => {
                alert('ルームのURLをコピーしました！他の人に共有してください。')
              }).catch(() => {
                alert('URLのコピーに失敗しました')
              })
            }}
            style={{
              padding: '10px 20px',
              fontSize: '14px',
              fontWeight: '600',
              backgroundColor: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'background-color 0.2s',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)'
            }}
            onMouseEnter={(e) => e.target.style.backgroundColor = '#2563eb'}
            onMouseLeave={(e) => e.target.style.backgroundColor = '#3b82f6'}
          >
            📋 URLをコピー
          </button>
        </div>
      </div>

      {/* 全員離席設定セクション */}
      {room.auto_checkout_enabled && room.auto_checkout_time && (
        <div style={{
          backgroundColor: '#fef3c7',
          borderBottom: '1px solid #fcd34d',
          padding: '16px 24px',
          margin: '0 0 20px 0'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}>
            <span style={{
              fontSize: '24px'
            }}>⏰</span>
            <div style={{ flex: 1 }}>
              <p style={{
                margin: '0',
                fontSize: '13px',
                color: '#b45309'
              }}>
                {room.auto_checkout_time ? new Date(room.auto_checkout_time).toLocaleString('ja-JP') : '設定時刻'} に全員が自動的に離席されます
              </p>
            </div>
          </div>
        </div>
      )}

      {/* アラート表示 */}
      {alert && (
        <div style={{
          position: 'fixed',
          top: '20px',
          left: '20px',
          right: '20px',
          zIndex: 50,
          maxWidth: '500px'
        }}>
          {alert.type === 'error' ? (
            <ErrorAlert
              message={alert.message}
              onDismiss={() => setAlert(null)}
              autoClose={true}
              duration={5000}
            />
          ) : (
            <SuccessAlert
              message={alert.message}
              onDismiss={() => setAlert(null)}
              autoClose={true}
              duration={5000}
            />
          )}
        </div>
      )}

      <div className="room-container">
        {/* 左パネル：座席配置図 */}
        <div className="left-panel">
          <div className="panel-header">
            <h2>座席配置図</h2>
            <div className="legend">
              <span className="legend-item">
                <span className="dot occupied"></span> 使用中 ({room.occupied_count || 0})
              </span>
              <span className="legend-item">
                <span className="dot available"></span> 空き ({(room.seats_count || 0) - (room.occupied_count || 0)})
              </span>
            </div>

            {/* ズームコントロール */}
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#475569' }}>拡大: </label>
              <input
                type="range"
                min="0.5"
                max="5"
                step="0.1"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                style={{ flex: 1, cursor: 'pointer' }}
              />
              <select
                value={Math.round(zoom * 10) / 10}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                style={{
                  padding: '4px 8px',
                  fontSize: '12px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px',
                  backgroundColor: 'white',
                  cursor: 'pointer'
                }}
              >
                {[0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0].map((val) => (
                  <option key={val} value={val}>
                    {(val * 100).toFixed(0)}%
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            style={{ position: 'relative', display: 'block', width: '100%', height: 'calc(100vh - 180px)' }}
            onMouseMove={(e) => {
              handleCanvasMouseMove(e)
              handleResizeMouseMove(e)
            }}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
          >
          <svg
            ref={svgRef}
            id="room-canvas"
            className="room-canvas"
            viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
            preserveAspectRatio="xMidYMid meet"
            style={{
              border: '1px solid #e2e8f0',
              backgroundColor: 'white',
              width: '100%',
              height: '100%',
              cursor: isDragging ? 'grabbing' : 'grab'
            }}
            onWheel={handleCanvasWheel}
            onMouseDown={handleCanvasMouseDown}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
          >
            {/* グリッド背景 */}
            <defs>
              <pattern id="smallGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#e2e8f0" strokeWidth="0.5" />
              </pattern>
            </defs>

            <g transform={`translate(${panX}, ${panY}) scale(${zoom})`}>
              <rect width={room.width || 1000} height={room.height || 700} fill="url(#smallGrid)" />

            {/* 上面図（図形） */}
            {room.floor_plan_data && room.floor_plan_data.map((shape, idx) => {
              if (shape.type === 'rectangle') {
                return (
                  <rect
                    key={`shape-${idx}`}
                    x={shape.x}
                    y={shape.y}
                    width={shape.width}
                    height={shape.height}
                    fill={shape.fill || 'none'}
                    stroke={shape.color || '#64748b'}
                    strokeWidth={shape.lineWidth || 2}
                  />
                )
              } else if (shape.type === 'line') {
                return (
                  <line
                    key={`shape-${idx}`}
                    x1={shape.x1}
                    y1={shape.y1}
                    x2={shape.x2}
                    y2={shape.y2}
                    stroke={shape.color || '#64748b'}
                    strokeWidth={shape.lineWidth || 2}
                  />
                )
              } else if (shape.type === 'circle') {
                return (
                  <circle
                    key={`shape-${idx}`}
                    cx={shape.cx}
                    cy={shape.cy}
                    r={shape.r}
                    fill={shape.fill || 'none'}
                    stroke={shape.color || '#64748b'}
                    strokeWidth={shape.lineWidth || 2}
                  />
                )
              } else if (shape.type === 'arrow') {
                const headlen = 15
                const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1)
                const color = shape.color || '#64748b'
                return (
                  <g key={`shape-${idx}`}>
                    <line
                      x1={shape.x1}
                      y1={shape.y1}
                      x2={shape.x2}
                      y2={shape.y2}
                      stroke={color}
                      strokeWidth={shape.lineWidth || 2}
                    />
                    <polygon
                      points={`${shape.x2},${shape.y2} ${shape.x2 - headlen * Math.cos(angle - Math.PI / 6)},${shape.y2 - headlen * Math.sin(angle - Math.PI / 6)} ${shape.x2 - headlen * Math.cos(angle + Math.PI / 6)},${shape.y2 - headlen * Math.sin(angle + Math.PI / 6)}`}
                      fill={color}
                    />
                  </g>
                )
              } else if (shape.type === 'text') {
                return (
                  <text
                    key={`shape-${idx}`}
                    x={shape.x}
                    y={shape.y}
                    fontSize="14"
                    fill={shape.color || '#1e293b'}
                  >
                    {shape.text}
                  </text>
                )
              } else if (shape.type === 'polygon') {
                return (
                  <polygon
                    key={`shape-${idx}`}
                    points={shape.points}
                    fill={shape.fill || 'none'}
                    stroke={shape.color || '#06b6d4'}
                    strokeWidth={shape.lineWidth || 2}
                  />
                )
              }
              return null
            })}

            {/* 座席 */}
            {seats && seats.map((seat) => {
              const session = sessions.find(s => s.seat_id === seat.id && s.status === 'active')
              const isOccupied = seat.occupied || !!session
              const displayText = (isOccupied && seat.occupant_name) ? seat.occupant_name : seat.label
              const posX = seat.position_x ?? 0
              const posY = seat.position_y ?? 0
              return (
                <g key={`seat-${seat.id}`} transform={`translate(${posX}, ${posY})`}>
                  <circle
                    r="12"
                    fill={isOccupied ? '#f87171' : '#4ade80'}
                    stroke="#065f46"
                    strokeWidth="2"
                    style={{ cursor: 'pointer' }}
                    onClick={() => session ? handleCheckOut(session.id) : handleCheckIn(seat.id)}
                  />
                  <text
                    x="16"
                    y="4"
                    fontSize="12"
                    fill="#000"
                    fontWeight="bold"
                    style={{ pointerEvents: 'none' }}
                  >
                    {displayText}
                  </text>
                </g>
              )
            })}
            </g>
          </svg>
          </div>
        </div>

        {/* 右パネル：座席一覧 */}
        <div className="right-panel">
          {/* 自動離席設定パネル - 着席中のみ表示 */}
          {currentSession && (
          <div className="auto-checkout-panel">
            <div className="panel-header">
              <h3>自動離席設定</h3>
            </div>
            <div className="auto-checkout-content">
              <label className="auto-checkout-checkbox">
                <input
                  type="checkbox"
                  checked={autoCheckoutEnabled}
                  onChange={(e) => handleCheckboxChange(e.target.checked)}
                />
                <span>自動離席を有効にする</span>
              </label>
              {autoCheckoutEnabled && (
                <div className="auto-checkout-input-group">
                  <label htmlFor="checkout-time">離席日時:</label>
                  <input
                    id="checkout-time"
                    type="datetime-local"
                    value={autoCheckoutTime}
                    onChange={(e) => setAutoCheckoutTime(e.target.value)}
                  />
                  <button
                    onClick={handleSaveCheckoutTime}
                    className="btn-confirm-checkout"
                  >
                    確定
                  </button>
                </div>
              )}
            </div>
          </div>
          )}

          <div className="panel-header flex flex-col items-start gap-2">
            <h2>座席ステータス一覧</h2>
            <div className="flex flex-col items-start gap-2">
              <div className="flex gap-1">
                {[
                  { key: 'all', label: 'すべて' },
                  { key: 'occupied', label: '着席中のみ' },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setSeatFilter(option.key)}
                    aria-pressed={seatFilter === option.key}
                    className={`px-3 py-1 rounded border text-xs font-medium ${
                      seatFilter === option.key
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1">
                {[
                  { key: 'number', label: '番号順' },
                  { key: 'checkin', label: '着席順' },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setSeatSort(option.key)}
                    aria-pressed={seatSort === option.key}
                    className={`px-3 py-1 rounded border text-xs font-medium ${
                      seatSort === option.key
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="seats-table-container">
            {seats && seats.length > 0 ? (
              visibleSeats.length === 0 ? (
                <div className="empty-state">
                  <p>着席中の座席はありません</p>
                </div>
              ) : (
              <div className="seats-grid">
                {visibleSeats.map((seat) => {
                  const session = sessions.find(s => s.seat_id === seat.id && s.status === 'active')
                  return (
                    <div key={seat.id} className="seat-item">
                      <div className="seat-info">
                        <span className={`seat-status ${session ? 'occupied' : 'available'}`}>
                          {seat.seat_identifier}
                        </span>
                        {session && (
                          <span className="occupant-name">
                            {session.user?.username || session.user_name || session.visitor?.display_name || '不明'}
                          </span>
                        )}
                      </div>

                      {session ? (
                        <button
                          onClick={() => handleCheckOut(session.id)}
                          className="btn-checkout"
                          disabled={
                            current_user ? (
                              current_user.id !== session.user_id &&
                              current_user.id !== room.user_id &&
                              current_user.role !== 'admin'
                            ) : (
                              session.device_identifier !== deviceId
                            )
                          }
                        >
                          離席
                        </button>
                      ) : (
                        <button
                          onClick={() => handleCheckIn(seat.id)}
                          className="btn-checkin"
                        >
                          着席
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
              )
            ) : (
              <div className="empty-state">
                <p>座席が登録されていません</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .room-detail-page {
          background-color: #f8fafc;
          min-height: 100vh;
        }

        .navbar-header {
          background-color: white;
          border-bottom: 1px solid #e2e8f0;
          padding: 16px 64px;
          display: flex;
          align-items: center;
          gap: 24px;
        }

        .back-link {
          color: #3b82f6;
          text-decoration: none;
          font-weight: 500;
          white-space: nowrap;
        }

        .back-link:hover {
          color: #2563eb;
        }

        .room-title {
          font-size: 24px;
          font-weight: bold;
          color: #0f172a;
          margin: 0;
          flex: 1;
        }

        .action-buttons {
          display: flex;
          gap: 12px;
        }

        .btn-primary {
          background-color: #3b82f6;
          color: white;
          border: none;
          padding: 10px 20px;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 600;
          text-decoration: none;
          display: inline-block;
          transition: background-color 0.2s;
        }

        .btn-primary:hover {
          background-color: #2563eb;
        }

        .room-container {
          display: grid;
          grid-template-columns: 1fr 280px;
          gap: 16px;
          max-width: 100%;
          margin: 0;
          padding: 16px 12px;
          height: calc(100vh - 100px);
        }

        .left-panel {
          background-color: white;
          border-radius: 8px;
          padding: 12px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }

        .right-panel {
          background-color: white;
          border-radius: 8px;
          padding: 12px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
          overflow-y: auto;
        }

        .panel-header {
          margin-bottom: 12px;
          padding-bottom: 12px;
          border-bottom: 1px solid #e2e8f0;
          flex-shrink: 0;
        }

        .panel-header h2 {
          font-size: 16px;
          font-weight: 600;
          color: #0f172a;
          margin: 0;
        }

        .legend {
          display: flex;
          gap: 16px;
          font-size: 14px;
          color: #475569;
          flex-wrap: wrap;
        }

        .legend-item {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .dot {
          display: inline-block;
          width: 12px;
          height: 12px;
          border-radius: 50%;
        }

        .dot.occupied {
          background-color: #ef4444;
        }

        .dot.available {
          background-color: #4ade80;
        }

        .occupancy {
          font-weight: 600;
          color: #0f172a;
        }

        .room-canvas {
          width: 100%;
          height: auto;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          background-color: #fafbfc;
        }

        .seats-table-container {
          max-height: 600px;
          overflow-y: auto;
        }

        .seats-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 12px;
        }

        .seat-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 12px;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          background-color: #f8fafc;
        }

        .seat-info {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .seat-status {
          font-weight: 600;
          font-size: 14px;
        }

        .seat-status.occupied {
          color: #ef4444;
        }

        .seat-status.available {
          color: #4ade80;
        }

        .occupant-name {
          font-size: 12px;
          color: #64748b;
        }

        .btn-checkin,
        .btn-checkout {
          padding: 6px 12px;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
          transition: all 0.2s;
        }

        .btn-checkin {
          background-color: #4ade80;
          color: white;
        }

        .btn-checkin:hover {
          background-color: #22c55e;
        }

        .btn-checkout {
          background-color: #ef4444;
          color: white;
        }

        .btn-checkout:hover {
          background-color: #dc2626;
        }

        .btn-checkout:disabled {
          background-color: #cbd5e1;
          cursor: not-allowed;
        }

        .empty-state {
          text-align: center;
          padding: 40px 20px;
          color: #64748b;
        }

        .auto-checkout-panel {
          background-color: #f0fdf4;
          border: 1px solid #bbf7d0;
          border-radius: 8px;
          padding: 16px;
          margin-bottom: 20px;
        }

        .auto-checkout-panel .panel-header {
          margin-bottom: 12px;
          padding-bottom: 8px;
          border-bottom: 1px solid #bbf7d0;
        }

        .auto-checkout-panel h3 {
          margin: 0;
          font-size: 16px;
          font-weight: 600;
          color: #166534;
        }

        .auto-checkout-content {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .auto-checkout-checkbox {
          display: flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          font-size: 14px;
          color: #166534;
        }

        .auto-checkout-checkbox input[type="checkbox"] {
          width: 18px;
          height: 18px;
          cursor: pointer;
          accent-color: #22c55e;
        }

        .auto-checkout-input-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .auto-checkout-input-group label {
          font-size: 12px;
          font-weight: 600;
          color: #166534;
        }

        .auto-checkout-input-group input[type="datetime-local"] {
          padding: 8px 12px;
          border: 1px solid #bbf7d0;
          border-radius: 6px;
          font-size: 14px;
          color: #166534;
        }

        .auto-checkout-input-group input[type="datetime-local"]:focus {
          outline: none;
          border-color: #22c55e;
          box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.1);
        }

        .btn-confirm-checkout {
          padding: 8px 16px;
          background-color: #22c55e;
          color: white;
          border: none;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s;
          margin-top: 4px;
        }

        .btn-confirm-checkout:hover {
          background-color: #16a34a;
        }

        .btn-confirm-checkout:active {
          background-color: #15803d;
        }

        @media (max-width: 1024px) {
          .room-container {
            grid-template-columns: 1fr;
            padding: 20px 16px;
          }

          .navbar-header {
            padding: 16px;
            flex-direction: column;
            align-items: flex-start;
          }

          .right-panel {
            order: -1;
          }
        }
      `}</style>
    </div>
  )
}
