class RoomsController < ApplicationController
  before_action :set_room, only: [ :show, :edit, :update, :destroy, :canvas_data, :canvas_editor, :floor_plan, :update_auto_checkout_settings, :preview_svg, :save_as_template ]
  skip_before_action :authenticate_user!, only: [ :show, :canvas_data, :update_auto_checkout_settings ]

  def index
    authorize Room
    @rooms = current_user.rooms.includes(:seats)
    @rooms = @rooms.search(params[:search]) if params[:search].present?
    @rooms = @rooms.sorted(params[:sort], params[:direction]) if params[:sort].present?

    render inertia: "Rooms/Index", props: {
      rooms: @rooms.map { |r| room_index_json(r) },
      current_user: current_user.as_json(only: [ :id, :email, :role ]),
      auth: auth_props
    }
  end

  def save_as_template
    authorize @room, :canvas_editor?

    template = current_user.floor_plan_templates.build(
      name: params.dig(:template, :name).presence || @room.name,
      description: "",
      is_public: false,
      floor_plan_data: @room.floor_plan_data || []
    )

    FloorPlanTemplate.transaction do
      template.save!
      @room.seats.where.not(position_x: nil, position_y: nil).order(:id).each do |seat|
        template.template_seats.create!(position_x: seat.position_x, position_y: seat.position_y, seat_type: seat.seat_type)
      end
    end

    render json: { id: template.id, url: floor_plan_template_path(template) }, status: :created
  rescue ActiveRecord::RecordInvalid => e
    render json: { errors: e.record.errors.messages }, status: :unprocessable_entity
  end

  def preview_svg
    authorize @room, :show?
    response.headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'"
    response.headers["X-Content-Type-Options"] = "nosniff"
    render body: FloorPlanPreviewSvg.new(@room.floor_plan_data || [], @room.seats.order(:id)).render, content_type: "image/svg+xml"
  end

  def show
    begin
      render inertia: "Rooms/Show", props: {
        room: {
          id: @room.id,
          share_token: @room.share_token,
          name: @room.name.to_s,
          description: @room.description.to_s,
          width: @room.width || 1000,
          height: @room.height || 700,
          user_id: @room.user_id,
          seats_count: @room.seats.count,
          occupied_count: @room.occupied_seat_count,
          occupancy_rate: @room.occupancy_rate,
          created_at: @room.created_at,
          floor_plan_data: @room.floor_plan_data || [],
          auto_checkout_enabled: @room.auto_checkout_enabled || false,
          auto_checkout_time: @room.auto_checkout_time ? Time.parse(@room.auto_checkout_time).to_i * 1000 : nil
        },
        seats: @room.seats.map { |s| seat_canvas_json(s) },
        current_user: current_user ? {
          id: current_user.id,
          email: current_user.email.to_s,
          role: current_user.role
        } : nil,
        current_session: current_user ? current_user.sessions.active.first&.as_json(only: [ :id, :user_auto_checkout_enabled, :user_auto_checkout_time ]) : nil,
        auth: auth_props
      }
    rescue Encoding::UndefinedConversionError, JSON::GeneratorError => e
      redirect_to rooms_path, alert: "ルームデータの読み込みに失敗しました"
    end
  end

  def new
    authorize Room, :create?
    @room = Room.new
    @my_templates = current_user.floor_plan_templates
    @public_templates = FloorPlanTemplate.public_templates

    template = FloorPlanTemplate.readable_by(current_user).find_by(id: params[:template_id])

    render inertia: "Rooms/New", props: {
      room: {
        id: nil,
        name: "",
        description: "",
        floor_plan_template_id: template&.id
      },
      floor_plan_templates: {
        mine: @my_templates.map { |t| { id: t.id, name: t.name, description: t.description } },
        public: @public_templates.map { |t| { id: t.id, name: t.name, user_name: t.user.email } }
      },
      auth: auth_props
    }
  end

  def create
    @room = current_user.rooms.build(room_params)
    authorize @room

    # テンプレートから floor_plan_data と座席をコピー
    template = nil
    if params[:room][:floor_plan_template_id].present?
      template = FloorPlanTemplate.readable_by(current_user).find(params[:room][:floor_plan_template_id])
      @room.floor_plan_data = template.floor_plan_data
      template.increment_usage!
    end

    if save_room(template)
      respond_to do |format|
        format.html { redirect_to @room, notice: "ルームを作成しました" }
        format.json { render json: @room.as_json(only: [ :id, :share_token, :name, :description ]), status: :created }
      end
    else
      respond_to do |format|
        format.html { render :new, status: :unprocessable_entity }
        format.json { render json: { errors: @room.errors.messages }, status: :unprocessable_entity }
      end
    end
  end

  def edit
    authorize @room
  end

  def update
    authorize @room

    if @room.update(room_params)
      respond_to do |format|
        format.html { redirect_to @room, notice: "ルームを更新しました" }
        format.json { render json: @room.as_json(only: [ :id, :share_token, :name, :description, :width, :height ]), status: :ok }
      end
    else
      respond_to do |format|
        format.html { render :edit, status: :unprocessable_entity }
        format.json { render json: { errors: @room.errors.messages }, status: :unprocessable_entity }
      end
    end
  end

  def destroy
    authorize @room
    @room.destroy

    redirect_to rooms_url, notice: "ルームを削除しました"
  end

  def canvas_editor
    authorize @room, :canvas_editor?

    render inertia: "Rooms/CanvasEditor", props: {
      room: {
        id: @room.id,
        share_token: @room.share_token,
        name: @room.name,
        description: @room.description,
        width: @room.width || 1000,
        height: @room.height || 700,
        auto_checkout_enabled: @room.auto_checkout_enabled || false,
        auto_checkout_time: @room.auto_checkout_time
      },
      shapes_data: @room.floor_plan_data || [],
      seats: @room.seats.map { |s| seat_canvas_json(s) },
      templates: FloorPlanTemplate.readable_by(current_user).recent.map { |t| { id: t.id, name: t.name, preview_image_url: preview_svg_floor_plan_template_path(t) } },
      initial_template_id: FloorPlanTemplate.readable_by(current_user).find_by(id: params[:template_id])&.id,
      current_user: current_user.as_json(only: [ :id, :email ]),
      auth: auth_props
    }
  end

  def canvas_data
    sessions = Session.active.joins(:seat).where(seats: { room_id: @room.id })
    sessions_by_seat = sessions.index_by(&:seat_id)

    seats_data = []
    @room.seats.each do |seat|
      identifier = (seat.seat_identifier || "").to_s.encode("UTF-8", "UTF-8", invalid: :replace, undef: :replace, replace: "")
      seat_data = {
        id: seat.id,
        label: identifier,
        seat_identifier: identifier,
        position_x: seat.position_x,
        position_y: seat.position_y,
        row_number: seat.row_number,
        column_number: seat.column_number,
        seat_type: seat.seat_type,
        occupied: false,
        occupant_name: nil
      }

      # セッションがあれば、ユーザー名または訪問者名を追加
      session = sessions_by_seat[seat.id]
      if session
        seat_data[:occupied] = true
        if session.user_id && session.user
          seat_data[:occupant_name] = session.user.username || session.user.email.to_s.split("@").first
        elsif session.visitor_id && session.visitor
          seat_data[:occupant_name] = session.visitor.display_name || "\u4E0D\u660E"
        end
      end

      seats_data << seat_data
    end

    sessions_data = []
    sessions.each do |s|
      user_data = nil
      if s.user_id
        user = s.user
        if user
          username = safe_encode(user.username || user.email.to_s.split("@").first)
          user_data = {
            id: user.id,
            email: safe_encode(user.email),
            username: username
          }
        end
      end

      visitor_data = nil
      if s.visitor_id
        visitor = s.visitor
        if visitor
          visitor_data = {
            id: visitor.id,
            display_name: safe_encode(visitor.display_name || "\u4E0D\u660E")
          }
        end
      end

      session_item = {
        id: s.id,
        seat_id: s.seat_id,
        status: s.status,
        user_id: s.user_id,
        user: user_data,
        visitor_id: s.visitor_id,
        visitor: visitor_data,
        device_identifier: s.device_identifier,
        user_name: s.user_name,
        check_in_time: s.check_in_time
      }
      sessions_data << session_item
    end

    current_user_session = nil
    if user_signed_in?
      current_user_session = current_user.sessions.active.first&.as_json(only: [ :id, :user_auto_checkout_enabled, :user_auto_checkout_time ])
    elsif params[:device_identifier].present?
      # For unauthenticated users, find active session by device_identifier
      current_user_session = Session.active.where(device_identifier: params[:device_identifier]).first&.as_json(only: [ :id, :user_auto_checkout_enabled, :user_auto_checkout_time ])
    end

    render json: {
      room: {
        id: @room.id,
        name: safe_encode(@room.name),
        description: safe_encode(@room.description)
      },
      seats: seats_data,
      sessions: sessions_data,
      current_user_session: current_user_session
    }
  end

  def floor_plan
    authorize @room, :update?

    if @room.update(floor_plan_params)
      render json: { floor_plan_data: @room.floor_plan_data }, status: :ok
    else
      render json: { errors: @room.errors }, status: :unprocessable_entity
    end
  end

  def export
    exporter = RoomExporter.new(current_user)
    send_data exporter.to_csv, filename: "rooms_#{Time.current.strftime("%Y%m%d_%H%M%S")}.csv", type: "text/csv; charset=utf-8"
  end

  def update_auto_checkout_settings
    current_session = if user_signed_in?
      current_user.sessions.active.first
    elsif params[:device_identifier].present?
      Session.active.where(device_identifier: params[:device_identifier]).first
    end

    return head :not_found unless current_session

    settings = auto_checkout_settings_params.to_h

    # datetime-local 形式の文字列を datetime に変換
    if settings[:auto_checkout_time].present?
      settings[:auto_checkout_time] = DateTime.parse(settings[:auto_checkout_time])
    else
      settings[:auto_checkout_time] = nil
    end

    # Map the settings to session fields
    session_settings = {
      user_auto_checkout_enabled: settings[:auto_checkout_enabled],
      user_auto_checkout_time: settings[:auto_checkout_time]
    }

    begin
      current_session.update_columns(session_settings)
      render json: {
        auto_checkout_enabled: current_session.user_auto_checkout_enabled,
        auto_checkout_time: current_session.user_auto_checkout_time
      }, status: :ok
    rescue StandardError => e
      render json: {
        message: "設定の保存に失敗しました",
        errors: [ e.message ]
      }, status: :unprocessable_entity
    end
  end

  private

  def save_room(template)
    return @room.save if template.nil?

    Room.transaction do
      @room.save!
      template.template_seats.each { |seat| @room.seats.create!(seat.seat_attributes) }
    end
    true
  rescue ActiveRecord::RecordInvalid
    false
  end

  def auto_checkout_settings_params
    params.require(:auto_checkout_settings).permit(:auto_checkout_enabled, :auto_checkout_time)
  end

  def auth_props
    {
      user: current_user ? {
        id: current_user.id,
        email: current_user.email,
        username: current_user.username
      } : nil,
      is_authenticated: user_signed_in?
    }
  end

  def set_room
    @room = Room.find_by(share_token: params[:share_token] || params[:room_share_token])
    raise ActiveRecord::RecordNotFound if @room.blank?
  end

  def room_index_json(room)
    {
      id: room.id,
      share_token: room.share_token,
      name: room.name,
      description: room.description,
      seats_count: room.seats.count,
      occupied_seat_count: room.occupied_seat_count,
      occupancy_rate: room.occupancy_rate,
      created_at: room.created_at,
      preview_image_url: preview_svg_room_path(room.share_token)
    }
  end

  def seat_show_json(seat)
    {
      id: seat.id,
      seat_identifier: seat.seat_identifier,
      position_x: seat.position_x,
      position_y: seat.position_y,
      seat_type: seat.seat_type,
      row_number: seat.row_number,
      column_number: seat.column_number,
      room_id: seat.room_id
    }
  end

  def room_params
    params.require(:room).permit(:name, :description, :width, :height, :auto_checkout_enabled, :auto_checkout_time, :floor_plan_template_id)
  end

  def seat_canvas_json(seat)
    data = seat.canvas_data
    {
      id: data[:id],
      label: (data[:seat_identifier] || "").to_s.encode("UTF-8", "UTF-8", invalid: :replace, undef: :replace, replace: ""),
      x: data[:position_x] || 0,
      y: data[:position_y] || 0,
      occupied: data[:session].present?,
      occupant_name: ((data[:session]&.dig(:name) || data[:session]&.dig(:user_id).to_s) || "不明").to_s.encode("UTF-8", "UTF-8", invalid: :replace, undef: :replace, replace: ""),
      seat_type: data[:seat_type]
    }
  rescue => e
    {}
  end

  def floor_plan_params
    params.require(:room).permit(floor_plan_data: [ :id, :type, :x, :y, :x1, :y1, :x2, :y2, :cx, :cy, :r, :width, :height, :color, :lineWidth, :text, :points, :pointsArray, :fill ])
  end

  private

  def safe_encode(str)
    return nil if str.nil?
    str.to_s.encode("UTF-8", "UTF-8", invalid: :replace, undef: :replace, replace: "")
  rescue => e
    ""
  end
end
