const {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, ChannelType, ModalBuilder,
  OverwriteType, PermissionFlagsBits: P, TextInputBuilder, TextInputStyle
} = require('discord.js');
const cfg = require('./config');
const { data, save } = require('./store');
const { EPH, UserError, embed, slug, clean, reply } = require('./util');
const { row, publishAll } = require('./panels');

const CONFIRM = 'XOA HET';
let session = null; // bản xem trước gần nhất
let running = false;

const SEND = [P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.CreatePrivateThreads];
const VIEW = [P.ViewChannel, P.ReadMessageHistory];
const STAFF = [...VIEW, P.SendMessages, P.AttachFiles, P.EmbedLinks, P.ManageMessages];
const DANGER = [P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ViewAuditLog, P.BanMembers, P.KickMembers];

// Quyền của từng loại kênh. Role nào không có tên trong đây thì không thấy kênh.
function overwrites(guild, access) {
  const r = data.roles;
  const o = (id, allow = [], deny = []) => ({ id, type: OverwriteType.Role, allow, deny });
  const everyone = o(guild.id, [], [P.ViewChannel, ...SEND]);
  const base = [{ id: guild.client.user.id, type: OverwriteType.Member, allow: [...STAFF, P.ManageChannels], deny: [] }];
  const support = o(r.support, STAFF);
  const buyers = ['customer', 'gold', 'diamond'];
  switch (access) {
    case 'verify': return [...base, support, o(guild.id, VIEW, SEND), o(r.member, [], [P.ViewChannel])];
    case 'read': return [...base, support, everyone, o(r.member, VIEW)];
    case 'chat': return [...base, support, everyone, o(r.member, [...VIEW, P.SendMessages, P.AttachFiles, P.EmbedLinks])];
    case 'review': return [...base, support, everyone, o(r.member, VIEW), ...buyers.map(k => o(r[k], [...VIEW, P.SendMessages, P.AttachFiles]))];
    case 'gold': return [...base, support, everyone, o(r.gold, VIEW), o(r.diamond, VIEW)];
    case 'diamond': return [...base, support, everyone, o(r.diamond, VIEW)];
    case 'staff': return [...base, support, everyone];
    case 'log': return [...base, everyone, o(r.support, VIEW, SEND)];
    default: throw new Error(`Không có loại quyền ${access}`);
  }
}

const isText = c => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement;
const managed = () => new Set([...Object.values(data.channels), ...Object.keys(data.tickets)]);

function staffChannels(guild) {
  const all = guild.channels.cache;
  const cat = all.get(data.channels[cfg.staff.key]) || all.find(c => c.type === ChannelType.GuildCategory && cfg.staff.match.test(c.name));
  return { cat, children: cat ? [...all.filter(c => c.parentId === cat.id).values()] : [] };
}

function findRole(guild, key) {
  const saved = guild.roles.cache.get(data.roles[key]);
  if (saved) return saved;
  const names = cfg.roles[key].aliases.map(clean);
  return guild.roles.cache.filter(r => !r.managed && r.id !== guild.id && names.includes(clean(r.name))).sort((a, b) => b.position - a.position).first();
}

function plan(guild, extraKeep = []) {
  const { cat, children } = staffChannels(guild);
  const own = managed();
  const keep = new Set([...own, ...extraKeep, ...(cat ? [cat.id] : []), ...children.map(c => c.id)]);
  const all = [...guild.channels.cache.filter(c => !c.isThread()).values()];
  return { staff: cat ? [cat, ...children] : [], own: all.filter(c => own.has(c.id)), remove: all.filter(c => !keep.has(c.id)) };
}

function problems(guild) {
  const me = guild.members.me;
  const out = [];
  if (!me.permissions.has(P.Administrator)) out.push('Bot chưa có quyền Administrator.');
  for (const k of Object.keys(cfg.roles)) {
    const r = findRole(guild, k);
    if (!r) continue;
    if (r.position >= me.roles.highest.position) out.push(`Role của bot phải nằm trên role **${r.name}**. Vào Server Settings > Roles để kéo lên.`);
    if (k !== 'support' && r.permissions.any(DANGER)) out.push(`Role **${r.name}** đang có quyền quản trị. Tắt quyền đó trước vì bot sẽ cấp role này cho khách.`);
  }
  return out;
}

