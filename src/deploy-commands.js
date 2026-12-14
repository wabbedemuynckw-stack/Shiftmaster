require("dotenv").config();
const { REST, Routes, SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require("discord.js");
const commands = [
  new SlashCommandBuilder().setName("adminpaneel").setDescription("Open het eigenaar-only beheerpaneel"),
  new SlashCommandBuilder().setName("shiftpaneel").setDescription("Plaats het ShiftMaster-knoppenpaneel in dit kanaal"),
  new SlashCommandBuilder().setName("shiftkanalen").setDescription("Stel het aparte meldingenkanaal in")
    .addChannelOption(o => o.setName("meldingen").setDescription("Kanaal voor shiftmeldingen").addChannelTypes(ChannelType.GuildText).setRequired(true)),
  new SlashCommandBuilder().setName("pauzelimiet").setDescription("Stel het maximumaantal pauzes per shift in (0 = onbeperkt)")
    .addIntegerOption(o => o.setName("aantal").setDescription("Maximumaantal pauzes").setMinValue(0).setMaxValue(100).setRequired(true)),
  new SlashCommandBuilder().setName("ranglijst").setDescription("Bekijk de levenslange ranglijst"),
  new SlashCommandBuilder().setName("shiftstatus").setDescription("Bekijk wie momenteel aan het werk is")
].map(c => c.toJSON());
(async () => {
  if (!process.env.DISCORD_TOKEN || !process.env.DISCORD_CLIENT_ID || !process.env.DISCORD_GUILD_ID) throw new Error("Vul DISCORD_TOKEN, DISCORD_CLIENT_ID en DISCORD_GUILD_ID in.");
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  await rest.put(Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.DISCORD_GUILD_ID), { body: commands });
  console.log("ShiftMaster-commando's geregistreerd.");
})().catch(err => { console.error(err); process.exit(1); });
