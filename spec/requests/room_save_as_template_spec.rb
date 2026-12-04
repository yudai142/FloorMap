require "rails_helper"

RSpec.describe "Saving a room as a template", type: :request do
  let(:user) { create(:user) }
  let(:other_user) { create(:user) }

  it "creates a private template with the room's shapes and seats" do
    room = create(:room, user: user, name: "元ルーム", floor_plan_data: [ { "type" => "rectangle", "x" => 5, "y" => 6, "width" => 7, "height" => 8 } ])
    create(:seat, room: room, position_x: 40, position_y: 50, row_number: 50, column_number: 40, seat_type: "vip")
    sign_in user

    expect {
      post "/rooms/#{room.share_token}/save_as_template", params: { template: { name: "新テンプレ" } }.to_json,
           headers: { "Content-Type" => "application/json", "Accept" => "application/json" }
    }.to change(FloorPlanTemplate, :count).by(1)

    template = FloorPlanTemplate.find(response.parsed_body["id"])
    expect(response).to have_http_status(:created)
    expect(template.name).to eq("新テンプレ")
    expect(template.is_public).to be(false)
    expect(template.user).to eq(user)
    expect(template.floor_plan_data.first).to include("type" => "rectangle", "x" => 5)
    expect(template.template_seats.map { |s| [ s.position_x, s.position_y, s.seat_type ] }).to eq([ [ 40.0, 50.0, "vip" ] ])
  end

  it "forbids saving another user's room as a template" do
    room = create(:room, user: other_user)
    sign_in user

    expect {
      post "/rooms/#{room.share_token}/save_as_template", params: { template: { name: "x" } }.to_json,
           headers: { "Content-Type" => "application/json", "Accept" => "application/json" }
    }.not_to change(FloorPlanTemplate, :count)
    expect(response).not_to have_http_status(:created)
  end
end