function previewPayload(guild) {
  const p = plan(guild, session.extra);
  session.remove = p.remove.map(c => c.id);
  const bad = problems(guild);
  const roles = Object.keys(cfg.roles).map(k => { const r = findRole(guild, k); return r ? `${r} dùng lại` : `**${cfg.roles[k].name}** tạo mới`; });
  const show = cs => (cs.length ? cs.slice(0, 20).map(c => `${c}`).join(' ') + (cs.length > 20 ? ` và ${cs.length - 20} kênh khác` : '') : 'Không có');
  const list = p.remove.map(c => `${c.type === ChannelType.GuildCategory ? '[Danh mục] ' : `${c.parent?.name || '(ngoài danh mục)'} / `}${c.name}`).join('\n');
  const e = embed().setTitle('Xem trước setup').setDescription(p.remove.length
    ? `Sẽ xoá **${p.remove.length}** kênh và danh mục, danh sách đủ nằm trong file đính kèm. Tin nhắn và file trong các kênh đó **không khôi phục được**.`
    : 'Không có kênh nào bị xoá. Bot chỉ cập nhật kênh, quyền và các bảng.')
    .addFields(
      { name: 'Khu Staff giữ lại', value: show(p.staff) },
      { name: 'Giữ thêm theo lựa chọn', value: session.extra.length ? session.extra.map(id => `<#${id}>`).join(' ').slice(0, 1000) : 'Không có' },
      { name: 'Role', value: roles.join('\n') });
  if (bad.length) e.addFields({ name: 'Cần sửa trước khi chạy', value: bad.join('\n').slice(0, 1024) });
  return {
    embeds: [e], attachments: [],
    files: p.remove.length ? [new AttachmentBuilder(Buffer.from(list, 'utf8'), { name: 'kenh-se-xoa.txt' })] : [],
    components: [
      new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('setup:keep').setPlaceholder('Chọn kênh muốn giữ thêm (nếu có)')
        .setMinValues(0).setMaxValues(25).setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice, ChannelType.GuildForum)
        .setDefaultChannels(session.extra)),
      row(new ButtonBuilder().setCustomId('setup:go').setLabel('Chạy setup').setStyle(ButtonStyle.Danger).setDisabled(bad.length > 0))
    ]
  };
}

async function preview(i) {
  if (running) throw new UserError('Setup đang chạy.');
  await i.deferReply({ flags: EPH });
  await Promise.all([i.guild.channels.fetch(), i.guild.roles.fetch()]);
  session = { user: i.user.id, extra: [], remove: [], at: Date.now() };
  await i.editReply(previewPayload(i.guild));
}

function mine(i) {
  if (!session || session.user !== i.user.id || Date.now() - session.at > 14 * 60_000) throw new UserError('Bản xem trước đã hết hạn. Gõ lại /setup.');
}

async function keep(i) {
  mine(i);
  await i.deferUpdate();
  session.extra = [...i.values];
  await i.editReply(previewPayload(i.guild));
}

async function confirm(i) {
  mine(i);
  if (session.remove.includes(i.channelId)) throw new UserError('Kênh này sẽ bị xoá. Hãy gõ /setup trong kênh staff-chat.');
  await i.showModal(new ModalBuilder().setCustomId('setup:run').setTitle('Xác nhận setup').addComponents(row(
    new TextInputBuilder().setCustomId('ok').setLabel(`Gõ ${CONFIRM} để xoá kênh cũ và dựng lại`).setStyle(TextInputStyle.Short).setRequired(true))));
}

async function run(i) {
  mine(i);
  if (running) throw new UserError('Setup đang chạy.');
  if (i.fields.getTextInputValue('ok').trim().toUpperCase() !== CONFIRM) throw new UserError('Chưa gõ đúng chữ xác nhận. Chưa có gì bị thay đổi.');
  const { guild } = i;
  const { remove, extra } = session;
  session = null;
  running = true;
  try {
    await i.deferReply({ flags: EPH });
    const step = t => i.editReply(t).catch(() => {});
    const bad = problems(guild);
    if (bad.length) throw new UserError(bad.join('\n'));
    await step('1/5 Đang chuẩn bị role...');
    await ensureRoles(guild);
    await step('2/5 Đang dựng kênh mới...');
    const top = await ensureChannels(guild, extra);
    await step('3/5 Đang xoá kênh cũ...');
    const failed = await removeOld(guild, remove);
    await step('4/5 Đang sắp xếp...');
    await arrange(guild, top);
    await step('5/5 Đang đăng các bảng...');
    await publishAll(guild);
    await i.editReply({ content: '', embeds: [embed().setTitle('Setup xong').setDescription([
      `Đã xoá ${remove.length - failed.length} kênh và danh mục cũ.`, 'Đã đăng bảng xác minh, nội quy, bảng giá và tạo ticket.',
      ...(failed.length ? [`Không xoá được: ${failed.join(', ')}`] : [])].join('\n').slice(0, 4000))] });
  } finally { running = false; }
}

async function ensureRoles(guild) {
  for (const [key, c] of Object.entries(cfg.roles)) {
    const role = findRole(guild, key) || await guild.roles.create({ name: c.name, colors: { primaryColor: c.color }, hoist: c.hoist, permissions: [], reason: 'Setup SEVYN' });
    data.roles[key] = role.id;
    save();
  }
}

