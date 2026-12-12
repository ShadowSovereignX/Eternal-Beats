require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  Events,
  Collection
} = require("discord.js");

const fs = require("node:fs");
const path = require("node:path");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.commands = new Collection();

const commandsPath = path.join(__dirname, "commands");

for (const file of fs.readdirSync(commandsPath).filter(f => f.endsWith(".js"))) {
  const command = require(path.join(commandsPath, file));
  client.commands.set(command.name, command);
}

client.once(Events.ClientReady, readyClient => {
  console.log("================================");
  console.log("       SXXMUSIC ONLINE");
  console.log("================================");
  console.log(`Bot: ${readyClient.user.tag}`);
  console.log(`Servers: ${readyClient.guilds.cache.size}`);
  console.log(`Prefix: ;`);
  console.log(`Commands: ${client.commands.size}`);
});

client.on(Events.MessageCreate, async message => {
  if (message.author.bot || !message.content.startsWith(";")) return;

  const args = message.content.slice(1).trim().split(/\s+/);
  const commandName = args.shift()?.toLowerCase();

  const command = client.commands.get(commandName);
  if (!command) return;

  try {
    await command.execute(message, args);
  } catch (error) {
    console.error(error);
    await message.reply("❌ Command failed.");
  }
});

client.login(process.env.DISCORD_TOKEN);