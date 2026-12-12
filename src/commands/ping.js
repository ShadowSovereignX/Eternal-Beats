module.exports = {
  name: "ping",

  async execute(message) {
    await message.reply(
      `🏓 Pong! API latency: ${message.client.ws.ping}ms`
    );
  }
};