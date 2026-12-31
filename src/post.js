// /dang: đăng source, map, xe, quần áo thành embed kèm file hoặc link tải
const crypto = require('crypto');
const { ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { EPH, UserError, embed, reply } = require('./util');
const { row } = require('./panels');

const pending = new Map();
const LIMIT = { 0: 10, 1: 10, 2: 50, 3: 100 }; // MB theo cấp boost

async function form(i) {
  const o = { user: i.user.id, channel: i.options.getChannel('kenh').id, file: i.options.getAttachment('file'), image: i.options.getAttachment('anh'), link: i.options.getString('link'), at: Date.now() };
  if (o.link && !/^https:\/\/\S+$/.test(o.link)) throw new UserError('Link tải phải bắt đầu bằng https://');
  if (o.image && !o.image.contentType?.startsWith('image/')) throw new UserError('File ở mục ảnh không phải là ảnh.');
  const max = LIMIT[i.guild.premiumTier] || 10;
  if (((o.file?.size || 0) + (o.image?.size || 0)) > max * 1024 * 1024) throw new UserError(`File vượt quá ${max}MB của server. Hãy dùng mục link.`);
  for (const [k, v] of pending) if (Date.now() - v.at > 15 * 60_000) pending.delete(k);
  const id = crypto.randomUUID();
  pending.set(id, o);
  const input = (k, l, s, m) => row(new TextInputBuilder().setCustomId(k).setLabel(l).setStyle(s).setMaxLength(m).setRequired(true));
  await i.showModal(new ModalBuilder().setCustomId(`post:send:${id}`).setTitle('Đăng bài').addComponents(
    input('title', 'Tên', TextInputStyle.Short, 200), input('desc', 'Mô tả', TextInputStyle.Paragraph, 3500)));
}

async function send(i, id) {
  const o = pending.get(id);
  if (!o || o.user !== i.user.id) throw new UserError('Bài đăng đã hết hạn. Gõ lại /dang.');
  const ch = i.guild.channels.cache.get(o.channel);
  if (!ch) throw new UserError('Kênh này không còn nữa.');
  await i.deferReply({ flags: EPH });
  const files = [];
  const e = embed().setTitle(i.fields.getTextInputValue('title')).setDescription(i.fields.getTextInputValue('desc'));
  if (o.image) {
    const name = `preview.${(o.image.name.split('.').pop() || 'png').replace(/[^a-z0-9]/gi, '')}`;
    files.push({ attachment: o.image.url, name });
    e.setImage(`attachment://${name}`);
  }
  if (o.file) files.push({ attachment: o.file.url, name: o.file.name });
  const msg = await ch.send({ embeds: [e], files, components: o.link ? [row(new ButtonBuilder().setLabel('Tải xuống').setStyle(ButtonStyle.Link).setURL(o.link))] : [] });
  pending.delete(id);
  await reply(i, `Đã đăng: ${msg.url}`);
}

module.exports = { form, send };
