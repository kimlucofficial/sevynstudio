const {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, ModalBuilder, OverwriteType,
  PermissionFlagsBits: P, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle
} = require('discord.js');
const cfg = require('./config');
const { data, save } = require('./store');
const { EPH, UserError, embed, isStaff, product, section, chan, reply, log } = require('./util');
const { row } = require('./panels');

const opening = new Set();
const closing = new Set();
const no = n => String(n).padStart(4, '0');

function current(i) {
  const t = data.tickets[i.channelId];
  if (!t) throw new UserError('Lệnh này chỉ dùng trong kênh ticket.');
  return t;
}
function staffOnly(i) { if (!isStaff(i.member)) throw new UserError('Chỉ Support mới dùng được.'); }

function checkLimit(userId) {
  const mine = Object.entries(data.tickets).filter(([, t]) => t.user === userId);
  if (mine.length >= cfg.ticket.maxOpenPerUser) throw new UserError(`Bạn đang có ${mine.length} ticket mở: ${mine.map(([id]) => `<#${id}>`).join(' ')}`);
}

async function form(i, key) {
  const p = product(key);
  if (!p) throw new UserError('Mục này không còn nữa.');
  if (!isStaff(i.member) && !i.member.roles.cache.has(data.roles.member)) throw new UserError('Bạn cần xác minh trước.');
  checkLimit(i.user.id);
  await i.showModal(new ModalBuilder().setCustomId(`ticket:new:${key}`).setTitle(`Ticket ${p.label}`).addComponents(row(
    new TextInputBuilder().setCustomId('need').setLabel('Bạn cần mua gói nào hoặc cần hỗ trợ gì?')
      .setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true))));
}

function controls(t) {
  return [
    row(
      new ButtonBuilder().setCustomId('ticket:claim').setLabel(t.claimed ? 'Đã có người nhận' : 'Nhận ticket').setStyle(ButtonStyle.Success).setDisabled(!!t.claimed),
      new ButtonBuilder().setCustomId('ticket:close').setLabel('Đóng ticket').setStyle(ButtonStyle.Danger)),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('ticket:move').setPlaceholder('Support: chuyển sang mục')
      .addOptions(cfg.sections.map(s => ({ label: s.label, value: s.key, emoji: s.emoji }))))
  ];
}

async function open(i, key) {
  const p = product(key);
  if (!p) throw new UserError('Mục này không còn nữa.');
  if (opening.has(i.user.id)) throw new UserError('Ticket của bạn đang được tạo.');
  checkLimit(i.user.id);
  const parent = chan(i.guild, cfg.ticketNew.key);
  if (!parent || !data.roles.support) throw new UserError('Hệ thống ticket chưa được cài đặt.');
  opening.add(i.user.id);
  try {
    await i.deferReply({ flags: EPH });
    const n = ++data.ticketNo;
    save();
    const see = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];
    const ch = await i.guild.channels.create({
      name: `${no(n)}-${i.user.username}`, type: ChannelType.GuildText, parent: parent.id,
      topic: `Ticket ${no(n)} | ${p.label} | ${i.user.id}`,
      permissionOverwrites: [
        { id: i.guild.id, type: OverwriteType.Role, deny: [P.ViewChannel] },
        { id: data.roles.support, type: OverwriteType.Role, allow: see },
        { id: i.client.user.id, type: OverwriteType.Member, allow: [...see, P.ManageChannels] },
        { id: i.user.id, type: OverwriteType.Member, allow: see }
      ]
    });
    const t = data.tickets[ch.id] = { no: n, user: i.user.id, product: key, section: null, claimed: null, at: Date.now() };
    save();
    await ch.send({
      content: `<@&${data.roles.support}> ${i.user}`,
      allowedMentions: { roles: [data.roles.support], users: [i.user.id] },
      embeds: [embed().setTitle(`Ticket ${no(n)} — ${p.label}`)
        .setDescription(`Cảm ơn ${i.user}, đội Support sẽ vào hỗ trợ bạn.`)
        .addFields({ name: 'Yêu cầu', value: i.fields.getTextInputValue('need') })],
      components: controls(t)
    });
    await reply(i, `Đã tạo ticket: ${ch}`);
    // Trả menu về trạng thái chưa chọn, để chọn lại đúng mục cũ vẫn được
    if (i.message?.id === data.panels.ticket?.message) await i.message.edit({ components: i.message.components }).catch(() => {});
    await log(i.guild, 'log-ticket', { embeds: [embed().setTitle(`Mở ticket ${no(n)}`).setDescription(`Khách: ${i.user} (${i.user.id})\nMục: **${p.label}**\nKênh: ${ch}`).setTimestamp()] });
  } finally { opening.delete(i.user.id); }
}

