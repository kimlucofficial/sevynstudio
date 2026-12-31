// Mọi thứ hay chỉnh (tên kênh, mục ticket, sản phẩm, role) nằm ở file này.
// Đổi "name" thoải mái, KHÔNG đổi "key" vì bot nhớ kênh theo key.
module.exports = {
  brand: 'SEVYN STUDIO',
  color: 0xc8102e, // đỏ của logo
  colorDark: 0x0b0b0c,

  // Bot tìm role có sẵn theo tên (không phân biệt hoa thường, bỏ qua emoji). Không có thì tạo mới.
  roles: {
    support: { name: 'Support', aliases: ['Support'], color: 0xc8102e, hoist: true },
    diamond: { name: 'Diamond', aliases: ['Diamond'], color: 0x7fd6ff, hoist: true },
    gold: { name: 'Gold', aliases: ['Gold'], color: 0xe8b84a, hoist: true },
    customer: { name: 'Customer', aliases: ['Customer'], color: 0xf5f0e8, hoist: true },
    member: { name: 'Member', aliases: ['Member', 'Thành Viên'], color: 0x9a9a9f, hoist: false }
  },

  verify: { codeLength: 5, expireMs: 5 * 60_000, maxTries: 3, cooldownMs: 5 * 60_000 },
  ticket: { maxOpenPerUser: 2, closeDelayMs: 5000, transcriptLimit: 2000 },

  // Các mục mua sắm mà ticket được chuyển tới. Mỗi mục là một danh mục ticket riêng.
  sections: [
    { key: 'discord', label: 'Discord', emoji: '🎮' },
    { key: 'netflix', label: 'Netflix', emoji: '🎬' },
    { key: 'spotify', label: 'Spotify', emoji: '🎧' },
    { key: 'ytb', label: 'YouTube', emoji: '📺' },
    { key: 'design', label: 'Design Quần Áo', emoji: '👕' },
    { key: 'map', label: 'Map', emoji: '🗺️' },
    { key: 'package', label: 'Gói Gold Diamond', emoji: '💎' }
  ],

  // price: true  -> có trong bảng giá
  // channel      -> kênh hiển thị giá riêng của sản phẩm
  // section      -> mục gợi ý khi staff chuyển ticket
  products: [
    { key: 'nitro-trial', label: 'Nitro Trial', emoji: '🚀', section: 'discord', price: true, channel: 'nitro-trial' },
    { key: 'nitro-login', label: 'Nitro Login', emoji: '🔑', section: 'discord', price: true, channel: 'nitro-login' },
    { key: 'decor', label: 'Decor', emoji: '✨', section: 'discord', price: true, channel: 'decor' },
    { key: 'banner', label: 'Banner', emoji: '🖼️', section: 'discord', price: true, channel: 'banner' },
    { key: 'setup-server', label: 'Setup Server', emoji: '🛠️', section: 'discord', price: true, channel: 'setup-server' },
    { key: 'owo-cash', label: 'OwO Cash', emoji: '💵', section: 'discord', price: true, channel: 'owo-cash' },
    { key: 'spotify', label: 'Spotify', emoji: '🎧', section: 'spotify', price: true, channel: 'spotify' },
    { key: 'ytb', label: 'YouTube', emoji: '📺', section: 'ytb', price: true, channel: 'ytb' },
    { key: 'netflix', label: 'Netflix', emoji: '🎬', section: 'netflix', price: true, channel: 'netflix' },
    { key: 'design', label: 'Design Quần Áo', emoji: '👕', section: 'design' },
    { key: 'map', label: 'Map', emoji: '🗺️', section: 'map' },
    { key: 'package', label: 'Gói Gold Diamond', emoji: '💎', section: 'package' },
    { key: 'support', label: 'Hỗ trợ khác', emoji: '💬', section: null }
  ],

  // access: verify | read | chat | review | gold | diamond | staff
  layout: [
    { key: 'cat-info', name: '👑 SEVYN STUDIO', channels: [
      { key: 'verify', name: '✅・xác-minh', access: 'verify' },
      { key: 'rules', name: '📜・nội-quy', access: 'read' },
      { key: 'news', name: '📢・thông-báo', access: 'read' },
      { key: 'price', name: '💎・bảng-giá', access: 'read' },
      { key: 'ticket', name: '🎫・tạo-ticket', access: 'read' }
    ] },
    { key: 'cat-community', name: '💬 CỘNG ĐỒNG', channels: [
      { key: 'chat', name: '💬・chat', access: 'chat' },
      { key: 'review', name: '⭐・đánh-giá', access: 'review' }
    ] },
    { key: 'cat-discord', name: '🎮 DISCORD', channels: [
      { key: 'nitro-trial', name: '🚀・nitro-trial', access: 'read' },
      { key: 'nitro-login', name: '🔑・nitro-login', access: 'read' },
      { key: 'decor', name: '✨・decor', access: 'read' },
      { key: 'banner', name: '🖼️・banner', access: 'read' },
      { key: 'setup-server', name: '🛠️・setup-server', access: 'read' },
      { key: 'owo-cash', name: '💵・owo-cash', access: 'read' }
    ] },
    { key: 'cat-app', name: '🎬 APP GIẢI TRÍ', channels: [
      { key: 'spotify', name: '🎧・spotify', access: 'read' },
      { key: 'netflix', name: '🎬・netflix', access: 'read' },
      { key: 'ytb', name: '📺・ytb', access: 'read' }
    ] },
    { key: 'cat-free', name: '🆓 FREE', channels: tier('free', 'read') },
    { key: 'cat-gold', name: '🥇 GOLD', channels: [...tier('gold', 'gold'), { key: 'gold-server', name: '📦・gold-server', access: 'gold' }] },
    { key: 'cat-diamond', name: '💎 DIAMOND', channels: tier('diamond', 'diamond') }
  ],

  // Khu Staff cũ được giữ nguyên. Bot tìm danh mục có chữ "staff", kênh nào thiếu mới tạo.
  staff: {
    key: 'cat-staff', match: /staff/i, name: '🔒 STAFF', channels: [
      { key: 'staff-chat', name: '💬・staff-chat', slug: 'staff-chat' },
      { key: 'log-package', name: '📋・log-cấp-gói', slug: 'log-cấp-gói', log: true },
      { key: 'log-ticket', name: '📋・log-ticket', slug: 'log-ticket', log: true },
      { key: 'log-member', name: '📋・log-thành-viên', slug: 'log-thành-viên', log: true }
    ]
  },
  ticketNew: { key: 'tk-new', name: '📂 TICKET MỚI' },
  ticketPrefix: '🎫 TICKET ',
  archive: { key: 'cat-archive', name: '🗃️ LƯU TRỮ' },

  // Nội quy mặc định, sửa trong Discord bằng /noi-quy
  defaultRules: [
    'Tôn trọng mọi người, không xúc phạm, không gây war.',
    'Không spam, không quảng cáo server hoặc shop khác.',
    'Chỉ giao dịch trong ticket, không giao dịch qua tin nhắn riêng.',
    'Kiểm tra đúng tên và role của staff trước khi thanh toán.',
    'Không chia sẻ lại file trong khu Gold và Diamond.'
  ].join('\n')
};

function tier(t, access) {
  return [['scripts', '📜'], ['maps', '🗺️'], ['vehicles', '🚗'], ['clothing', '👕'], ['ui', '🖥️']]
    .map(([n, e]) => ({ key: `${t}-${n}`, name: `${e}・${t}-${n}`, access }));
}
