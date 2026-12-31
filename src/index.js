const {
  ChannelType, Client, Events, GatewayIntentBits, ModalBuilder, PermissionFlagsBits, SlashCommandBuilder,
  TextInputBuilder, TextInputStyle, ActivityType
} = require('discord.js');
const cfg = require('./config');
const { data, save, dir } = require('./store');
const { EPH, UserError, embed, isAdmin, isStaff, chan, reply, log } = require('./util');
const { row, publishMain, publishAll } = require('./panels');
const setup = require('./setup');
const verify = require('./verify');
const tickets = require('./tickets');
const prices = require('./prices');
const packages = require('./packages');
const post = require('./post');

const priceChoices = cfg.products.filter(p => p.price).map(p => ({ name: p.label, value: p.key }));
const levels = Object.entries(packages.LABEL).map(([value, name]) => ({ name, value }));
const cmd = (name, description, perm) => {
  const c = new SlashCommandBuilder().setName(name).setDescription(description);
  return perm ? c.setDefaultMemberPermissions(perm) : c;
};

const commands = [
  cmd('setup', 'Xem trước và dựng lại toàn bộ kênh', PermissionFlagsBits.Administrator),
  cmd('dang-bang', 'Đăng lại các bảng xác minh, nội quy, bảng giá, ticket', PermissionFlagsBits.Administrator),
  cmd('noi-quy', 'Sửa nội quy', PermissionFlagsBits.Administrator),
  cmd('bang-gia', 'Xem bảng giá').addStringOption(o => o.setName('muc').setDescription('Mục cần xem').addChoices(...priceChoices)),
  cmd('sua-gia', 'Sửa giá một mục').addStringOption(o => o.setName('muc').setDescription('Mục cần sửa').setRequired(true).addChoices(...priceChoices)),
  cmd('ticket', 'Quản lý ticket đang mở')
    .addSubcommand(s => s.setName('chuyen').setDescription('Chuyển ticket sang mục mua sắm')
      .addStringOption(o => o.setName('muc').setDescription('Mục cần chuyển tới').setRequired(true).addChoices(...cfg.sections.map(x => ({ name: x.label, value: x.key })))))
    .addSubcommand(s => s.setName('nhan').setDescription('Nhận hỗ trợ ticket này'))
    .addSubcommand(s => s.setName('them').setDescription('Thêm người vào ticket').addUserOption(o => o.setName('nguoi').setDescription('Người cần thêm').setRequired(true)))
    .addSubcommand(s => s.setName('bo').setDescription('Bỏ người khỏi ticket').addUserOption(o => o.setName('nguoi').setDescription('Người cần bỏ').setRequired(true)))
    .addSubcommand(s => s.setName('dong').setDescription('Đóng ticket')
      .addStringOption(o => o.setName('ly-do').setDescription('Lý do').setMaxLength(300))
      .addBooleanOption(o => o.setName('luu-noi-dung').setDescription('Lưu nội dung chat vào log (mặc định: có)'))),
  cmd('goi', 'Cấp, thu hồi và xem gói của khách')
    .addSubcommand(s => s.setName('cap').setDescription('Cấp gói cho khách')
      .addUserOption(o => o.setName('khach').setDescription('Khách').setRequired(true))
      .addStringOption(o => o.setName('goi').setDescription('Gói').setRequired(true).addChoices(...levels))
      .addStringOption(o => o.setName('ghi-chu').setDescription('Mã đơn hoặc ghi chú').setMaxLength(300)))
    .addSubcommand(s => s.setName('thu-hoi').setDescription('Thu hồi gói')
      .addUserOption(o => o.setName('khach').setDescription('Khách').setRequired(true))
      .addStringOption(o => o.setName('goi').setDescription('Gói').setRequired(true).addChoices(...levels))
      .addStringOption(o => o.setName('ly-do').setDescription('Lý do').setMaxLength(300)))
    .addSubcommand(s => s.setName('xem').setDescription('Xem gói của khách').addUserOption(o => o.setName('khach').setDescription('Khách').setRequired(true))),
  cmd('duyet', 'Xác minh tay cho thành viên').addUserOption(o => o.setName('nguoi').setDescription('Thành viên').setRequired(true)),
  cmd('dang', 'Đăng bài kèm file, ảnh hoặc link tải')
    .addChannelOption(o => o.setName('kenh').setDescription('Kênh đăng').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addAttachmentOption(o => o.setName('file').setDescription('File cho khách tải'))
    .addAttachmentOption(o => o.setName('anh').setDescription('Ảnh xem trước'))
    .addStringOption(o => o.setName('link').setDescription('Link tải cho file lớn'))
];

const needStaff = i => { if (!isStaff(i.member)) throw new UserError('Chỉ Support mới dùng được.'); };
const needAdmin = i => { if (!isAdmin(i.member)) throw new UserError('Chỉ Administrator mới dùng được.'); };
const target = (i, name) => { const m = i.options.getMember(name); if (!m) throw new UserError('Người này không còn trong server.'); return m; };

async function onCommand(i) {
  const o = i.options;
  switch (i.commandName) {
    case 'setup': needAdmin(i); return setup.preview(i);
    case 'dang-bang':
      needAdmin(i);
      if (!chan(i.guild, 'verify')) throw new UserError('Chưa có kênh. Chạy /setup trước.');
      await i.deferReply({ flags: EPH }); await publishAll(i.guild); return reply(i, 'Đã đăng lại các bảng.');
    case 'noi-quy':
      needAdmin(i);
      return i.showModal(new ModalBuilder().setCustomId('rules:save').setTitle('Sửa nội quy').addComponents(row(
        new TextInputBuilder().setCustomId('text').setLabel('Mỗi dòng là một điều').setStyle(TextInputStyle.Paragraph)
          .setMaxLength(3000).setRequired(true).setValue(data.rules || cfg.defaultRules))));
    case 'bang-gia': return prices.view(i, o.getString('muc'));
    case 'sua-gia': needStaff(i); return prices.editForm(i, o.getString('muc'));
    case 'duyet': {
      needStaff(i);
      const m = target(i, 'nguoi');
      if (m.user.bot) throw new UserError('Không thể duyệt bot.');
      if (!data.roles.member) throw new UserError('Chạy /setup trước.');
      if (m.roles.cache.has(data.roles.member)) throw new UserError('Người này đã xác minh rồi.');
      await i.deferReply({ flags: EPH }); await verify.approve(m, i.user); return reply(i, `Đã xác minh cho ${m}.`);
    }
    case 'dang': needStaff(i); return post.form(i);
    case 'ticket':
      switch (o.getSubcommand()) {
        case 'chuyen': return tickets.move(i, o.getString('muc'));
        case 'nhan': return tickets.claim(i);
        case 'them': return tickets.person(i, o.getUser('nguoi'), true);
        case 'bo': return tickets.person(i, o.getUser('nguoi'), false);
        case 'dong': return tickets.close(i, o.getString('ly-do'), !isStaff(i.member) || (o.getBoolean('luu-noi-dung') ?? true));
      }
      break;
    case 'goi': {
      needStaff(i);
      if (o.getSubcommand() === 'xem') return i.reply({ embeds: [packages.view(o.getUser('khach'), o.getMember('khach'))], flags: EPH });
      const m = target(i, 'khach');
      const level = o.getString('goi');
      await i.deferReply({ flags: EPH });
      if (o.getSubcommand() === 'cap') { await packages.grant(m, level, o.getString('ghi-chu'), i.user); return reply(i, `Đã cấp ${packages.LABEL[level]} cho ${m}.`); }
      await packages.revoke(m, level, o.getString('ly-do'), i.user);
      return reply(i, `Đã thu hồi ${packages.LABEL[level]} của ${m}.`);
    }
  }
}

async function onComponent(i) {
  const [area, act, arg] = i.customId.split(':');
  switch (`${area}:${act}`) {
    case 'verify:start': return verify.start(i);
    case 'verify:enter': return verify.enter(i);
    case 'verify:submit': return verify.submit(i);
    case 'price:pick': return prices.showPrice(i, i.values[0]);
    case 'price:save': needStaff(i); return prices.saveForm(i, arg);
    case 'ticket:pick': return tickets.form(i, i.values[0]);
    case 'ticket:open': return tickets.form(i, arg);
    case 'ticket:new': return tickets.open(i, arg);
    case 'ticket:move': return tickets.move(i, i.values[0]);
    case 'ticket:claim': return tickets.claim(i);
    case 'ticket:close': return tickets.closeForm(i);
    case 'ticket:closed': return tickets.close(i, i.fields.getTextInputValue('reason'));
    case 'post:send': needStaff(i); return post.send(i, arg);
    case 'setup:keep': needAdmin(i); return setup.keep(i);
    case 'setup:go': needAdmin(i); return setup.confirm(i);
    case 'setup:run': needAdmin(i); return setup.run(i);
    case 'rules:save':
      needAdmin(i);
      await i.deferReply({ flags: EPH });
      data.rules = i.fields.getTextInputValue('text'); save();
      return reply(i, await publishMain(i.guild, 'rules') ? 'Đã cập nhật nội quy.' : 'Đã lưu nội quy. Chạy /setup để có kênh hiển thị.');
  }
}

async function handle(i) {
  if (!i.inCachedGuild() || i.guildId !== process.env.GUILD_ID) return;
  try {
    if (i.isChatInputCommand()) await onCommand(i);
    else if (i.isMessageComponent() || i.isModalSubmit()) await onComponent(i);
  } catch (e) {
    let text = 'Có lỗi xảy ra, thử lại sau ít phút.';
    if (e instanceof UserError) text = e.message;
    else {
      console.error(`[${i.commandName || i.customId}]`, e);
      if (e.code === 50013) text = 'Bot thiếu quyền. Kéo role của bot lên trên các role Support, Member, Customer, Gold, Diamond.';
      else if (isStaff(i.member)) text = `Lỗi: ${String(e.message).slice(0, 1500)}`;
    }
    await reply(i, { content: text, allowedMentions: { parse: [] } }).catch(() => {});
  }
}

function main() {
  for (const k of ['DISCORD_TOKEN', 'GUILD_ID']) if (!process.env[k]) { console.error(`Thiếu biến môi trường ${k}`); process.exit(1); }
  if (process.env.RAILWAY_ENVIRONMENT_ID && !process.env.RAILWAY_VOLUME_MOUNT_PATH && !process.env.DATA_DIR) {
    console.warn('CẢNH BÁO: Railway chưa gắn Volume. Dữ liệu ticket, giá và gói sẽ mất mỗi lần deploy.');
  }
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
    rest: { timeout: 180_000 },
    presence: { activities: [{ name: cfg.brand, type: ActivityType.Watching }] }
  });
  client.once(Events.ClientReady, async () => {
    const guild = client.guilds.cache.get(process.env.GUILD_ID);
    if (!guild) return console.error('Bot chưa được mời vào server có GUILD_ID này.');
    await guild.commands.set(commands.map(c => c.toJSON()));
    for (const id of Object.keys(data.tickets)) if (!guild.channels.cache.has(id)) tickets.forget(id);
    console.log(`${client.user.tag} đã chạy ở ${guild.name}. Dữ liệu: ${dir}`);
  });
  client.on(Events.InteractionCreate, handle);
  client.on(Events.ChannelDelete, c => tickets.forget(c.id));
  const here = m => m.guild.id === process.env.GUILD_ID;
  client.on(Events.GuildMemberAdd, m => here(m) && log(m.guild, 'log-member', { embeds: [embed().setTitle('Thành viên vào').setDescription(
    `${m} (${m.id})\nTạo tài khoản: <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>`)] }));
  client.on(Events.GuildMemberRemove, m => here(m) && log(m.guild, 'log-member', { embeds: [embed().setTitle('Thành viên rời').setDescription(`${m.user.tag} (${m.id})`)] }));
  client.on(Events.Error, e => console.error('[client]', e));
  process.on('unhandledRejection', e => console.error('[unhandled]', e));
  client.login(process.env.DISCORD_TOKEN).catch(e => {
    console.error(/disallowed intents/i.test(e.message) ? 'Bật Server Members Intent và Message Content Intent trong Developer Portal > Bot.' : e.message);
    process.exit(1);
  });
}

if (require.main === module) main();
module.exports = { handle, commands };