async function move(i, key) {
  staffOnly(i);
  const t = current(i);
  const s = section(key);
  const parent = chan(i.guild, `tk-${key}`);
  if (!s || !parent) throw new UserError('Chưa có khu ticket của mục này. Chạy /setup lại.');
  if (i.channel.parentId === parent.id) throw new UserError(`Ticket đang ở mục ${s.label} rồi.`);
  if (i.guild.channels.cache.filter(c => c.parentId === parent.id).size >= 50) throw new UserError(`Khu ${s.label} đã đầy 50 ticket. Đóng bớt ticket cũ trước.`);
  await i.deferReply({ flags: EPH });
  await i.channel.setParent(parent.id, { lockPermissions: false });
  const from = t.section ? section(t.section)?.label || t.section : 'Ticket mới';
  t.section = key;
  save();
  await i.channel.send({
    content: `<@&${data.roles.support}>`,
    allowedMentions: { roles: [data.roles.support] },
    embeds: [embed().setDescription(`Ticket đã chuyển sang mục **${s.emoji} ${s.label}** bởi ${i.user}.`)]
  });
  await reply(i, `Đã chuyển sang ${s.label}.`);
  if (i.isStringSelectMenu()) await i.message.edit({ components: controls(t) }).catch(() => {});
  await log(i.guild, 'log-ticket', { embeds: [embed().setTitle(`Chuyển ticket ${no(t.no)}`).setDescription(`${from} → **${s.label}**\nNgười chuyển: ${i.user}\nKênh: ${i.channel}`).setTimestamp()] });
}

async function claim(i) {
  staffOnly(i);
  const t = current(i);
  if (t.claimed) throw new UserError(`Ticket này <@${t.claimed}> đã nhận.`);
  t.claimed = i.user.id;
  save();
  await i.reply({ embeds: [embed().setDescription(`${i.user} đã nhận hỗ trợ ticket này.`)] });
  if (i.isButton()) await i.message.edit({ components: controls(t) }).catch(() => {});
}

async function person(i, user, add) {
  staffOnly(i);
  const t = current(i);
  if (add) {
    await i.channel.permissionOverwrites.edit(user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true }, { type: OverwriteType.Member });
  } else {
    if (user.id === t.user) throw new UserError('Không thể bỏ chủ ticket. Hãy đóng ticket.');
    if (user.id === i.client.user.id) throw new UserError('Không thể bỏ bot khỏi ticket.');
    await i.channel.permissionOverwrites.delete(user.id);
  }
  await i.reply({ content: `${add ? 'Đã thêm' : 'Đã bỏ'} ${user} ${add ? 'vào' : 'khỏi'} ticket.`, allowedMentions: { users: add ? [user.id] : [] } });
}

async function closeForm(i) {
  const t = current(i);
  if (!isStaff(i.member) && i.user.id !== t.user) throw new UserError('Bạn không thể đóng ticket này.');
  await i.showModal(new ModalBuilder().setCustomId('ticket:closed').setTitle('Đóng ticket').addComponents(row(
    new TextInputBuilder().setCustomId('reason').setLabel('Lý do (không bắt buộc)').setStyle(TextInputStyle.Short).setMaxLength(300).setRequired(false))));
}

async function transcript(ch, t) {
  const all = [];
  let before;
  while (all.length < cfg.ticket.transcriptLimit) {
    const page = await ch.messages.fetch({ limit: 100, before });
    if (!page.size) break;
    all.push(...page.values());
    before = page.last().id;
    if (page.size < 100) break;
  }
  const lines = all.reverse().map(m => {
    const time = new Date(m.createdTimestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const extra = [...m.attachments.values()].map(a => `[File] ${a.url}`).concat(m.embeds.map(e => [e.title, e.description].filter(Boolean).join(': ')).filter(Boolean));
    return `[${time}] ${m.author.tag}: ${[m.content, ...extra].filter(Boolean).join('\n    ')}`;
  });
  return new AttachmentBuilder(Buffer.from(`Ticket ${no(t.no)}\n\n${lines.join('\n')}`, 'utf8'), { name: `ticket-${no(t.no)}.txt` });
}

async function close(i, reason, keepText = true) {
  const t = current(i);
  if (!isStaff(i.member) && i.user.id !== t.user) throw new UserError('Bạn không thể đóng ticket này.');
  if (closing.has(i.channelId)) throw new UserError('Ticket đang được đóng.');
  closing.add(i.channelId);
  const ch = i.channel;
  try {
    await i.reply({ embeds: [embed().setDescription(`Ticket sẽ đóng sau ${cfg.ticket.closeDelayMs / 1000} giây.`)] });
    const files = keepText ? [await transcript(ch, t)] : [];
    await log(i.guild, 'log-ticket', {
      embeds: [embed().setTitle(`Đóng ticket ${no(t.no)}`).setDescription([
        `Khách: <@${t.user}> (${t.user})`, `Mục: **${product(t.product)?.label || t.product}**`,
        `Khu: ${t.section ? section(t.section)?.label || t.section : 'Ticket mới'}`,
        `Người nhận: ${t.claimed ? `<@${t.claimed}>` : 'Chưa có'}`, `Đóng bởi: ${i.user}`,
        `Lý do: ${reason || 'Không ghi'}`].join('\n')).setTimestamp()],
      files
    });
    await new Promise(r => setTimeout(r, cfg.ticket.closeDelayMs));
    await ch.delete(`Đóng ticket ${no(t.no)}`);
    forget(ch.id);
  } finally { closing.delete(ch.id); }
}

function forget(channelId) {
  if (!data.tickets[channelId]) return;
  delete data.tickets[channelId];
  save();
}

module.exports = { form, open, move, claim, person, closeForm, close, forget };
