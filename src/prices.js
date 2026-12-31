const { ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { data, save } = require('./store');
const { EPH, UserError, product, reply } = require('./util');
const { build, row, priceEmbed, buyRow, publishMain, publishProduct } = require('./panels');

const showPrice = (i, key) => i.reply({ embeds: [priceEmbed(key)], components: [buyRow(key)], flags: EPH });

const view = (i, key) => (key ? showPrice(i, key) : i.reply({ embeds: [build.price().embeds[0].setThumbnail(null)], components: build.price().components, flags: EPH }));

async function editForm(i, key) {
  const s = data.prices[key];
  const items = new TextInputBuilder().setCustomId('items').setLabel('Mỗi dòng: Tên gói | Giá').setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('1 tháng | 50.000đ\n3 tháng | 140.000đ').setMaxLength(2000).setRequired(false);
  const note = new TextInputBuilder().setCustomId('note').setLabel('Lưu ý (không bắt buộc)').setStyle(TextInputStyle.Paragraph)
    .setMaxLength(1000).setRequired(false);
  if (s?.items?.length) items.setValue(s.items.map(x => (x.price ? `${x.name} | ${x.price}` : x.name)).join('\n').slice(0, 2000));
  if (s?.note) note.setValue(s.note);
  await i.showModal(new ModalBuilder().setCustomId(`price:save:${key}`).setTitle(`Sửa giá ${product(key).label}`).addComponents(row(items), row(note)));
}

async function saveForm(i, key) {
  const items = i.fields.getTextInputValue('items').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const n = l.indexOf('|');
    return n < 0 ? { name: l, price: '' } : { name: l.slice(0, n).trim(), price: l.slice(n + 1).trim() };
  });
  if (items.some(x => !x.name)) throw new UserError('Có dòng thiếu tên gói. Mỗi dòng ghi: Tên gói | Giá');
  await i.deferReply({ flags: EPH });
  data.prices[key] = { items, note: i.fields.getTextInputValue('note').trim(), at: Date.now() };
  save();
  const p = product(key);
  const a = await publishMain(i.guild, 'price');
  const b = p.channel ? await publishProduct(i.guild, p) : true;
  await reply(i, a && b ? `Đã cập nhật giá ${p.label}.` : `Đã lưu giá ${p.label}. Chưa có kênh để hiển thị, chạy /setup trước.`);
}

module.exports = { view, showPrice, editForm, saveForm };
