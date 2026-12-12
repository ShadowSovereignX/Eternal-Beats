module.exports = {
  name: "help",

  async execute(message) {
    const help = [
      "🎵 **SXXMUSIC — COMMANDS**",
      "",
      "**🎧 Music**",
      "`;play <song or YouTube URL>` — Play a song",
      "`;pause` — Pause playback",
      "`;resume` — Resume playback",
      "`;skip` — Skip current song",
      "`;stop` — Stop music and leave voice",
      "",
      "**📜 Queue**",
      "`;queue` — Show music queue",
      "`;clear` — Clear upcoming songs",
      "",
      "**ℹ️ General**",
      "`;help` — Show this help message",
      "",
      "━━━━━━━━━━━━━━━━━━━━",
      "SXXMusic • Prefix: `;`"
    ].join("\n");

    return message.reply(help);
  }
};