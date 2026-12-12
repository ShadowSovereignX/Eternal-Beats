const { PermissionFlagsBits } = require("discord.js");

module.exports = {
  name: "clear",

  async execute(message, args) {
    // Guild text channels only
    if (!message.guild || !message.channel.bulkDelete) {
      return message.reply(
        "❌ This command only works in supported server text channels."
      );
    }

    // Default: 10 messages
    const amount = Number(args[0] || 10);

    if (
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 100
    ) {
      return message.reply(
        "❌ Usage: `;clear 1-100`"
      );
    }

    // Check user's permission
    if (
      !message.member.permissions.has(
        PermissionFlagsBits.ManageMessages
      )
    ) {
      return message.reply(
        "❌ You need Manage Messages permission."
      );
    }

    // Check bot's permission
    const botPermissions =
      message.channel.permissionsFor(message.client.user);

    if (
      !botPermissions?.has(
        PermissionFlagsBits.ManageMessages
      )
    ) {
      return message.reply(
        "❌ I need Manage Messages permission."
      );
    }

    try {
      // Fetch messages before the ;clear command
      const messages = await message.channel.messages.fetch({
        limit: amount,
        before: message.id
      });

      if (messages.size === 0) {
        return message.reply("📭 No messages found to delete.");
      }

      // Delete messages younger than 14 days
      const deleted = await message.channel.bulkDelete(
        messages,
        true
      );

      // Report result
      const response = await message.channel.send(
        `🧹 Deleted **${deleted.size}** message(s).`
      );

      // Automatically remove confirmation
      setTimeout(() => {
        response.delete().catch(() => {});
      }, 4000);

    } catch (error) {
      console.error("[SXXMusic Clear]", error);

      await message.reply(
        "❌ Failed to clear messages. Check my permissions."
      );
    }
  }
};