// Dựng kênh mới xong mới xoá kênh cũ, nên lỗi giữa chừng thì chưa mất gì
async function ensureChannels(guild, extra) {
  const extras = extra.map(id => guild.channels.cache.get(id)).filter(Boolean);
  const top = [];

  const category = async (key, name, access, found) => {
    let c = guild.channels.cache.get(data.channels[key]) || found;
    const permissionOverwrites = overwrites(guild, access);
    if (c) await c.edit({ ...(found || c.name === name ? {} : { name }), permissionOverwrites });
    else c = await guild.channels.create({ name, type: ChannelType.GuildCategory, permissionOverwrites });
    data.channels[key] = c.id; save();
    top.push({ cat: c, kids: [] });
    return top.at(-1);
  };
  // Discord giới hạn đổi tên kênh 2 lần / 10 phút, nên chỉ gửi tên khi thật sự khác
  const channel = async (group, key, name, access, found) => {
    let c = guild.channels.cache.get(data.channels[key]) || found;
    const permissionOverwrites = overwrites(guild, access);
    if (c) await c.edit({ ...(c.name === name ? {} : { name }), parent: group.cat.id, lockPermissions: false, permissionOverwrites });
    else c = await guild.channels.create({ name, type: ChannelType.GuildText, parent: group.cat.id, permissionOverwrites });
    data.channels[key] = c.id; save();
    group.kids.push(c);
  };

  const used = new Set();
  for (const cat of cfg.layout) {
    const g = await category(cat.key, cat.name, cat.key === 'cat-info' ? 'verify' : cat.channels[0].access);
    for (const ch of cat.channels) {
      // Kênh được chọn giữ thêm mà trùng tên thì dùng luôn, giữ nguyên bài đăng
      const found = extras.find(c => isText(c) && !used.has(c.id) && slug(c.name) === slug(ch.name));
      if (found) used.add(found.id);
      await channel(g, ch.key, ch.name, ch.access, found);
    }
  }

  const tk = await category(cfg.ticketNew.key, cfg.ticketNew.name, 'staff');
  tk.fixed = true;
  for (const s of cfg.sections) (await category(`tk-${s.key}`, cfg.ticketPrefix + s.label.toUpperCase(), 'staff')).fixed = true;

  // Khu Staff: giữ tên và tin nhắn, chỉ sửa quyền
  const { cat: oldStaff, children } = staffChannels(guild);
  const staff = await category(cfg.staff.key, cfg.staff.name, 'staff', oldStaff);
  for (const ch of cfg.staff.channels) {
    const found = children.find(c => c.id === data.channels[ch.key]) || children.find(c => isText(c) && slug(c.name) === slug(ch.slug));
    await channel(staff, ch.key, found?.name || ch.name, ch.log ? 'log' : 'staff', found);
  }
  for (const c of children) {
    if (staff.kids.includes(c) || staff.kids.some(k => k.id === c.id)) continue;
    await c.permissionOverwrites.set(overwrites(guild, 'staff'));
    staff.kids.push(c);
  }

  // Kênh giữ thêm nhưng không trùng kênh mới: đưa vào khu lưu trữ, chỉ staff thấy
  const rest = extras.filter(c => !used.has(c.id) && !Object.values(data.channels).includes(c.id) && !children.some(k => k.id === c.id));
  if (rest.length || guild.channels.cache.has(data.channels[cfg.archive.key])) {
    const g = await category(cfg.archive.key, cfg.archive.name, 'staff');
    for (const c of rest) {
      await c.edit({ parent: g.cat.id, lockPermissions: false, permissionOverwrites: overwrites(guild, 'staff') });
      data.channels[`keep-${c.id}`] = c.id; save();
      g.kids.push(c);
    }
  }

  // Server Community không cho xoá kênh nội quy và kênh cập nhật, nên trỏ sang kênh mới trước.
  if (guild.features.includes('COMMUNITY')) {
    await guild.edit({ rulesChannel: data.channels.rules, publicUpdatesChannel: data.channels['staff-chat'] });
  }
  return top;
}

async function removeOld(guild, ids) {
  const failed = [];
  const safe = managed();
  const list = ids.map(id => guild.channels.cache.get(id)).filter(c => c && !safe.has(c.id))
    .sort((a, b) => (a.type === ChannelType.GuildCategory) - (b.type === ChannelType.GuildCategory));
  for (const c of list) {
    try { await c.delete('Setup SEVYN'); } catch (e) { if (e.code !== 10003) { failed.push(c.name); console.error('[xoá kênh]', c.name, e.message); } }
  }
  return failed;
}

async function arrange(guild, top) {
  await guild.channels.setPositions(top.map((t, position) => ({ channel: t.cat.id, position })));
  let n = 0;
  const kids = top.flatMap(t => t.kids).map(c => ({ channel: c.id, position: n++ }));
  if (kids.length) await guild.channels.setPositions(kids);
}

module.exports = { preview, keep, confirm, run, plan, overwrites };
