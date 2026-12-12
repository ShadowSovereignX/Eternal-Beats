const { getQueue } = require("../music/engine");

module.exports = {
  name: "queue",
  async execute(message) {
    const q = getQueue(message.guild.id);
    if (!q) return message.reply("The music queue is empty.");

    const lines = [];

    if (q.current) {
      lines.push(`▶️ **Now playing:** ${q.current.title}`);
    }

    q.tracks.slice(0, 10).forEach((track, index) => {
      lines.push(`${index + 1}. ${track.title}`);
    });

    if (!lines.length) {
      return message.reply("The music queue is empty.");
    }

    return message.reply(`🎶 **SXXMusic Queue**\n${lines.join("\n")}`);
  }
};
